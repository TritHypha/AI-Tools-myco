import {diagnostics} from '../myco-hub/diagnostics.mjs';
import {list,label,check} from '../myco-hub/core.mjs';
export const title='Session briefing';
export function analyze(r,{byId,source,json,read}){
  const items=list(r.include).map(id=>({id,title:source(id).title,state:byId(id).state}));
  check(r.runs===undefined||Array.isArray(r.runs),'Expected diagnostic references array');
  const references=r.runs??[];
  check(new Set(references.map(x=>typeof x==='string'?x:x?.id)).size===references.length,'Duplicate diagnostic reference');
  const observations=references.map(run=>diagnostics(json,run,read));
  return {state:observations.some(x=>x.review)||items.some(x=>['review','stale','changed','error','invalid','ambiguous','missing anchor','outside tolerance'].includes(x.state))?'review':'prepared',objective:label(r.objective),items,observations,next:label(r.next)};
}
