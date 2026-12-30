import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomUUID} from 'node:crypto';

export function check(ok,message='Invalid record'){
  if(!ok) throw new Error(message);
}
export function label(x){
  check(typeof x==='string' && x.trim().length>0,'Expected nonempty string');
  return x;
}
export function list(x){
  check(Array.isArray(x) && x.length>0,'Expected nonempty array');
  return x;
}
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
export const digest=x=>hash(JSON.stringify(x));
export const id=x=>{
  check(typeof x==='string' && /^[a-z][a-z0-9_-]{0,63}$/.test(x) && !/^(con|prn|aux|nul|com\d|lpt\d)$/.test(x),'Invalid ID');
  return x;
};

export function workspace(folder){
  const root=fs.realpathSync(label(folder));
  check(fs.statSync(root).isDirectory() && root!==path.parse(root).root,'Select a project directory');
  function local(rel,mkdir=false){
    let current=root;
    for(const part of label(rel).split(/[\\/]/)){
      check(part && !part.includes(String.fromCharCode(0)) && !/[. ]$|[:\0]|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),'Unsafe project path');
      current=path.join(current,part);
      const stat=fs.lstatSync(current,{throwIfNoEntry:false});
      check(!stat?.isSymbolicLink(),'Links are not supported');
      if(mkdir && !stat) fs.mkdirSync(current);
    }
    return current;
  }
  function read(rel){
    const p=local(rel), stat=fs.statSync(p);
    check(stat.isFile() && stat.size<=32*1024*1024,'Expected regular file up to 32 MiB');
    return fs.readFileSync(p);
  }
  const json=rel=>JSON.parse(read(rel).toString('utf8').replace(/^\uFEFF/,''));
  function save(dir,name,value,create=false){
    local(dir,true);
    const target=local(dir+'/'+name);
    const bytes=JSON.stringify(value,null,2)+'\n';
    check(Buffer.byteLength(bytes)<=32*1024*1024,'Record too large');
    if(create) return fs.writeFileSync(target,bytes,{flag:'wx'});
    const temp=target+'.'+randomUUID();
    fs.writeFileSync(temp,bytes,{flag:'wx'});
    fs.renameSync(temp,target);
  }
  return {root,local,read,json,save};
}
