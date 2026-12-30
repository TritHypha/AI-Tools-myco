import fs from 'node:fs';
import {workspace,check} from '../myco-hub/core.mjs';
import {load} from '../myco-hub/hub.mjs';
import {inspectReviews} from './journal.mjs';
import {mapImpact,compareRuns,compareCopies,retrieval} from './analysis.mjs';
import {decision} from './decision.mjs';

export {inspectReviews,appendReview} from './journal.mjs';
export {mapImpact,compareRuns,compareCopies,retrieval} from './analysis.mjs';
export {mutationTrial} from './trial.mjs';
export {minimize} from '../myco-mutation/reduce.mjs';
export {boundaryCases} from '../myco-lab/boundaries.mjs';
export {reduceTrial} from './reduce-trial.mjs';
export {environmentSnapshot} from './environment.mjs';
export {decision} from './decision.mjs';

export function audit(folder){
  const w=workspace(folder),hub=load(folder),file='.myco-records/checks.json';
  const spec=fs.existsSync(w.local(file))?w.json(file):{schema:1};
  const handlers={impact:x=>mapImpact(w,x),copies:x=>compareCopies(w,x),
    timings:x=>compareRuns(w,hub,x),briefings:x=>retrieval(hub,x),decisions:x=>decision(hub,x)};
  check(spec.schema===1&&Object.keys(spec).every(k=>k==='schema'||Object.hasOwn(handlers,k)),'Unknown checks schema or key');
  const result={schema:1,reviews:inspectReviews(folder)};
  for(const [key,fn] of Object.entries(handlers)){
    const inputs=spec[key]??[];
    check(Array.isArray(inputs),'Expected '+key+' array');
    result[key]=inputs.map((item,i)=>{
      try{return fn(item);}
      catch(err){return {state:'error',index:i,message:err.code??err.message};}
    });
  }
  return result;
}
