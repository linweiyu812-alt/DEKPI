(function(){
'use strict';
const E=window.DEKPIMonthlyExcel,$=id=>document.getElementById(id),month=$('mxMonth'),center=$('mxCenter'),status=$('mxStatus'),check=$('mxCheck'),run=$('mxRun');
let gen=0,loading=false,groupGen=0,importing=false;
const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit'}).formatToParts(new Date());month.value=E.shift(parts.find(p=>p.type==='year').value+'-'+parts.find(p=>p.type==='month').value,-1);
$('gxMonth').value=month.value;
function setControls(){check.disabled=run.disabled=loading||!center.value;}
function invalidate(){gen++;loading=false;status.textContent='';setControls();}
function sync(){invalidate();const p=currentProfile,old=center.value,oldGroup=$('gxCenter').value;for(const select of [center,$('gxCenter')]){select.replaceChildren();const scope=p?.role==='op'?E.centers:p?.center&&E.centers.includes(p.center)?[p.center]:[];for(const c of scope){const o=document.createElement('option');o.value=c;o.textContent=c;select.append(o);}const prev=select===center?old:oldGroup;if(scope.includes(prev))select.value=prev;select.disabled=p?.role!=='op';}$('gxImportBox').hidden=p?.role!=='op';$('gxImportBox').style.display=p?.role==='op'?'':'none';setControls();renderGroup();}
window.addEventListener('dekpi-profile-changed',sync);month.addEventListener('change',invalidate);center.addEventListener('change',invalidate);
let zipPromise;
function zipLib(){if(window.JSZip)return Promise.resolve(window.JSZip);if(!zipPromise)zipPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';s.onload=()=>window.JSZip?resolve(window.JSZip):reject(Error('JSZip 未載入'));s.onerror=()=>reject(Error('匯出元件無法載入，請確認網路'));document.head.append(s);}).catch(e=>{zipPromise=null;throw e;});return zipPromise;}
function identity(p,c){return currentProfile===p&&(p.role==='op'||p.center===c);}
async function loadStaffing(p,c,m){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
 try{
  const {data:{session},error}=await sb.auth.getSession();
  if(error||!session||session.user.id!==p._authId||!identity(p,c))throw Error('登入身分已變更');
  const response=await fetch('https://dttqrfofmlacdewwzhme.supabase.co/functions/v1/dekpi-monthly-staffing',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({center:c,month:m}),signal:ctrl.signal,cache:'no-store',credentials:'omit'});
  const result=await response.json();if(!response.ok||result.center!==c||result.month!==m||!Array.isArray(result.rows))throw Error('人力資料讀取失敗');
  return {rows:result.rows,error:false};
 }catch(e){return {rows:[],error:true};}finally{clearTimeout(timer);}
}
async function task(download){
 if(loading||!currentProfile||!sb)return;const p=currentProfile,c=center.value,m=month.value,t=++gen,py=$('mxPY').checked;
 if(!/^\d{4}-\d{2}$/.test(m)||!E.centers.includes(c)||!identity(p,c))return;
 loading=true;setControls();status.textContent='讀取月度 KPI、Group BI、餐期 TC 及 GES 彙總...';const current=()=>t===gen&&identity(p,c);
 try{
 const q1=sb.from('monthly_kpi').select('month,center,payload').eq('center',c).gte('month',E.shift(m,py?-23:-12)+'-01').lte('month',m+'-01');
 const q2=sb.from('weekly_group_names').select('group_code,name,retired_from').eq('center',c).order('group_code');
 const q3=sb.from('monthly_group_kpi').select('payload').eq('center',c).eq('month',m+'-01').maybeSingle();
 const q4=sb.from('monthly_ges_export').select('month,payload,updated_at').eq('center',c).gte('month',E.shift(m,py?-23:-12)+'-01').lte('month',m+'-01');
 const q5=p.role==='op'?sb.from('monthly_kpi').select('payload').eq('center','Total').eq('month',m+'-01').maybeSingle():Promise.resolve({data:{payload:marketMonth(m)}});
 const [r,n,g,ges,market,staff]=await Promise.all([q1,q2,q3,q4,q5,loadStaffing(p,c,m)]);if(!current())return;
 if(r.error||n.error||market.error)throw Error('DEKPI 月度資料讀取失敗，請確認登入及連線。');
 if(!(r.data||[]).some(x=>String(x.month).slice(0,7)===m))throw Error('本月尚未匯入 DEKPI 月度 KPI。');
 const model=E.makeModel(r.data,m,c,n.data||[],g.data?.payload||[],ges.data||[],market.data?.payload||{},py,staff.rows);
 if(staff.error)model.warnings.push('外送人力效率分析連線失敗；請確認帳號連結或稍後再試。');else if(staff.rows.length)model.warnings.push('P3/P4 已帶入餐期日均 TC；採計天數及資料範圍見活頁。');
 const msg=c+' '+m+'｜9 個主表活頁、'+model.charts.length+' / 20 項可用附件\nGroup BI：'+model.groupCount+' 組\nGES 同步快照：'+(model.gesSnapshot||'未同步；使用 DEKPI 已有欄位')+'\n'+model.warnings.join('\n')+(g.error||ges.error?'\n部分獨立資料讀取失敗，留空或採原有月度資料。':'')+'\n未驗證或缺少的數值留白；黃底為可補欄位。';
 status.textContent=msg;if(!download)return;
 const [zip,style]=await Promise.all([zipLib(),fetch('monthly-excel-styles.xml?v=20261216-center',{cache:'no-cache'})]);if(!style.ok)throw Error('表格樣式讀取失敗');if(!current())return;
 const bytes=await E.build(model,await style.text(),zip);if(!current())return;
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),a=document.createElement('a');a.href=url;a.download=c+'_'+m+'_月報資料包.xlsx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent='已下載 Excel 資料包。\n'+msg;
 }catch(e){if(current())status.textContent='匯出失敗：'+e.message;}
 finally{if(t===gen){loading=false;setControls();}}
}
check.onclick=()=>task(false);run.onclick=()=>task(true);
function fmt(v,t){return v===null||v===undefined||v===''?'':t==='p'?(Number(v)*100).toFixed(2)+'%':Number(v).toLocaleString('en-US',{maximumFractionDigits:t==='d'?2:0});}
function appendRow(tbl,vals,h=false){const row=document.createElement('tr');for(const v of vals){const c=document.createElement(h?'th':'td');c.textContent=v??'';row.append(c);}tbl.append(row);}
async function renderGroup(){const t=++groupGen,p=currentProfile,c=$('gxCenter').value,m=$('dashMonth').value,tbl=$('gxTable');tbl.replaceChildren();$('gxStatus').textContent='';if(!p||!sb||!c||!m||!identity(p,c))return;$('gxStatus').textContent='讀取 Group BI...';try{
 const [{data,error},groupNames]=await Promise.all([sb.from('monthly_group_kpi').select('payload,updated_at').eq('center',c).eq('month',m+'-01').maybeSingle(),sb.from('weekly_group_names').select('group_code,name,retired_from').eq('center',c)]);if(t!==groupGen||!identity(p,c))return;if(error)throw error;if(!data){$('gxStatus').textContent='本月尚未匯入 Group BI。';return;}
 appendRow(tbl,['Group','Sales（不含FA）','總TC','自送TC','第三方TC','第三方%','外送工時','TPLH','SSSG','SSTG','D7','BI D25'],true);const body=[...data.payload].sort((x,y)=>x.group==='Total'?1:y.group==='Total'?-1:String(x.group).localeCompare(String(y.group)));for(const x of body)appendRow(tbl,[x.group==='Total'?'中心總計':E.groupLabel(x.group,groupNames.data||[]),fmt(x.deliverySales),fmt(x.deliveryTC),fmt(x.ownTC),fmt(x.thirdTC),fmt(x.third,'p'),'',x.group==='Total'?fmt(x.tplh,'d'):'',fmt(x.sssg,'p'),fmt(x.sstg,'p'),fmt(x.d7,'p'),fmt(x.d25,'p')]);$('gxStatus').textContent=c+' '+m+'｜Group 工時目前未驗證，留白。Total TPLH 為 BI 中心總 TPLH。'+(groupNames.error?' Group 中文名稱資料讀取失敗。':'');
 }catch(e){if(t===groupGen)$('gxStatus').textContent='Group BI 資料讀取失敗。';}}
$('gxCenter').onchange=renderGroup;$('dashMonth').addEventListener('change',renderGroup);document.querySelector('[data-page="dashboard"]').addEventListener('click',()=>setTimeout(renderGroup,0));
$('gxImport').onclick=async()=>{if(importing||currentProfile?.role!=='op'||!sb)return;const p=currentProfile,m=$('gxMonth').value,file=$('gxFile').files[0];if(!file||!/^\d{4}-\d{2}$/.test(m)){ $('gxImportStatus').textContent='請選擇月份及 Group BI Excel。';return;}
 importing=true;$('gxImport').disabled=true;$('gxImportStatus').textContent='驗證 Group 明細與中心 Total...';try{
 const wb=XLSX.read(await file.arrayBuffer(),{type:'array'}),raw=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:null}),groups=E.parseGroup(raw);
 const text=raw.map(r=>String(r.Area||'')).find(s=>s.includes('套用的篩選'));const date=text?.match(/DATE 在 (\d{4}-\d{2})-01/);if(date&&date[1]!==m)throw Error('檔案篩選月份 '+date[1]+' 與選擇月份 '+m+' 不符');
 if(currentProfile!==p||p.role!=='op')return;if(!confirm('確認匯入 '+m+'，覆蓋 '+[...groups.keys()].join('、')+' 的 Group BI？不會改動中心 KPI。'))return;
 const rows=[...groups].map(([center,payload])=>({month:m+'-01',center,payload,updated_at:new Date().toISOString()}));const {error}=await sb.from('monthly_group_kpi').upsert(rows,{onConflict:'month,center'});if(error)throw error;if(currentProfile!==p)return;$('gxImportStatus').textContent='已匯入 '+rows.length+' 個中心；Group TC 全部與 BI Total 相符。';renderGroup();
 }catch(e){if(currentProfile===p)$('gxImportStatus').textContent='匯入失敗：'+e.message;}finally{importing=false;$('gxImport').disabled=false;}};
sync();
})();
