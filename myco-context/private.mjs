import {check} from '../myco-hub/core.mjs';

// No arbitrary text, file names, run metadata, identifiers or exception messages.
const states=new Set(['located','missing anchor','stale','ambiguous','recorded','review','measured',
  'inconclusive','invalid','detected','matched','changed','mapped','identical','different','ranked',
  'within tolerance','outside tolerance','prepared','reproduced','error']);
export function summary(hub,key){
  const record=hub.source(key);
  check(record.tool==='context','Select a context record');
  const result=hub.byId(key);
  const items=result.items.map(({id,state})=>({tool:hub.source(id).tool,state:states.has(state)?state:'unknown'}));
  return {schema:1,state:result.state==='prepared'?'prepared':'review',items,
    observations:result.observations.length,requiringReview:result.observations.filter(x=>x.review).length};
}
