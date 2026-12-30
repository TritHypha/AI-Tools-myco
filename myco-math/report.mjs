function readable(value){
  if(!value.includes('/'))return value;
  const [n,d]=value.split('/').map(BigInt);
  const abs=n<0n?-n:n;
  let rem=abs%d,decimal=(n<0n?'-':'')+String(abs/d)+'.';
  for(let k=0;k<18&&rem;k++){
    rem*=10n;decimal+=String(rem/d);rem%=d;
  }
  return rem?value:decimal;
}
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function html(project,rows){
 const failures=rows.filter(r=>r.failures.length);
 const count=rows.reduce((n,r)=>n+r.steps.length,0);
 return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Myco Math · ${escape(project)}</title><style>
*{box-sizing:border-box}body{background:#f4f4ee;color:#153c36;font:16px/1.55 system-ui;margin:0}
main{max-width:980px;margin:auto;padding:4vw}header{border-top:5px solid #166356;padding:20px 0}
small{font-weight:bold;letter-spacing:.12em}h1{font:normal clamp(32px,5vw,52px) Georgia;margin:12px 0}
details{padding:18px;background:white;border-radius:12px;border:1px solid #d5dfd8;margin:14px 0}
summary{font-weight:650;cursor:pointer}summary span{display:block;font-size:14px;margin:5px 0 0 18px}
strong{color:#a43c12}th,td{padding:10px 6px;text-align:left;vertical-align:top;border-bottom:1px solid #dde4de}
table{width:100%;table-layout:fixed;border-collapse:collapse;margin:15px 0;font-variant-numeric:tabular-nums}
main{overflow-wrap:anywhere}.wrong{background:#fff0de;color:#89340e}td span{display:block;font-size:13px}
#filter:checked~details tr.ok{display:none}input{accent-color:#156458}footer{font-size:14px}
@media(max-width:520px){details{padding:10px}th,td{font-size:13px;padding:7px 3px}}
</style><main><header><small>MYCO / MATHEMATICS</small><h1>${escape(project)}</h1>
${rows.length} calculations · ${count} exact checks · ${failures.length} calculations with discrepancies</header>
<input type="checkbox" id="filter"> <label for="filter">Hide passing steps</label>
${rows.map(r=>`<details open><summary>${escape(r.title)}<span>${escape(r.id)} · ${r.failures.length?
 '<strong>'+r.failures.length+' failed · '+(r.finalMatched?'Final value still matches':'Final value differs')+'</strong>':'All steps match'}</span></summary>
<table><thead><tr><th>Step</th><th>Actual</th><th>Expected</th><th>Result</th></tr></thead><tbody>
${r.steps.map(s=>`<tr class="${s.matched?'ok':'wrong'}"><td>${escape(s.name)}<span>${escape(s.op)} ${escape(s.refs.join(', '))}</span></td><td>${escape(readable(s.actual))}</td><td>${escape(readable(s.expected))}</td><td>${s.matched?'Pass':'Fail'}</td></tr>`).join('')}
</tbody></table></details>`).join('')}
<footer>Local snapshot · Values are exact for the supplied inputs. A match checks arithmetic against declared expectations. It does not establish the assumptions or prove a theorem.</footer></main></html>`;
}
