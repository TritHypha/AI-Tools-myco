/** Offline, read-only preparation for controlled trials. Does not load project code. */
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {check,hash,id,label,list,workspace} from '../myco-hub/core.mjs';

function digestField(v){
  check(typeof v==='string' && /^[a-f0-9]{64}$/.test(v),'Expected lowercase SHA-256');
  return v;
}
function allowed(item,keys){
  check(item && typeof item==='object' && !Array.isArray(item),'Expected a record');
  for(const k of Object.keys(item))check(keys.includes(k),'Unexpected field '+k);
}

/** Keep controls separate. Only byte comparisons of actual artifacts can remove a trial. */
export function builds(record,read){
  allowed(record,['variants']);
  const ids=new Set(),first=new Map(),rows=[];
  for(const v of list(record.variants)){
    allowed(v,['id','context','role','artifact','sha256','textHash']);
    const key=id(v.id),context=label(v.context);
    check(!ids.has(key),'Duplicate variant ID');ids.add(key);
    check(['candidate','control'].includes(v.role),'Expected candidate or control');
    const observed=v.artifact!==undefined;
    let sha;
    if(observed){
      check(typeof read==='function','Need a project file reader');
      const bytes=read(label(v.artifact));
      check(Buffer.isBuffer(bytes)&&bytes.length>0,'Expected nonempty binary bytes');
      sha=hash(bytes);
      if(v.sha256!==undefined)check(digestField(v.sha256)===sha,'Artifact changed for '+key);
    }else sha=digestField(v.sha256);
    const group=JSON.stringify([context,sha,observed]);
    let action='measure',representative=key;
    if(v.role==='candidate'){
      if(first.has(group)){
        representative=first.get(group);
        action=observed?'reuse':'review';
      }else first.set(group,key);
    }
    rows.push({id:key,role:v.role,context,sha256:sha,observed,representative,action,
      ...(v.textHash===undefined?{}:{textHash:digestField(v.textHash)})});
  }
  return {variants:rows.length,measure:rows.filter(r=>r.action!=='reuse').map(r=>r.id),rows};
}

function names(xs){
  check(Array.isArray(xs),'Expected a list of resource names');
  const keys=xs.map(label);
  check(new Set(keys).size===xs.length,'Repeated resource in a list');
  return keys;
}
/** Compare last writers for a straight-line program, including its observable outputs. */
export function schedule(record){
  allowed(record,['inputs','outputs','steps','order']);
  const inputs=names(record.inputs),outputs=names(list(record.outputs));
  const steps=new Map();
  for(const s of list(record.steps)){
    allowed(s,['id','reads','writes']);
    const key=id(s.id);check(!steps.has(key),'Duplicate step ID');
    steps.set(key,{reads:names(s.reads),writes:names(list(s.writes))});
  }
  const order=names(record.order);
  check(order.length===steps.size&&order.every(k=>steps.has(k)),'Order must be a permutation');
  const expected=new Map(),issues=[];
  function run(sequence,baseline){
    const last=new Map(inputs.map(k=>[k,'@input']));
    function compare(step,list){
      for(const resource of list){
        const writer=last.get(resource)??null;
        const key=JSON.stringify([step,resource]);
        if(baseline){
          check(writer!==null,'Undefined reference read of '+resource+' at '+step);
          expected.set(key,writer);
        }else if(expected.get(key)!==writer){
          issues.push({step,resource,expected:expected.get(key),actual:writer});
        }
      }
    }
    for(const key of sequence){
      const op=steps.get(key);
      compare(key,op.reads);
      for(const resource of op.writes)last.set(resource,key);
    }
    compare('@output',outputs);
  }
  run([...steps.keys()],true);run(order,false);
  return {state:issues.length?'changed':'preserved',steps:steps.size,checked:expected.size,issues};
}
function main(args){
  const [mode,root,file]=args;
  check(args.length===3&&['builds','schedule'].includes(mode),'Usage: node myco-lab/prepare.mjs builds|schedule PROJECT JSON_PATH');
  const ws=workspace(root),record=ws.json(file);
  const r=mode==='builds'?builds(record,ws.read):schedule(record);
  console.log(JSON.stringify(r,null,2));
  if(r.state==='changed'||r.rows?.some(x=>x.action==='review'))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}
}
