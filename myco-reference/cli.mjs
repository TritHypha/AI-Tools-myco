#!/usr/bin/env node
import {reference,search} from './index.mjs';
const [root,mode,...words]=process.argv.slice(2);
if(!root||root==='--help'||(mode&&mode!=='search')){
  console.log('myco-reference PROJECT [search KEYWORDS]');
  if(root!=='--help')process.exitCode=2;
}else try{
  if(mode){
    const results=search(root,words.join(' '));
    console.log(results.length,'references');
    for(const e of results){
      console.log(e.id,e.title,'('+e.access+')',e.publisher,e.locator,e.url??e.file);
      if(e.line)console.log('  line',e.line,e.excerpt);
    }
  }else{
    const r=reference(root);
    console.log(r.entries.length,'references',r.citations,'registered citations',r.issues.length,'issues');
    for(const x of r.issues)console.log(x.file+':'+x.line,x.message);
    console.log('Offline check. Review source meaning and permissions separately.');
    if(r.issues.length)process.exitCode=1;
  }
}catch(e){console.error(e.message);process.exitCode=2;}
