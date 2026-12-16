/* DEKPI monthly reporting pilot: template-preserving, read-only. */
(function(root){
'use strict';
const centers=['台北','新北','桃園','台中','台南','高雄'];
const num=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v):null;
const div=(a,b)=>num(a)!==null&&num(b)>0?Number(a)/Number(b):null;
const diff=(a,b)=>num(a)!==null&&num(b)!==null?Number(a)-Number(b):null;
const fmt=(v,k='n',delta=false)=>{v=num(v);if(v===null)return '';let n=k==='p'?v*100:v;return (delta&&n>0?'+':'')+n.toLocaleString('en-US',{minimumFractionDigits:k==='p'||k==='d'?2:0,maximumFractionDigits:k==='p'||k==='d'?2:0})+(k==='p'?(delta?' pts':'%'):'');};
const shift=(m,n)=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+n,1)).toISOString().slice(0,7);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const gaps={A03:'缺中心實際可排人數及完整月度 Group 需求',A05:'跨專案資料尚未安全串接／M11覆蓋不足',A06:'同 A05',A07:'缺完整月度 Group 工時',A09:'缺完整月度 Group TC',A10:'缺完整時段 TC',A12:'GES 分類明細跨專案尚未串接',A13:'GES 餐廳明細跨專案尚未串接',A16:'DMS Group 明細跨專案尚未串接',A17:'DMS 時段明細跨專案尚未串接',A18:'缺一致晚給餐定義及明細'};
const keys={staff:['targetHeadcount','actualHeadcount','newHire','resign','lowHourHeadcount','staffRate','staffRateAdj'],ops:['deliveryTC','ownTC','hours','managementHours','tplh'],third:['ownTC','thirdTC','third','autoDispatchRate','managementHours'],ges:['gesOsat','gesSos','gesAccuracy','gesTaste','gesResponses','complaints080','complaints4128'],d25:['d25','d7','qt','d7time','latePickupCount'],sales:['deliverySales','deliveryTC','ta','sssg','sstg']};
function normalize(x={}){const z={...x};z.staffRate=div(z.actualHeadcount,z.targetHeadcount);z.staffRateAdj=div(diff(z.actualHeadcount,z.lowHourHeadcount),z.targetHeadcount);if(z.staffRateAdj!==null)z.staffRateAdj=Math.max(0,z.staffRateAdj);z.thirdTC=diff(z.deliveryTC,z.ownTC);if(z.thirdTC<0)z.thirdTC=null;return z;}
function model(records,month,center,groups=[],market={},includePY=false){
 const row=m=>normalize(records.find(x=>String(x.month).slice(0,7)===m&&x.center===center)?.payload||{}),a=row(shift(month,-1)),b=row(month),p=row(shift(month,-12));
 const tables={},warnings=['P1由中心自行填寫；P3–4 可排人數、招募目標與對象由中心填寫。','P3–4、P6：完整日曆月 Group 數據未安全串接，跨月週不合併。','P5：BI實際總工時含其他工時，不能視為不含管理之外送工時。管理工時待確認。','P7 自動派單率、管理工時；P9 晚給餐件數尚無確認來源。'];
 function compare(page,ks,types){const av=ks.map(k=>a[k]),bv=ks.map(k=>b[k]);tables[page]=[av,bv,bv.map((v,i)=>diff(v,av[i]))].map((rr,i)=>rr.map((v,j)=>fmt(v,types[j],i===2)));}
 compare(2,keys.staff,['n','n','n','n','n','p','p']);
 compare(5,['deliveryTC','ownTC','externalHours','managementHours','tplh'],['n','n','d','d','d']);
 compare(7,keys.third,['n','n','p','p','d']);
 compare(8,keys.ges,['p','p','p','p','n','n','n']);
 // counts and per 10,000 TC; no rate if denominator is missing.
 for(const [j,k] of [[5,'complaints080'],[6,'complaints4128']]){
  [a,b].forEach((r,i)=>{let rate=div(r[k],r.deliveryTC);tables[8][i][j]=num(r[k])===null?'':fmt(r[k])+(rate===null?'':' / '+fmt(rate*10000,'d'));});
  const count=diff(b[k],a[k]),ar=div(a[k],a.deliveryTC),br=div(b[k],b.deliveryTC);
  tables[8][2][j]=count===null?'':fmt(count,'n',true)+(ar===null||br===null?'':' / '+fmt((br-ar)*10000,'d',true));
 }
 compare(9,keys.d25,['p','p','d','d','n']);tables[9].push(['','','','','']);
 const py=[b.deliverySalesPY??p.deliverySales,b.lastYearTC??p.deliveryTC,b.taPY??p.ta,p.sssg,p.sstg],now=keys.sales.map(k=>b[k]),mt=keys.sales.map(k=>market[k]);tables[10]=[py,now,now.map((v,i)=>diff(v,py[i])),mt].map((r,i)=>r.map((v,j)=>fmt(v,j>=3?'p':'n',i===2)));
 const grouped=groups.map(g=>[g.group_code+(g.name?' '+g.name:''),'','','','','','','','']);
 tables[6]=grouped;const total=[fmt(b.deliveryTC),fmt(b.thirdTC),fmt(b.ownTC),fmt(b.third,'p'),'','',fmt(b.sssg,'p'),fmt(b.sstg,'p')];
 const mlist=Array.from({length:12},(_,i)=>shift(month,i-11)), labels=mlist.map(x=>x.slice(0,4)+' M'+Number(x.slice(5)));
 const charts=[];function trend(id,title,fields,pct=false,type='line'){
  const ser=fields.map(([name,k])=>({name,labels,values:mlist.map(m=>{let v=num(row(m)[k]);return v===null?null:v*(pct?100:1);})})).filter(s=>s.values.some(v=>v!==null));
  if(includePY){for(const [name,k] of fields){const values=mlist.map(m=>{const v=num(row(shift(m,-12))[k]);return v===null?null:v*(pct?100:1);});if(values.some(v=>v!==null))ser.push({name:name+' 去年同期',labels,values});}}
  if(ser.length)charts.push({id,title,series:ser,pct,type});else warnings.push(id+' 無可用數據');
 }
 trend('A01','人員配置近12月趨勢',[['配置率','staffRate'],['扣低工時配置率','staffRateAdj']],true);
 trend('A02','新進、離職及低工時變化',[['新進','newHire'],['離職','resign'],['低工時','lowHourHeadcount']],false,'bar');
 trend('A04','TPLH 近12月趨勢',[['TPLH','tplh']]);
 trend('A08','第三方使用率近12月趨勢',[['第三方使用率','third']],true);
 trend('A11','GES 各項指標近12月趨勢',[['OSAT','gesOsat'],['SOS','gesSos'],['正確性','gesAccuracy'],['好吃度','gesTaste']],true);
 trend('A14','080、4128 客訴件數趨勢',[['080','complaints080'],['4128','complaints4128']]);
 trend('A15','BI D25 近12月趨勢',[['BI D25','d25']],true);
 trend('A19','SSSG、SSTG 近12月趨勢',[['SSSG','sssg'],['SSTG','sstg']],true);
 const growth=(n,p)=>{let v=div(n,p);return v===null?null:(v-1)*100;};const vals=now.slice(0,3).map((n,i)=>growth(n,py[i]));if(vals.some(v=>v!==null))charts.push({id:'A20',title:'Sales、TC、TA 去年同期成長比較',series:[{name:'YoY',labels:['Sales','TC','TA'],values:vals}],pct:true,type:'bar'});
 for(const [k,v] of Object.entries(gaps))warnings.push(k+' '+v);
 for(const [k,ls] of Object.entries(keys)){let missing=ls.filter(x=>num(b[x])===null);if(missing.length)warnings.push(k+' 本月缺欄位：'+missing.join('、'));}
 return {tables,groups:grouped,total,charts,warnings,center,month,overallTplh:fmt(b.tplh,'d'),actualTotalHours:fmt(b.hours,'d')};
}
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const pr='application/vnd.openxmlformats-officedocument.';
function cell(xml,val){if(val===undefined||val===null)return xml;if(val==='')return xml.replace(/<a:t(?:\s[^>]*)?>[\s\S]*?<\/a:t>/g,'<a:t></a:t>');return xml.replace(/<a:p(?:\s[^>]*)?>[\s\S]*?<\/a:p>/,p=>{const text='<a:r><a:t>'+esc(val)+'</a:t></a:r>';return /<a:r[ >]/.test(p)?p.replace(/<a:t(?:\s[^>]*)?>[\s\S]*?<\/a:t>/,'<a:t>'+esc(val)+'</a:t>'):p.replace(/(<a:endParaRPr\b|<\/a:p>)/,text+'$1');});}
function fill(xml,rows,start=1,offset=1){let i=-1;return xml.replace(/<a:tr\b[^>]*>[\s\S]*?<\/a:tr>/g,r=>{i++;const line=rows[i-start];if(!line)return r;let j=-1;return r.replace(/<a:tc\b[^>]*>[\s\S]*?<\/a:tc>/g,c=>{j++;return cell(c,line[j-offset]);});});}
async function build(template,m,mode,JSZip,PptxGenJS){
 const zip=await JSZip.loadAsync(template);const presPath='ppt/presentation.xml',relsPath='ppt/_rels/presentation.xml.rels',ctPath='[Content_Types].xml';let pres=await zip.file(presPath).async('string'),rels=await zip.file(relsPath).async('string'),ct=await zip.file(ctPath).async('string');
 let manifest=[...pres.matchAll(/<p:sldId id="(\d+)" r:id="([^"]+)"\/>/g)].map(x=>({id:x[1],rid:x[2],target:rels.match(new RegExp('<Relationship[^>]*Id="'+x[2]+'"[^>]*Target="([^"]+)"'))?.[1]}));
 // Template order differs from physical slide filename: use presentation relationships.
 const get=async n=>{const path='ppt/'+manifest[n-1].target;return [path,await zip.file(path).async('string')];};
 let extra=[];let maxSlide=Math.max(...Object.keys(zip.files).map(k=>Number(k.match(/^ppt\/slides\/slide(\d+)\.xml$/)?.[1]||0)));let maxRid=Math.max(...[...rels.matchAll(/Id="rId(\d+)"/g)].map(x=>+x[1]));let maxId=Math.max(...manifest.map(x=>+x.id));
 function addSlide(xml,srels){let n=++maxSlide,rid='rId'+(++maxRid),id=++maxId;zip.file('ppt/slides/slide'+n+'.xml',xml);zip.file('ppt/slides/_rels/slide'+n+'.xml.rels',srels);ct=ct.replace('</Types>','<Override PartName="/ppt/slides/slide'+n+'.xml" ContentType="'+pr+'presentationml.slide+xml"/></Types>');rels=rels.replace('</Relationships>','<Relationship Id="'+rid+'" Type="'+rel+'slide" Target="slides/slide'+n+'.xml"/></Relationships>');extra.push({id,rid});}
 const slideRel=async path=>zip.file(path.replace('/slides/','/slides/_rels/')+'.rels').async('string');
 for(let i=2;i<=10;i++){
  let [path,xml]=await get(i);if(i===3||i===4){const g=m.groups.map(x=>x[0]);const rows=g.flatMap(x=>[[x,'午餐'],[x,'晚餐']]);const chunk=Array.from({length:6},(_,k)=>rows[k]||['','']);xml=fill(xml,chunk,1,0);for(let j=6;j<rows.length;j+=6){let [_,orig]=await get(i);addSlide(fill(orig,Array.from({length:6},(_,k)=>rows[j+k]||['','']),1,0),await slideRel(path));}}
  else if(i===6){xml=fill(xml,Array.from({length:9},(_,k)=>m.groups[k]||['']),1,0);xml=fill(xml,[m.total],10,1);xml=fill(xml,[[m.overallTplh]],12,6);for(let j=9;j<m.groups.length;j+=9){let [_,orig]=await get(i);addSlide(fill(orig,Array.from({length:9},(_,k)=>m.groups[j+k]||['']),1,0),await slideRel(path));}}
  else if(m.tables[i]){xml=fill(xml,m.tables[i]);if(i===2)xml=xml.replace('來源：DEKPI 招募／人力盤點；原因及招募計畫由中心填寫。','來源：DEKPI 月度 KPI；原因及招募計畫由中心填寫。');if(i===5)xml=xml.replace('來源：DEKPI／TPLH（待串接驗證）；比率須以月度分子分母重算。','來源：DEKPI BI TPLH；本月實際總工時 '+esc(m.actualTotalHours)+' H（含其他工時），外送／管理工時待確認。');if(i===8)xml=xml.replace('080、4128 分開呈現','080、4128 件數／萬單率');}
  zip.file(path,xml);
 }
 if(mode==='attachments')extra=[];
 if(mode==='all'||mode==='attachments'){
  const p=new PptxGenJS();p.layout='LAYOUT_WIDE';p.author='DEKPI';for(const c of m.charts){const s=p.addSlide();s.addText(c.id+'｜'+c.title,{x:.45,y:.35,w:12.4,h:.5,fontFace:'Microsoft JhengHei',fontSize:25,bold:true,color:'222222'});s.addText(m.center+'｜'+m.month+'｜資料來源：DEKPI 月度 KPI',{x:.45,y:1,w:12.4,h:.35,fontFace:'Microsoft JhengHei',fontSize:13,color:'666666'});s.addChart(c.type==='line'?p.ChartType.line:p.ChartType.bar,c.series,{x:.55,y:1.5,w:12.2,h:5.3,showLegend:true,legendPos:'b',showTitle:false,chartColors:['387DB5','999999','D19B56','5A9A77'],showValue:false,showCatName:false,catAxisLabelFontSize:10,valAxisLabelFontSize:11,valAxisNumFmt:c.pct?'0.0"%"':'0.00',lineSize:2,showMarker:true,displayBlanksAs:'gap',gapWidthPct:100,barDir:'col',grouping:'clustered'});}
  if(m.charts.length){const buf=await p.write({outputType:'arraybuffer'});const z=await JSZip.loadAsync(buf);for(const k of Object.keys(z.files)){if(!z.files[k].dir&&/^ppt\/(charts|embeddings)\//.test(k)){if(/^ppt\/charts\/chart\d+\.xml$/.test(k)){let x=await z.file(k).async('string');x=x.replace(/<c:pt\b[^>]*><c:v>\s*<\/c:v><\/c:pt>/g,'');zip.file(k,x);}else zip.file(k,await z.file(k).async('uint8array'));}}
   const cct=await z.file(ctPath).async('string');for(const v of cct.matchAll(/<Override PartName="\/ppt\/charts\/[^"]+"[^>]*\/>/g))ct=ct.replace('</Types>',v[0]+'</Types>');if(!ct.includes('Extension="xlsx"'))ct=ct.replace('</Types>','<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/></Types>');
   for(let j=1;j<=m.charts.length;j++){let xml=await z.file('ppt/slides/slide'+j+'.xml').async('string'),sr=await z.file('ppt/slides/_rels/slide'+j+'.xml.rels').async('string');sr=sr.replace(/<Relationship\b[^>]*Type="[^"]*\/notesSlide"[^>]*\/>/g,'').replace(/slideLayout1.xml/g,'slideLayout7.xml');addSlide(xml,sr);}
  }
 }
 const ids=mode.startsWith('page')?[manifest[Number(mode.slice(4))-1]]:mode==='attachments'?extra:manifest.concat(extra);pres=pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,'<p:sldIdLst>'+ids.map(x=>'<p:sldId id="'+x.id+'" r:id="'+x.rid+'"/>').join('')+'</p:sldIdLst>');zip.file(presPath,pres);zip.file(relsPath,rels);zip.file(ctPath,ct);
 return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
root.DEKPIMonthlyExport={model,build,centers,shift};
if(typeof module!=='undefined')module.exports=root.DEKPIMonthlyExport;
})(typeof window==='undefined'?globalThis:window);
