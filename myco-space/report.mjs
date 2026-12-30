import {gzipSync} from 'node:zlib';
export function render(report){
  const data=gzipSync(JSON.stringify(report)).toString('base64');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Myco Space · Project inventory</title>
<style>
*{box-sizing:border-box}body{margin:4vw auto;padding:0 4vw;max-width:1440px;background:#f5f6f2;color:#183335;font:15px/1.5 system-ui;overflow-wrap:anywhere}
h1{font-size:clamp(26px,4vw,46px);line-height:1.1;margin:14px 0}small{letter-spacing:.14em;color:#41635d;font-weight:700}
section,nav,footer{display:flex;gap:12px;flex-wrap:wrap;margin:24px 0;align-items:center}
button,input,select{font:inherit;padding:10px 14px;background:white;color:inherit;border:1px solid #b9c8c2;border-radius:8px;max-width:100%}
button,select{cursor:pointer}button:disabled{opacity:.45;cursor:default}input{flex:1;min-width:190px}
#groups button{display:block;text-align:left;width:100%;margin:4px 0}section button{flex:1;min-width:150px;text-align:left}b{display:block;font-size:23px}
button:hover:not(:disabled),button[aria-pressed=true]{background:#15594e;color:white}
table{border-collapse:collapse;width:100%;table-layout:fixed;text-align:left}td,th{padding:12px;vertical-align:top;border-bottom:1px solid #d3ddd8}th{background:#e3ebe5}
td:first-child{font:14px/1.5 monospace}td span{display:block;color:#586866;font-size:13px}strong{color:#934b21}
@media(max-width:680px){thead{display:none}td{display:block;border:0;padding:3px 0}tr{display:block;border-top:1px solid #becdc7;padding:10px 0}section button{min-width:125px}nav>*{width:100%}}
aside article{background:white;border:1px solid #bccbc6;border-radius:12px;margin:14px auto;padding:16px}
article h2{font-size:19px;margin:0 0 6px}article pre{white-space:pre-wrap;max-height:280px;overflow:auto;background:#f3f6f5;padding:10px}
article strong{display:block}article p{margin:6px 0}article summary{cursor:pointer}article input{width:100%}
</style>
<small>MYCO / SPACE</small><h1></h1><div id="date"></div>
<p id="mode"></p><p>Cache candidates can usually be regenerated. Review before removing anything. Ignored files may contain valuable data. Sizes are logical bytes and can overlap across categories.</p>
<aside></aside>
<section></section>
<nav><input type="search" placeholder="Search paths, reasons or rules" aria-label="Search">
<select id="action" aria-label="Cleanup"><option value="">All cleanup categories</option><option value="cache">Cache candidates</option><option value="review">Review first</option><option value="keep">Keep</option></select>
<select id="git" aria-label="Git status"><option value="">All Git states</option></select></nav>
<details id="groups"><summary>Storage by reason · select a row to filter</summary><div></div></details>
<div id="summary"  aria-live="polite"></div>
<table><thead><tr><th style="width:40%">File</th><th style="width:14%">Size</th><th>Cleanup</th><th>Git / rule</th></tr></thead><tbody></tbody></table>
<footer><button id="prev">Previous</button><span id="page"></span><button id="next">Next</button></footer>
<details id="skipped"><summary></summary><pre style="white-space:pre-wrap"></pre></details>
<script>
async function start(){
const stream=new Blob([Uint8Array.from(atob('${data}'),c=>c.charCodeAt(0))]).stream();
const r=await new Response(stream.pipeThrough(new DecompressionStream('gzip'))).json();
const $=s=>document.querySelector(s), git=$('#git'), action=$('#action'), search=$('nav input');
const size=n=>{let i=0;while(n>=1024&&i<4){n/=1024;i++}return n.toFixed(i?2:0)+' '+['B','KiB','MiB','GiB','TiB'][i]};
const labels={all:'All files',cache:'Cache candidates',review:'Review first',keep:'Keep',ignored:r.preview?'Would ignore':'Ignored',eligible:'Eligible',tracked:'Tracked','tracked-match':'Tracked despite rule',untracked:'Untracked'};
function add(el,tag,text){const child=document.createElement(tag);child.textContent=text;el.append(child);return child}
$('h1').textContent=r.project;
$('#date').textContent='Snapshot · '+new Date(r.generated).toLocaleString()+' · '+r.scanId;
$('#mode').textContent=r.preview?'Preview · No Git working tree. Only project ignore files were evaluated. Eligible paths could be added.':'Git working tree · Tracked files can be committed even if a rule matches. Untracked paths can be added. A push transfers commits.';
$('#skipped summary').textContent=r.skipped.length+' skipped paths · Git metadata and the report directory are excluded';
$('#skipped pre').textContent=r.skipped.map(x=>x.join(' — ')).join('\\n');
const panel=title=>{const a=add($('aside'),'article','');add(a,'h2',title);return a};
const delta=n=>(n>0?'+':n<0?'−':'')+size(Math.abs(n));
function lines(a,title,items){
 if(!items.length)return;
 const d=add(a,'details','');add(d,'summary',title+' · '+items.length);
 const input=add(d,'input','');input.type='search';input.placeholder='Filter '+title.toLowerCase();input.setAttribute('aria-label',input.placeholder);
 const out=add(d,'pre','');
 function update(){
  const result=items.filter(s=>s.toLowerCase().includes(input.value.toLowerCase()));
  out.textContent=result.slice(0,200).join('\\n')+(result.length>200?'\\nShowing 200 of '+result.length+' matches. Narrow the filter or open inventory.json.':'');
 }
 input.oninput=update;update();
}
if(r.release){
 const x=r.release,a=panel(x.passed?'Release file list matched':'Release needs review');
 add(a,'p',x.kind+' · '+x.actual+' compared with '+x.expected);
 add(a,'p',x.required+' expected · '+x.observed+' observed · '+x.verified+' SHA-256 matches');
 if(x.archiveSha256)add(a,'p',x.archiveBytes+' archive bytes · SHA-256 '+x.archiveSha256);
 if(x.verified<x.required)add(a,'strong','Some expected files lack a verified digest.');
 for(const [key,title] of Object.entries({missing:'Missing',unexpected:'Unexpected',privatePaths:'Private paths',mismatched:'Missing or different digest'}))lines(a,title,x[key]);
 add(a,'p','Check sharing permissions and contents separately. The private path check uses names only.');
}
if(r.history.length||r.changes||r.hashing){
 const a=panel('Storage history'),c=r.changes,h=r.hashing;
 if(c){
  add(a,'b',delta(c.netBytes)+' · '+c.rows.length+' changed paths');
  add(a,'p','Since '+c.baseline+' · '+new Date(c.generated).toLocaleString()+' · '+c.comparable+' paths compared by digest');
  if(c.partial)add(a,'strong','Partial coverage · '+c.previousSkipped+' skipped before and '+c.currentSkipped+' now. A missing path may be inaccessible.');
  if(c.modeChanged)add(a,'strong','Git mode changed between scans.');
  lines(a,'Changes',c.rows.map(f=>delta(f.delta)+'  '+f.kind+'  '+f.file));
 }
 if(h)add(a,'p',h.directory+' · '+h.read+' files hashed · '+h.reused+' reused ('+size(h.reusedBytes)+')');
 lines(a,'Snapshots',r.history.map(s=>s.key+'  '+s.saved+'  '+size(s.bytes)));
}
const groups=new Map();
for(const f of r.files){
 const group=groups.get(f.reason)||{count:0,bytes:0};
 group.bytes+=f.bytes;group.count++;groups.set(f.reason,group);
}
for(const [reason,g] of [...groups].sort((a,b)=>b[1].bytes-a[1].bytes)){
 const b=add($('#groups div'),'button',reason+' · '+g.count.toLocaleString()+' · '+size(g.bytes));
 b.onclick=()=>{action.value=git.value='';search.value=reason;reset()};
}
const buttons={};
for(const key of ['ignored','eligible','tracked','tracked-match','untracked'])if(r.totals[key]||key==='ignored')git.add(new Option(labels[key],key));
for(const key of ['all','cache','review','ignored',r.preview?'eligible':'untracked','tracked-match']){
 if(!r.totals[key]&&['tracked-match','untracked','eligible'].includes(key))continue;
 const item=r.totals[key]||{count:0,bytes:0};
 const btn=buttons[key]=add($('section'),'button',labels[key]);
 add(btn,'b',size(item.bytes));add(btn,'span',item.count.toLocaleString()+' files');
 btn.onclick=()=>{action.value=['cache','review'].includes(key)?key:'';git.value=['ignored','tracked-match','eligible','untracked'].includes(key)?key:'';search.value='';reset()};
}
let page=0;
function reset(){page=0;draw()}
function draw(){
 const term=search.value.trim().toLowerCase();
 const rows=r.files.filter(f=>(!git.value||f.git===git.value)&&(!action.value||f.action===action.value)&&(!term||[f.file,f.reason,f.rule].some(v=>v.toLowerCase().includes(term))));
 for(const [key,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(key===(action.value||git.value||'all')));
 $('#summary').textContent=rows.length.toLocaleString()+' files · '+size(rows.reduce((s,f)=>s+f.bytes,0))+' · largest first';
 const body=$('tbody');body.replaceChildren();
 for(const f of rows.slice(page*75,page*75+75)){
  const tr=add(body,'tr','');add(tr,'td',f.file);add(tr,'td',size(f.bytes)).title=f.bytes+' bytes';
  add(add(tr,'td',labels[f.action]),'span',f.reason);
  add(add(tr,'td',labels[f.git]),f.git==='tracked-match'?'strong':'span',f.rule);
 }
 $('#prev').disabled=page===0;$('#next').disabled=(page+1)*75>=rows.length;
 $('#page').textContent='Page '+(page+1)+' / '+Math.max(1,Math.ceil(rows.length/75));
}
$('#prev').onclick=()=>{page--;draw()};$('#next').onclick=()=>{page++;draw()};
search.oninput=git.onchange=action.onchange=reset;draw();
}
start().catch(()=>document.querySelector('h1').textContent='Use a browser with gzip stream support or open inventory.json.');
</script></html>`;
}
