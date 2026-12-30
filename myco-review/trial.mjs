import {workspace,label,check,hash} from '../myco-hub/core.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {isDeepStrictEqual} from 'node:util';

// Explicit opt-in only. This is not a sandbox for untrusted source.
export function mutationTrial(folder,file,request){
  const w=workspace(folder);
  check(Number(process.versions.node.split('.')[0])>=24,'Node 24+ required');
  check(file.endsWith('.mjs') && request.approve==='run trusted fixture','Explicit approval required for trusted modules');
  const bytes=w.read(file),source=bytes.toString('utf8');
  check(hash(bytes)===request.sha256 && Buffer.from(source).equals(bytes),'Source digest or encoding mismatch');
  const find=label(request.find);
  check(source.includes(find)&&source.indexOf(find,source.indexOf(find)+1)===-1,'Expected one edit location');
  check(typeof request.replace==='string'&&request.replace!==find,'No mutation');
  check(Object.hasOwn(request,'expected')&&Object.hasOwn(request,'input'),'Missing test case');
  const runtime={node:process.version,platform:process.platform,arch:process.arch};
  check(isDeepStrictEqual(runtime,request.runtime),'Runtime mismatch');
  const base=w.local('.myco-hub/trials',true);
  const dir=fs.mkdtempSync(path.join(base,'trial-'));
  const script=path.join(dir,'evaluate.mjs'),code=path.join(dir,'sample.mjs');
  try{
    fs.writeFileSync(script,"import evaluate from './sample.mjs';\nconst value=await evaluate(JSON.parse(process.argv[2]));console.log(JSON.stringify(value));");
    function execute(text){
      fs.writeFileSync(code,text);
      const outcome=spawnSync(process.execPath,['--permission','--allow-fs-read='+dir,script,JSON.stringify(request.input)],{
        cwd:dir,windowsHide:true,timeout:3000,maxBuffer:1048576,encoding:'utf8',
        env:{...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{}),TZ:'UTC'}});
      if(outcome.error?.code==='ETIMEDOUT')return 'timeout';
      if(outcome.status!==0||outcome.error)return 'execution error';
      try{return isDeepStrictEqual(JSON.parse(outcome.stdout),request.expected)?'pass':'wrong output';}
      catch{return 'invalid output';}
    }
    const baseline=execute(source);
    check(baseline==='pass','Baseline failed: '+baseline);
    const changed=source.replace(find,()=>request.replace);
    const trial=execute(changed),restored=execute(source);
    check(hash(w.read(file))===request.sha256,'Original changed during trial');
    const state=restored!=='pass'?'review':trial==='wrong output'?'detected':trial==='pass'?'survived':'inconclusive';
    return {state,runtime,baseline,trial,restored,source:request.sha256,mutant:hash(changed)};
  }finally{
    for(const f of [script,code])if(fs.existsSync(f))fs.unlinkSync(f);
    fs.rmdirSync(dir);
  }
}
