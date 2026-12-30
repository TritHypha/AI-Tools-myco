import {summary} from '../myco-context/private.mjs';
import {trace,fingerprint} from './identity.mjs';
import {observedWorkspace} from './snapshot.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {modules} from './registry.mjs';
import {workspace,check,label,id,digest} from './core.mjs';

export const records='.myco-records', cache='.myco-hub';
export function init(folder){
  const w=workspace(folder);
  for(const tool of Object.keys(modules)) w.local(cache+'/'+tool,true);
  for(const dir of [records,cache]){
    w.local(dir,true);
    const git=w.local(dir+'/.gitignore');
    if(!fs.existsSync(git)) fs.writeFileSync(git,'*\n',{flag:'wx'});
  }
  if(!fs.existsSync(w.local(records+'/project.json')))
    w.save(records,'project.json',{schema:1,name:path.basename(w.root),records:[]},true);
  return {project:w.root,records,cache,modules:Object.keys(modules)};
}
export function load(folder){
  const w=observedWorkspace(workspace(folder));
  const config=w.json(records+'/project.json');
  check(config.schema===1 && Array.isArray(config.records),'Expected schema 1 and records array');
  const name=label(config.name);
  const entries=new Map(),pending=new Set(),results=new Map();
  for(const r of config.records){
    check(!entries.has(id(r.id)) && typeof r.tool==='string' && Object.hasOwn(modules,r.tool),'Duplicate ID or unknown module');
    label(r.title);
    entries.set(r.id,r);
  }
  function source(key){
    check(entries.has(id(key)),'Unknown record '+key);
    return entries.get(key);
  }
  const identities=new Map();
  let operationDepth=0;
  function identity(key){byId(key);return identities.get(key);}
  function byId(key,tool){
    const boundary=operationDepth===0;
    if(boundary)w.verify();
    operationDepth++;
    try{
    const r=source(key);
    check(!tool||tool===r.tool,'Incorrect record type');
    check(!pending.has(key),'Circular dependency at '+key);
    if(!results.has(key)){
      pending.add(key);
      try {results.set(key,trace(w,source,byId,modules,identities)(r));} finally {pending.delete(key);}
    }
    if(boundary)w.verify();return results.get(key);
    }finally{operationDepth--;}
  }
  function report(write=false){
    const rows=[];
    w.verify();operationDepth++;
    try{
    for(const r of entries.values()){
      let result;
      try {result=byId(r.id);}
      catch(err){result={state:'error',message:err.code||err.message};}
      const row={id:r.id,tool:r.tool,title:r.title,result};
      if(r.tool==='context' && result.state!=='error') row.share=summary({source,byId},r.id);
      rows.push(row);
    }
    }finally{operationDepth--;}
    const tools=Object.entries(modules).map(([key,m])=>({key,title:m.title}));
    w.verify();
    if(write) for(const {key} of tools)
      w.save(cache+'/'+key,'latest.json',{schema:1,name,rows:rows.filter(r=>r.tool===key)});
    const snapshot=w.verify();
    return {schema:1,name,tools,rows,snapshot};
  }
  function pin(key,alias){
    const result=byId(key);
    const saved={schema:2,target:key,result,digest:digest(result),identity:identity(key)};
    saved.seal=fingerprint(saved);
    w.save(records+'/pins',id(alias)+'.json',saved,true);
    return saved;
  }
  return {report,pin,byId,identity,source};
}
