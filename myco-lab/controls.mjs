import {check,label} from '../myco-hub/core.mjs';

function ratios(base,b){
  const throughputPercent=100*(base/b-1),savingPercent=100*(1-b/base);
  check([throughputPercent,savingPercent].every(Number.isFinite),'Controlled ratio overflow');
  return {throughputPercent,savingPercent};
}

// A case remains a single sample even when observed on several clocks.
export function controls(r,result){
  check(Array.isArray(r.casePlan),'Controls need a case plan');
  if(result.state==='invalid')return result;
  const primary=label(r.clock),issues=[],results=[],pairs=new Map();
  let clocks;
  for(const p of r.pairs){
    check(Array.isArray(p.extraClocks??[]),'Expected clock readings');
    const readings=new Map();
    for(const m of [{clock:primary,a:p.a,b:p.b,copy:p.copy},...(p.extraClocks??[])]){
      const clock=label(m.clock);
      check(!readings.has(clock),'Duplicate clock');
      check([m.a,m.b,m.copy].every(x=>Number.isFinite(x)&&x>0),'Invalid control durations');
      readings.set(clock,{order:p.order,a:m.a,b:m.b,copy:m.copy});
    }
    clocks??=[...readings.keys()];
    check(clocks.length===readings.size&&clocks.every(k=>readings.has(k)),'Unmatched clocks');
    if(p.copySameOutput!==true)return {state:'invalid',case:p.case,reason:'copy output unverified'};
    if(p.order==='BA'&&p.sameOutputAcrossOrders!==true)issues.push({case:p.case,reason:'cross-order check missing'});
    if(!pairs.has(p.case))pairs.set(p.case,new Map());
    pairs.get(p.case).set(p.order,readings);
  }
  if(result.coverage.completeCases!==r.casePlan.length||result.coverage.unexpectedCases.length)
    return {...result,controls:{cases:0,issues:[...issues,{reason:'incomplete plan'}],results}};
  for(const item of r.casePlan){
    const layout=label(item.layout),key=item.case;
    const signs=new Set();
    for(const clock of clocks){
      const orders=['AB','BA'].map(o=>pairs.get(key).get(o).get(clock));
      const scale=Math.max(...orders.flatMap(x=>[x.a,x.b,x.copy]));
      const total=k=>orders[0][k]/scale+orders[1][k]/scale;
      const a=total('a'),b=total('b'),copy=total('copy');
      const original=ratios(a,b),twin=ratios(copy,b);
      const detail={case:key,family:item.family,layout,clock,orders,original,twin};
      results.push(detail);
      for(const o of orders){
        signs.add(Math.sign(o.a-o.b));
        signs.add(Math.sign(o.copy-o.b));
      }
      if(Math.abs(a-b)<=Math.abs(a-copy))issues.push({case:key,clock,reason:'within original and copy spread'});
    }
    if(signs.size!==1||signs.has(0))issues.push({case:key,reason:'directions disagree or tie'});
  }
  return {...result,state:issues.length?'inconclusive':result.state,controls:{cases:pairs.size,results,issues}};
}
