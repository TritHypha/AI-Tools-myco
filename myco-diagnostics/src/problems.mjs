import {get,atomic,readJson} from './core.mjs';
import path from 'node:path';
import {regressions} from './regressions.mjs';

function metric(f,prior){
  const {fn,file,line,hash,section,calls,cases,mean,own,total,share,inclusive,threadCpu,wait,unwinds,worstMean,worstCase,worstInclusive,triggers}=f;
  const cpu=f.hasCpu?threadCpu:null;
  const delta=prior?.calls&&calls?mean-prior.mean:null;
  return {fn,file,line,hash,section,calls,cases,mean,own,total,share,inclusive,cpu,wait,unwinds,worstMean,worstCase,worstInclusive,triggers,
    prior:prior?.calls?prior.mean:null,delta,priorCalls:prior?.calls??null,priorShare:prior?.share??null};
}

export function problemReport(run,before=null) {
  const comparison=before?regressions(before,run):{matched:false,events:[]};
  const map=new Map((comparison.matched?before.functions:[]).filter(f=>f.section==='worker').map(f=>[f.fn,f]));
  const worker=run.functions.filter(f=>f.section==='worker');
  const measured=worker.filter(f=>f.calls>0).map(f=>metric(f,map.get(f.fn)));
  const sorted=k=>[...measured].sort((a,b)=>(b[k]??-1)-(a[k]??-1)||a.fn.localeCompare(b.fn));
  const ranked=sorted("mean"),leader=ranked[0]||null;
  const top=f=>Math.max(f.mean??0,f.inclusive??0,f.worstMean??0,f.worstInclusive??0)>=.9;
  const cases=run.cases.map(({name,cost,elapsed,peak,childPeak,cpu,events,saved,declined,firstSave,input},i)=>{
    const old=comparison.matched?before.cases[i]:null;
    return {name,cost,prior:old?.cost??null,elapsed,priorElapsed:old?.elapsed??null,peak,childPeak,cpu,events,saved,declined,firstSave,input};
  });
  return {slug:run.slug,run:run.id,archive:run.archive,baseline:comparison.matched?before.id:null,
    matched:comparison.matched,signals:comparison.events,leader,
    topMean:ranked.slice(0,5),topTotal:sorted("own").slice(0,5),topWait:sorted("wait").filter(x=>x.wait>0).slice(0,5),
    cases,events:run.evidence?.issues||run.issues,quality:run.evidence?.sources||[],
    workerCount:worker.length,measured:measured.length,review:measured.filter(top).length,
    own:measured.reduce((s,f)=>s+f.own,0),supervisor:run.functions.filter(f=>f.section==="supervisor").reduce((s,f)=>s+f.own,0),
    unmeasured:worker.filter(f=>!f.calls).map(f=>f.fn),functions:ranked};
}

export function problems(store) {
  const index=readJson(path.join(store.base,'engineering.json'));
  const build=index.builds.find(x=>x.build===index.base);
  if(!build||!index.comparison)throw Error("Project has no profile selection.");
  const tasks=Object.keys(index.coverage).map(slug=>{
    const ref=index.comparison[slug];
    if(!ref)throw Error("Missing selection for "+slug);
    const run=get(store,ref.profile),prior=ref.baseline?get(store,ref.baseline):null;
    if(run.slug!==slug||run.archive!==build.archive||run.state!=="finished"||run.cases.some(c=>c.mode!=="solve"))
      throw Error("Incomplete, wrong archive or direct-only data for "+slug);
    const data=problemReport(run,prior);
    if(data.matched&&index.builds.find(b=>b.build===index.reference)?.archive!==prior.archive)throw Error("Unexpected baseline");
    return data;
  }).sort((a,b)=>(b.leader?.mean??-1)-(a.leader?.mean??-1));
  const data={build:build.build,archive:build.archive,reference:index.reference,tasks};
  if(!/^[a-f0-9]{64}$/.test(build.archive))throw Error("Invalid archive");
  atomic(path.join(store.base,"problems-"+build.archive+".json"),JSON.stringify(data));
  return data;
}
