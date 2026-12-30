import {list,id,check} from './core.mjs';
const healthy=new Set(['matched','reproduced','recorded','ranked','located','detected','within tolerance','identical','measured']);
export function watch(r,byId){
  if(r.watch===undefined)return [];
  const ids=list(r.watch).map(id);
  check(new Set(ids).size===ids.length,'Duplicate watch');
  return ids.filter(key=>!healthy.has(byId(key).state));
}
