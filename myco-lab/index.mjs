import {check,list,label} from '../myco-hub/core.mjs';
import {analyzePlan} from './case-plan.mjs';
import {controls} from './controls.mjs';
import {stageProfile} from '../myco-diagnostics/src/stage-profile.mjs';
export const title='Paired experiments';
function median(xs){
  const a=xs.slice().sort((x,y)=>x-y);
  return a[Math.floor(a.length/2)]/2+a[Math.floor((a.length-1)/2)]/2;
}
export function analyze(r){
  const result=Object.hasOwn(r,'casePlan') ? analyzePlan(r,analyzePairs,median) : analyzePairs(r);
  const evaluated=r.control===true?controls(r,result):result;
  check(r.control===true||(r.control===undefined&&!r.pairs.some(p=>['copy','copySameOutput','extraClocks'].some(k=>Object.hasOwn(p,k)))),
    'Set control to true when using copy measurements');
  if(evaluated.state==='invalid')return evaluated;
  if(r.profile!==undefined){
    check(Array.isArray(r.casePlan),'Profiles require a case plan');
    const profile=stageProfile(r.profile,r.pairs);
    return {...evaluated,state:profile.state==='measured'?evaluated.state:'inconclusive',profile};
  }
  check(!r.pairs.some(p=>Object.hasOwn(p,'probe')),'Unexpected profile data');
  return evaluated;
}
function analyzePairs(r){
  const seen=new Map(), stable=new Set(), gains=[], reversals=[];
  for(const p of list(r.pairs)){
    check(['AB','BA'].includes(p.order) && [p.a,p.b].every(v=>Number.isFinite(v)&&v>0),'Invalid paired measurement');
    if(p.valid!==true || p.sameOutput!==true) return {state:'invalid',case:p.case};
    const key=label(p.case);
    if(Object.hasOwn(p,'sameOutputAcrossOrders')){
      check(p.order==='BA' && typeof p.sameOutputAcrossOrders==='boolean','Cross-order output check must be boolean on BA');
      if(!p.sameOutputAcrossOrders) return {state:'invalid',case:key,reason:'output changed between execution orders'};
      stable.add(key);
    }
    if(!seen.has(key)) seen.set(key,new Map());
    const orders=seen.get(key);
    check(!orders.has(p.order),'Duplicate order for case');
    orders.set(p.order,Math.sign(p.a-p.b));
    if(orders.size===2 && orders.get('AB')!==orders.get('BA')) reversals.push(key);
    const gain=100*(1-p.b/p.a);
    check(Number.isFinite(gain),'Measurement ratio overflow');
    gains.push(gain);
  }
  const complete=[...seen.values()].every(x=>x.size===2);

  const checkedAcrossOrders=[...stable].filter(key=>seen.get(key).size===2).length;
  return {state:complete&&!reversals.length?'measured':'inconclusive',unit:label(r.unit),cases:seen.size,
    medianSavingPercent:median(gains),reversals,...(checkedAcrossOrders?{checkedAcrossOrders}:{})};
}
