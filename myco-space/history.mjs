import fs from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {id,hash,check} from '../myco-hub/core.mjs';

const directory='.myco-space/history';
const target=(w,key)=>w.local(directory+'/'+id(key)+'.json.gz');
const limit=128*1024*1024;
export function history(w){
  const dir=w.local(directory);
  if(!fs.existsSync(dir))return [];
  return fs.readdirSync(dir).filter(n=>n.endsWith('.json.gz')).map(n=>{
    const key=n.slice(0,-8),s=fs.statSync(target(w,key));
    return {key,bytes:s.size,saved:s.mtime.toISOString()};
  }).sort((a,b)=>b.saved.localeCompare(a.saved));
}
export function prepare(w,{save,compare,incremental,hashDir}){
  if(save!==undefined)check(!fs.existsSync(target(w,save)),'Snapshot already exists. Choose a new name.');
  if(hashDir!==undefined){
    check(!hashDir.includes('\\')&&!/^(\.git|\.myco-space)(\/|$)/i.test(hashDir)&&fs.statSync(w.local(hashDir)).isDirectory(),'Choose a project-relative directory using /');
  }
  check(!incremental||compare&&hashDir,'Incremental mode requires --compare and --hash-dir');
  if(compare===undefined)return null;
  const file=target(w,compare);
  check(fs.statSync(file).size<=limit,'Snapshot too large');
  const data=JSON.parse(gunzipSync(fs.readFileSync(file),{maxOutputLength:limit}).toString('utf8'));
  check(data.schema===1&&data.root===hash(w.root)&&data.key===compare&&Array.isArray(data.files),'Snapshot is for another project or schema');
  check(!incremental||data.hashDir===hashDir,'Incremental scope must match the baseline');
  return data;
}
export function saveSnapshot(w,key,r){
  const bytes=Buffer.from(JSON.stringify({schema:1,root:hash(w.root),key,generated:r.generated,
    preview:r.preview,skipped:r.skipped,hashDir:r.hashing?.directory,files:r.files}));
  check(bytes.length<=limit,'Snapshot too large');
  w.local(directory,true);
  fs.writeFileSync(target(w,key),gzipSync(bytes),{flag:'wx'});
}

const stamp=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs,s.birthtimeNs].join(':');
export function fingerprints(w,files,opts,prior){
  if(!opts.hashDir)return;
  const old=new Map(opts.incremental?prior.files.map(f=>[f.file,f]):[]);
  const info={directory:opts.hashDir,incremental:!!opts.incremental,read:0,reused:0,readBytes:0,reusedBytes:0};
  const buf=Buffer.allocUnsafe(256*1024);
  for(const f of files){
    if(!f.file.startsWith(opts.hashDir+'/'))continue;
    const p=w.local(f.file),s=fs.lstatSync(p,{bigint:true});
    check(s.isFile()&&s.size===BigInt(f.bytes),'File changed during scan');
    f.stamp=stamp(s);
    const cached=old.get(f.file);
    if(s.ino!==0n&&cached?.stamp===f.stamp&&/^[a-f0-9]{64}$/.test(cached.sha256)){
      f.sha256=cached.sha256;info.reused++;info.reusedBytes+=f.bytes;continue;
    }
    const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
    try{
      check(stamp(fs.fstatSync(fd,{bigint:true}))===f.stamp,'File replaced during scan');
      const h=createHash('sha256');
      let n,total=0;
      while((n=fs.readSync(fd,buf,0,buf.length,null))>0){h.update(buf.subarray(0,n));total+=n;}
      check(total===f.bytes&&stamp(fs.fstatSync(fd,{bigint:true}))===f.stamp,'File changed during hashing');
      f.sha256=h.digest('hex');info.read++;info.readBytes+=total;
    }finally{fs.closeSync(fd);}
  }
  check(info.read+info.reused>0,'No regular files in hash scope');
  return info;
}

export function changes(prior,current){
  const before=new Map(prior.files.map(f=>[f.file,f]));
  const rows=[];
  function obscured(skipped){
    const paths=new Set(skipped.map(([file])=>file));
    return file=>{
      while(file){
        if(paths.has(file))return true;
        const i=file.lastIndexOf('/');
        if(i<0)break;
        file=file.slice(0,i);
      }
      return false;
    };
  }
  const previouslyHidden=obscured(prior.skipped),nowHidden=obscured(current.skipped);
  let comparable=0;
  const push=(kind,file,a,b)=>rows.push({kind,file,before:a?.bytes??null,after:b?.bytes??null,delta:(b?.bytes??0)-(a?.bytes??0)});
  for(const f of current.files){
    const a=before.get(f.file);
    if(!a){push(previouslyHidden(f.file)?'newly visible':'added',f.file,null,f);continue;}
    before.delete(f.file);
    const both=a.sha256&&f.sha256;
    if(both)comparable++;
    const kinds=[];
    if(a.bytes!==f.bytes)kinds.push('resized');
    else if(both&&a.sha256!==f.sha256)kinds.push('content');
    if(a.git!==f.git||a.rule!==f.rule||a.action!==f.action||a.reason!==f.reason)kinds.push('classification');
    if(kinds.length)push(kinds.join(' + '),f.file,a,f);
  }
  for(const f of before.values())push(nowHidden(f.file)?'no longer visible':'removed',f.file,f,null);
  rows.sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta)||a.file.localeCompare(b.file));
  const skipped=prior.skipped.length+current.skipped.length;
  return {baseline:prior.key,generated:prior.generated,modeChanged:prior.preview!==current.preview,
    previousSkipped:prior.skipped.length,currentSkipped:current.skipped.length,partial:skipped>0,
    comparable,netBytes:rows.reduce((n,f)=>n+f.delta,0),rows};
}
