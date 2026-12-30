import {diagnostics} from '../myco-hub/diagnostics.mjs';
import {list,label,check,id as recordId} from '../myco-hub/core.mjs';
import {publicSources} from './private.mjs';
export const title='Session briefing';
export function analyze(r,{byId,source,json,read}){
  const items=list(r.include).map(id=>({id,title:source(id).title,state:byId(id).state}));
  check(r.runs===undefined||Array.isArray(r.runs),'Expected diagnostic references array');
  const references=r.runs??[];
  check(new Set(references.map(x=>typeof x==='string'?x:x?.id)).size===references.length,'Duplicate diagnostic reference');
  const observations=references.map(run=>diagnostics(json,run,read));
  const scope={};
  if(r.scopeFile!==undefined){
    const manifest=json(label(r.scopeFile));
    check(manifest?.schema===1,'Expected scope schema 1');
    const required=list(manifest.required).map(recordId);
    check(new Set(required).size===required.length,'Duplicate required record');
    const present=new Set(items.map(x=>x.id));
    scope.missingRequired=required.filter(key=>!present.has(key));
  }
  return {...scope,state:scope.missingRequired?.length||observations.some(x=>x.review)||items.some(x=>['review','stale','changed','error','invalid','ambiguous','missing anchor','outside tolerance','incomplete','unlabelled','abstained','control failed','inconclusive'].includes(x.state))?'review':'prepared',
    objective:label(r.objective),items,observations,next:label(r.next),
    ...(r.publicSources===undefined?{}:{publicSources:publicSources(r.publicSources)})};
}
