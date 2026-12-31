#!/usr/bin/env node
import {simulateProject,example} from './index.mjs';
const help='myco-maths-simulation PROJECT [--crossings] [--json] | --example';
const [p,...flags]=process.argv.slice(2),flag=flags.includes('--json'),crossings=flags.includes('--crossings');
try{
 if(!p||flags.some(x=>!['--crossings','--json'].includes(x)))throw Error(help);
 if(p==='--example')console.log(JSON.stringify({schema:1,cases:[example]},null,2));
 else if(p==='--help')console.log(help);
 else{
  if(p.startsWith('--'))throw Error(help);
  const r=simulateProject(p,{crossings});
  if(flag)console.log(JSON.stringify(r));
  else for(const x of r.results){
   if(x.crossings)console.log(x.id,x.crossings.total,'pair events',x.crossings.truncated?'(detail capped)':'');
   const z=x.levels.at(-1);
   console.log(x.id,x.state,x.method,'drift',z.maxEnergyDrift.toExponential(4),'difference',z.maxPositionDifference.toExponential(4),'first crossing',z.firstCrossing??'none',x.reasons.join(', '));
  }
  if(r.state==='review')process.exitCode=1;
 }
}catch(e){console.error(e.message);process.exitCode=2;}
