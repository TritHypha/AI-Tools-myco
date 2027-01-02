#!/usr/bin/env node
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const [project,plan,output,...extra]=process.argv.slice(2);
const usage='myco-visual-capture PROJECT PLAN work/OUTPUT.json';
if(project==='--help'){
  console.log(usage);
}else if(!project||!plan||!output||extra.length){
  console.error(usage);
  process.exitCode=2;
}else{
  const script=fileURLToPath(new URL('./capture.py',import.meta.url));
  const run=spawnSync(process.env.MYCO_VISUAL_PYTHON||'python',['-I','-B',script,project,plan,output],
    {stdio:'inherit',timeout:120000});
  if(run.error)console.error(run.error.message);
  process.exitCode=run.status??2;
}
