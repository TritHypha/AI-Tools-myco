import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {workspace,check,id,hash} from '../myco-hub/core.mjs';
import {minimize} from '../myco-mutation/reduce.mjs';
const logic={runner:hash(fs.readFileSync(new URL(import.meta.url))),
 reducer:hash(fs.readFileSync(new URL('../myco-mutation/reduce.mjs',import.meta.url)))};

export async function reduceTrial(folder,file,request){
 const w=workspace(folder);check(Number(process.versions.node.split('.')[0])>=24,'Node 24+ required');
 check(file.endsWith('.mjs')&&request.approve==='run trusted reduction','Explicit trusted reduction approval required');
 const alias=id(request.alias),destination='.myco-records/reductions/'+alias+'.json';
 check(!fs.existsSync(w.local(destination)),'Reduction alias already exists');
 const source=w.read(file),input=w.read(request.input.file);
 check(hash(source)===request.sha256&&hash(input)===request.input.sha256,'Source or input digest mismatch');
 check(source.equals(Buffer.from(source.toString('utf8'))),'Expected UTF-8 adapter');
 const totalMs=request.totalMs??10000,timeoutMs=request.timeoutMs??1000;
 check(Number.isSafeInteger(totalMs)&&totalMs>=100&&totalMs<=60000,'Expected totalMs from 100 to 60000');
 check(Number.isSafeInteger(timeoutMs)&&timeoutMs>=50&&timeoutMs<=3000,'Expected timeoutMs from 50 to 3000');
 const base=w.local('.myco-hub/reductions',true),dir=fs.mkdtempSync(path.join(base,'reduce-'));
 const script=path.join(dir,'evaluate.mjs'),adapter=path.join(dir,'adapter.mjs'),sample=path.join(dir,'input.json');
 const start=performance.now(),runtime={node:process.version,platform:process.platform,arch:process.arch,executable:hash(fs.readFileSync(process.execPath))};
 try{
  fs.writeFileSync(adapter,source);
  // A repair export is optional; it is checked separately from the failure witness.
  fs.writeFileSync(script,"import fs from 'node:fs';import * as adapter from './adapter.mjs';const input=JSON.parse(fs.readFileSync('./input.json'));const fn=process.argv[2]==='repair'?adapter.repair:adapter.default;console.log(JSON.stringify(typeof fn==='function'?await fn(input):{valid:false,failure:null}));");
  function execute(value,mode='evaluate'){
   const remaining=Math.floor(totalMs-(performance.now()-start));
   check(remaining>0,'Reduction time budget exhausted');
   fs.writeFileSync(sample,JSON.stringify(value));
   const r=spawnSync(process.execPath,['--permission','--allow-fs-read='+dir,script,mode],{cwd:dir,windowsHide:true,
    timeout:Math.min(timeoutMs,remaining),killSignal:'SIGKILL',maxBuffer:1048576,encoding:'utf8',
    env:{...(process.platform==='win32'?{SystemRoot:process.env.SystemRoot}:{}),TZ:'UTC'}});
   check(!r.error&&r.status===0,'Adapter failed or timed out');
   return JSON.parse(r.stdout);
  }
  const result=await minimize(JSON.parse(input.toString('utf8').replace(/^\uFEFF/,'')),execute,
   {failure:request.failure,maxCalls:request.maxCalls,expired:()=>performance.now()-start>=totalMs});
  let repair='unverified';
  if(result.state==='reduced'&&performance.now()-start<totalMs){
   try{const a=execute(result.reduced,'repair'),b=execute(result.reduced,'repair');
    repair=a?.valid===true&&b?.valid===true&&a.failure===null&&b.failure===null?'verified':'unverified';
   }catch{repair='unverified';}
  }
  check(hash(w.read(file))===request.sha256&&hash(w.read(request.input.file))===request.input.sha256,'Original files changed during reduction');
  const receipt={schema:1,...result,repair,runtime,logic,adapter:request.sha256,input:request.input.sha256,
   replay:{command:['node','myco-hub/cli.mjs','reduce','<PROJECT_ROOT>',file],request:{...request,alias:'<NEW_ALIAS>'},
    instruction:'Choose a fresh alias. Existing receipts are never overwritten.'},elapsedMs:performance.now()-start};
  w.save('.myco-records/reductions',alias+'.json',receipt,true);
  return receipt;
 }finally{
  for(const f of [script,adapter,sample])if(fs.existsSync(f))fs.unlinkSync(f);
  fs.rmdirSync(dir);
 }
}
