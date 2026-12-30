import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {workspace,check,hash} from '../myco-hub/core.mjs';
import {observedWorkspace} from '../myco-hub/snapshot.mjs';

export function environmentSnapshot(folder,options={}){
 const w=observedWorkspace(workspace(folder));
 check(options&&typeof options==='object'&&!Array.isArray(options),'Expected environment options');
 check(Object.keys(options).every(k=>['files','python'].includes(k)),'Unknown environment option');
 const files=options.files??[];
 check(Array.isArray(files)&&files.length<=64&&files.every(x=>typeof x==='string')&&new Set(files).size===files.length,'Expected up to 64 unique project file paths');
 const dependencies=files.map(file=>({file,sha256:hash(w.read(file))}));
 const threads={};
 for(const key of ['OMP_NUM_THREADS','OPENBLAS_NUM_THREADS','MKL_NUM_THREADS','NUMEXPR_NUM_THREADS','VECLIB_MAXIMUM_THREADS']){
  const x=process.env[key];threads[key]=x===undefined?null:/^[1-9][0-9]{0,4}$/.test(x)?Number(x):'unrecognised';
 }
 const result={schema:1,node:process.version,platform:process.platform,arch:process.arch,
  executable:hash(fs.readFileSync(process.execPath)),threads,dependencies};
 if(options.python){
  const p=options.python;
  check(p&&Object.keys(p).every(k=>['executable','packages'].includes(k)),'Unknown Python option');
  check(typeof p.executable==='string'&&path.isAbsolute(p.executable)&&fs.statSync(p.executable).isFile(),'Select an absolute trusted Python executable');
  check(Array.isArray(p.packages)&&p.packages.length<=64&&p.packages.every(n=>typeof n==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,100}$/.test(n))&&new Set(p.packages).size===p.packages.length,'Expected selected package names');
  const executable=hash(fs.readFileSync(p.executable));
  const code="import sys,json,importlib.metadata as m\nnames=json.loads(sys.argv[1]);out={}\nfor name in names:\n try: out[name]=m.version(name)\n except m.PackageNotFoundError: out[name]=None\nprint(json.dumps(dict(version='.'.join(map(str,sys.version_info[:3])),packages=out)))";
  const raw=spawnSync(p.executable,['-I','-B','-c',code,JSON.stringify([...p.packages].sort())],{windowsHide:true,timeout:5000,killSignal:'SIGKILL',maxBuffer:1048576,encoding:'utf8'});
  check(raw.status===0&&!raw.error,'Python metadata probe failed');
  const data=JSON.parse(raw.stdout);
  check(/^\d+\.\d+\.\d+$/.test(data.version),'Invalid Python metadata');
  check(hash(fs.readFileSync(p.executable))===executable,'Python executable changed during probe');
  result.python={...data,executable};
 }
 result.snapshot=w.verify();
 return result;
}
