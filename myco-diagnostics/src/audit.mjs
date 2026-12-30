import {verifyBundle} from './integrity.mjs';
import path from "node:path";
import {get,readJson} from "./core.mjs";
import {regressions} from "./regressions.mjs";

// Read saved receipts only. Never start a workload, trust a previous green badge or infer missing tests.
export function audit(store,expected){
  const project=readJson(path.join(store.base,"engineering.json"));
  const head=project.builds?.at(-1);
  if(!head||!head.archive)throw Error("Supply a project engineering index with a build and archive.");
  const failed=[],pending=[],review=[],tasks=[];
  if(expected!=null&&String(head.build)!==String(expected))pending.push("Requested build does not match latest receipt");
  if(head.build!==project.base)pending.push("Coverage is for a different build");
  if(!head.passed)pending.push("Build has no completed pass");
  if(head.normalErrors||head.faultErrors||head.regressions?.length)failed.push("Recorded release failure");
  const checks=project.guards||[];
  if(!checks.length)pending.push("No project checks supplied");
  for(const test of checks)if(test.passed!==true)(test.passed===false?failed:pending).push(test.name);
  if(!head.verified&&!pending.length&&!failed.length)pending.push("Project verification is incomplete");
  const names=Object.keys(project.coverage||{});
  if(!names.length)pending.push("Missing function inventory");
  const missing=new Set(Object.values(project.tracks||{}).flat().filter(s=>!names.includes(s)));
  for(const slug of missing)pending.push(slug+" is missing from coverage");
  for(const slug of names){
    const ref=project.comparison?.[slug];
    if(!ref?.matched){pending.push(slug+" has no matched comparison");continue;}
    try{
      const a=get(store,ref.baseline),b=get(store,ref.profile);
      if(!a.archive||a.archive===b.archive||b.slug!==slug||b.archive!==head.archive)throw Error("archive mismatch");
      const origin=project.builds.find(r=>r.build===project.reference);
      if(origin&&origin.archive!==a.archive)throw Error("wrong baseline");
      const comparison=regressions(a,b);
      if(!comparison.matched)throw Error("different workload");
      const cov=project.coverage[slug];
      const measured=b.functions.filter(f=>f.calls>0).length;
      if(!b.coverage||measured!==cov.normal||b.functions.length!==cov.normal+cov.direct+cov.missing)throw Error("coverage mismatch");
      const n=comparison.events.length;
      if(n!==ref.changes)pending.push(slug+" stale change count");
      if(n)review.push(slug+" · "+n+" comparison signals");
      if(b.issues.length)review.push(slug+" · "+b.issues.length+" exception groups");
      if(cov.missing)review.push(slug+" · "+cov.missing+" functions without measurements");
      tasks.push({slug,measured,changes:n,missing:cov.missing,direct:cov.direct,receipt:b.id});
    }catch(e){pending.push(slug+" · "+e.message);}
  }
  let integrity=null;
  if(project.benchmark){
    try{
      integrity=verifyBundle(store,project.benchmark,head.archive);
      failed.push(...integrity.errors);
      review.push(...integrity.warnings);
    }catch(e){failed.push("Benchmark verification · "+e.message);}
  }else if(project.requiresBenchmark)pending.push("Missing benchmark manifest");
  const status=failed.length?"failed":pending.length?"incomplete":review.length?"review":"clear";
  return {build:head.build,archive:head.archive,status,integrity,checks:checks.length,failed,pending,review,tasks};
}
