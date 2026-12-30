#!/usr/bin/env node
import {investigate} from './investigate.mjs';
import fs from 'node:fs';
import {audit,appendReview,mutationTrial,reduceTrial,boundaryCases,environmentSnapshot} from '../myco-review/index.mjs';
import {history} from '../myco-impact/git-history.mjs';
import {summary} from '../myco-context/private.mjs';
import {example} from './example.mjs';
import {init,load} from './hub.mjs';
import {serve} from './server.mjs';
import {check,workspace,id} from './core.mjs';
const [cmd,folder,key,alias,...extra]=process.argv.slice(2);
const help='node myco-hub/cli.mjs init|example|inspect|refresh|audit PROJECT | decide PROJECT ID < JSON | investigate PROJECT FILE | trial|reduce PROJECT FILE < JSON | boundaries|environment PROJECT FILE ALIAS | show|identity|summary PROJECT ID | history PROJECT ALIAS | pin PROJECT ID ALIAS | serve PROJECT [PORT]';
try {
  check(!extra.length && (alias===undefined||['pin','boundaries','environment'].includes(cmd)) && (key===undefined||['investigate','reduce','boundaries','environment','decide','trial','history','show','identity','summary','pin','serve'].includes(cmd)),help);
  let data;
  switch(cmd){
    case undefined: case '--help': console.log(help);break;
    case 'example': data=example(folder);break;
    case 'init': data=init(folder);break;
    case 'refresh':case 'inspect':
      data=load(folder).report(cmd==='refresh');
      if(data.rows.some(r=>r.result.state==='error'||r.result.trials?.some(t=>t.state==='error')))process.exitCode=2;
      break;
    case 'investigate': data=investigate(folder,key);break;
    case 'audit':
      data=audit(folder);
      if(data.reviews.rows.some(r=>r.state==='unavailable') ||
        ['impact','timings','copies','briefings','decisions'].some(k=>data[k].some(r=>r.state==='error')))process.exitCode=2;
      break;
    case 'decide': data=appendReview(folder,key,JSON.parse(fs.readFileSync(0,'utf8')));break;
    case 'trial': data=mutationTrial(folder,key,JSON.parse(fs.readFileSync(0,'utf8')));break;
    case 'reduce': data=await reduceTrial(folder,key,JSON.parse(fs.readFileSync(0,'utf8')));break;
    case 'boundaries':case 'environment':{
      const w=workspace(folder),request=w.json(key),name=id(alias);
      data=cmd==='boundaries'?{schema:1,rule:request,cases:boundaryCases(request)}:environmentSnapshot(folder,request);
      w.save('.myco-records/'+cmd,name+'.json',data,true);break;
    }
    case 'history': data=history(folder,key);break;
    case 'summary': data=summary(load(folder),key);break;
    case 'identity': data=load(folder).identity(key);break;
    case 'show': data=load(folder).byId(key);break;
    case 'pin': data=load(folder).pin(key,alias);break;
    case 'serve': await serve(folder,Number(key??0));break;
    default: throw new Error(help);
  }
  if(data)console.log(JSON.stringify(data,null,2));
}catch(err){console.error(cmd==='summary'?'Summary unavailable':err.message);process.exitCode=1;}
