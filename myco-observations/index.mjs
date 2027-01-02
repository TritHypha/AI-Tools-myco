import {createHash} from 'node:crypto';

function ensure(ok, message) {
  if (!ok) throw new Error(message);
}
const label = s => typeof s==='string' && s.trim().length>0;
const distinct = xs => Array.isArray(xs) && xs.length>0 && xs.every(label) && new Set(xs).size===xs.length;
const hash = x => createHash('sha256').update(JSON.stringify(x)).digest('hex');

function validate(data) {
  ensure(data?.schema===1 && Array.isArray(data.series) && distinct(data.series.map(s=>s?.id)),
    'Expected schema 1 and unique nonempty snapshot IDs');
  for(const {id,rows,channels,cohort} of data.series){
    ensure(label(cohort),'Missing cohort for '+id);
    ensure(distinct(channels),'Missing or duplicate channels for '+id);
    ensure(Array.isArray(rows) && distinct(rows.map(r=>r?.id)),'Missing or duplicate row IDs for '+id);
    for(const r of rows){
      ensure(label(r.base) && Array.isArray(r.values) && r.values.length===channels.length &&
        r.values.every(label),'Expected complete exact string observations for '+id+' / '+r.id);
    }
  }
}

function partition({rows},edges) {
  const bins=new Map();
  for(const r of rows) {
    const key=JSON.stringify([r.base,...edges.map(i=>r.values[i])]);
    if(!bins.has(key)) bins.set(key,[]);
    bins.get(key).push(r.id);
  }
  return [...bins.values()];
}

function result(s,edges) {
  const bins=partition(s,edges).map(ids=>ids.sort()).sort((a,b)=>a[0]<b[0]?-1:1);
  const unresolved=bins.filter(group=>group.length>1);
  return {
    channels:edges.map(i=>s.channels[i]), reports:bins.length,
    unique:bins.length-unresolved.length, largest:bins.reduce((m,g)=>Math.max(m,g.length),0),
    witness:unresolved.length?unresolved[0].slice(0,2):null,
    partitionSha256:hash(bins)
  };
}

export function observationMap(data) {
  validate(data);
  return data.series.map(s=>{
    const layouts=[result(s,[])];
    for(let i=0;i<s.channels.length;i++){
      layouts.push(result(s,[i]));
      for(let j=i+1;j<s.channels.length;j++) layouts.push(result(s,[i,j]));
    }
    return {id:s.id,cohort:s.cohort,rows:s.rows.length,layouts};
  });
}

function compare(previous,next) {
  const was=new Map(previous.rows.map(r=>[r.id,r.base]));
  const now=new Map(next.rows.map(r=>[r.id,r.base]));
  ensure(was.size===now.size && [...was.keys()].every(id=>now.has(id)),
    'Unmatched row identities in cohort '+next.cohort);
  const before=partition(previous,[]), after=partition(next,[]);
  const singleton = bins=>new Set(bins.filter(g=>g.length===1).map(g=>g[0]));
  const a=singleton(before), b=singleton(after);
  const minus=(left,right)=>[...left].filter(v=>!right.has(v)).sort();
  // Count changed pairs from the intersections of the two partitions.
  function broken(groups,labels) {
    let pairs=0,witness=null;
    for(const g of groups){
      const counts=new Map();
      let seen=0;
      for(const id of g){
        const group=labels.get(id), n=counts.get(group)||0;
        if(!witness && group!==labels.get(g[0])) witness=[g[0],id];
        pairs+=seen-n;
        ensure(Number.isSafeInteger(pairs),'Pair count exceeds safe integer range');
        counts.set(group,n+1);
        seen++;
      }
    }
    return {pairs,witness};
  }
  return {cohort:next.cohort,from:previous.id,to:next.id,
    gained:minus(b,a),lost:minus(a,b),split:broken(before,now),merged:broken(after,was)};
}

export function observationDrift(data) {
  validate(data);
  const last=new Map(), result=[];
  for(const s of data.series){
    const prev=last.get(s.cohort);
    if(prev) result.push(compare(prev,s));
    last.set(s.cohort,s);
  }
  ensure(result.length,'No consecutive snapshots in a cohort');
  return result;
}
