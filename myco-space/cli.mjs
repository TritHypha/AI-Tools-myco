#!/usr/bin/env node
import path from 'node:path';
import {scan,snapshots,retention} from './index.mjs';
import {check} from '../myco-hub/core.mjs';
const help=`myco-space PROJECT [--save NAME] [--compare NAME] [--hash-dir DIR] [--incremental]
                   [--release EXPECTED ACTUAL]
myco-space PROJECT --history | --recover | --retain COUNT [PINNED_NAME ...]
Use relative paths. Incremental hashing needs a named comparison with the same hash directory.
Release accepts JSON arrays or SHA256SUMS lists and an optional ZIP as ACTUAL.
A mismatch writes a report and exits 2. Invalid inputs exit 1.`;
const [folder,...args]=process.argv.slice(2);
if(!folder||folder==='--help'){
  console.log(help);
  if(!folder)process.exitCode=1;
}else try{
  if(args.length===1&&args[0]==='--history')console.table(snapshots(folder));
  else if(args[0]==='--retain'){
    const plan=retention(folder,Number(args[1]),args.slice(2));
    console.table(plan.rows);
    console.log('History bytes:',plan.bytes,'· Review bytes:',plan.reviewBytes,'· Preview only. Nothing removed.');
  }else if(args.length===1&&args[0]==='--recover'){
    const r=scan(folder,{recover:true});
    console.log('Restored completed report',r.scanId,r.generated);
  }else{
    const opts={};
    const value=()=>{const v=args.shift();check(v&&!v.startsWith('--'),help);return v;};
    while(args.length){
      const flag=args.shift();
      const key=new Map([['--compare','compare'],['--save','save'],['--hash-dir','hashDir'],
        ['--incremental','incremental'],['--release','release']]).get(flag);
      check(key&&!Object.hasOwn(opts,key),help);
      opts[key]=key==='incremental'?true:key==='release'?[value(),value()]:value();
    }
    const start=performance.now();
    const r=scan(folder,opts);
    console.log(r.preview?'Project .gitignore preview (no working tree)':'Git working tree');
    console.table(r.totals);
    console.log('Skipped paths:',r.skipped.length,'· Logical bytes. Categories overlap. No cleanup performed.');
    if(opts.save)console.log('Saved snapshot:',opts.save);
    if(r.hashing)console.table(r.hashing);
    if(r.changes){
      console.log('Changed paths:',r.changes.rows.length,'· Net bytes:',r.changes.netBytes,
        r.changes.partial?'· Partial coverage':'',r.changes.modeChanged?'· Git mode changed':'');
      console.table(r.changes.rows.slice(0,10));
    }
    if(r.release){
      const a=r.release;
      console.log('Release',a.passed?'matched':'requires review','· Expected',a.required,'· Observed',a.observed,'· Digests verified',a.verified);
      for(const field of ['missing','unexpected','privatePaths','mismatched']){
        if(a[field].length)console.log(field,a[field].length,JSON.stringify(a[field].slice(0,10)));
      }
      if(!a.passed)process.exitCode=2;
    }
    console.log('Elapsed ms:',Math.round(performance.now()-start),'· Node peak RSS KiB:',process.resourceUsage().maxRSS);
    console.log(path.resolve(folder,'.myco-space/index.html'));
  }
}catch(e){console.error(e.message);process.exitCode=1;}
