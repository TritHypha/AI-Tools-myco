#!/usr/bin/env node
import {editorNotes} from './notes.mjs';
import {language} from './index.mjs';
const [root,profile,...extra]=process.argv.slice(2);
if(!root||root==='--help'||extra.length){
  console.log('myco-language PROJECT [exposition|procedure|technical]');
  if(root!=='--help')process.exitCode=2;
}else try{
  const r=language(root,profile);
  editorNotes(root,r);
  console.log('Review sheet: .myco-hub/language/editor.md');
  console.log(r.profile,r.documents.length,'documents',r.issues.length,'reader review prompts');
  for(const x of r.issues)console.log(x.file+':'+x.line,x.message);
  if(r.issues.length)process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=2;}
