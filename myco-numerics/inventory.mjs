import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {check,hash} from '../myco-hub/core.mjs';

const exclude=new Set(['.git','.myco','.myco-space','.myco-hub','.myco-diagnostics','.mycomap','.docgen','.lookup-cache','.project-cache','node_modules','__pycache__','.venv','work']);
const config='.myco-records/numerics.json';
export function discover(w){
  const found=new Map(),skipped=[],manifests=new Map(),configs=[];
  function visit(dir){
    const items=fs.readdirSync(dir?w.local(dir):w.root,{withFileTypes:true});
    if(dir&&items.some(i=>i.name==='.git')){skipped.push(dir);return;}
    for(const e of items){
      const file=(dir?dir+'/':'')+e.name;
      if(e.isSymbolicLink()){skipped.push(file);continue;}
      if(e.isDirectory()){
        if(exclude.has(e.name.toLowerCase())){skipped.push(file);continue;}
        visit(file);
      }else if(e.isFile()){
        if(file==='.myco-records/project.json'||file.endsWith('/.myco-records/project.json'))configs.push(file);
        if(e.name.endsWith('.stress.json'))found.set(file,{file});
        if(/^SHA256SUMS(?:\.txt)?$/i.test(e.name))manifests.set(file,{file,base:null});
      }
    }
  }
  visit('');
  const settings=fs.existsSync(w.local(config))?w.json(config):{};
  check(settings&&Object.keys(settings).every(k=>['suites','manifests'].includes(k)),'Unknown project stress setting');
  for(const [key,map,fields] of [['suites',found,['file','baseline','sha256']],['manifests',manifests,['file','base']]]){
    const seen=new Set();
    for(const item of settings[key]??[]){
      const {file}=item;
      check(Object.keys(item).every(k=>fields.includes(k))&&!seen.has(file),'Repeated or invalid registration');
      check(typeof file==='string'&&!file.includes('\\'),'Use project-relative paths with /');
      w.local(file);seen.add(file);
      if(item.baseline)w.local(item.baseline);
      if(item.base&&item.base!=='.')w.local(item.base);
      map.set(file,item);
    }
  }
  return {suites:[...found.values()],configs,manifests:[...manifests.values()],skipped};
}

function fileHash(p){
  const h=createHash('sha256'),buf=Buffer.allocUnsafe(256*1024);
  const fd=fs.openSync(p,fs.constants.O_RDONLY|(fs.constants.O_NOFOLLOW||0));
  try{
    const first=fs.fstatSync(fd,{bigint:true});
    check(first.isFile(),'Not a file');
    let n;
    while((n=fs.readSync(fd,buf,0,buf.length,null)))h.update(buf.subarray(0,n));
    const last=fs.fstatSync(fd,{bigint:true});
    check(first.size===last.size&&first.mtimeNs===last.mtimeNs,'Changed while hashing');
    return h.digest('hex');
  }finally{fs.closeSync(fd);}
}
function newlineMatch(p,want){
  if(fs.statSync(p).size>1024*1024)return false;
  const raw=fs.readFileSync(p),s=raw.toString('utf8');
  if(!Buffer.from(s).equals(raw)||s.includes('\0'))return false;
  const body=s.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
  for(const prefix of ['','\uFEFF'])for(const nl of ['\n','\r\n'])for(const end of ['',nl]){
    if(hash(prefix+body.replaceAll('\n',nl)+end)===want)return true;
  }
  return false;
}
export function reconcile(w,entries){
  const issues=[],sources=[],cache=new Map(),claims=new Map();
  let matched=0,checked=0;
  for(const {file,base} of entries){
    const raw=w.read(file);
    sources.push({file,sha256:hash(raw)});
    const seen=new Set();
    for(const line of raw.toString('utf8').replace(/^\uFEFF/,'').split(/\r?\n/)){
      if(!line.trim())continue;
      checked++;
      const match=/^([a-f0-9]{64}) [ *](.+)$/i.exec(line);
      if(!match){issues.push({file,state:'invalid entry'});continue;}
      const want=match[1].toLowerCase();
      let rel=match[2].replaceAll('\\','/').replace(/^\.\//,'');
      try{
        check(!rel.split('/').includes('..'),'Traversal');
        if(path.isAbsolute(rel)){
          rel=path.relative(w.root,rel).replaceAll('\\','/');
          check(!rel.startsWith('../')&&!path.isAbsolute(rel),'Outside project');
        }else{
          check(!/^[a-z]:/i.test(rel),'Not local');
          const dir=path.posix.dirname(file);
          if(base){if(base!=='.')rel=base+'/'+rel;}
          else if(dir!=='.'){
            const here=dir+'/'+rel;
            const a=fs.existsSync(w.local(rel)),b=fs.existsSync(w.local(here));
            if(a&&b){issues.push({file,rel,state:'ambiguous base'});continue;}
            if(b)rel=here;
          }
        }
        const target=w.local(rel);
        if(seen.has(target)){issues.push({file,rel,state:'duplicate'});continue;}
        seen.add(target);
        if(!claims.has(rel))claims.set(rel,new Set());
        claims.get(rel).add(want);
        if(!fs.existsSync(target)){issues.push({file,rel,state:'missing',want});continue;}
        if(!cache.has(target))cache.set(target,fileHash(target));
        const got=cache.get(target);
        if(got===want)matched++;
        else issues.push({file,rel,state:newlineMatch(target,want)?'text encoding variation':'changed',want,got});
      }catch{issues.push({file,rel,state:'unsafe or unreadable'});}
    }
    if(!seen.size)issues.push({file,state:'no usable entries'});
  }
  return {checked,matched,uniqueFiles:cache.size,sources,issues,
    conflicting:[...claims].filter(([,v])=>v.size>1).map(([rel])=>rel)};
}
