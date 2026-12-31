#!/usr/bin/env node
import {createVisual,example,comparison} from './index.mjs';
const [folder,opt,...rest]=process.argv.slice(2);
try{
  if(folder==='--help')console.log('myco-visual PROJECT or myco-visual --example [stability|bars|trend]');
  else if(folder==='--example' && !rest.length && [undefined,'stability','bars','trend'].includes(opt))
    console.log(JSON.stringify(!opt||opt==='stability'?example:{...comparison,template:opt},null,2));
  else if(folder&&!folder.startsWith('--')&&!opt&&!rest.length){
    const r=createVisual(folder);
    console.log('Private visual .myco-hub/visual/index.html',r.sha256);
  }else throw Error('myco-visual PROJECT or myco-visual --example [stability|bars|trend]');
}catch(e){console.error(e.message);process.exitCode=2;}
