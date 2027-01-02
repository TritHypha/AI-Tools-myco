#!/usr/bin/env node
import {stability,example} from './stability.mjs';
import {crossingReview,crossingExample} from './polynomial-crossings.mjs';
const help='myco-stability PROJECT [--json | --strict | --crossings [--json]] or --example / --crossings-example';
const [folder,opt,...other]=process.argv.slice(2);
try{
  if(folder==='--example' && opt===undefined) console.log(JSON.stringify(example,null,2));
  else if(folder==='--crossings-example' && opt===undefined) console.log(JSON.stringify(crossingExample,null,2));
  else if(folder==='--help' && opt===undefined) console.log(help);
  else if(folder && !folder.startsWith('--') && opt==='--crossings' && (!other.length || other.length===1 && other[0]==='--json')){
    const report=crossingReview(folder);
    if(other.length)console.log(JSON.stringify(report));
    else{
      console.log(JSON.stringify(report.summary));
      console.log('Receipt: .myco-hub/polynomial-crossings/latest.json');
    }
    if(report.state==='unresolved')process.exitCode=1;
  }else{
    if(!folder||folder.startsWith('--')||other.length||![undefined,'--json','--strict'].includes(opt))
      throw Error(help);
    const report=stability(folder);
    if(opt==='--json')console.log(JSON.stringify(report));
    else for(const r of report.results)console.log(r.id,'first',r.firstMatch,'losses',r.episodes.length,'returns',r.returns,
      'observed suffix',r.observedSuffix,'bounded match',r.firstBoundedMatch,'conflicts',r.conflicts);
    if(opt==='--strict'&&report.state==='review')process.exitCode=1;
  }
}catch(e){console.error(e.message);process.exitCode=2;}
