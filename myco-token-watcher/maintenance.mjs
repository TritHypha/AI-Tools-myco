import fs from 'node:fs';
import {workspace,hash,check} from '../myco-hub/core.mjs';
import {inventory,scan,encoding} from './index.mjs';

const dir='.myco-hub/token-watcher/';
const clean=/^[a-f0-9]{64}$/;
const required=['latest.json','windows.json','blocks.json'];
function validate(w){
 const problems=[];
 const exists=f=>fs.existsSync(w.local(dir+f));
 if(!exists('integrity.json')&&!required.some(exists))return {problems,missing:true};
 let receipt;
 try{
   receipt=w.json(dir+'integrity.json');
   check(receipt.schema===1&&receipt.digests,'receipt');
 }catch{return {problems:['integrity.json missing or unreadable']}}
 for(const f of required){
   try{if(hash(w.read(dir+f))!==receipt.digests[f])problems.push(f+' digest mismatch')}
   catch{problems.push(f+' missing or unreadable')}
 }
 if(exists('offsets.json')){
  try{
    const q=w.json(dir+'offsets.json');
    check(q.schema===1&&Array.isArray(q.items)&&q.items.length<=128&&q.items.every(x=>
      Array.isArray(x)&&x.length===2&&clean.test(x[0])&&Number.isSafeInteger(x[1])&&x[1]>=0),'offsets');
  }catch{problems.push('offsets.json invalid')}
 }
 if(problems.length)return {problems};
 try{
   const report=w.json(dir+'latest.json'),map=w.json(dir+'windows.json'),packed=w.json(dir+'blocks.json');
   check(report.encoding===encoding&&report.scope==='project'&&report.stamps&&Array.isArray(report.measured),'survey format');
   check(map.schema===2&&map.block===8192&&packed.slice(0,64)===map.generation&&hash(packed.slice(64))===map.generation,'block map');
   const ids=new Set();
   for(const f of report.measured){
    check(clean.test(f.sha256)&&Number.isSafeInteger(f.tokens)&&f.tokens>=0,'invalid count');
    if(f.tokens<=report.threshold)continue;
    for(const rel of f.paths){
     const key=hash(rel.replaceAll('\\','/')),r=map.files[key];
     if(!r&&report.windows.skipped)continue;
     check(r?.digest===f.sha256&&r.stamp===report.stamps[hash(rel)],'broken path binding');
     ids.add(key);
    }
    const obj=map.objects[f.sha256];
    if(!obj&&report.windows.skipped)continue;
    check(obj.bytes===f.bytes&&Number.isSafeInteger(obj.offset)&&obj.offset>=0&&
      obj.offset+64*Math.ceil(f.bytes/map.block)<=packed.length-64,'missing digest range');
   }
   check(ids.size===Object.keys(map.files).length&&ids.size===report.windows.paths,'unresolved path mapping');
   return {report,problems};
 }catch{return {problems:['inconsistent survey or block map']}}
}
export function track(folder,{deep=false}={}){
 const w=workspace(folder),{report,problems,missing}=validate(w);
 const out={scope:'large-text',verification:deep?'content':'metadata',problems};
 if(!report)return {...out,state:missing?'missing':'damaged'};
 const {inputs,unmeasured}=inventory(w,report.threshold);
 const prior=new Map(report.measured.flatMap(r=>r.paths.map(rel=>[rel,r.sha256])));
 const changes={added:0,changed:0,removed:0,unavailable:unmeasured.length};
 let checked=0;
 for(const {rel,stamp} of inputs){
   if(!prior.has(rel)){changes.added++;continue}
   const expected=prior.get(rel);prior.delete(rel);
   let changed=stamp!==report.stamps[hash(rel)];
   if(deep){
    try{const actual=hash(w.read(rel));checked++;if(actual!==expected)changed=true}
    catch{changes.unavailable++;continue}
   }
   if(changed)changes.changed++;
 }
 for(const x of unmeasured)prior.delete(x.file);
 changes.removed=prior.size;
 const state=changes.unavailable||report.state!=='checked'?'incomplete':
   changes.added+changes.changed+changes.removed?'stale':deep?'verified':'unchanged';
 return {...out,state,threshold:report.threshold,paths:report.pathsOver,unique:report.uniqueOver,
   checked,changes,generated:report.generated};
}
export function refresh(folder,{threshold,force=false,counter}={}){
 const w=workspace(folder),old=validate(w);
 const recover=old.problems.length>0;
 if(old.problems.includes('offsets.json invalid'))w.save(dir.slice(0,-1),'offsets.json',{schema:1,items:[]});
 const r=scan(folder,{threshold:threshold??old.report?.threshold??100000,counter,incremental:true,force:force||recover});
 return {scope:'large-text',state:r.state,threshold:r.threshold,paths:r.pathsOver,unique:r.uniqueOver,
   hashed:r.hashed,reused:r.reused,tokenized:r.fresh,windows:r.windows,recovered:old.problems};
}
export function main(mode,args=process.argv.slice(2)){
 const help='myco-cache-'+mode+' PROJECT '+(['index','refresh'].includes(mode)?'[--threshold N] [--fresh]':'[--deep]')+' [--json]';
 try{
  const [folder,...flags]=args;
  if(folder==='--help'){console.log(help);return}
  const write=mode==='index'||mode==='refresh';
  check(folder&&!folder.startsWith('--'),help);
  let json=false,deep=false,threshold,force=mode==='index';
  while(flags.length){
    const f=flags.shift();
    if(f==='--json')json=true;
    else if(!write&&f==='--deep')deep=true;
    else if(write&&f==='--fresh')force=true;
    else if(write&&f==='--threshold'&&/^\d+$/.test(flags[0]))threshold=Number(flags.shift());
    else throw Error(help);
  }
  const r=write?refresh(folder,{force,threshold}):track(folder,{deep:deep||mode==='corruption-finder'});
  if(json||mode==='error-reporter')console.log(JSON.stringify(r));
  else{
    console.log('Large-text cache ·',r.state,'·',write?'refresh':r.verification);
    if(r.paths!==undefined)console.log(r.paths,'paths ·',r.unique,'distinct · threshold',r.threshold);
    if(write)console.log(r.hashed,'hashed ·',r.reused,'metadata reuses ·',r.tokenized,'tokenized ·',r.windows.built,'maps built ·',r.windows.skipped,'skipped');
    if(r.changes)console.log(r.changes);
    for(const reason of r.problems??r.recovered??[])console.log(reason);
  }
  if(['missing','stale'].includes(r.state))process.exitCode=1;
  if(['incomplete','damaged'].includes(r.state))process.exitCode=2;
 }catch(e){console.error('ERROR',e.message);process.exitCode=2}
}
