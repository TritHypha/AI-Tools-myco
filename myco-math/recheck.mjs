/** Read-only numerical change planning. Never loads code named by a project. */
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {workspace,hash,digest,check,label} from '../myco-hub/core.mjs';
import {analyze as impact} from '../myco-impact/index.mjs';

const validHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const paths = ['pass.mjs','occurrences.mjs','index.mjs','../myco-numerics/stress.mjs',
  '../myco-numerics/binary32.mjs','../myco-numerics/index.mjs','../myco-hub/core.mjs'];
const toolHashes=()=>Object.fromEntries(paths.map(k=>[k,hash(readFileSync(new URL(k,import.meta.url)))]));
const token=(...xs)=>JSON.stringify(xs);
const normalize=p=>label(p).replaceAll('\\','/');

export function recheck(project,key,{changed=[],equations=[],candidates=[],all=false}={}){
  check(validHash(key),'Supply the full ledger digest');
  const ws=workspace(project);
  const {stamp,...body}=ws.json('.myco-records/math-passes/'+key+'.json');
  check(stamp===key&&digest(body)===key&&body.version===1,'Ledger integrity check failed');
  check([changed,equations,candidates].every(Array.isArray)&&typeof all==='boolean','Invalid plan options');
  const {records,manifest}=body;
  const actual=new Map(),missing=[],drift=[],unmapped=[];
  const registered=new Set(body.files.map(([file])=>normalize(file)));
  const observed=p=>{
    const file=normalize(p);
    if(!actual.has(file))actual.set(file,hash(ws.read(file)));
    return actual.get(file);
  };
  for(const [file,expected] of body.files){
    try{if(observed(file)!==expected)drift.push(file);}
    catch{missing.push(file);}
  }
  const current=toolHashes();
  const engines=[...new Set([...Object.keys(current),...Object.keys(body.tools)])]
    .filter(k=>current[k]!==body.tools[k]);
  const requested=new Set(changed.map(normalize));
  for(const p of requested)check(registered.has(p),'Unknown path in ledger: '+p);
  const substitutions=[],byTarget=new Set();
  for(const entry of candidates){
    const record=records.find(x=>x.id===entry.id);
    check(record&&!byTarget.has(entry.id),'Unknown or duplicate candidate target');
    byTarget.add(entry.id);
    const path=normalize(entry.file),sha256=observed(path);
    const different=sha256!==record.sourceHash;
    substitutions.push({id:entry.id,path,sha256,different});
    if(different)requested.add(normalize(record.source));
  }
  const changedPaths=new Set([...requested,...drift.map(normalize),...missing.map(normalize)]);
  const staleManifest=changedPaths.has(normalize(manifest));
  const full=all||staleManifest||engines.some(k=>k!=='occurrences.mjs');
  const edges=[],starts=[],tests=[],lookup=new Map(),keys=new Set(),usedPaths=new Set();
  for(const rec of records){
    const files=[rec.source,rec.evidence,...rec.dependencies.map(d=>d[0])].map(normalize);
    const owner=token('record',rec.id);
    if(full||rec.state!=='checked')starts.push(owner);
    for(const file of files){
      edges.push([owner,token('file',file)]);
      usedPaths.add(file);
    }
    for(const row of rec.rows){
      const unit=token('check',rec.id,row.case,row.test);
      check(!lookup.has(unit),'Ambiguous recorded test');
      lookup.set(unit,{rec,row});tests.push(unit);
      edges.push([unit,owner]);
      // Link only via recorded formula or numerical reference identities.
      // A related case never fans out to every other formula in its source.
      for(const k of [row.equationHash,row.familyHash].filter(Boolean)){
        keys.add(k);
        edges.push([unit,token('formula',k)]);
        if(changedPaths.has(normalize(rec.source)))starts.push(token('formula',k));
      }
    }
  }
  for(const p of changedPaths){
    starts.push(token('file',p));
    if(!usedPaths.has(p)&&p!==normalize(manifest))unmapped.push(p);
  }
  for(const k of equations){
    check(validHash(k)&&keys.has(k),'Unknown equation or family hash');
    starts.push(token('formula',k));
  }
  const selected=starts.length?impact({edges,changed:[...new Set(starts)],tests}).tests:[];
  const actions=new Map();
  for(const unit of selected){
    const {rec,row}=lookup.get(unit);
    if(!actions.has(rec.id))actions.set(rec.id,{id:rec.id,source:rec.source,action:'replay-model',cases:[],checks:0});
    const task=actions.get(rec.id);
    // Re-run compiled producers for observations. Replaying an old sample alone is insufficient.
    if(row.kind==='observed')task.action='remeasure';
    task.cases.push(row.case);task.checks++;
  }
  const jobs=[...actions.values()].map(x=>({...x,cases:[...new Set(x.cases)].sort()}));
  const needsIndex=unmapped.length>0||engines.includes('occurrences.mjs')||staleManifest;
  const blocked=missing.length>0||staleManifest||engines.length>0;
  const state=blocked?'review-required':jobs.length?'rerun':needsIndex?'reindex':'unchanged';
  return {version:1,ledger:key,state,needsIndex,missing,drift,engines,unmapped,substitutions,
    checks:selected.length,total:tests.length,jobs};
}
export function compact(plan){
  return {...plan,jobs:plan.jobs.map(({cases,...x})=>({...x,cases:cases.length}))};
}
function main(args){
  const usage='node myco-math/recheck.mjs PROJECT LEDGER_HASH [--changed FILE] [--candidate RECORD FILE] [--equation HASH] [--all] [--full]';
  if(args.length===1&&args[0]==='--help'){console.log(usage);return;}
  const project=args.shift(), key=args.shift();
  check(project&&key,usage);
  const options={changed:[],equations:[],candidates:[],all:false};
  let full=false;
  while(args.length){
    const arg=args.shift();
    if(arg==='--changed'&&args.length)options.changed.push(args.shift());
    else if(arg==='--equation'&&args.length)options.equations.push(args.shift());
    else if(arg==='--candidate'&&args.length>=2)options.candidates.push({id:args.shift(),file:args.shift()});
    else if(arg==='--all')options.all=true;
    else if(arg==='--full')full=true;
    else throw new Error(usage);
  }
  const result=recheck(project,key,options);
  console.log(JSON.stringify(full?result:compact(result),null,2));
  process.exitCode=result.state==='unchanged'?0:1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}
}
