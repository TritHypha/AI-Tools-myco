#!/usr/bin/env node
import {pathToFileURL} from 'node:url';
import {realpathSync,existsSync} from 'node:fs';
import {workspace,check,hash} from '../myco-hub/core.mjs';
import {encoding} from './index.mjs';

export function selectField(text, pointer='', take=5){
  check(Number.isInteger(take)&&take>=1&&take<=20,'Use a page size from 1 to 20');
  check(typeof pointer==='string' && pointer.length<=512 &&
    (!pointer||pointer.startsWith('/'))&&!/~(?![01])/.test(pointer),'Expected a JSON pointer');
  // Only a single declarative JSON assignment is supported. Never execute the file.
  const body=text.replace(/^\uFEFF/,'').trim();
  const header=body.match(/^(?:const|let|var)\s+[A-Za-z_$][\w$]*\s*=\s*/);
  let value=JSON.parse(header?body.slice(header[0].length).replace(/;$/,''):body);
  for(const key of pointer.split('/').slice(1)){
    const field=key.replace(/~1/g,'/').replace(/~0/g,'~');
    check(value!==null && typeof value==='object' && Object.hasOwn(value,field) &&
      (!Array.isArray(value)||/^(0|[1-9]\d*)$/.test(field)), 'Field missing');
    value=value[field];
  }
  const describe=x=>Array.isArray(x)?{array:x.length}:
    x!==null&&typeof x==='object'?{keys:Object.keys(x).slice(0,8).map(k=>k.slice(0,80))}:
    typeof x==='string'&&x.length>140?{prefix:x.slice(0,140),length:x.length}:
    typeof x==='number'&&!Number.isSafeInteger(x)&&Number.isInteger(x)?{warning:'Unsafe integer, consult raw text'}:x;
  if(value===null||typeof value!=='object')return {value:describe(value)};
  const keys=Object.keys(value);
  return {type:Array.isArray(value)?'array':'object',length:keys.length,
    entries:keys.slice(0,take).map(k=>[k.slice(0,120),describe(value[k])]),more:keys.length>take};
}

export function fields(folder,file,pointer='',take=5){
  const w=workspace(folder), report=w.json('.myco-hub/token-watcher/latest.json');
  check(report.scope==='project' && report.encoding===encoding && report.state==='checked','Refresh the project survey first');
  const hits=report.measured.filter(x=>x.tokens>report.threshold);
  if(!file){
    const byPath=hits.reduce((a,x)=>a+x.tokens*x.paths.length,0), distinct=hits.reduce((a,x)=>a+x.tokens,0);
    return {survey:report.generated,threshold:report.threshold,paths:report.pathsOver,
      distinct:hits.length,tokensByPath:byPath,tokensByContent:distinct,repeated:byPath-distinct,
      largest:hits.slice(0,20).map(x=>({path:x.paths[0].slice(0,240),tokens:x.tokens,copies:x.paths.length}))};
  }
  const hit=hits.find(x=>x.paths.includes(file));
  check(hit,'Use a relative path above the survey threshold');
  const bytes=w.read(file);
  check(hash(bytes)===hit.sha256,'Changed source. Refresh the survey');
  const result={file,pointer,sha256:hit.sha256,sourceTokens:hit.tokens,copies:hit.paths.length,
    ...selectField(bytes.toString('utf8'),pointer,take)};
  const sent=Buffer.byteLength(JSON.stringify(result))+1;
  check(sent<=8192,'Narrow the selection or use a smaller page');
  // Ordinary tokens consume at least one byte. This conservative bound includes the entire reply.
  return {...result,atLeastTokensOmitted:Math.max(0,hit.tokens-sent-64)};
}

if(process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try{
    const [dir,file,pointer,take,...extra]=process.argv.slice(2);
    if(dir==='--help')console.log('myco-cache-fields PROJECT [path [JSON-pointer [1..20]]]');
    else{
      check(dir && !extra.length,'Use --help for syntax');
      console.log(JSON.stringify(fields(dir,file,pointer,take===undefined?5:Number(take))));
    }
  }catch(e){console.error(e instanceof SyntaxError?'Expected JSON or one JSON assignment':e.message);process.exitCode=2}
}
