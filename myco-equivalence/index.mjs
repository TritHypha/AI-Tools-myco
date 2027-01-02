// Exact finite records. All numerical data use canonical integer text.
import {check} from '../myco-hub/core.mjs';
const array=(v,n)=>Array.isArray(v)&&v.length>0&&v.length<=n;
const integer=x=>typeof x==='string'&&x.length<=1024&&/^(?:0|-?[1-9]\d*)$/.test(x);
const key=x=>typeof x==='string'&&/^[a-zA-Z0-9_+.-]{1,96}$/.test(x);
function fields(o,names){
  check(o && typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>names.includes(k)),'Unknown input field');
}
function vector(v,n){
  check(array(v,128)&&v.length===n&&Array.from(v).every(integer),'Use aligned canonical integer strings');
}
function bucket(x,h){
  const a=BigInt(x);
  return a>=0n?a/h:-((-a+h-1n)/h);
}
const delta=(x,y)=>x.findIndex((v,i)=>v!==y[i]);
const witness=(x,y)=>{
  const i=delta(x,y);
  return i<0?null:{index:i,left:x[i],right:y[i]};
};

// Test the supplied signed permutations, not an inferred group closure.
export function compareEquivalence(row){
  fields(row,['id','left','right','actions','keep','step']);
  const {id,left,right,actions=[],step='1'}=row;
  check(key(id),'Invalid record ID');
  const n=left?.length;
  vector(left,n);vector(right,n);
  const keep=row.keep===undefined?left.map((_,i)=>i):row.keep;
  check(array(keep,n)&&new Set(keep).size===keep.length&&Array.from(keep).every(i=>Number.isInteger(i)&&i>=0&&i<n),'Invalid projection');
  check(integer(step)&&BigInt(step)>0n,'Invalid positive step');
  const h=BigInt(step);
  check(Array.isArray(actions)&&actions.length<=128,'Invalid actions');
  const seen=new Set(),matches=[];
  for(const action of actions){
    fields(action,['id','map']);
    const {id:name,map}=action;
    check(key(name)&&!seen.has(name),'Invalid or repeated action');
    seen.add(name);
    check(array(map,n)&&map.length===n&&Array.from(map).every(i=>Number.isSafeInteger(i)&&i!==0&&Math.abs(i)<=n)
      &&new Set(map.map(Math.abs)).size===n,'Expected a signed permutation');
    const changed=map.map(i=>String((i<0?-1n:1n)*BigInt(left[Math.abs(i)-1])));
    if(delta(changed,right)<0)matches.push(name);
  }
  const a=keep.map(i=>left[i]),b=keep.map(i=>right[i]);
  const difference=witness(left,right),projected=witness(a,b);
  const binsEqual=a.every((v,i)=>bucket(v,h)===bucket(b[i],h));
  return {id,exact:difference===null,difference,matchingActions:matches,
    projectionEqual:projected===null,projectedDifference:projected,step,binsEqual,
    projectionHides:difference!==null&&projected===null,
    quantizationHides:projected!==null&&binsEqual,scope:'supplied vectors only'};
}

// Keep every compatible input after each observed coordinate. Never rank ties.
export function preimage(row){
  fields(row,['id','observed','candidates','expectedIds']);
  const {id,observed,candidates,expectedIds}=row;
  check(key(id)&&array(observed,128)&&Array.from(observed).every(x=>x===null||integer(x)),'Invalid observation');
  check(array(expectedIds,20000)&&Array.from(expectedIds).every(key)&&new Set(expectedIds).size===expectedIds.length,'Invalid planned IDs');
  check(array(candidates,20000)&&candidates.length===expectedIds.length,'Incomplete coverage');
  const remaining=new Set(expectedIds);
  for(const item of candidates){
    fields(item,['id','values']);
    check(remaining.delete(item.id),'Unexpected or repeated candidate ID');
    vector(item.values,observed.length);
  }
  let rows=candidates;
  const stages=[];
  for(const [i,value] of observed.entries()){
    if(value===null)continue;
    rows=rows.filter(r=>r.values[i]===value);
    stages.push({index:i,remaining:rows.length});
  }
  const compatible=rows.map(c=>c.id).sort();
  return {id,compatible,stages,state:!stages.length?'unmeasured':
    !rows.length?'inconsistent':rows.length===1?'unique':'ambiguous',scope:'declared candidates only'};
}
