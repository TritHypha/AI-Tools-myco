import {check,id} from '../myco-hub/core.mjs';

export function decision(hub,spec){
 const names=['validity','execution','quality','timing','memory','environment'];
 check(spec&&spec.axes&&typeof spec.axes==='object'&&!Array.isArray(spec.axes),'Expected decision axes');
 check(Object.keys(spec.axes).every(k=>names.includes(k)),'Unknown decision axis');
 const required=spec.required??['validity','execution'];
 check(Array.isArray(required)&&required.length&&new Set(required).size===required.length&&required.every(k=>names.includes(k)),'Expected required axes');
 const axes=names.map(axis=>{
  const refs=spec.axes[axis]??[];
  check(Array.isArray(refs)&&refs.every(x=>x&&typeof x==='object')&&new Set(refs.map(x=>x.record)).size===refs.length,'Duplicate or invalid axis references');
  const observations=refs.map(r=>{
   check(Array.isArray(r.expected)&&r.expected.length&&r.expected.every(x=>typeof x==='string'&&x.length),'Expected allowed record states');
   const record=id(r.record),result=hub.byId(record);
   return {record,expected:r.expected,actual:result.state,result,matched:r.expected.includes(result.state)};
  });
  return {axis,required:required.includes(axis),state:!observations.length?'unknown':observations.every(x=>x.matched)?'matched':'review',observations};
 });
 return {state:axes.some(x=>x.state==='review')?'review':axes.some(x=>x.required&&x.state==='unknown')?'incomplete':'ready for judgement',
  axes,scope:'Agreement with supplied expectations only. No promotion or causal performance claim.'};
}
