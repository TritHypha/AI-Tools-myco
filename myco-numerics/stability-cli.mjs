#!/usr/bin/env node
import {stability,example} from './stability.mjs';
const [folder,opt,...other]=process.argv.slice(2);
try{
  if(folder==='--example') console.log(JSON.stringify(example,null,2));
  else if(folder==='--help') console.log('myco-stability PROJECT [--json | --strict] or myco-stability --example');
  else{
    if(!folder||folder.startsWith('--')||other.length||![undefined,'--json','--strict'].includes(opt))
      throw Error('myco-stability PROJECT [--json | --strict]');
    const report=stability(folder);
    if(opt==='--json')console.log(JSON.stringify(report));
    else for(const r of report.results)console.log(r.id,'first',r.firstMatch,'losses',r.episodes.length,'returns',r.returns,
      'observed suffix',r.observedSuffix,'bounded match',r.firstBoundedMatch,'conflicts',r.conflicts);
    if(opt==='--strict'&&report.state==='review')process.exitCode=1;
  }
}catch(e){console.error(e.message);process.exitCode=2;}
