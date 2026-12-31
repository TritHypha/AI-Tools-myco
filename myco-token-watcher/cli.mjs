#!/usr/bin/env node
import {usage} from './usage.mjs';
import {scan,locate} from './index.mjs';
const help=[
 'myco-token-watcher PROJECT [--threshold N] [--file project-relative-path]... [--fresh] [--json]',
 'myco-token-watcher PROJECT --usage events.json [--threshold N] [--json]',
 'myco-token-watcher PROJECT --file path (--find literal | --at byte) [--bytes 1024] [--fresh] [--read | --json]'
].join('\n');
const integer=x=>{if(!/^\d+$/.test(x))throw Error(help);return Number(x)};
function main([p,...args]){
 if(p==='--help'){console.log(help);return}
 if(!p||p.startsWith('--'))throw Error(help);
 const files=[],opts=new Map();
 while(args.length){
  const k=args.shift();
  if(k==='--file'&&args[0]){files.push(args.shift());continue}
  if(opts.has(k))throw Error(help);
  if(['--fresh','--json','--read'].includes(k))opts.set(k,true);
  else if(['--usage','--threshold','--find','--at','--bytes'].includes(k)&&args[0]){
   const v=args.shift();
   opts.set(k,['--threshold','--at','--bytes'].includes(k)?integer(v):v);
  }else throw Error(help);
 }
 const threshold=opts.get('--threshold')??100000,force=opts.has('--fresh'),json=opts.has('--json');
 const source=opts.get('--usage'),read=opts.has('--read'),find=opts.get('--find'),at=opts.get('--at'),bytes=opts.get('--bytes');
 if(process.argv[1]?.endsWith('cache-search.mjs')&&find===undefined&&at===undefined)throw Error(help);
 if(read||find!==undefined||at!==undefined||bytes!==undefined){
   if(source||files.length!==1||opts.has('--threshold')||(read&&json))throw Error(help);
   const r=locate(p,files[0],{read,find,at,bytes,force});
   if(json)console.log(JSON.stringify(r.envelope));
   else if(r.status==='HIT'){
     const status='HIT · offset '+r.position+' · bytes ['+r.start+', '+r.end+') · source bytes checked '+r.sourceBytes+(r.fromCache?' · cached position':' · full verification');
     if(read){console.error(status);process.stdout.write(r.content)}
     else console.log(status+' · use --read to open');
   }else console.error(r.status+(r.status==='STALE'?' · refresh the project survey':''));
   if(r.status!=='HIT')process.exitCode=r.status==='MISS'?1:2;
 }else if(source){
   if(files.length||force)throw Error(help);
   const r=usage(p,source,threshold);
   if(json)console.log(JSON.stringify(r));
   else{
    console.log(r.over,'tasks above',threshold,'from supplied deltas. Full results in .myco-hub/token-watcher/usage.json');
    for(const x of r.records.filter(t=>t.firstOver).slice(0,10))console.log(x.task,x.total,'first over at',x.firstOver);
   }
 }else{
   const r=scan(p,{force,only:files,threshold});
   if(json)console.log(JSON.stringify(r));
   else{
    console.log(r.state,r.pathsOver,'paths,',r.uniqueOver,'unique over',r.threshold,'tokens. Unmeasured:',r.unmeasured.length);
    for(const x of r.measured.filter(x=>x.tokens>threshold).slice(0,10))console.log(x.tokens,x.paths.length+'×',JSON.stringify(x.paths[0]));
    if(r.windows)console.log('Large-file maps:',r.windows.built,'built,',r.windows.reused,'reused,',r.windows.skipped,'paths skipped.');
    console.log('Showing up to 10 groups. Full local report in .myco-hub/token-watcher/latest.json');
   }
   if(r.state==='incomplete')process.exitCode=2;
 }
}
try{main(process.argv.slice(2))}catch(e){console.error('ERROR',e.message);process.exitCode=2}
