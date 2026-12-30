import {readFileSync} from 'node:fs';
import {check,digest,hash,label} from './core.mjs';

// Objects are unordered, arrays (including ordered rules) are not.
export function canonical(x){
  if(Array.isArray(x))return x.map(canonical);
  if(x!==null && typeof x==='object')
    return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));
  return x;
}
export const fingerprint=x=>digest(canonical(x));
const code=file=>hash(readFileSync(new URL(file,import.meta.url)));
const shared=['./hub.mjs','./core.mjs','./registry.mjs','./identity.mjs','./watch.mjs','./snapshot.mjs'].map(code);
const engines=new Map();
function engine(tool){
  if(!engines.has(tool)){
    const files=['../myco-'+tool+'/index.mjs'];
    if(tool==='evidence') files.push('../myco-evidence/claim.mjs');
    if(tool==='lab') files.push('../myco-lab/case-plan.mjs','../myco-lab/controls.mjs','../myco-diagnostics/src/stage-profile.mjs');
    if(tool==='context') files.push('./diagnostics.mjs','./exit-evidence.mjs','./liveness.mjs','../myco-context/private.mjs');
    if(tool==='impact') files.push('../myco-impact/history.mjs');
    if(tool==='replay') files.push('../myco-replay/pair.mjs');
    engines.set(tool,fingerprint([shared,...files.map(code)]));
  }
  return engines.get(tool);
}

export function trace(w,source,byId,modules,identities){
  const files=new Map(),children=new Map(),logic=new Map();
  function read(path){
    const bytes=w.read(path),sum=hash(bytes);
    check(!files.has(path)||files.get(path)===sum,'Input changed during evaluation');
    files.set(path,sum);
    return bytes;
  }
  const json=path=>JSON.parse(read(path).toString('utf8').replace(/^\uFEFF/,''));
  function dependency(key,tool){
    const value=byId(key,tool);
    children.set(key,fingerprint(identities.get(key)));
    return value;
  }
  function run(r){
    check(Object.hasOwn(modules,r.tool),'Unknown evaluator');
    logic.set(r.tool,engine(r.tool));
    return modules[r.tool].analyze(r,{read,json,byId:dependency,source:key=>{dependency(key);return source(key);},run,identity:key=>identities.get(key)});
  }
  return function evaluate(r){
    check(r.inputs===undefined||Array.isArray(r.inputs),'Expected input files');
    for(const f of r.inputs??[])read(label(f));
    const result=run(r);
    const parts={definition:fingerprint(r),logic:fingerprint(Object.fromEntries(logic)),
      runtime:fingerprint([process.version,process.platform,process.arch]),
      inputs:fingerprint(Object.fromEntries(files)),dependencies:fingerprint(Object.fromEntries(children)),
      output:fingerprint(result)};
    identities.set(r.id,parts);
    return result;
  };
}
