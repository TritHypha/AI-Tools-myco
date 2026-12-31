// Cache offsets and block digests only. An explicit read always gets bytes from the selected source.
import fs from 'node:fs';
import {check,hash,workspace} from '../myco-hub/core.mjs';
const dir='.myco-hub/token-watcher';
const block=8192, maxBytes=4096, maxSource=32*1024*1024;
const maxBlocks=150000, maxPaths=20000;
const fingerprint=/^[a-f0-9]{64}$/;
const tool=hash(fs.readFileSync(new URL(import.meta.url)));
const relID=rel=>hash(rel.replaceAll('\\','/'));
const record=(w,name)=>{
  const file=dir+'/'+name;
  return fs.existsSync(w.local(file))?w.json(file):null;
};
export function stamp(stat){
  return hash([stat.dev,stat.ino,stat.size,stat.mtimeNs,stat.ctimeNs].join('/'));
}
const snapshot=(w,rel)=>stamp(fs.statSync(w.local(rel),{bigint:true}));
function validPages(list,size){
  return Array.isArray(list)&&list.length===Math.ceil(size/block)&&list.every(x=>typeof x==='string'&&fingerprint.test(x));
}
function pages(bytes){
  const out=[];
  for(let i=0;i<bytes.length;i+=block)out.push(hash(bytes.subarray(i,i+block)));
  return out;
}
function cache(w){
  const r=record(w,'windows.json');
  return r?.schema===2&&r.block===block&&fingerprint.test(r.generation)?r:null;
}
// One active generation. A selected scan or a usage import never evicts the full survey.
export function prepareWindows(w,groups,stamps,fresh){
  let previous,packed;
  if(!fresh)try{
    previous=cache(w);
    const data=previous&&record(w,'blocks.json');
    if(typeof data==='string'&&data.startsWith(previous.generation)&&hash(data.slice(64))===previous.generation)
      packed=data.slice(64);
  }catch{ /* regenerate derived metadata */ }
  const parts=[],manifest={schema:2,block,files:{},objects:{}};
  let built=0,reused=0,skipped=0,blocks=0,paths=0;
  for(const {sha256:d,bytes,paths:names} of groups){
    if(blocks+Math.ceil(bytes/block)>maxBlocks||paths+names.length>maxPaths){
      skipped+=names.length;continue;
    }
    const active=names.filter(rel=>{
      try{return stamps.get(rel)===snapshot(w,rel)}catch{return false}
    });
    skipped+=names.length-active.length;
    if(!active.length)continue;
    const offset=previous?.objects?.[d]?.offset;
    let list=packed&&Number.isSafeInteger(offset)&&offset>=0
      ?packed.slice(offset,offset+64*Math.ceil(bytes/block)).match(/.{64}/g):null;
    if(validPages(list,bytes))reused++;
    else{
      try{
        const data=w.read(active[0]);
        check(hash(data)===d,'Changed during scan');
        list=pages(data);built++;
      }catch{skipped+=active.length;continue}
    }
    manifest.objects[d]={bytes,offset:blocks*64};
    parts.push(list.join(''));
    blocks+=list.length;paths+=active.length;
    for(const rel of active)manifest.files[relID(rel)]={digest:d,stamp:stamps.get(rel)};
  }
  // A single packed string makes each digest seekable without parsing the whole map.
  // Atomic replacement bounds disk use. A torn pair forces full-source verification.
  const next=parts.join('');
  manifest.generation=hash(next);
  if(next!==packed)w.save(dir,'blocks.json',manifest.generation+next);
  w.save(dir,'windows.json',manifest);
  return {paths,built,reused,skipped,blockBytes:block};
}
function loadHints(w){
  try{
    const old=record(w,'offsets.json');
    if(old?.schema===1&&Array.isArray(old.items))return old.items.filter(i=>Array.isArray(i)&&i.length===2&&
      typeof i[0]==='string'&&fingerprint.test(i[0])&&Number.isSafeInteger(i[1])&&i[1]>=0).slice(-128);
  }catch{ /* a missing hint never establishes absence */ }
  return [];
}
function getBytes(fd,start,end){
  const b=Buffer.alloc(end-start);
  let n=0;
  while(n<b.length){
    const count=fs.readSync(fd,b,n,b.length-n,start+n);
    check(count>0,'File shortened during read');
    n+=count;
  }
  return b;
}
function pageRange(w,idx,fd,obj,start,end){
  const lo=Math.floor(start/block),hi=Math.ceil(end/block);
  const table=w.local(dir+'/blocks.json');
  let header;
  try{
    const store=fs.openSync(table,'r');
    try{
      // JSON-encoded hex has one opening quote followed by a 64-byte generation ID.
      if(getBytes(store,0,65).toString()!=='"'+idx.generation)return null;
      header=getBytes(store,65+obj.offset+lo*64,65+obj.offset+hi*64).toString();
    }finally{fs.closeSync(store)}
  }catch{return null}
  const offset=lo*block,bytes=getBytes(fd,offset,Math.min(obj.bytes,hi*block));
  if(pages(bytes).join('')!==header)return null;
  return {offset,bytes};
}
// Keep both ends at complete Unicode code points, including long single-line records.
const continuation=b=>(b&192)===128;
function windowBounds(data,offset,start,end){
  while(start<end&&continuation(data[start-offset]))start++;
  while(end>start&&end-offset<data.length&&continuation(data[end-offset]))end--;
  return [start,end];
}
function envelope(root,rel,query,status,epoch,actual,position,size){
  const owner='project-'+hash(root).slice(0,24);
  const file=relID(rel),loc='ref://'+owner+'/';
  const key=hash(JSON.stringify([file,epoch,position,size]));
  const observedAt=new Date().toISOString(),sourceLocator=loc+file;
  const complete=status==='HIT'||status==='MISS';
  return {schema:'codex.index-envelope.v1',queryId:'query:'+query,owner:{id:owner,kind:'project-file',
    queryTool:'sha256:'+tool,sourceLocator,indexBuildPoint:'sha256:'+epoch,
    ...(actual?{ownerBuildPoint:'sha256:'+actual}:{}),
    freshness:complete?'FRESH':status==='STALE'?'STALE':'UNKNOWN',completeness:complete?'COMPLETE':'UNKNOWN'},
    status,records:status==='HIT'?[{id:owner+':'+key,kind:'byte-range',locator:loc+key,relationships:[]}]:[],
    provenance:[{ownerId:owner,locator:sourceLocator,observedAt}]};
}
export function locate(folder,rel,{find,at,bytes=1024,read=false,force=false}={}){
  check(typeof rel==='string'&&rel.length>0,'Specify one project file');
  check(Number.isSafeInteger(bytes)&&bytes>=16&&bytes<=maxBytes,'Use 16..4096 bytes');
  check((find!==undefined)!==(at!==undefined),'Use either --find or --at');
  if(find!==undefined)check(typeof find==='string'&&find.length>0&&Buffer.byteLength(find)<=bytes,'The literal must fit in the requested window');
  if(at!==undefined)check(Number.isSafeInteger(at)&&at>=0,'Expected a nonnegative byte offset');
  const w=workspace(folder),idx=cache(w),entry=idx?.files?.[relID(rel)];
  const obj=idx?.objects?.[entry?.digest],d=entry?.digest;
  check(entry&&fingerprint.test(d)&&fingerprint.test(entry.stamp)&&obj&&Number.isSafeInteger(obj.bytes)&&
    obj.bytes>0&&obj.bytes<=maxSource&&Number.isSafeInteger(obj.offset)&&obj.offset>=0&&obj.offset<maxBlocks*64,'No valid window map for this path. Run the full survey with --fresh and check the threshold.');
  check(at===undefined||at<obj.bytes,'Offset beyond the mapped file');
  const needle=find===undefined?null:Buffer.from(find);
  const query=hash(JSON.stringify([d,find??null,at??null,bytes]));
  const result=(status,expected,actual,metrics={})=>({status,...metrics,
    envelope:envelope(w.root,rel,query,status,expected,actual,metrics.start,metrics.end-metrics.start)});
  const fd=fs.openSync(w.local(rel),'r');
  try{
    const state=()=>stamp(fs.fstatSync(fd,{bigint:true}));
    const before=state();
    if(before!==entry.stamp)return result('STALE',entry.stamp,before);
    const hints=needle?loadHints(w):[],hint=hash(JSON.stringify([d,find]));
    const saved=force?undefined:hints.find(([k])=>k===hint)?.[1];
    let pos=at??saved,sourceBytes=0,fromCache=false,r,start,end;
    const bounds=()=>{
      const left=needle?Math.floor((bytes-needle.length)/2):0;
      start=needle?Math.min(Math.max(0,pos-left),Math.max(0,obj.bytes-bytes)):pos;
      end=Math.min(obj.bytes,start+bytes);
    };
    if(!force&&pos!==undefined&&pos+(needle?.length||1)<=obj.bytes){
      bounds();
      // Include the next byte when available to check the final UTF-8 boundary.
      r=pageRange(w,idx,fd,obj,start,Math.min(end+1,obj.bytes));
      if(r){
        sourceBytes+=r.bytes.length;
        if(needle&&!r.bytes.subarray(pos-r.offset,pos-r.offset+needle.length).equals(needle))r=null;
        else fromCache=true;
      }
    }
    if(!r){
      const data=getBytes(fd,0,obj.bytes),actual=hash(data);
      sourceBytes+=data.length;
      if(actual!==d)return result('STALE',d,actual);
      if(state()!==before||snapshot(w,rel)!==before)throw Error('Source changed during lookup');
      pos=needle?data.indexOf(needle):at;
      if(pos<0)return result('MISS',d,d,{sourceBytes,fromCache:false});
      bounds();r={bytes:data,offset:0};
      if(needle){
        const items=hints.filter(([k])=>k!==hint).slice(-127);
        items.push([hint,pos]);
        check(fs.readFileSync(w.local(dir+'/.gitignore'),'utf8').trim()==='*','Cache guard required');
        w.save(dir,'offsets.json',{schema:1,items});
      }
    }
    [start,end]=windowBounds(r.bytes,r.offset,start,end);
    check(end>start,'No complete character in window');
    const window=r.bytes.subarray(start-r.offset,end-r.offset);
    if(state()!==before||snapshot(w,rel)!==before)throw Error('Source changed during lookup');
    const id=hash(JSON.stringify([d,entry.stamp,start,end,hash(window)]));
    const info=result('HIT',id,id,{start,end,position:pos,fromCache,sourceBytes});
    if(read)info.content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(window);
    return info;
  }finally{fs.closeSync(fd)}
}
