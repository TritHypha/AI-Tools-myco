#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { cache, createRun, save, readJson, get, analyze, compare, history, inventory, sha } from "../src/core.mjs";
import { capture, stream } from "../src/capture.mjs";
import { evidence, paired } from "../src/evidence.mjs";
import { simulate,consider,playbook } from '../src/simulator.mjs';
import { triage } from '../src/triage.mjs';
import { problems } from '../src/problems.mjs';
import { audit } from "../src/audit.mjs";
import { notify } from "../src/notify.mjs";
import { record } from '../src/alerts.mjs';
import { workload, checkPrior } from "../src/regressions.mjs";
import { diagnose } from "../src/diagnose.mjs";
import { report, serve } from "../src/report.mjs";
import { assess } from '../src/path-coverage.mjs';
import { experiment, prepare } from '../src/experiment.mjs';

const usage = [
  "myco-diagnostics · local compute observer",
  "  run     PROJECT [--cwd SUBDIR] [--label NAME] [--interval MS] -- EXECUTABLE [ARG...]",
  "  watch   PROJECT --pid PID [--seconds N] [--interval MS]",
  "  profile PROJECT [--label NAME] [--python PATH] -- FILE.py [ARG...]",
  "  stream  PROJECT [--label NAME]   (one JSON object per input line)",
  "  import  PROJECT TRACE.json|DIR [--archive FILE.zip] [--label NAME]",
  "  status  PROJECT [RUN] [--json] [--sort mean|own|wait] [--limit N]",
  "  consider PROJECT [RUN] [FUNCTION] [--json] (review ideas only)",
  "  simulate PROJECT FILE.json (one cost scenario)",
  "  triage  PROJECT FILE.json [--json] (separate additional coverage)",
  "  problems PROJECT [--json]       (worker bottlenecks and evidence by task)",
  "  paired  PROJECT FILE.json        (check ABBA operation timings)",
  "  coverage PROJECT FILE.json       (retain feature execution evidence)",
  "  experiment PROJECT PLAN.json [--execute] (prepare or run a local serial comparison)",
  "  audit   PROJECT [BUILD] [--json]  (verify local project receipts)",
  "  list    PROJECT [--json]",
  "  diff    PROJECT BEFORE AFTER [--json]",
  "  report  PROJECT [RUN]           (offline HTML and CSV)",
  "  serve   PROJECT [--port PORT]   (loopback, read only)",
  "Add --notify for a local desktop alert. Alerts always go to the project cache.",
  "Use --wait PERCENT to set the automatic wait alert threshold (default 50).",
  "RUN defaults to latest. Process samples default to 200 ms. Use Ctrl+C to stop watching.",
  "Python 3.12+ for function profiling. Only run trusted local programs. No sandbox."
].join("\n");
function num(value, fallback, min, max) {
  const n=Number(value??fallback);
  if (!Number.isSafeInteger(n) || n<min || n>max) throw Error("Expected an integer between "+min+" and "+max);
  return n;
}
async function main() {
  const argv=process.argv.slice(2);
  const command=argv.shift();
  if (!command || ["-h","--help","help"].includes(command) || argv[0]==="--help") return console.log(usage);
  const mark=argv.indexOf("--");
  const tail=mark<0?[]:argv.splice(mark).slice(1);
  const {values:o,positionals:pos}=parseArgs({args:argv,allowPositionals:true,options:{
    ...Object.fromEntries(["cwd","label","pid","seconds","wait","interval","archive","sort","limit","port","python"].map(k=>[k,{type:"string"}])),
    json:{type:"boolean"},notify:{type:"boolean"},execute:{type:"boolean"}}});
  const [project,a,b]=pos;
  if (!project || !["coverage","experiment","run","watch","profile","stream","import","problems","triage","simulate","consider","paired","audit","list","status","diff","report","serve"].includes(command)) throw Error(usage);
  if (pos.length>({coverage:2,experiment:2,simulate:2,consider:3,triage:2,paired:2,audit:2,diff:3,status:2,report:2,import:2}[command]||1) || (mark>=0 && !["run","profile"].includes(command))) throw Error(usage);
  if(o.execute&&command!=='experiment')throw Error('--execute belongs to experiment');
  if(o.cwd!==undefined&&command!=='run')throw Error('--cwd belongs to run');
  if (o.python !== undefined && command!=="profile") throw Error("--python is available for profile. For run, supply the executable after --.");
  const store=cache(project);
  const limit=num(o.limit,15,1,10000);
  const threshold=num(o.wait,50,1,100);
  const emit=data=>console.log(JSON.stringify(data,null,2));
  if(command==='coverage'){
    if(!a)throw Error('Supply feature observations');
    const input=readJson(a),result=assess(input),run=createRun(o.label||input.path,'coverage');
    run.archive=input.artifact;run.state='finished';run.pathCoverage={input,result};save(store,run);
    record(store,run.label,result.verdict==='verified'?'pass':'review','path-coverage',result.verdict);
    process.exitCode=result.verdict==='verified'?0:1;return emit({id:run.id,...result});
  }
  if(command==='experiment'){
    if(!a)throw Error('Supply a pinned local experiment plan');
    const plan=readJson(a);
    if(!o.execute)return emit(prepare(store,plan));
    const run=await experiment(store,plan);process.exitCode=run.state==='finished'?0:1;
    return emit({id:run.id,state:run.state,...run.experiment.summary});
  }
  if (command==="serve") return serve(store,num(o.port,4382,0,65535));
  if (command==="report") return console.log(report(store,get(store,a)));
  if(command==="simulate"){
    if(!a)throw Error("Supply one scenario file.");
    return emit(simulate(readJson(a)));
  }
  if(command==="consider"){
    if(!a)return o.json?emit(playbook):console.table(playbook.map(({category,title,when})=>({category,title,when})));
    const run=get(store,a);
    const f=b?run.functions.find(x=>x.fn===b):run.functions.filter(x=>x.section==="worker").sort((x,y)=>y.own-x.own)[0];
    if(!f)throw Error("Function missing from run.");
    const review=consider(f);
    return o.json?emit(review):console.log(review.brief);
  }
  if(command==="triage"){
    if(!a)throw Error("Supply a local coverage manifest.");
    const data=triage(readJson(a));
    if(o.json)return emit(data);
    console.table(data.summary);
    return console.log(data.totals);
  }
  if(command==="problems"){
    const result=problems(store);
    if(o.json)return emit(result);
    return console.table(result.tasks.map(t=>({problem:t.slug,slowest:t.leader?.fn,calls:t.leader?.calls,mean_ms:t.leader?.mean,share:t.leader?.share,measured:t.measured,missing:t.unmeasured.length})));
  }
  if (command==="paired") {
    if(!a)throw Error("Supply a local paired timing receipt.");
    const data=readJson(a);
    return emit(paired(data.rows));
  }
  if (command==="audit") {
    const result=audit(store,a);
    process.exitCode={clear:0,review:1,incomplete:2,failed:3}[result.status];
    if(o.json)return emit(result);
    console.log("Build",result.build,"·",result.status,"·",result.checks,"project checks");
    console.table(result.tasks);
    for(const field of ["failed","pending","review"])for(const why of result[field])console.log(field,why);
    return;
  }
  if (command==="list") {
    const rows=history(store,limit).map(({id})=>{
      const {label,state,mode,elapsed}=get(store,id);
      return {id,label,state,mode,elapsed};
    });
    return o.json?emit(rows):console.table(rows);
  }
  if (command==="diff") {
    if (!a || !b) throw Error("Supply two run IDs");
    const diff=compare(get(store,a),get(store,b));
    if (o.json) return emit(diff);
    console.log(diff.matched?"Input hashes match.":"Unmatched inputs or modes. Exploratory only.","Elapsed delta (s)",diff.elapsedDelta);
    return console.table(diff.rows.slice(0,limit));
  }
  let run;
  if (command==="status") run=get(store,a);
  else if (command==="import") {
    if (!a) throw Error("Supply a trace file or directory.");
    const paths=fs.lstatSync(a).isDirectory()?fs.readdirSync(a).filter(f=>f.endsWith(".json")).sort().map(f=>path.join(a,f)):[a];
    if (!paths.length || paths.length>512) throw Error("Select 1 to 512 traces.");
    const traces=paths.map(readJson);
    const {slug,archive}=traces[0];
    const index=o.archive?inventory(o.archive,slug,archive):null;
    run=createRun(o.label||String(slug||"Trace"),"import");
    run.slug=slug; run.archive=archive;
    run.workload=workload(traces);
    run.id="import-"+sha(JSON.stringify([run.label,!!index,traces])).slice(0,20);
    analyze(run,traces,index);
    run.state="finished";
    save(store,run);
  } else if (command==="stream") run=await stream(store,o.label,process.stdin);
  else {
    o.interval=num(o.interval,200,50,60000);
    if (o.seconds) o.seconds=num(o.seconds,0,1,86400);
    run=await capture(store,command,o,tail);
  }
  if (command!=="status") {
    run.analysis=diagnose(run,threshold);
    run.evidence=evidence(run);
    if (command==="import") {
      run.regressions=checkPrior(store,run);
      const r=run.regressions;
      run.analysis.notices.push(r.matched?"Compared with "+r.baseline+". "+r.events.length+" changes to review.":"No matched prior archive. Recurrence comparison unavailable.");
      for(const e of r.events.slice(0,12))run.analysis.notices.push(e.kind+" · "+e.source+" · "+e.old+" → "+e.current);
    }
    save(store,run);
    const file=report(store,run);
    notify(store,run,o.notify);
    if (!o.json) console.log(file);
    process.exitCode=run.exit||0;
  }
  if (o.json) return emit(run);
  console.log(run.id,run.label,run.state,run.elapsed.toFixed(3)+" s",run.peak??"unknown","MiB peak sampled",run.samples.length,"points");
  if (run.issues.length) console.table(run.issues.slice(0,limit));
  if (run.functions.length) {
    const field=o.sort||"mean";
    if (!["own","mean","wait"].includes(field)) throw Error("Unknown sort field");
    const rows=run.functions.slice().sort((x,y)=>(y[field]??-1)-(x[field]??-1));
    console.log(rows.filter(r=>r.calls).length+" / "+rows.length,run.coverage?"functions measured":"observed functions only");
    console.table(rows.slice(0,limit).map(r=>({function:r.fn,calls:r.calls,mean_ms:r.mean?.toFixed(4),own_ms:r.own.toFixed(3),share:r.share?.toFixed(2),wait_ms:r.wait?.toFixed(3)})));
  }
}
main().catch(e=>{console.error("myco-diagnostics:",e.message);process.exitCode=2;});
