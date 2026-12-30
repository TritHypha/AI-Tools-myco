import {watch} from '../myco-hub/watch.mjs';
import {label,list} from '../myco-hub/core.mjs';
export const title='Decision history';
export function analyze(r,{byId}){
  const review=list(r.evidence).filter(k=>byId(k,'evidence').state!=='located');
  for(const k of watch(r,byId)) if(!review.includes(k))review.push(k);
  return {state:review.length?'review':'recorded',decision:label(r.decision),why:label(r.why),reopen:label(r.reopen),review};
}
