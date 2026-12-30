import test from "node:test";
import assert from "node:assert/strict";
import { analyze,createRun,cache,history,python,sample,compare } from "../src/core.mjs";
import { diagnose } from "../src/diagnose.mjs";
import { alertFor } from "../src/notify.mjs";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"myco-tests-"));
const cli=(...args)=>spawnSync(process.execPath,["bin/myco-diagnostics.mjs",...args],{encoding:"utf8",timeout:16000});
const id="m.py:2:test";
const trace={elapsed:1,case:"local",input_hash:"fixture",profiles:[{name:"worker.py",
    inventory:{[id]:"s","m.py:5:never":"s"},calls:{[id]:[2,0,110000000,105000000,80000000,0,4000000]},
    period:1e8,curves:{[id]:[[0,60000000,3000000,1],[1,45000000,1000000,1]]}}]};
test("wait alerts group adjacent bins, flag missing functions and detect unmatched inputs",()=>{
 const run=analyze(createRun("demo","import"),[trace]);run.analysis=diagnose(run);
 assert.equal(run.analysis.entries.length,1);
 assert.equal(run.analysis.entries[0].wait,101);
 assert.equal(run.analysis.missing.length,1);
 assert.equal(run.functions[1].mean,null);
 assert.match(alertFor(run),/worker waits/);
 assert.equal(compare(run,run).matched,true);
 assert.equal(compare(run,{...run,cases:[]}).matched,false);
 assert.equal(diagnose(run,99).entries.length,0);
});
test("malformed counters and mixed builds fail explicitly",()=>{
 assert.throws(()=>sample(createRun("x","run"),{elapsed:-1}));
 assert.throws(()=>analyze(createRun("x","import"),[{...trace,archive:"other"}]));
 assert.throws(()=>analyze(createRun("x","import"),[{profiles:[{calls:{[id]:[1]}}]}]));
});
test("sample records CPU per core, memory and throttle deltas",()=>{
 const r=createRun("x","run");
 sample(r,{elapsed:0,cpu_s:0,memory_mib:1,throttles:3});
 assert.equal(r.cpu,null,"a single sample cannot measure an interval");
 sample(r,{elapsed:1,cpu_s:2,memory_mib:4,throttles:5});
 assert.equal(r.peak,4);assert.equal(r.samples[1].cpu,200);assert.equal(diagnose(r).counters.throttles,2);
});
test("a direct run samples inside its own working directory and preserves the exit",t=>{
 const project=fs.mkdtempSync(path.join(os.tmpdir(),"myco-worker-"));
 t.after(()=>fs.rmSync(project,{recursive:true,force:true}));
 fs.mkdirSync(path.join(project,"task"));
 const result=cli("run",project,"--cwd","task","--interval","50","--",process.execPath,"-e",
   "require('fs').writeFileSync('output.txt','done'); setTimeout(()=>{},300)");
 assert.equal(result.status,0,result.stderr);
 assert.equal(fs.readFileSync(path.join(project,"task/output.txt"),"utf8"),"done");
 const run=JSON.parse(cli("status",project,"--json").stdout);
 assert.equal(run.exit,0);
 assert.ok(run.samples.length>=2 && run.peak>0);
 assert.ok(run.elapsed>=0.3);
 for(const unsafe of ["..",path.resolve(project,"task")]){
   assert.notEqual(cli("run",project,"--cwd",unsafe,"--",process.execPath,"--version").status,0);
 }
});
test("watch distinguishes the observation limit from a target disappearing",()=>{
 const project=fs.mkdtempSync(path.join(os.tmpdir(),"myco-watch-"));
 for (const [delay,seconds,reason] of [[5000,1,"duration_elapsed"],[1600,5,"target_unavailable"]]) {
   const target=spawn(process.execPath,["-e","setTimeout(()=>process.exit(7),"+delay+")"],{stdio:"ignore",windowsHide:true});
   try {
     const result=cli("watch",project,"--pid",String(target.pid),"--seconds",String(seconds),"--interval","100");
     assert.equal(result.status,0,result.stderr);
     const run=JSON.parse(cli("status",project,"--json").stdout);
     assert.equal(run.observation.ended,reason);
     assert.equal(run.observation.targetExit,"unobserved");
     assert.match(run.analysis.notices.join(" "),/not the target's exit status/);
   } finally {target.kill();}
 }
 fs.rmSync(project,{recursive:true,force:true});
});
test("live Python receipt includes handled exceptions, unmeasured names, a wait and no values",()=>{
 fs.copyFileSync("examples/demo.py",path.join(tmp,"x.py"));
 const result=cli("profile",tmp,"--label","</script><b>","--","x.py");
 assert.equal(result.status,0,result.stderr);
 const run=JSON.parse(cli("status",tmp,"--json").stdout);
 assert.ok(run.samples.length>=2);assert.ok(run.peak>0);
 assert.equal(run.runtime.selection,"default");
 assert.equal(run.functions.find(r=>r.fn.endsWith(".batch")).calls,80);
 assert.ok(run.analysis.entries.some(e=>e.fn.endsWith(".compute")));
 assert.ok(run.issues.some(e=>e.type==="ValueError"));
 assert.ok(!fs.readFileSync(path.join(tmp,".myco-diagnostics/report.html"),"utf8").includes("</script><b>"));
 assert.equal(history(cache(tmp)).length,1);
});
test("profile uses the selected Python and fails before capture when the path is invalid",t=>{
 const project=fs.mkdtempSync(path.join(os.tmpdir(),"myco profile test-"));
 t.after(()=>fs.rmSync(project,{recursive:true,force:true}));
 fs.copyFileSync("examples/demo.py",path.join(project,"demo.py"));
 const executable=python();
 const result=cli("profile",project,"--python",executable,"--","demo.py");
 assert.equal(result.status,0,result.stderr);
 const receipt=cli("status",project,"--json").stdout;
 const run=JSON.parse(receipt);
 assert.equal(run.runtime.selection,"explicit");
 assert.match(run.runtime.version,/^3\.\d+\.\d+$/);
 assert.equal(typeof run.runtime.virtualEnvironment,"boolean");
 assert.equal(run.functions.find(f=>f.fn.endsWith(".batch")).calls,80);
 assert.ok(!receipt.includes(JSON.stringify(executable).slice(1,-1)));
 const missing=cli("profile",project,"--python",path.join(project,"missing"),"--","demo.py");
 assert.notEqual(missing.status,0);
 assert.match(missing.stderr,/Could not start the selected Python/);
 assert.equal(history(cache(project)).length,1);
 const unsupported=cli("run",project,"--python",executable,"--",process.execPath,"--version");
 assert.notEqual(unsupported.status,0);
 assert.match(unsupported.stderr,/available for profile/);
});
test("command failure is reported and argument values are absent from cache",()=>{
 const result=cli("run",tmp,"--",process.execPath,"-e","process.exit(7)","private-placeholder");
 assert.equal(result.status,7);
 const saved=cli("status",tmp,"--json").stdout;
 assert.equal(JSON.parse(saved).state,"failed");
 assert.ok(!saved.includes("private-placeholder"));
});
test("stream validates termination and preserves numeric samples only",()=>{
 for (const ok of [true,false]){
   const res=spawnSync(process.execPath,["bin/myco-diagnostics.mjs","stream",tmp],{encoding:"utf8",input:
     '{"event":"sample","elapsed":0,"memory_mib":1,"answer":"private"}\n'+(ok?'{"event":"complete"}\n':'')});
   assert.equal(res.status,ok?0:2);
   assert.ok(!cli("status",tmp,"--json").stdout.includes('"private"'));
 }
});
