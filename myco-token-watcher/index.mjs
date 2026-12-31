import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {workspace,hash,check} from '../myco-hub/core.mjs';
import {prepareWindows,stamp} from './windows.mjs';
export {locate} from './windows.mjs';
const extensions=new Set('md txt csv html htm json jsonl ndjson js cjs mjs ts tsx jsx py log tex srt vtt sql xml svg css tsv yml yaml lean toml ps1 c h cpp rs go java sh rst'.split(' '));
const excluded=new Set(['.git','node_modules','work','__pycache__','.venv','venv','.myco','.mycomap','.project-cache','.lookup-cache','.cache']);
const name='.myco-hub/token-watcher',limit=32*1024*1024;
export function count(rows){
 const result=spawnSync(process.env.MYCO_MATH_PYTHON||'python',['-I','-B','-X','utf8',fileURLToPath(new URL('./count.py',import.meta.url))],
  {input:JSON.stringify(rows),encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,timeout:600000});
 if(result.status!==0)throw Error(result.error?.message||result.stderr.trim().split('\n').at(-1)||'Tokenizer failed');
 return JSON.parse(result.stdout);
}
export const encoding='o200k_base/utf8-sig/ordinary-v1';
export function inventory(w,threshold,only=[]){
 const inputs=[],excludedDirs=[],unmeasured=[];
 let small=0,other=0;
 function file(rel,explicit=false){
  if(!explicit&&!extensions.has(path.extname(rel).slice(1).toLowerCase())){other++;return}
  const src=w.local(rel),st=fs.statSync(src);
  check(st.isFile(),'Expected a file');
  if(st.size<=threshold){small++;return}
  if(st.size>limit){unmeasured.push({file:rel,reason:'over 32 MiB'});return}
  inputs.push({rel,src,bytes:st.size,stamp:stamp(fs.statSync(src,{bigint:true}))});
 }
 function walk(dir){
  const entries=fs.readdirSync(dir?w.local(dir):w.root,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'));
  for(const entry of entries){
   const rel=dir?dir+'/'+entry.name:entry.name;
   try{
    if(entry.isSymbolicLink()){excludedDirs.push(rel);continue}
    if(entry.isDirectory()){
     if(excluded.has(entry.name)||entry.name.startsWith('.myco-'))excludedDirs.push(rel);else walk(rel)
    }else if(entry.isFile())file(rel);
   }catch{unmeasured.push({file:rel,reason:'unreadable or unsupported path'})}
  }
 }
 if(only.length)for(const q of new Set(only))file(q,true);else walk('');
 return {inputs,excludedDirs,unmeasured,small,other};
}
export function scan(folder,{threshold=100000,only=[],counter=count,force=false,incremental=false}={}){
 check(Number.isSafeInteger(threshold)&&threshold>0,'Threshold must be a positive integer');
 const w=workspace(folder),stamps=new Map(),seen=new Map(),files=[],prev=new Map(),fast=new Map();
 const latest=w.local(name+'/latest.json');
 if(!force&&fs.existsSync(latest)){
  let old;
  try{
    const receipt=w.json(name+'/integrity.json');
    const bytes=w.read(name+'/latest.json');
    if(hash(bytes)===receipt.digests['latest.json'])old=JSON.parse(bytes);
  }catch{ /* replace damaged survey */ }
  if(old?.encoding===encoding&&Array.isArray(old.measured)){
   for(const r of old.measured)if(Number.isSafeInteger(r.tokens)&&r.tokens>=0&&/^[a-f0-9]{64}$/.test(r.sha256)){
    prev.set(r.sha256,r.tokens);
    if(incremental)for(const rel of r.paths)fast.set(rel,{stamp:old.stamps?.[hash(rel)],sha256:r.sha256});
   }
  }
 }
 const {inputs,excludedDirs,unmeasured,small,other}=inventory(w,threshold,only);
 let hashed=0,reused=0;
 for(const {rel,src,bytes,stamp:before} of inputs){
  const old=fast.get(rel);let sha256;
  if(old?.stamp===before){sha256=old.sha256;reused++}
  else{
   try{
    const b=w.read(rel);sha256=hash(b);hashed++;
    check(stamp(fs.statSync(src,{bigint:true}))===before&&b.length===bytes,'Changed during survey');
   }catch{unmeasured.push({file:rel,reason:'changed or unreadable during survey'});continue}
  }
  stamps.set(rel,before);
  if(!seen.has(sha256))seen.set(sha256,{file:src,sha256,bytes,paths:[]});
  seen.get(sha256).paths.push(rel);
 }
 const all=[...seen.values()],fresh=all.filter(x=>!prev.has(x.sha256));
 const counts=fresh.length?counter(fresh.map(({file,bytes,sha256})=>({file,bytes,sha256}))):[];
 check(counts.length===fresh.length,'Tokenizer returned incomplete results');
 fresh.forEach((x,i)=>prev.set(x.sha256,counts[i]));
 for(const {paths,sha256,bytes} of all){
  const tokens=prev.get(sha256);
  if(!Number.isSafeInteger(tokens)||tokens<0){for(const f of paths)unmeasured.push({file:f,reason:'changed or invalid UTF-8 text'});continue}
  files.push({paths,sha256,bytes,tokens});
 }
 files.sort((a,b)=>b.tokens-a.tokens||a.sha256.localeCompare(b.sha256));
 const hits=files.filter(r=>r.tokens>threshold);
 const report={schema:1,encoding,stamps:Object.fromEntries([...stamps].map(([k,v])=>[hash(k),v])),hashed,reused,scope:only.length?'selected':'project',threshold,rule:'strictly greater',generated:new Date().toISOString(),
  state:unmeasured.length?'incomplete':'checked',smallByByteBound:small,otherExtensions:other,excludedDirs,unmeasured,measured:files,uniqueOver:hits.length,pathsOver:hits.reduce((s,r)=>s+r.paths.length,0),fresh:fresh.length};
 w.local(name,true);const guard=w.local(name+'/.gitignore');
 if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
 check(fs.readFileSync(guard,'utf8').trim()==='*','Cache guard required');
 if(!only.length){
  report.windows=prepareWindows(w,hits,stamps,force);
  if(report.windows.skipped)report.state='incomplete';
 }
 w.save(name,only.length?'selected.json':'latest.json',report);
 if(!only.length){
   const digests={};
   for(const file of ['latest.json','windows.json','blocks.json'])digests[file]=hash(w.read(name+'/'+file));
   w.save(name,'integrity.json',{schema:1,digests});
 }
 return report;
}
