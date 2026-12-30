import fs from 'node:fs';
import path from 'node:path';
import {sha} from './core.mjs';

function checkedFile(root,name) {
  if(!name||path.isAbsolute(name))throw Error("Path must be project relative");
  const file=fs.realpathSync(path.resolve(root,name)), rel=path.relative(root,file);
  if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw Error("Outside project");
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>64*1024*1024)throw Error("Expected regular file under 64 MiB");
  return fs.readFileSync(file);
}

export function inspectPanels(manifest) {
  const errors=[],warnings=[],seen=new Set(),inputs=new Set(),plan=new Map();
  const counts={};
  for(const row of manifest.expected){
    if(!row.key||!row.input||!row.panel||!row.task||![1,-1].includes(row.direction))errors.push("Invalid plan entry");
    if(plan.has(row.key))errors.push("Duplicate plan key "+row.key);
    if(inputs.has(row.input))errors.push("Duplicate or overlapping input "+row.key);
    plan.set(row.key,row);inputs.add(row.input);
    if(!Number.isInteger(row.priorUses)||row.priorUses<0)errors.push("Missing history "+row.key);
    if(row.panel==="blind"&&row.priorUses!==0)errors.push("Reused blind input "+row.key);
    counts[row.panel]??={planned:0,complete:0,reused:0,better:0,tied:0,worse:0};
    const p=counts[row.panel];p.planned++;if(row.priorUses>0)p.reused++;
  }
  if(!plan.size)errors.push("No planned cases");
  for(const row of manifest.results){
    const ref=plan.get(row.key);
    if(!ref||seen.has(row.key)){errors.push("Unexpected or repeated case "+row.key);continue;}
    seen.add(row.key);
    if(ref.input!==row.input||ref.task!==row.task||manifest.archive!==row.archive||manifest.baseline!==row.baseline||
      row.status!==0||row.replayed!==true||!Number.isFinite(row.before)||!Number.isFinite(row.after)){
      errors.push("Unverified or stale case "+row.key);continue;
    }
    const v=(row.after-row.before)*ref.direction;
    const p=counts[ref.panel];p.complete++;p[v>0?"better":v<0?"worse":"tied"]++;
  }
  for(const k of plan.keys())if(!seen.has(k))errors.push("Missing result "+k);
  for(const [group,p] of Object.entries(counts)){
    if(p.reused&&group!=="score")warnings.push(group+" · "+p.reused+" reused inputs. Treat as regression evidence.");
    if(p.worse)warnings.push(group+" · "+p.worse+" individual outcomes worsened");
  }
  if(!counts.blind?.complete)warnings.push("No independent blind panel");
  else if(counts.score?.better&&!counts.blind.better)warnings.push("Scoring improvements did not repeat on new cases. Possible tuning bias.");
  return {counts,errors,warnings};
}

export function verifyBundle(store,pin,archive){
  const buf=checkedFile(store.root,pin.file);
  if(sha(buf)!==pin.sha)throw Error("Benchmark manifest changed since registration");
  const data=JSON.parse(buf.toString("utf8"));
  const outcome=inspectPanels(data);
  if(data.archive!==archive||!archive||!data.baseline||data.baseline===archive)outcome.errors.push("Wrong candidate or reference");
  const files=Object.entries(data.files||{});
  if(!files.length)outcome.errors.push("No evidence files");
  for(const [key,hash] of files){
    try{
      if(sha(checkedFile(store.root,key))!==hash)outcome.errors.push("Changed file "+key);
    }catch{outcome.errors.push("Missing or inaccessible file "+key);}
  }
  return {...outcome,files:files.length,history:data.history};
}
