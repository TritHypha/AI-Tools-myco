#!/usr/bin/env node
import {correlations} from './index.mjs';
const [p,opt,...rest]=process.argv.slice(2);
try{
 if(p==='--help')console.log('myco-maths-quantum-correlations PROJECT [--json] or --example');
 else if(p==='--example')console.log(JSON.stringify({schema:1,cases:[{id:'ideal',kind:'bell'},{id:'toy',kind:'pr'}]},null,2));
 else{
  if(!p||p.startsWith('--')||rest.length||opt!==undefined&&opt!=='--json')throw Error('Expected project and optional --json');
  const r=correlations(p);
  if(opt)console.log(JSON.stringify(r));
  else{
   console.log(r.localAssignments,'local assignments, maximum |S|',r.localMax);
   for(const x of r.results)console.log(x.id,'S',x.S.toFixed(10),'marginal gap',x.marginalGap.toExponential(2),x.noSignalling?'':'review');
  }
  if(r.state==='review')process.exitCode=1;
 }
}catch(e){console.error(e.message);process.exitCode=2}
