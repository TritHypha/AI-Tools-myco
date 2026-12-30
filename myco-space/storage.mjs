import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {workspace,check,hash} from '../myco-hub/core.mjs';
import {render} from './report.mjs';

const location=(w,name)=>w.local('.myco-space/'+name);
const limit=128*1024*1024;
const read=(w,name)=>{
  const p=location(w,name);
  check(fs.statSync(p).size<=limit,'Oversize report');
  return fs.readFileSync(p);
};
function atomic(w,name,bytes){
  const dest=location(w,name),tmp=dest+'.'+randomUUID();
  fs.writeFileSync(tmp,bytes,{flag:'wx'});
  try{fs.renameSync(tmp,dest);}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
function state(w){
  const file=location(w,'writer.lock');
  if(!fs.existsSync(file))return '';
  const pid=Number(read(w,'writer.lock').toString());
  check(Number.isSafeInteger(pid)&&pid>0,'Invalid writer lock');
  try{process.kill(pid,0);return 'running';}
  catch(e){return e.code==='ESRCH'?'interrupted':'running';}
}
function complete(w){
  const bytes=gunzipSync(read(w,'completed.json.gz'),{maxOutputLength:limit});
  const r=JSON.parse(bytes);
  check(r.schema===1&&r.owner===hash(w.root)&&/^[a-f0-9-]{36}$/.test(r.scanId)
    &&new Date(r.generated).toISOString()===r.generated&&typeof r.preview==='boolean'
    &&Array.isArray(r.files)&&Array.isArray(r.skipped)&&r.totals&&Array.isArray(r.history),'Invalid completed report');
  return r;
}
function writePair(w,r,commit){
  const json=JSON.stringify(r);
  check(Buffer.byteLength(json)<=limit,'Report exceeds 128 MiB');
  const html=render(r);
  const canonical=commit?gzipSync(json):null;
  // Allocate and write both exports before replacing either. The compressed
  // record is the commit point and can regenerate both files after a crash.
  const staged=[];
  try{
    for(const [name,bytes] of [['inventory.json',json],['index.html',html],...(commit?[['completed.json.gz',canonical]]:[])]){
      const dest=location(w,name),temp=dest+'.'+randomUUID();
      const fd=fs.openSync(temp,'wx');
      staged.push([temp,dest]);
      try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
    }
    for(const [temp,dest] of staged)fs.renameSync(temp,dest);
  }finally{
    for(const [temp] of staged)if(fs.existsSync(temp))fs.unlinkSync(temp);
  }
}
export function refresh(w,opts,build){
  const lock=location(w,'writer.lock');
  if(opts.recover&&state(w)==='interrupted')fs.unlinkSync(lock);
  fs.writeFileSync(lock,String(process.pid),{flag:'wx'});
  try{
    atomic(w,'refresh.json',JSON.stringify({status:'pending'}));
    const r=opts.recover?complete(w):{...build(),scanId:randomUUID(),owner:hash(w.root)};
    writePair(w,r,!opts.recover);
    atomic(w,'refresh.json',JSON.stringify({status:opts.recover?'restored':'complete',scanId:r.scanId}));
    return r;
  }catch(e){
    // An I/O error can occur between the two convenience-file renames.
    // Restore any replaced file from the last committed generation if possible.
    if(!opts.recover&&fs.existsSync(location(w,'completed.json.gz'))){
      try{
        const previous=complete(w);
        for(const [name,data] of [['inventory.json',JSON.stringify(previous)],['index.html',render(previous)]]){
          try{if(!fs.existsSync(location(w,name))||hash(read(w,name))!==hash(data))atomic(w,name,data);}catch{}
        }
      }catch{}
    }
    try{atomic(w,'refresh.json',JSON.stringify({status:'failed'}));}catch{}
    throw e;
  }finally{fs.unlinkSync(lock);}
}
const number=n=>{check(Number.isSafeInteger(n)&&n>=0,'Bad count');return n;};
export function spaceSummary(folder,now=Date.now()){
  try{
    const w=workspace(folder);
    if(!fs.existsSync(w.local('.myco-space')))return {status:'missing'};
    const busy=state(w);
    if(!fs.existsSync(location(w,'completed.json.gz'))){
      return {status:busy||(fs.existsSync(location(w,'refresh.json'))?'failed':'unverified')};
    }
    const r=complete(w);
    const marker=JSON.parse(read(w,'refresh.json'));
    const status=busy||(marker.scanId===r.scanId&&['complete','restored'].includes(marker.status)?marker.status:'failed');
    const age=now-Date.parse(r.generated);
    const totals={};
    for(const key of ['all','cache','review','keep','ignored','tracked-match','eligible','untracked','tracked']){
      const t=r.totals[key]??{count:0,bytes:0};
      totals[key]={count:number(t.count),bytes:number(t.bytes)};
    }
    check(totals.all.count===r.files.length,'Invalid inventory');
    for(const keys of [['cache','review','keep'],['ignored','eligible','untracked','tracked','tracked-match']]){
      for(const col of ['count','bytes'])check(keys.reduce((sum,k)=>sum+totals[k][col],0)===totals.all[col],'Invalid totals');
    }
    return {status,generated:r.generated,stale:age<0||age>86400000,preview:r.preview,totals,
      skipped:r.skipped.length,snapshots:r.history.length,
      delta:Number.isSafeInteger(r.changes?.netBytes)?r.changes.netBytes:null,
      partial:!!r.changes?.partial,modeChanged:!!r.changes?.modeChanged,
      release:r.release?{passed:r.release.passed===true,verified:number(r.release.verified),required:number(r.release.required),
        kind:r.release.kind==='ZIP'?'ZIP':'manifest'}:null};
  }catch{return {status:'invalid'};}
}
// Regenerate from data with the trusted renderer. Never serve project HTML.
export function spaceDetails(folder){return render(complete(workspace(folder)));}

