// Compare finite alternatives under arbitrary errors in up to f source groups.
// Separate prospective guarantees from compatibility with an actual report.
import {check} from '../myco-hub/core.mjs';
import {readingRange,observationFields as fields,validObservationLabel as label} from './observations.mjs';

const apart=(a,b)=>a!==null&&b!==null&&(a.high<b.low||b.high<a.low);
const count=x=>{let n=0; for(;x;x&=x-1)n++; return n;};

function validate(input){
  fields(input,['id','channels','hypotheses','observed','faults']);
  const {id,channels,hypotheses,observed,faults=0}=input;
  check(label(id),'Expected a printable plan ID');
  check(Array.isArray(channels)&&channels.length>0&&channels.length<=12,'Use 1 to 12 channels');
  const names=new Set(),sources=new Set();
  for(const channel of channels){
    fields(channel,['id','source','cost']);
    check(label(channel.id)&&!names.has(channel.id)&&label(channel.source),'Use unique channel IDs and named sources');
    check(Number.isSafeInteger(channel.cost)&&channel.cost>=1&&channel.cost<=1e9,'Use integer costs from 1 to 1000000000');
    names.add(channel.id); sources.add(channel.source);
  }
  check(Number.isSafeInteger(faults)&&faults>=0&&faults<=sources.size,'Invalid count of faulty sources');
  function read(values){
    check(Array.isArray(values)&&values.length===channels.length,'Supply one reading per channel, null for unknown');
    return Array.from(values,x=>x===null?null:readingRange(x));
  }
  const ids=new Set();
  check(Array.isArray(hypotheses)&&hypotheses.length>=2&&hypotheses.length<=256,'Use 2 to 256 hypotheses');
  const rows=Array.from(hypotheses,row=>{
    fields(row,['id','values']);
    check(label(row.id)&&!ids.has(row.id),'Expected unique hypothesis IDs');
    ids.add(row.id);
    return {id:row.id,values:read(row.values)};
  });
  return {id,channels,sources:[...sources],rows,faults,observed:Object.hasOwn(input,'observed')?read(observed):null};
}

// For a given subset of channels, each pair must disagree in >2f sources.
// Equal-cost ties are resolved by number of channels, then all tied sets count.
function cheapest(channels,required,multiplicity,threshold){
  if(!required.size)return null;
  const masks=[...required].sort((a,b)=>count(a)-count(b));
  let best=null;
  for(let set=1;set<multiplicity.length;set++){
    if(multiplicity[set]<threshold)continue;
    const size=count(set);
    let cost=0;
    for(let i=0;i<channels.length;i++)if(set&(1<<i))cost+=channels[i].cost;
    if(best&&(cost>best.cost||cost===best.cost&&size>best.size))continue;
    if(masks.some(mask=>multiplicity[mask&set]<threshold))continue;
    if(!best||cost<best.cost||size<best.size)best={cost,size,choices:0,examples:[]};
    best.choices++;
    if(best.examples.length<8)best.examples.push(channels.filter((_,i)=>set&(1<<i)).map(c=>c.id));
  }
  return best;
}

export function planMeasurements(input){
  const {id,channels,sources,rows,faults,observed}=validate(input);
  const threshold=2*faults+1;
  const groups=channels.map(c=>1<<sources.indexOf(c.source));
  const groupMask=new Uint16Array(1<<channels.length);
  const multiplicity=new Uint8Array(groupMask.length);
  for(let m=1;m<groupMask.length;m++){
    const bit=m&-m;
    groupMask[m]=groupMask[m^bit]|groups[31-Math.clz32(bit)];
    multiplicity[m]=count(groupMask[m]);
  }
  function differences(a,b){
    let mask=0;
    for(let i=0;i<channels.length;i++)if(apart(a[i],b[i]))mask|=1<<i;
    return mask;
  }
  const sourceNames=mask=>sources.filter((_,i)=>groupMask[mask]&(1<<i));
  const required=new Set(),witnesses=[];
  const single=channels.map(({id})=>({id,distinguished:0}));
  const byDistance=Array(sources.length+1).fill(0);
  let guaranteed=0;
  for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
    const a=rows[j],b=rows[i],mask=differences(a.values,b.values);
    const distance=multiplicity[mask];
    byDistance[distance]++;
    for(let h=0;h<channels.length;h++)if(mask&(1<<h))single[h].distinguished++;
    if(distance>=threshold){
      guaranteed++; required.add(mask);
    }else if(witnesses.length<8){
      witnesses.push({pair:[a.id,b.id],sources:sourceNames(mask),shortfall:threshold-distance});
    }
  }
  let observation=null;
  if(observed){
    const conflicts=rows.map(row=>({id:row.id,sources:sourceNames(differences(row.values,observed))}));
    const compatible=conflicts.filter(r=>r.sources.length<=faults).map(r=>r.id);
    const missing=channels.filter((_,i)=>observed[i]===null).map(c=>c.id);
    const state=missing.length===channels.length?'unmeasured':compatible.length===0?'inconsistent':
      compatible.length===1?'unique':'ambiguous';
    observation={state,missing,compatible,conflicts};
  }
  const compared=rows.length*(rows.length-1)/2,unresolved=compared-guaranteed;
  return {id,faults,threshold,sources,compared,guaranteed,unresolved,separatesAll:unresolved===0,
    byDistance,single,witnesses,minimum:cheapest(channels,required,multiplicity,threshold),observation};
}
