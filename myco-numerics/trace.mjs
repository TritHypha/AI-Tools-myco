// Exact threshold summaries for saved samples. The generating model owns all units and bounds.
import {check,id,hash} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';

function exact(s){
  check(typeof s==='string' && s.length<=128 && /^-?\d+(?:\.\d+)?$/.test(s),'Use plain decimal strings up to 128 characters');
  const f=s.split('.')[1]?.length??0;
  return BigInt(s.replace('.',''))*10n**BigInt(128-f);
}
function show(n){
  const u=n.toString().padStart(129,'0'),tail=u.slice(-128).replace(/0+$/,'');
  return u.slice(0,-128)+(tail?'.'+tail:'');
}
function keys(v,allowed){
  check(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>allowed.includes(k)),'Unknown trace field');
}
export function summarizeTrace(data,checks,near){
  keys(data,['schema','columns','rows']);
  const {columns,rows}=data;
  check(data.schema===1&&Array.isArray(columns)&&columns.length>0&&columns.length<=128&&new Set(columns).size===columns.length,'Invalid or duplicated columns');
  columns.forEach(id);
  check(Array.isArray(rows)&&rows.length>0&&rows.length<=250000&&rows.length*columns.length<=2000000,'Expected 1..250000 rows and up to 2000000 cells');
  check(Array.isArray(checks)&&checks.length>0&&checks.length<=64,'Expected 1..64 checks');
  const used=new Set();
  const tests=checks.map(c=>{
    keys(c,['column','target','tolerance']);
    const j=columns.indexOf(c.column),tol=exact(c.tolerance);
    check(j>=0&&!used.has(j)&&tol>=0n,'Missing or repeated column, or negative tolerance');
    used.add(j);
    return {j,tol,ref:exact(c.target),peak:-1n,bad:false,rec:{...c,outside:0,episodes:0,firstOutside:null,firstReturn:null,lastOutside:null,worstRow:0}};
  });
  rows.forEach((r,i)=>{
    check(Array.isArray(r)&&r.length===columns.length,'Malformed row '+(i+1));
    const vals=r.map(exact);
    for(const t of tests){
      const v=vals[t.j]-t.ref,e=v<0n?-v:v,x=t.rec,n=i+1;
      if(e>t.peak){t.peak=e;x.worstRow=n;x.worstValue=r[t.j];}
      if(e>t.tol){
        x.outside++;x.firstOutside??=n;x.lastOutside=n;
        if(!t.bad)x.episodes++;
        t.bad=true;
      }else if(t.bad){x.firstReturn??=n;t.bad=false;}
    }
  });
  const out={kind:'trace',state:tests.some(t=>t.rec.outside)?'review':'within',rows:rows.length,
    results:tests.map(t=>({...t.rec,maxAbsoluteError:show(t.peak),endsOutside:t.bad}))};
  if(near!==undefined){
    check(Number.isSafeInteger(near)&&near>=1&&near<=rows.length,'Row outside trace');
    const first=Math.max(1,near-2);
    out.window={columns,first,rows:rows.slice(first-1,near+2)};
  }
  return out;
}
export function traceReview(folder,near){
  return saveReview(folder,'trace',(cfg,read)=>{
    keys(cfg,['schema','file','sha256','checks']);
    const bytes=read(cfg.file);
    check(cfg.sha256===undefined||cfg.sha256===hash(bytes),'Trace digest changed. Check the source before accepting new data.');
    return summarizeTrace(JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')),cfg.checks,near);
  });
}
