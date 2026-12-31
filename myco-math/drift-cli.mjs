#!/usr/bin/env node
import {mathDrift} from './drift.mjs';

const [folder,...extra]=process.argv.slice(2);
if(!folder||folder==='--help'||extra.length){
  console.log('myco-math-drift PROJECT');
  if(folder!=='--help'||extra.length)process.exitCode=2;
}else try{
  const report=mathDrift(folder);
  const s=report.summary;
  console.log(report.state,s.records,'worksheets.',s.changed,'changed final values.',s.hidden,'changes with the same final value.');
  for(const r of report.records){
    if(r.state==='matched'&&!r.failed.length)continue;
    console.log(r.id,r.outcome);
    for(const c of r.changes)console.log(' ',c.kind,c.field,JSON.stringify(c.before),'→',JSON.stringify(c.after));
    if(r.failed?.length)console.log('  Unmet expectations in current worksheet:',r.failed.join(', '));
  }
  console.log('This compares two worksheets. Check their assumptions and expectations separately.');
  console.log('Private report: .myco-hub/math-drift/latest.json');
  process.exitCode=report.state==='matched'?0:report.state==='drift'?1:2;
}catch(error){console.error('Drift check incomplete.',error.message);process.exitCode=2;}
