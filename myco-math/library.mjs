import {existsSync} from 'node:fs';
import {check,hash,id,label} from '../myco-hub/core.mjs';
import {analyze} from './index.mjs';

const builtins=[
  ['mean','Arithmetic mean','Sum the observations and divide by their count. Average of two values.',
    {x:'2',y:'5'},[['total','sum',['$x','$y'],'7'],['average','divide',['$total','2'],'7/2']]],
  ['area','Triangle area','Multiply base by perpendicular height and divide by two.',
    {base:'5',height:'3'},[['rectangle','product',['$base','$height'],'15'],['area','divide',['$rectangle','2'],'15/2']]],
  ['det','Two by two determinant','Signed area or orientation of two vectors. Compute ad minus bc.',
    {a:'1',b:'2',c:'3',d:'4'},[['orientation','det',[['$a','$b'],['$c','$d']],'-2']]],
  ['taylor','Taylor coefficient','Divide the derivative of order n by n factorial at the expansion point.',
    {derivative:'3'},[['factor','factorial',['3'],'6'],['coefficient','divide',['$derivative','$factor'],'1/2']]]
].map(([key,title,definition,variables,rows])=>({key,definition,source:{file:'myco-math/library.mjs',anchor:key},
  record:{tool:'math',id:key,title,variables,steps:rows.map(([name,op,args,expected])=>({name,op,args,expected}))}}));

export function library(w){
  const path='.myco-records/math-library.json';
  const local=existsSync(w.local(path))?w.json(path):[];
  check(Array.isArray(local)&&local.length<=256,'Expected up to 256 local entries');
  const seen=new Set();
  for(const entry of local){
    const {file,sha256,anchor}=entry.source;
    const bytes=w.read(file);
    check(hash(bytes)===sha256&&bytes.toString('utf8').includes(label(anchor)),'Stale formula source');
  }
  const all=structuredClone([...builtins,...local]);
  for(const {key,definition,record,source} of all){
    check(!seen.has(id(key))&&record.tool==='math'&&record.id===key,'Duplicate key or invalid template');
    seen.add(key);
    check(label(record.title).length<=120&&label(definition).length<=600&&label(source.anchor).length<=200,'Library text too long');
    check(analyze(record).state==='matched','Formula example failed');
  }
  return all;
}
const words=s=>s.toLowerCase().match(/[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/gu)??[];
export function find(entries,query){
  const terms=[...new Set(words(query))];
  check(terms.length&&terms.length<=24,'Use 1–24 search terms');
  return entries.map(({key,record,source,definition})=>{
    const title=record.title;
    const tokens=new Set(words([key,title,definition,...record.steps.map(s=>s.op)].join(' ')));
    const matched=terms.filter(t=>tokens.has(t));
    return {key,title,matched,missing:terms.filter(t=>!tokens.has(t)),definition,source};
  }).filter(x=>x.matched.length&&!x.missing.some(t=>t.includes("."))).sort((a,b)=>b.matched.length-a.matched.length||a.key.localeCompare(b.key)).slice(0,5);
}
