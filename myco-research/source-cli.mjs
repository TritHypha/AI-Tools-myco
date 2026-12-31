#!/usr/bin/env node
import {trackSources} from './sources.mjs';
const [p,...args]=process.argv.slice(2);
const help='myco-research-source-tracker PROJECT [--plan relative-file.json] [--json]';
try{
 if(p==='--help')console.log(help);
 else{
   if(!p||p.startsWith('--'))throw Error(help);
   let plan,json=false;
   while(args.length){
    const k=args.shift();
    if(k==='--json')json=true;
    else if(k==='--plan'&&args.length&&!plan)plan=args.shift();
    else throw Error(help);
   }
   const r=trackSources(p,plan);
   if(json)console.log(JSON.stringify(r));
   else{
     console.log(r.state,r.results.length,'source checks ·',r.review.length,'claims need review');
     for(const item of r.results.filter(x=>x.state!=='located').slice(0,15))console.log(item.id,item.state,item.claims.slice(0,10).join(', '));
   }
   if(r.state==='review')process.exitCode=1;
 }
}catch(e){console.error(e.message);process.exitCode=2}
