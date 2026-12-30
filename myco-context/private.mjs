import {check} from '../myco-hub/core.mjs';

// Public exports contain fixed states and explicitly selected HTTPS source links.
const states=new Set(['located','missing anchor','stale','ambiguous','recorded','review','measured',
  'inconclusive','invalid','detected','matched','changed','mapped','identical','different','ranked',
  'within tolerance','outside tolerance','prepared','reproduced','error','incomplete','unlabelled','abstained','control failed']);
const kinds=new Set(['paper','documentation','repository','dataset']);
export function publicSources(entries){
  check(Array.isArray(entries)&&entries.length<=32,'Expected up to 32 public sources');
  return entries.map(entry=>{
    check(entry && kinds.has(entry.kind)&&typeof entry.url==='string'&&entry.url.length<=2048,'Invalid public source');
    const url=new URL(entry.url);
    check(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'Expected a public HTTPS URL without credentials, query or fragment');
    return {kind:entry.kind,url:url.href};
  });
}
export function summary(hub,key){
  const record=hub.source(key);
  check(record.tool==='context','Select a context record');
  const result=hub.byId(key);
  const items=result.items.map(({id,state})=>({tool:hub.source(id).tool,state:states.has(state)?state:'unknown'}));
  return {schema:1,state:result.state==='prepared'?'prepared':'review',items,
    observations:result.observations.length,requiringReview:result.observations.filter(x=>x.review).length,
    ...(result.publicSources===undefined?{}:{publicSources:result.publicSources})};
}
