/** Compare like-for-like traces only. A performance alert is a request for review. */
import { get, history, sha } from "./core.mjs";
export function workload(traces) {
  if (!traces.length || traces.some(t=>!t.input_hash||!t.slug||!t.mode||!t.image||!t.seconds||
    (t.mode==="direct"&&!t.exercise))) return null;
  return sha(JSON.stringify(traces.map(t=>[t.slug,t.mode,t.input_hash,t.seconds,t.image,t.exercise,t.instrument,t.observer,t.watch])));
}
export function regressions(before, after) {
  if (!after.workload||before.workload!==after.workload||before.slug!==after.slug ||
    before.state!=="finished"||after.state!=="finished"||before.cases.length!==after.cases.length)
    return {matched:false,events:[]};
  const events=[];
  const add=(kind,source,old,current)=>events.push({kind,source,old,current});
  const key=f=>[f.section,f.fn].join("/");
  const map=new Map(after.functions.map(f=>[key(f),f]));
  for(const a of before.functions) {
    if (!a.calls) continue;
    const b=map.get(key(a));
    if (!b?.calls) { add(b?"coverage lost":"function absent",key(a),a.calls,0); continue; }
    if (b.section!=="worker") continue;
    const newReasons=b.triggers.filter(t=>!a.triggers.includes(t)&&t!=="Top five");
    if (newReasons.length) add("new threshold",key(b),[],newReasons);
    if(b.mean>=.9&&b.mean>1.25*a.mean&&b.mean-a.mean>=.25)
      add("mean time increase",key(b),a.mean,b.mean);
  }
  for(const [i,a] of before.cases.entries()) {
    const b=after.cases[i];
    if (a.saved>0 && !(b.saved>0)) add("checkpoint missing",b.name,a.saved,b.saved);
    if (a.cost!=null && a.cost!==b.cost) add("objective changed",b.name,a.cost,b.cost);
    if (a.peak>0 && b.peak>a.peak*1.25 && b.peak-a.peak>=8) add("memory increase",b.name,a.peak,b.peak);
  }
  const errors=run=>{
    const totals=new Map();
    for(const q of run.issues){
      const k=q.type+" · "+q.source.replace(/ @ \d+$/,"");
      totals.set(k,(totals.get(k)||0)+q.count);
    }
    return totals;
  };
  const prev=errors(before);
  for(const [source,n] of errors(after)) if(n>(prev.get(source)||0)) add("exception count increase",source,prev.get(source)||0,n);
  return {matched:true,baseline:before.id,events};
}
export function checkPrior(store,run) {
  if(!run.workload)return {matched:false,events:[]};
  for(const item of history(store,512)){
    if(item.id===run.id || !item.id.startsWith("import-")) continue;
    const prior=get(store,item.id);
    if(prior.archive===run.archive || prior.workload!==run.workload)continue;
    const result=regressions(prior,run);
    if(result.matched)return result;
  }
  return {matched:false,events:[]};
}
