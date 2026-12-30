import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const here = path.dirname(fileURLToPath(import.meta.url));
export const sha = value => createHash("sha256").update(value).digest("hex");
export function python() {
  const win = process.platform === "win32";
  const result = spawnSync(win ? "py" : "python3",
    [...(win ? ["-3"] : []), "-I","-B","-c","import sys;print(sys.executable)"],
    {encoding:"utf8", windowsHide:true,timeout:5000});
  if (result.status !== 0) throw new Error("Python not found. Use py -3 on Windows or python3 on Linux.");
  return result.stdout.trim();
}
export function profilingPython(option) {
  if (option === "") throw Error("Supply a Python interpreter path to --python.");
  const executable = option === undefined ? python() : path.resolve(option);
  const code = "import json, sys; print(json.dumps(['.'.join(map(str, sys.version_info[:3])), sys.prefix != sys.base_prefix, hasattr(sys, 'monitoring')]))";
  const result = spawnSync(executable, ["-I","-B","-c",code],
    {encoding:"utf8",windowsHide:true,timeout:5000});
  if (result.status !== 0) throw Error("Could not start the selected Python. Pass a trusted interpreter path with --python.");
  const [version, virtualEnvironment, monitoring] = JSON.parse(result.stdout);
  if (!monitoring) throw Error("Function profiling requires Python 3.12+ with sys.monitoring. Select it with --python.");
  return {executable,runtime:{version,virtualEnvironment,selection:option === undefined ? "default" : "explicit"}};
}
export function inventory(zip, slug, hash) {
  if (!/^[\w.-]+$/.test(slug) || !/^[a-f0-9]{64}$/.test(hash)) throw Error("Expected problem and archive SHA-256.");
  const result = spawnSync(python(),["-I","-B",path.join(here,"probe.py"),"archive",path.resolve(zip),slug,hash],
    {encoding:"utf8",windowsHide:true,maxBuffer:8_000_000,timeout:30000});
  if (result.status !== 0) throw Error("Could not verify and inventory archive. "+(result.stderr||"").slice(-250));
  return JSON.parse(result.stdout);
}
export function cache(project) {
  const root = fs.realpathSync(project);
  if (!fs.statSync(root).isDirectory()) throw Error("Expected a project directory.");
  const base = path.join(root,".myco-diagnostics"), runs = path.join(base,"runs");
  for (const p of [base,runs]) {
    if (!fs.existsSync(p)) fs.mkdirSync(p,{mode:0o700});
    if (fs.lstatSync(p).isSymbolicLink() || !fs.statSync(p).isDirectory()) throw Error("Use a local cache directory.");
  }
  return {root,base,runs};
}
const valid = /^[\w-]{1,82}$/;
export function atomic(file, data) {
  const temp=file+"."+randomUUID()+".tmp";
  fs.writeFileSync(temp,data,{flag:"wx",mode:0o600});
  try {
    // A reader or scanner can temporarily deny replacement on Windows.
    // Retry only publication of these same bytes, never the computation.
    for (let i=0;;i++) {
      try {fs.renameSync(temp,file);break;}
      catch(e) {
        if(i>=6||!["EPERM","EBUSY","EACCES"].includes(e.code))throw e;
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,4*2**i);
      }
    }
  } finally {if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
export function readJson(file) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.size>32_000_000) throw Error("Expected a regular JSON file under 32 MB.");
  return JSON.parse(fs.readFileSync(file,"utf8").replace(/^\uFEFF/,""));
}
export function save(store,run) {
  if (!valid.test(run.id)) throw Error("Bad run id");
  run.updated = Date.now();
  atomic(path.join(store.runs,run.id+".json"),JSON.stringify(run));
}
export function get(store,id) {
  if (!id || id==="latest") id=history(store,1)[0]?.id;
  if (!id || !valid.test(id)) throw Error("No matching diagnostics run.");
  const data=readJson(path.join(store.runs,id+".json"));
  if (data.id!==id || data.schema!==1) throw Error("Unexpected run format");
  return data;
}
export function history(store,limit=24) {
  return fs.readdirSync(store.runs).filter(f=>f.endsWith(".json") && valid.test(f.slice(0,-5)))
    .map(f=>({id:f.slice(0,-5),time:fs.lstatSync(path.join(store.runs,f)).mtimeMs}))
    .sort((a,b)=>b.time-a.time).slice(0,limit);
}
export function createRun(label,mode) {
  return {schema:1,id:Date.now()+"-"+randomUUID().slice(0,8),label:label.slice(0,140),
    mode,state:"running",started:Date.now(),elapsed:0,peak:null,processes:null,cpu:null,
    samples:[],cases:[],functions:[],issues:[],coverage:false};
}
function nn(x) { return Number.isFinite(x) && x>=0; }
export function sample(run,s) {
  if (!nn(s.elapsed) || (s.memory_mib!=null && !nn(s.memory_mib)) || (s.cpu_s!=null && !nn(s.cpu_s))) throw Error("Invalid process sample");
  const prev=run.samples.at(-1);
  if (prev && s.elapsed<prev.elapsed) throw Error("Out of order sample");
  const cpu=prev && nn(prev.cpu_s) && nn(s.cpu_s) && s.elapsed>prev.elapsed ?
    Math.max(0,100*(s.cpu_s-prev.cpu_s)/(s.elapsed-prev.elapsed)):null;
  if (nn(s.memory_mib)) run.peak=Math.max(run.peak??0,s.memory_mib);
  if (nn(s.processes)) run.processes=Math.max(run.processes??0,s.processes);
  run.elapsed=s.elapsed;
  const first=run.samples[0];
  if (first && nn(first.cpu_s) && nn(s.cpu_s) && s.elapsed>first.elapsed) {
    run.cpu=s.cpu_s>=first.cpu_s?s.cpu_s-first.cpu_s:null;
  }
  run.samples.push({elapsed:s.elapsed,cpu_s:s.cpu_s??null,cpu,memory_mib:s.memory_mib??null,
    user_s:nn(s.user_s)?s.user_s:null,kernel_s:nn(s.kernel_s)?s.kernel_s:null,
    throttled_s:nn(s.throttled_s)?s.throttled_s:null,throttles:nn(s.throttles)?s.throttles:null,
    saved:Number.isFinite(s.saved)?s.saved:null,processes:s.processes??null});
  if (run.samples.length>2048) {
    run.samples=run.samples.filter((_,i)=>!(i%2));
    run.downsampled=true;
  }
}
function decode(key) {
  const m=key.replaceAll("<locals>.","").match(/^(.+):([0-9]+):(.+)$/);
  if (!m) throw Error("Invalid function key");
  return {file:m[1],line:+m[2],fn:m[1].replace(/\.py$/,"")+"."+m[3]};
}
export function analyze(run, traces, index) {
  const table=new Map(), sections=new Map();
  function ensure(key,digest,section) {
    const loc=decode(key),id=section+"/"+loc.file+":"+loc.line+":"+loc.fn;
    if (!table.has(id)) table.set(id,{...loc,section,hash:digest||null,calls:0,own:0,total:0,max:0,
      curve:[],unwinds:0,threadCpu:0,hasCpu:true,cases:0,worstMean:null,worstCase:null,worstInclusive:null,worstInclusiveCase:null,triggers:[]});
    return table.get(id);
  }
  for (const [key,sha] of Object.entries(index||{})) if (sha!==null) ensure(key,sha,key.startsWith("solve.py:")?"supervisor":"worker");
  run.coverage=!!index;
  let offset = 0;
  for (const [i,d] of traces.entries()) {
    const name=String(d.case??d.seed??i+1).slice(0,120);
    if (!Array.isArray(d.profiles) || !d.profiles.length) throw Error("Missing profiles for "+name);
    if (d.archive!==run.archive || d.slug!==run.slug) throw Error("Separate different builds and problem families.");
    if (d.mode && traces[0].mode && d.mode!==traces[0].mode) throw Error("Keep direct tests separate from scheduled runs.");
    const counts=new Map();
    let events=0,saved=0,declined=0;
    for (const p of d.profiles) {
      if (!p.calls || typeof p.calls!=="object") throw Error("Missing call counters");
      const section=p.name==="solve.py"?"supervisor":"worker";
      if (p.errors?.length || p.pending?.length) run.issues.push({case:name,type:"Incomplete trace",source:section,count:(p.errors?.length||0)+(p.pending?.length||0)});
      if (p.inventory) {
        run.coverage=true;
        for (const [key,hash] of Object.entries(p.inventory)) ensure(key,hash,section);
      }
      for (const [key,vec] of Object.entries(p.calls)) {
        const normalized=key.replaceAll("<locals>.","");
        if (!Array.isArray(vec)||vec.length<6||!vec.slice(0,6).every(nn)) throw Error("Invalid timing counters");
        const inv=index||p.inventory;
        if (inv?.[normalized]===null) continue;
        if (inv && !Object.hasOwn(inv,normalized)) {
          // Class bodies appear as PY_START events but are absent from the function inventory.
          const pos=decode(normalized);
          if (!Object.keys(inv).some(k=>k.startsWith(pos.file+":")&&decode(k).fn.startsWith(pos.fn+"."))) {
            run.issues.push({case:name,type:"Unmatched trace",source:normalized,count:vec[0]});
          }
          continue;
        }
        const row=ensure(normalized,inv?.[normalized],section);
        const n=counts.get(row)||[0,0,0];
        n[0]+=vec[0]; n[1]+=vec[3]/1e6; n[2]+=vec[2]/1e6;
        counts.set(row,n);
        const points=p.curves?.[key];
        if (Array.isArray(points) && nn(p.period)) {
          for (const [slot,own,cpu,count] of points) {
            if (![slot,own,cpu,count].every(nn)) throw Error("Invalid time bin");
            row.curve.push([i,slot*p.period/1e9,own/1e6,cpu/1e6,count,p.period/1e9]);
          }
        }
        row.unwinds+=vec[5];
        if (nn(vec[6])) row.threadCpu+=vec[6]/1e6;
        else row.hasCpu=false;
        row.max=Math.max(row.max,vec[4]/1e6);
      }
      for (const [kind,file,fn,loc,type,count] of p.caught||[]) {
        if (!nn(count)) throw Error("Invalid exception count");
        run.issues.push({case:name,type:String(type),kind:String(kind),source:file+" · "+fn+" @ "+loc,count});
        events+=count;
      }
      saved+=p.commits?.saved||0;
      declined+=p.commits?.declined||0;
    }
    for (const [r,[n,own,total]] of counts) {
      r.calls+=n; r.own+=own; r.total+=total;
      if (n) {
        r.cases++;
        if (r.worstMean===null || own/n>r.worstMean) { r.worstMean=own/n; r.worstCase=name; }
        if (r.worstInclusive===null || total/n>r.worstInclusive) { r.worstInclusive=total/n; r.worstInclusiveCase=name; }
      }
      sections.set(r.section,(sections.get(r.section)||0)+own);
    }
    const elapsed=d.elapsed??0;
    if (!nn(elapsed)) throw Error("Invalid elapsed time");
    const points=d.samples||[];
    const sub=createRun(name,"case");
    for (const s of points) sample(sub,s);
    if (traces.length===1 && !run.samples.length) Object.assign(run,{samples:sub.samples,peak:sub.peak,cpu:sub.cpu,processes:sub.processes});
    if (sub.peak!=null) run.peak=Math.max(run.peak??0,sub.peak);
    run.cases.push({name,elapsed,cost:Number.isFinite(d.cost)?d.cost:null,saved,declined,events,
      childPeak:nn(d.peak_kib)?d.peak_kib/1024:null,
      input:typeof d.input_hash==="string"?d.input_hash:null,mode:d.mode||"trace",peak:sub.peak,cpu:sub.cpu,
      firstSave:points.find(s=>Number.isFinite(s.saved))?.elapsed??null,
      samples:traces.length>1?sub.samples:undefined});
    offset+=elapsed;
  }
  run.elapsed=offset;
  if (traces.length>1) run.cpu=run.cases.every(c=>c.cpu!=null)?run.cases.reduce((s,c)=>s+c.cpu,0):null;
  run.functions=Array.from(table.values()).sort((a,b)=>b.own-a.own);
  let rank=0;
  for (const row of run.functions) {
    row.mean=row.calls?row.own/row.calls:null;
    row.inclusive=row.calls?row.total/row.calls:null;
    row.share=row.calls&&sections.get(row.section)?100*row.own/sections.get(row.section):null;
    if (!row.hasCpu || !row.calls) row.threadCpu=null;
    row.wait=row.threadCpu==null?null:Math.max(0,row.own-row.threadCpu);
    const t=row.triggers;
    if (row.wait>=10 && row.wait>=.5*row.own) t.push("Wait candidate");
    if (!row.calls) t.push("Unmeasured");
    if (row.mean>=.9) t.push("Own ≥ 0.9 ms");
    if (row.inclusive>=.9) t.push("Inclusive ≥ 0.9 ms");
    if (row.worstMean>=.9) t.push("Case own ≥ 0.9 ms");
    if (row.worstInclusive>=.9) t.push("Case inclusive ≥ 0.9 ms");
    if (row.share>=1) t.push("Share ≥ 1%");
    if (row.calls>=100000) t.push("100k calls");
    if (row.unwinds) t.push("Unwind");
    if (row.section==="worker" && row.calls && ++rank<=5) t.push("Top five");
  }
  return run;
}
export function compare(before,after) {
  const map=new Map(before.functions.map(r=>[r.section+"/"+r.fn,r]));
  const rows=[];
  for (const r of after.functions) {
    const a=map.get(r.section+"/"+r.fn);
    if (!a) continue;
    rows.push({fn:r.fn,section:r.section,source:a.hash && r.hash ? a.hash===r.hash?"same file":"file changed":"unknown",
      before:a.mean,after:r.mean,deltaMs:a.calls&&r.calls?r.mean-a.mean:null,callsBefore:a.calls,callsAfter:r.calls});
  }
  const matched=before.cases.length>0 && before.cases.length===after.cases.length &&
    before.cases.every((r,i)=>r.input && r.input===after.cases[i].input && r.mode===after.cases[i].mode);
  return {before:before.id,after:after.id,matched:Boolean(matched && before.slug===after.slug),
    elapsedDelta:after.elapsed-before.elapsed,rows:rows.sort((a,b)=>Math.abs(b.deltaMs??0)-Math.abs(a.deltaMs??0))};
}
