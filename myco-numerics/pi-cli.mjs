#!/usr/bin/env node
import {piCheck,piReview} from './pi.mjs';
const args=process.argv.slice(2),help='myco-pi PROJECT | --places N | --example';
try{
 if(args.length===1&&args[0]==='--help')console.log(help);
 else if(args.length===1&&args[0]==='--example')console.log(JSON.stringify({schema:1,records:[{id:'turn',numerator:2,places:6,observed:'6.283185'}]}));
 else if(args.length===2&&args[0]==='--places'&&/^\d+$/.test(args[1]))console.log(JSON.stringify(piCheck({places:Number(args[1])})));
 else if(args.length===1&&!args[0].startsWith('--')){
   const r=piReview(args[0]);
   for(const x of r.results)console.log(x.id,x.state,x.reference);
   if(r.results.some(t=>['different','inconclusive'].includes(t.state)))process.exitCode=1;
 }else throw Error(help);
}catch(e){console.error(e.message);process.exitCode=2;}
