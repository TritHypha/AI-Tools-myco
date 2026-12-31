#!/usr/bin/env node
import {traceReview} from './trace.mjs';
const help='myco-trace PROJECT [--row N] or --example';
try{
  const [folder,opt,n,...rest]=process.argv.slice(2);
  if(folder==='--help')console.log(help);
  else if(folder==='--example')console.log(JSON.stringify({schema:1,file:'measurements.json',checks:[{column:'energy',target:'1',tolerance:'0.001'}]}));
  else {
    if(!folder||folder.startsWith('--')||rest.length||opt!==undefined&&(opt!=='--row'||!/^[1-9]\d*$/.test(n)))throw Error(help);
    const r=traceReview(folder,n===undefined?undefined:Number(n));
    console.log(JSON.stringify(r));
    if(r.state==='review')process.exitCode=1;
  }
}catch(e){console.error(e.message);process.exitCode=2;}
