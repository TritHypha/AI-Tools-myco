import fs from 'node:fs';
import {check,hash,workspace} from './core.mjs';

const kinds=['math-drift','inverse','identifiability','mutation-stages'];
function total(rows,fn){
  return rows.reduce((s,r)=>{
    const n=fn(r);
    check(Number.isSafeInteger(n)&&n>=0,'Invalid count');
    return s+n;
  },0);
}
function summary(kind,r){
  if(kind==='math-drift'){
    const s=r.summary;
    check(s.records===r.records.length&&['matched','drift','invalid'].includes(r.state),'Invalid comparison');
    const failed=r.records.filter(x=>x.failed?.length).length;
    const items=r.records.filter(x=>x.state!=='matched'||x.failed?.length).slice(0,4).map(x=>
      x.id+' · '+x.outcome+(x.failed?.length?' · unmet expectations: '+x.failed.length:''));
    return {state:failed&&r.state==='matched'?'review':r.state,
      text:'Worksheets: '+s.records+' · Changes with unchanged final value: '+s.hidden+' · Changed final values: '+s.changed+
      (s.added||s.missing?' · '+s.added+' added, '+s.missing+' missing':'')+(s.invalid?' · '+s.invalid+' invalid':'')+
      (failed?' · '+failed+' with unmet expectations':''),items};
  }
  const rows=r.results;
  check(r.kind===kind&&Array.isArray(rows)&&rows.length,'Invalid report');
  if(kind==='inverse'){
    const exact=rows.filter(x=>x.exact!==null).length;
    return {state:'complete',text:'Solutions: '+rows.length+' · Exact rational: '+exact+' · With bounds: '+(rows.length-exact)};
  }
  if(kind==='identifiability'){
    const open=rows.filter(x=>x.free>0).length;
    return {state:open?'review':'complete',text:'Models: '+rows.length+' · With ambiguous factors: '+open};
  }
  const hidden=total(rows,x=>x.summary['hidden at final']);
  return {state:hidden?'review':'complete',text:'Trials: '+total(rows,x=>x.tests)+' · Hidden intermediate changes: '+hidden+' · '+
    total(rows,x=>x.summary['same arithmetic'])+' unchanged · '+total(rows,x=>x.summary.rejected)+' rejected'};
}

// Serve a bounded summary only. Discard previous numbers if any input changed.
export function equations(folder){
  const w=workspace(folder);
  return kinds.map(kind=>{
    try{
      const file='.myco-hub/'+kind+'/latest.json';
      if(!fs.existsSync(w.local(file)))return {kind,state:'missing'};
      const r=w.json(file);
      const files=['.myco-records/'+kind+'.json'];
      if(kind==='math-drift')files.push(r.baseline,r.current);
      check(r.schema===1 && r.inputs.length===files.length,'Invalid report inputs');
      for(const file of files){
        const pin=r.inputs.find(x=>x.file===file);
        check(pin && /^[0-9a-f]{64}$/.test(pin.sha256),'Missing input hash');
        if(hash(w.read(file))!==pin.sha256)return {kind,state:'outdated'};
      }
      return {kind,generated:r.generated,...summary(kind,r)};
    }catch{return {kind,state:'unavailable'};}
  });
}
