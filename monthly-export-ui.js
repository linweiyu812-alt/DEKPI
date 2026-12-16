/* Read-only export UI; uses DEKPI's existing authenticated client and RLS. */
(function(){
'use strict';
const el=id=>document.getElementById(id), E=window.DEKPIMonthlyExport;
const month=el('mxMonth'), center=el('mxCenter'), status=el('mxStatus'), mode=el('mxMode'), run=el('mxRun'), check=el('mxCheck');
const taipei=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit'}).formatToParts(new Date());
month.value=E.shift(taipei.find(p=>p.type==='year').value+'-'+taipei.find(p=>p.type==='month').value,-1);
let generation=0,busy=false;
function sync(){generation++;busy=false;status.textContent='';let p=currentProfile;let old=center.value;center.replaceChildren();for(const c of p?.role==='op'?E.centers:p?.center&&E.centers.includes(p.center)?[p.center]:[]){const opt=document.createElement('option');opt.value=c;opt.textContent=c;center.append(opt);}if([...center.options].some(o=>o.value===old))center.value=old;center.disabled=p?.role!=='op';run.disabled=check.disabled=!center.value;}
function invalidate(){generation++;busy=false;status.textContent='';run.disabled=check.disabled=!center.value;}
window.addEventListener('dekpi-profile-changed',sync);
month.addEventListener('change',invalidate);center.addEventListener('change',invalidate);
const scripts=new Map();
function lib(url,get){if(get())return Promise.resolve(get());if(!scripts.has(url))scripts.set(url,new Promise((resolve,reject)=>{let s=document.createElement('script');s.src=url;s.onload=()=>get()?resolve(get()):reject(new Error('匯出元件未載入'));s.onerror=()=>reject(new Error('無法載入匯出元件，請確認網路'));document.head.append(s);}).catch(e=>{scripts.delete(url);throw e;}));return scripts.get(url);}
async function task(download){
 if(busy||!currentProfile||!sb)return;
 const c=center.value,m=month.value,p=currentProfile, t=++generation, selected=mode.value, includePY=el('mxPY').checked;
 if(!/^\d{4}-\d{2}$/.test(m)||!E.centers.includes(c)||(p.role!=='op'&&p.center!==c))return;
 busy=true;run.disabled=check.disabled=true;status.textContent='讀取授權範圍內的月報資料…';
 const current=()=>t===generation&&currentProfile===p&&(p.role==='op'||p.center===c);
 try{
  const q=sb.from('monthly_kpi').select('month,center,payload').eq('center',c).gte('month',E.shift(m,includePY?-23:-12)+'-01').lte('month',m+'-01').order('month');
  const g=sb.from('weekly_group_names').select('group_code,name').eq('center',c).order('group_code');
  const marketQ=p.role==='op'?sb.from('monthly_kpi').select('payload').eq('center','Total').eq('month',m+'-01').maybeSingle():Promise.resolve({data:{payload:marketMonth(m)}});
  const [r,groups,market]=await Promise.all([q,g,marketQ]);if(!current())return;
  if(r.error||groups.error||market.error)throw new Error('資料讀取失敗，請確認權限與連線');
  if(!(r.data||[]).some(x=>String(x.month).slice(0,7)===m))throw new Error('所選月份尚未有 DEKPI 月度資料，無法匯出。');
  const model=E.model(r.data,m,c,groups.data||[],market.data?.payload||{},includePY);
  const report=c+' '+m+'｜可匯出 '+model.charts.length+' / 20 項附件圖表\n'+model.warnings.join('\n');
  status.textContent=report;
  if(!download)return;
  if(selected==='attachments'&&!model.charts.length)throw new Error('本月沒有可產出的附件圖表');
  const [zip,ppt,response]=await Promise.all([lib('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',()=>window.JSZip),selected==='main'||selected.startsWith('page')?Promise.resolve(null):lib('https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js',()=>window.PptxGenJS||window.pptxgen),fetch('monthly-export-template.pptx',{cache:'no-cache'})]);
  if(!response.ok)throw new Error('公版 PPT 下載失敗');if(!current())return;
  const bytes=await E.build(await response.arrayBuffer(),model,selected,zip,ppt);if(!current())return;
  const href=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})),a=document.createElement('a');a.href=href;a.download=c+'_'+m+'_外送中心月報_'+(selected==='attachments'?'選用附件':selected==='all'?'完整測試版':selected.startsWith('page')?'P'+selected.slice(4):'公版')+'.pptx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),10000);
  status.textContent='已產出 PPTX（空白欄位由中心確認／填寫）。\n'+report;
 }catch(e){if(current())status.textContent='匯出未完成：'+e.message+'\n'+status.textContent;}
 finally{if(t===generation){busy=false;run.disabled=check.disabled=!center.value;}}
}
run.addEventListener('click',()=>task(true));check.addEventListener('click',()=>task(false));sync();
})();
