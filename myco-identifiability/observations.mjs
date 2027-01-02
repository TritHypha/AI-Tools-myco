// Exact comparisons of finite lists of closed boxes. Each dimension has one unit.
// Each hypothesis can belong to a group. Only cross-group distinctions are requested.
import {check} from '../myco-hub/core.mjs';

const plain=x=>x!==null && typeof x==='object' && !Array.isArray(x) &&
  [Object.prototype,null].includes(Object.getPrototypeOf(x));
const valid=x=>typeof x==='string' && x.length<=128 && x.trim() &&
  !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(x);
function fields(x,names){
  check(plain(x) && Object.keys(x).every(k=>names.includes(k)),'Unexpected observation fields');
}
function decimal(s){
  check(typeof s==='string' && s.length<=192 && /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(s),
    'Use exact ordinary decimal strings up to 192 characters');
  const [a,b='']=s.split('.');
  return BigInt(a+b.padEnd(192,'0'));
}
function range(x){
  const endpoints=Array.isArray(x)?x:[x,x];
  check(endpoints.length===2,'Expected [low, high]');
  const low=decimal(endpoints[0]), high=decimal(endpoints[1]);
  check(low<=high,'Reversed interval');
  return {low,high,lower:endpoints[0]};
}
// Shared exact closed-interval semantics for prospective and observed designs.
export {range as readingRange, fields as observationFields, valid as validObservationLabel};
function describe(mask,names){
  return names.filter((_,i)=>mask&(1<<i));
}
const bitCount=x=>{
  let k=0;
  for(;x;x&=x-1)k++;
  return k;
};

function orderedReadings(counts,channels,compared){
  let separatedSoFar=0;
  return channels.map((channel,i)=>{
    const bit=1<<i, prior=i===0?0:bit>>1;
    let separatedHere=0,newlySeparated=0,gainedSeparation=0,lostSeparation=0;
    for(let mask=1;mask<counts.length;mask++){
      if(!counts[mask])continue;
      const here=Boolean(mask&bit), previous=Boolean(mask&prior);
      if(here){
        separatedHere+=counts[mask];
        if(!(mask&(bit-1)))newlySeparated+=counts[mask];
        if(!previous)gainedSeparation+=counts[mask];
      }else if(previous)lostSeparation+=counts[mask];
    }
    separatedSoFar+=newlySeparated;
    return {channel,separatedHere,newlySeparated,gainedSeparation,lostSeparation,separatedSoFar,
      unresolvedSoFar:compared-separatedSoFar};
  });
}

export function compareObservations(input){
  fields(input,['id','mode','channels','hypotheses','orderedChannels']);
  const {id,mode,channels,hypotheses,orderedChannels=false}=input;
  check(valid(id) && mode==='observations','Expected an observations record with ID');
  check(typeof orderedChannels==='boolean','orderedChannels must be Boolean');
  check(Array.isArray(channels) && channels.length>=1 && channels.length<=12 &&
    new Set(channels).size===channels.length && Array.from(channels).every(valid),
    'Use 1 to 12 unique channel labels');
  check(Array.isArray(hypotheses) && hypotheses.length>=2 && hypotheses.length<=256,
    'Use 2 to 256 hypotheses');
  const ids=new Set(),groups=new Set();
  const rows=Array.from(hypotheses,x=>{
    fields(x,['id','group','values']);
    const group=Object.hasOwn(x,'group')?x.group:x.id;
    check(valid(x.id) && valid(group) && !ids.has(x.id),'Invalid or repeated hypothesis ID or invalid group');
    ids.add(x.id);
    groups.add(group);
    check(Array.isArray(x.values) && x.values.length===channels.length,'Expected one reading per channel');
    return {id:x.id,group,values:Array.from(x.values,range)};
  });
  check(groups.size>=2,'Need at least two target groups');
  const full=(1<<channels.length)-1;
  const counts=new Uint32Array(full+1);
  const witnesses=[];
  let compared=0,exactMatches=0;
  for(let j=1;j<rows.length;j++)for(let i=0;i<j;i++){
    const a=rows[i], b=rows[j];
    if(a.group===b.group)continue;
    let mask=0,points=true;
    for(let d=0;d<channels.length;d++){
      const u=a.values[d],v=b.values[d];
      if(u.high<v.low || v.high<u.low)mask|=1<<d;
      if(u.low!==u.high || v.low!==v.high)points=false;
    }
    compared++;
    counts[mask]++;
    if(mask)continue;
    if(points)exactMatches++;
    if(witnesses.length<8)witnesses.push({
      pair:[a.id,b.id],kind:points?'same-point':'overlapping-ranges',
      common:a.values.map((u,d)=>u.low>=b.values[d].low?u.lower:b.values[d].lower)
    });
  }
  const ordered=orderedChannels?orderedReadings(counts,channels,compared):null;
  // Count pairs whose separating channels are a subset of each mask.
  for(let bit=1;bit<=full;bit<<=1)for(let m=0;m<=full;m++)if(m&bit)counts[m]+=counts[m^bit];
  const unresolved=counts[0];
  const single=channels.map((channel,i)=>({channel,separated:compared-counts[full^(1<<i)],
    onlyHere:counts[1<<i]-unresolved}));
  // Every smallest subset that preserves the full set of separable pairs.
  let size=Infinity,choices=0;
  const examples=[];
  for(let m=0;m<=full;m++){
    if(counts[full^m]!==unresolved)continue;
    const n=bitCount(m);
    if(n>size)continue;
    if(n<size){size=n;choices=0;examples.length=0;}
    choices++;
    if(examples.length<8)examples.push(describe(m,channels));
  }
  return {id,mode,hypotheses:rows.length,groups:groups.size,compared,separated:compared-unresolved,
    unresolved,exactMatches,rangeOverlaps:unresolved-exactMatches,single,witnesses,
    ...(ordered?{ordered}:{}),
    minimumForSeparable:{size,choices,examples}};
}
