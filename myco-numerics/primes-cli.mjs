#!/usr/bin/env node
import {primeIndex,primes} from './primes.mjs';
const args=process.argv.slice(2);
const usage='myco-primes PROJECT [--json] | myco-primes --list FROM TO | myco-primes --example';
try{
  if(args.length===1&&args[0]==='--help')console.log(usage);
  else if(args.length===1&&args[0]==='--example')console.log(JSON.stringify({schema:1,start:1,end:100,track:[1,2,9,97]}));
  else if(args[0]==='--list'&&args.length===3&&args.slice(1).every(x=>/^\d+$/.test(x))){
    console.log(primeIndex({start:Number(args[1]),end:Number(args[2])}).primes.join(' '));
  }else{
    if(!args[0]||args[0].startsWith('--')||args.length>2||args[1]&&args[1]!=='--json')throw Error(usage);
    const r=primes(args[0]);
    console.log(args[1]==='--json'?JSON.stringify(r):r.count+' primes from '+r.start+' to '+r.end+
      '. Private list in .myco-hub/primes/latest.json');
  }
}catch(e){console.error(e.message);process.exitCode=2;}
