import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {check,hash} from '../myco-hub/core.mjs';

export function executable(cfg,ctx){
  check(ctx.execute,'Review the manifest and explicitly enable --execute for trusted local code');
  check(typeof cfg?.path==='string'&&path.isAbsolute(cfg.path),'Expected absolute executable');
  const file=fs.realpathSync(cfg.path);
  check(fs.statSync(file).isFile()&&fs.statSync(file).size<=256*1024*1024,'Expected bounded executable');
  const sha256=hash(fs.readFileSync(file));
  check(cfg.sha256===sha256,'Executable fingerprint changed');
  const timeout=cfg.timeout??10000;
  check(Number.isSafeInteger(timeout)&&timeout>=1&&timeout<=30000,'Timeout must be 1..30000 ms');
  return {file,sha256,timeout};
}
export function launch(engine,args,ctx,input){
  const r=spawnSync(engine.file,args,{cwd:ctx.root,encoding:'utf8',shell:false,windowsHide:true,
    input,timeout:engine.timeout,maxBuffer:1024*1024,killSignal:'SIGKILL'});
  return {exit:r.status,signal:r.signal,reason:r.error?.code??null,
    state:r.error?.code==='ETIMEDOUT'?'timeout':r.error?'error':r.status===0?'completed':'rejected',
    stdout:r.stdout??'',stderr:r.stderr??''};
}
export function pinned(desc,read){
  const bytes=read(desc.file);
  check(hash(bytes)===desc.sha256,'Stale input '+desc.file);
  return bytes;
}
