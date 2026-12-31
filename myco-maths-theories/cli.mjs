#!/usr/bin/env node
import {theories} from './index.mjs';
const [p,opt,...other]=process.argv.slice(2);
try{
 if(p==='--example')console.log(JSON.stringify({schema:1,tests:[{case:'unit-spring',checks:[{id:'conservation',lhs:'energy',rhs:'initialEnergy',tolerance:.000002}]}]},null,2));
 else if(p==='--help')console.log('myco-maths-theories PROJECT [--json] or --example');
 else{
  if(!p||p.startsWith('--')||other.length||opt!==undefined&&opt!=='--json')throw Error('Expected project and optional --json');
  const r=theories(p);
  if(opt)console.log(JSON.stringify(r));
  else for(const x of r.results)console.log(x.id,x.state,x.samples,'samples',x.results.map(t=>t.id+' '+t.failures+' outside').join(' / '));
  if(r.state==='review')process.exitCode=1;
 }
}catch(e){console.error(e.message);process.exitCode=2;}
