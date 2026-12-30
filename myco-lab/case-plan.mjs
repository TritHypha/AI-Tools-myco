import {check,list,label} from '../myco-hub/core.mjs';

// Group by the independently supplied plan, never by a field on a timing row.
export function analyzePlan(r,analyzePairs,median){
  const plan=new Map();
  for(const item of list(r.casePlan)){
    const key=label(item?.case);
    check(!plan.has(key),'Duplicate planned case');
    plan.set(key,label(item.family));
  }
  check(Array.isArray(r.pairs),'Expected paired observations');
  const result=r.pairs.length ? analyzePairs(r) : {
    state:'inconclusive',unit:label(r.unit),cases:0,medianSavingPercent:null,reversals:[]
  };
  if(result.state==='invalid') return result;

  const rows=new Map();
  for(const p of r.pairs){
    if(!rows.has(p.case)) rows.set(p.case,new Map());
    rows.get(p.case).set(p.order,p);
  }
  const missingCases=[], missingOrders=[];
  const unexpectedCases=[...rows.keys()].filter(key=>!plan.has(key)).sort();
  let completeCases=0;
  for(const key of plan.keys()){
    const orders=rows.get(key);
    if(!orders) missingCases.push(key);
    else if(orders.size===2) completeCases++;
    else missingOrders.push({case:key,order:orders.has('AB')?'BA':'AB'});
  }
  const coverage={expectedCases:plan.size,completeCases,missingCases,unexpectedCases,missingOrders};
  if(completeCases!==plan.size || unexpectedCases.length){
    return {...result,state:'inconclusive',medianSavingPercent:null,coverage,families:[],mixedDirections:null};
  }

  const groups=new Map();
  for(const [key,family] of plan){
    const orders=rows.get(key);
    const x=orders.get('AB'), y=orders.get('BA');
    // Scale before summation so two large finite durations do not overflow.
    const scale=Math.max(x.a,y.a);
    const saving=100*(1-(x.b/scale+y.b/scale)/(x.a/scale+y.a/scale));
    check(Number.isFinite(saving),'Paired ratio overflow');
    if(!groups.has(family)) groups.set(family,[]);
    groups.get(family).push({key,saving});
  }
  const families=[];
  for(const [family,group] of groups){
    const worst=group.reduce((a,b)=>b.saving<a.saving?b:a);
    const gains=group.map(c=>c.saving);
    const wins=gains.filter(g=>g>0).length, losses=gains.filter(g=>g<0).length;
    families.push({family,cases:gains.length,wins,losses,ties:gains.length-wins-losses,
      medianSavingPercent:median(gains),worstCase:worst.key,worstSavingPercent:worst.saving});
  }
  const mixedDirections=families.some(f=>f.medianSavingPercent>0) && families.some(f=>f.medianSavingPercent<0);
  return {...result,state:mixedDirections?'inconclusive':result.state,coverage,families,mixedDirections};
}
