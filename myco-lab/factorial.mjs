/** Descriptive, matched two-factor experiment with a same-code control.
 * Supply one verified observation per case and cell, in a single clock and unit.
 * This module reports evidence only. The caller owns validity and release rules.
 */
import {check,label,list} from '../myco-hub/core.mjs';
const cells=['00','10','01','11'];
function finite(value){
  check(Number.isFinite(value),'Nonfinite effect');
  return value;
}
function median(xs){
  const a=xs.slice().sort((x,y)=>x-y);
  return finite(a[(a.length-1)>>1]/2+a[a.length>>1]/2);
}
function p95(xs){
  return xs.slice().sort((x,y)=>x-y)[Math.ceil(xs.length*.95)-1];
}
const delta=(a,b)=>finite(100*(a/b-1));
const gain=(r,key='reference')=>delta(r[key],r.candidate);
const middle=(group,key)=>median(group.map(r=>gain(r,key)));
function describe(entries){
  const layouts=new Map();
  for(const entry of entries){
    if(!layouts.has(entry.layout))layouts.set(entry.layout,[]);
    layouts.get(entry.layout).push(entry);
  }
  const byLayout=[...layouts].map(([layout,a])=>({layout,referenceGain:middle(a),copyGain:middle(a,'copy')}));
  const referenceGain=middle(entries),copyGain=middle(entries,'copy');
  const tail=key=>p95(entries.map(r=>r[key]));
  const time=key=>median(entries.map(r=>r[key]));
  return {referenceGain,copyGain,copyDrift:median(entries.map(r=>delta(r.reference,r.copy))),
    controlDisagreement:Math.sign(referenceGain)!==Math.sign(copyGain),
    referenceTime:time('reference'),copyTime:time('copy'),candidateTime:time('candidate'),
    p95Change:delta(tail('candidate'),tail('reference')),copyP95Change:delta(tail('candidate'),tail('copy')),
    winningLayouts:byLayout.filter(r=>Math.min(r.referenceGain,r.copyGain)>0).length,byLayout};
}

export function pairedFactors({plan,rows,factors,clock,unit}){
  check(list(factors).length===2&&new Set(factors.map(label)).size===2,'Expected two distinct factor names');
  label(clock);label(unit);
  const cases=new Map();
  for(const item of list(plan)){
    const key=label(item.case);
    check(!cases.has(key),'Duplicate case in plan');
    cases.set(key,{layout:label(item.layout),observations:new Map()});
  }
  for(const r of list(rows)){
    const item=cases.get(label(r.case));
    check(item&&cells.includes(r.cell),'Unexpected case or cell');
    check(!item.observations.has(r.cell),'Duplicate case and cell');
    check(r.valid===true&&[r.reference,r.copy,r.candidate].every(x=>Number.isFinite(x)&&x>0),
      'Invalid observation');
    check(!Object.hasOwn(r,'clock')||r.clock===clock,'Inconsistent clock');
    check(!Object.hasOwn(r,'unit')||r.unit===unit,'Inconsistent unit');
    item.observations.set(r.cell,{...r,layout:item.layout});
  }
  const matched=[...cases.values()].map(({observations})=>{
    check(observations.size===4,'Incomplete matched block');
    return cells.map(c=>observations.get(c));
  });
  const table=Object.fromEntries(cells.map((c,i)=>[c,describe(matched.map(b=>b[i]))]));
  function effects(key){
    const all=matched.map(block=>{
      const [a,b,c,d]=block.map(r=>gain(r,key));
      return {firstOff:b-a,firstOn:d-c,secondOff:c-a,secondOn:d-b,interaction:(d-c)-(b-a)};
    });
    return Object.fromEntries(Object.keys(all[0]).map(k=>[k,median(all.map(r=>finite(r[k])))]));
  }
  const low=c=>Math.min(table[c].referenceGain,table[c].copyGain);
  const high=c=>Math.max(table[c].referenceGain,table[c].copyGain);
  return {cases:cases.size,factors:[...factors],clock,unit,cells:table,effects:effects('reference'),copyEffects:effects('copy'),
    worstCell:cells.reduce((a,b)=>low(a)<=low(b)?a:b),
    reversal:cells.some(c=>low(c)>0)&&cells.some(c=>high(c)<0)};
}
