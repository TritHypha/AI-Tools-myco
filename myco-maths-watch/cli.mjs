#!/usr/bin/env node
import {watch} from './index.mjs';
const [dir,...flags]=process.argv.slice(2);
const usage='myco-maths-watch PROJECT [--if-due] [--json]';
try{
  if(dir==='--help')console.log(usage);
  else{
    if(!dir||dir.startsWith('-')||flags.some(x=>!['--if-due','--json'].includes(x)))throw Error(usage);
    const r=watch(dir,{ifDue:flags.includes('--if-due')});
    console.log(flags.includes('--json')?JSON.stringify(r):
      [r.runtime.platform,r.runtime.node,r.reused?'cached':'live',r.state,...r.results.map(x=>x.name+' '+(x.pass?'ok':x.reason))].join(' · '));
    if(r.state!=='pass')process.exitCode=1;
  }
}catch(e){console.error(e.message);process.exitCode=2}
