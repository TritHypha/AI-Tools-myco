import {watch} from '../myco-hub/watch.mjs';
import {label,list,id,check} from '../myco-hub/core.mjs';
export const title='Decision history';
export function analyze(r,{byId}){
  const review=list(r.evidence).filter(k=>byId(k,'evidence').state!=='located');
  for(const k of watch(r,byId)) if(!review.includes(k))review.push(k);
  const extra={};
  if(r.trials!==undefined){
    const seen=new Set();
    extra.trials=list(r.trials).map(t=>{
      const workload=label(t.workload),candidate=label(t.candidate),parent=label(t.parent);
      const key=JSON.stringify([workload,parent,candidate]);
      check(!seen.has(key)&&parent!==candidate,'Duplicate trial or identical candidate');
      seen.add(key);
      const gates=list(t.gates).map(label),outcome=t.outcome;
      check(Array.isArray(t.failures)&&new Set(gates).size===gates.length,'Expected gates and failures');
      const failures=t.failures.map(label);
      check(new Set(failures).size===failures.length&&failures.every(x=>gates.includes(x)),'Unknown or repeated gate');
      check(outcome==='inconclusive'||(outcome==='accepted'&&!failures.length)||(outcome==='rejected'&&failures.length),
        'Outcome inconsistent with gate failures');
      const evidence=list(t.evidence).map(id);
      check(new Set(evidence).size===evidence.length,'Duplicate evidence');
      const stale=evidence.filter(k=>byId(k,'evidence').state!=='located');
      for(const k of stale)if(!review.includes(k))review.push(k);
      return {workload,parent,candidate,outcome,gates,failures,reason:label(t.reason),retest:label(t.retest),evidence,review:stale};
    });
  }
  return {state:review.length?'review':'recorded',decision:label(r.decision),why:label(r.why),reopen:label(r.reopen),review,...extra};
}
