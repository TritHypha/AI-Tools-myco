import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

import {workspace,check} from '../myco-hub/core.mjs';
import {refresh} from './storage.mjs';

import {release} from './release.mjs';
import {history,prepare,saveSnapshot,fingerprints,changes} from './history.mjs';

export function snapshots(folder){return history(workspace(folder));}
const cache='.myco-space';
const env={...process.env, GIT_OPTIONAL_LOCKS:'0',LC_ALL:'C'};
for(const name of ['GIT_DIR','GIT_COMMON_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_PREFIX','GIT_OBJECT_DIRECTORY'])delete env[name];
function git(cwd,args,input,allowed=[0]){
  const r=spawnSync('git',['-c','core.fsmonitor=false',...args],{cwd,input,env,windowsHide:true,
    encoding:'utf8',maxBuffer:128*1024*1024});
  if(r.error)throw r.error;
  check(allowed.includes(r.status),r.stderr.trim()||'Git failed');
  return r;
}
function gitState(root,dir,visit){
  const probe=git(root,['rev-parse','--is-inside-work-tree'],undefined,[0,128]);
  const preview=probe.status!==0;
  let temp;
  try{
    let args=[];
    const index=new Set();
    const normalize=name=>process.platform==='win32'?name.toLowerCase():name;
    const tracked={has:name=>index.has(normalize(name))};
    if(preview){
      check(probe.stderr.includes('not a git repository')&&!fs.existsSync(path.join(root,'.git')),'Cannot inspect Git repository');
      temp=fs.mkdtempSync(path.join(dir,'preview-'));
      git(root,['init','--quiet','--bare','--template=',temp]);
      args=['--git-dir='+temp,'--work-tree='+root,'-c','core.excludesFile='];
    }else{
      check(probe.stdout.trim()==='true','Expected a working tree');
      const names=git(root,['ls-files','--cached','-z','--','.']).stdout.split('\0').filter(Boolean);
      for(const name of names){
        check(!normalize(name).startsWith(cache+'/')&&normalize(name)!==cache,'Cache is tracked. Choose a project without tracked .myco-space files.');
        index.add(normalize(name));
      }
    }
    const rules=names=>{
      const out=git(root,[...args,'check-ignore','--no-index','--stdin','-v','-z'],names.join('\0')+'\0',[0,1]).stdout;
      const fields=out.split('\0');
      const map=new Map();
      for(let i=0;i<fields.length-1;i+=4){
        let [source,line,pattern,name]=fields.slice(i,i+4);
        if(path.isAbsolute(source))source=path.basename(source);
        if(!pattern.startsWith('!'))map.set(name,source+':'+line+'  '+pattern);
      }
      return map;
    };
    if(!preview)check(rules([cache+'/index.html',cache+'/inventory.json',cache+'/.gitignore']).size===3,'Git would expose the cache');
    return visit({preview,tracked,rules});
  }finally{
    if(temp)fs.rmSync(temp,{recursive:true,force:true});
  }
}

// Conservative hints only. An ignore rule is never a deletion rule.
function classify(file,tracked,links){
  if(tracked)return ['keep','Tracked in Git'];
  if(links>1)return ['keep','Hard linked – shared storage'];
  const parts=file.split('/'), name=parts.pop();
  if(parts.some(s=>['.myco-records','.project-cache-config','.lookup-cache-pending','sources','.ssh','.gnupg'].includes(s))||
    /^(\.env($|\.)|credentials|secrets?)|[.](pem|pfx|key|kdbx)$/i.test(name))return ['keep','Protected data'];
  if(parts.includes('__pycache__')&&/\.py[co]$/.test(name))return ['cache','Python bytecode'];
  if(['.DS_Store','Thumbs.db'].includes(name))return ['cache','OS metadata'];
  const found=parts.find(s=>['.pytest_cache','.ruff_cache','.mypy_cache','.eslintcache','.parcel-cache','.turbo'].includes(s));
  if(found)return ['cache','Regenerable tool cache · '+found];
  if(parts.includes('.myco-hub'))return ['review','Hub outputs – preserve evidence first'];
  if(parts.some(s=>['.myco','.mycomap','.lookup-cache','.project-cache','.docgen'].includes(s)))return ['review','Local index – verify rebuild inputs'];
  if(parts.some(s=>['npm-cache','uv-cache','.npm','_cacache'].includes(s)))return ['review','Package cache – check offline needs'];
  if(parts.includes('node_modules'))return ['review','Dependencies – verify reinstall first'];
  if(/\.(tmp|temp|part|log|bak|swp)$/i.test(name)||name.startsWith('~$'))return ['review','Possible temporary file, log or backup'];
  if(parts.some(s=>['tmp','temp','.cache'].includes(s)))return ['review','Temporary directory – inspect contents'];
  return ['keep','No cleanup recommendation'];
}

function walk(root,tracked,skipped){
  const files=[];
  function visit(prefix){
    let entries;
    try{entries=fs.readdirSync(path.join(root,prefix),{withFileTypes:true});}
    catch(e){if(!prefix)throw e;skipped.push([prefix,e.code]);return;}
    const names=new Set(entries.map(e=>e.name));
    if(prefix&&(entries.some(e=>e.name.toLowerCase()==='.git')||
      (names.has('HEAD')&&names.has('objects')&&names.has('refs')))){
      skipped.push([prefix,'nested repository']);return;
    }
    for(const entry of entries){
      const file=prefix?prefix+'/'+entry.name:entry.name;
      if(entry.name.toLowerCase()==='.git'||file===cache)continue;
      try{
        const stat=fs.lstatSync(path.join(root,file));
        if(stat.isSymbolicLink())skipped.push([file,'link or junction']);
        else if(stat.isDirectory())visit(file);
        else if(stat.isFile()){
          const [action,reason]=classify(file,tracked.has(file),stat.nlink);
          files.push({file,bytes:stat.size,action,reason});
        }else skipped.push([file,'special file']);
      }catch(e){skipped.push([file,e.code||'unavailable']);}
    }
  }
  visit('');
  return files;
}

export function scan(folder,opts={}){
  const w=workspace(folder);
  const dir=w.local(cache);
  if(!fs.existsSync(dir))fs.mkdirSync(dir);
  const guard=w.local(cache+'/.gitignore');
  if(!fs.existsSync(guard)){
    check(!fs.readdirSync(dir).length,'Refusing to take over an existing directory');
    fs.writeFileSync(guard,'# Myco Space local reports\n*\n',{flag:'wx'});
  }
  check(fs.readFileSync(guard,'utf8')==='# Myco Space local reports\n*\n','Unrecognised cache directory');
  return gitState(w.root,dir,({preview,tracked,rules})=>{
    return refresh(w,opts,()=>{
      const prior=prepare(w,opts);
      if(opts.save&&!preview)check(rules([cache+'/history/'+opts.save+'.json.gz']).size===1,'Git would expose snapshot');
      const review=opts.release?release(w,...opts.release):null;
      const skipped=[];
      const files=walk(w.root,tracked,skipped);
      const hashing=fingerprints(w,files,opts,prior);
      const totals={};
      function add(key,n){
        const row=totals[key]??={count:0,bytes:0};
        row.count++;row.bytes+=n;
      }
      for(let i=0;i<files.length;i+=4096){
        const batch=files.slice(i,i+4096);
        const matches=rules(batch.map(f=>f.file));
        for(const f of batch){
          f.rule=matches.get(f.file)||'';
          f.git=tracked.has(f.file)?(f.rule?'tracked-match':'tracked'):f.rule?'ignored':preview?'eligible':'untracked';
          add('all',f.bytes);add(f.git,f.bytes);add(f.action,f.bytes);
        }
      }
      files.sort((a,b)=>b.bytes-a.bytes||a.file.localeCompare(b.file));
      const report={schema:1,project:path.basename(w.root),generated:new Date().toISOString(),preview,totals,skipped,files};
      if(hashing)report.hashing=hashing;
      if(review)report.release=review;
      if(prior)report.changes=changes(prior,report);
      if(opts.save)saveSnapshot(w,opts.save,report);
      report.history=history(w);
      return report;
    });
  });
}

export function retention(folder,keep,pins=[]){
  check(Number.isSafeInteger(keep)&&keep>=1,'Keep at least one recent snapshot');
  const items=snapshots(folder);
  for(const key of pins)check(items.some(s=>s.key===key),'Unknown pinned snapshot');
  const rows=items.map((s,i)=>({...s,decision:pins.includes(s.key)?'pinned':i<keep?'recent':'review'}));
  return {rows,bytes:rows.reduce((n,s)=>n+s.bytes,0),reviewBytes:rows.reduce((n,s)=>n+(s.decision==='review'?s.bytes:0),0)};
}
