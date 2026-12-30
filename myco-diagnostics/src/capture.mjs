import {record,signals} from "./alerts.mjs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { analyze, createRun, here, profilingPython, python, readJson, sample, save } from "./core.mjs";

function workerDirectory(root,relative){
  if(relative===undefined)return root;
  let dir=root;
  for(const part of relative.split(/[\\/]/)){
    if(!part || part.includes(":") || /[. ]$/.test(part)) throw Error("Choose a project-relative working directory.");
    dir=path.join(dir,part);
    const stat=fs.lstatSync(dir);
    if(!stat.isDirectory() || stat.isSymbolicLink())throw Error("Choose a local project subdirectory.");
  }
  return dir;
}

export async function capture(store,mode,opts,args) {
  const profile=mode==="profile", attach=mode==="watch";
  const cwd=workerDirectory(store.root,opts.cwd);
  let pid=Number(opts.pid);
  if (attach && (!Number.isSafeInteger(pid)||pid<=0||pid===process.pid)) throw Error("Provide an existing positive --pid.");
  if (!attach && !args.length) throw Error("Missing command or Python script after --");
  const run=createRun(opts.label || (attach?"Process "+pid:path.basename(args[0])),mode);
  const file=path.join(store.base,run.id+".profile.json");
  const interpreter=profile?profilingPython(opts.python):null;
  const pythonBin=interpreter?.executable??python();
  if (profile) {
    run.runtime=interpreter.runtime;
    const script=fs.realpathSync(path.resolve(store.root,args[0]));
    if (!script.endsWith(".py") || !script.startsWith(store.root+path.sep)) throw Error("Choose a Python script inside the project.");
    args=[pythonBin,"-B",path.join(here,"probe.py"),"profile",store.root,file,script,...args.slice(1)];
  }
  let child, monitor, timer, observationEnded;
  let started=performance.now(),readyTimer,workerElapsed;
  const signal=()=>{ observationEnded="interrupted"; monitor?.kill(); if(child && child.exitCode===null) child.kill("SIGINT"); };
  process.once("SIGINT",signal);
  try {
    // Prepare the interpreter before starting short jobs. Keep worker stdin separate.
    monitor=spawn(pythonBin,["-I","-B",path.join(here,"sample.py"),attach?String(pid):"prepare",String(opts.interval)],
      {stdio:[attach?"ignore":"pipe","pipe","inherit"],windowsHide:true});
    const done=once(monitor,"close");
    const lines=createInterface({input:monitor.stdout});
    if (!attach) {
      const ready=await Promise.race([
        once(lines,"line").then(([line])=>line),
        done.then(()=>null),
        new Promise(resolve=>{readyTimer=setTimeout(()=>resolve(null),10000);})
      ]);
      clearTimeout(readyTimer);
      if(ready!=="ready"||observationEnded)throw Error("Sampler was unavailable before worker launch.");
      started=performance.now();
      run.started=Date.now();
      child=spawn(args[0],args.slice(1),{cwd,stdio:"inherit",shell:false,windowsHide:true,
        env:profile?{...process.env,MYCO_LIVE:"1"}:process.env});
      await once(child,"spawn");
      pid=child.pid;
      monitor.stdin.on("error",()=>{ observationEnded="sampler_error"; });
      monitor.stdin.end(String(pid)+"\n");
    }
    run.pid=pid;
    save(store,run);
    if (attach && opts.seconds) timer=setTimeout(()=>{observationEnded="duration_elapsed";monitor.kill();},opts.seconds*1000);
    const exit=child?once(child,"exit").then(([code,signal])=>{
      run.exit=code??1;
      run.signal=signal;
      workerElapsed=(performance.now()-started)/1000;
      if (!monitor.killed) monitor.kill();
    }):Promise.resolve();
    let saved=0;
    for await (const line of lines) {
      sample(run,JSON.parse(line));
      if (Date.now()-saved>=300) {
        if (profile) {
          const partial=file.replace(/\.json$/,".partial");
          if (fs.existsSync(partial)) run.live=readJson(partial);
        }
        save(store,run); saved=Date.now();
      }
    }
    const [status]=await done;
    await exit;
    if(child)run.elapsed=workerElapsed;
    if (attach) run.observation={ended:observationEnded ?? (status ? "sampler_error" : "target_unavailable"),
      targetExit:"unobserved"};
    if (!run.samples.length || status && !monitor.killed || observationEnded==="sampler_error") {
      run.issues.push({type:"No complete process sample",source:"Check process lifetime and permissions",count:1});
      if (attach) run.exit=2;
    }
    if (profile) {
      if (fs.existsSync(file)) {
        const data=readJson(file);
        analyze(run,[{profiles:[data],case:run.label,elapsed:run.elapsed,mode:"profile"}]);
        fs.unlinkSync(file);
        const partial=file.replace(/\.json$/,".partial");
        if (fs.existsSync(partial)) fs.unlinkSync(partial);
        delete run.live;
      } else {
        run.issues.push({type:"Missing function trace",source:"Interpreter exit",count:1});
        run.exit=run.exit||2;
      }
    }
    run.state=run.exit?"failed":"finished";
    return run;
  } catch(e) {
    run.state="failed";
    run.issues.push({type:"Capture failed",source:mode,count:1});
    throw e;
  } finally {
    clearTimeout(timer);
    clearTimeout(readyTimer);
    process.off("SIGINT",signal);
    if (monitor && monitor.exitCode===null && !monitor.killed) monitor.kill();
    save(store,run);
    signals(store,run);
  }
}

// For isolated workers whose host PID belongs to a launcher, accept numeric samples
// produced inside the worker. Ignore projected solutions and all unrelated fields.
export async function stream(store,label,input) {
  const run=createRun(label||"Worker","stream");
  save(store,run);
  try {
    let finished=false;
    for await (const line of createInterface({input})) {
      if (line.length>32_000_000 || finished) throw Error("Unexpected stream record");
      const row=JSON.parse(line);
      if (row.event==="sample") sample(run,row);
      else if(row.event==="alert") {
        if(!["review","error"].includes(row.level))throw Error("Invalid signal");
        record(store,run.label,row.level,row.code,row.detail);
        if(row.level==="error")throw Error("Worker reported failure");
      }
      else if (row.event==="complete") {
        if (row.profiles?.length) {
          run.slug=row.slug;
          run.archive=row.archive;
          analyze(run,[{...row,samples:[],case:row.case||run.label}]);
        }
        finished=true;
      } else throw Error("Expected sample or complete");
      save(store,run);
    }
    if (!finished) throw Error("Stream interrupted before completion.");
    run.state="finished";
    return run;
  } catch(e) {
    run.state="failed";
    run.issues.push({type:"Incomplete stream",source:"stdin",count:1});
    throw e;
  } finally {save(store,run);signals(store,run);}
}
