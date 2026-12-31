#!/usr/bin/env node
import {inventory,project} from './project.mjs';
const [folder,option,...extra]=process.argv.slice(2);
if(!folder||folder==='--help'||extra.length||option&&option!=='--discover'){
  console.log('myco-numerics PROJECT [--discover]');
  if(folder!=='--help')process.exitCode=2;
}else try{
  if(option)console.log(JSON.stringify(inventory(folder),null,2));
  else{
    const r=project(folder);
    console.log(r.state,r.totals,r.formats);
    console.log('Manifest entries:',r.manifests.checked,'issues:',r.manifests.issues.length);
    if(r.gaps.length)console.log(r.gaps.slice(0,10));
    console.log('Private report: .myco-hub/numerical-stress/latest.json');
    process.exitCode=r.state==='incomplete'?2:r.state==='matched'?0:1;
  }
}catch(e){console.error(e.message);process.exitCode=2;}
