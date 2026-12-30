// Compare an instrumented observation against its uninstrumented twin.
// The adapter supplies non-overlapping stages in chronological order.
function check(ok,message){if(!ok)throw new Error(message);}
function names(items){
  check(Array.isArray(items)&&items.every(k=>typeof k==='string'&&k.trim())&&
    new Set(items).size===items.length,'Expected distinct profile labels');
  return items;
}
export function stageProfile(plan,pairs){
  const {source,maxDisturbancePercent:limit}=plan;
  check(['a','b'].includes(source)&&Number.isFinite(limit)&&limit>=0,'Expected a source and a disturbance budget');
  const stages=names(plan.stages),events=names(plan.counters??[]);
  check(stages.length&&Array.isArray(pairs),'Expected stages and paired observations');
  const issues=[],observations=[];
  for(const p of pairs){
    const probe=p.probe,identity={case:p.case,order:p.order};
    const warn=reason=>issues.push({...identity,reason});
    check([p.a,p.b].every(x=>Number.isFinite(x)&&x>0),'Expected positive uninstrumented durations');
    if(!probe){warn('missing probe');continue;}
    if(source!==probe.source){warn('probe source differs');continue;}
    check(Number.isFinite(probe.total)&&probe.total>0&&Array.isArray(probe.stages),'Invalid probe');
    const actual=names(probe.stages.map(x=>x.name));
    if(actual.length!==stages.length||actual.some((k,i)=>k!==stages[i])){
      warn('stage boundaries differ');
      continue;
    }
    let total=0;
    for(const step of probe.stages){
      check(Number.isFinite(step.elapsed)&&step.elapsed>=0,'Expected a finite nonnegative stage duration');
      total+=step.elapsed;
    }
    check(Number.isFinite(total),'Stage sum overflow');
    if(total>probe.total){warn('stage sum exceeds total');continue;}
    const perturbation=100*((probe.total-p[source])/p[source]);
    check(Number.isFinite(perturbation),'Probe ratio overflow');
    if(Math.abs(perturbation)>limit)warn('probe exceeds budget');
    if(Math.abs(probe.total-p[source])>=Math.abs(p.a-p.b))warn('probe change equals or exceeds paired difference');
    const counters=Object.fromEntries(events.map(key=>{
      const n=Object.hasOwn(probe.counters??{},key)?probe.counters[key]:null;
      if(n==null)warn('unavailable event '+key);
      else check(Number.isFinite(n)&&n>=0,'Invalid counter value');
      return [key,n??null];
    }));
    observations.push({...identity,source,disturbancePercent:perturbation,unallocated:probe.total-total,
      stages:probe.stages.map(({name,elapsed})=>({name,elapsed})),counters});
  }
  return {state:issues.length||!pairs.length?'inconclusive':'measured',observations,issues};
}
