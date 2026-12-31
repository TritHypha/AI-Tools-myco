import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {workspace,check,hash} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {analyzeTraces} from '../myco-numerics/stability.mjs';

const shell=()=>fs.readFileSync(new URL('./template.html',import.meta.url),'utf8');
export const example={schema:1,title:'Calibration history',unit:'run',theme:'teal',template:'stability'};
export const comparison={schema:1,title:'Response time',unit:'ms',theme:'blue',template:'bars',
  series:[{title:'Median duration',values:['6.4','7.7','4.2'],labels:['A','B','C']}]};
function name(v){
  check(typeof v==='string'&&v.trim()&&v.length<=180&&!/\p{Cc}/u.test(v),'Expected short plain text');
  return v;
}
function only(x,keys){
  check(x && typeof x==='object' && !Array.isArray(x) && Object.keys(x).every(k=>keys.includes(k)),'Unknown template field');
}
function validate(cfg,traces){
  only(cfg,['schema','template','theme','unit','title','series']);
  const {schema,template,title,theme='teal',unit='sample'}=cfg;
  check(schema===1 && ['teal','blue','plum'].includes(theme),'Invalid theme or version');
  check(['trend','bars','stability'].includes(template),'Unknown template');
  const out={template,theme,title:name(title),unit:name(unit)};
  if(template==='stability'){
    check(cfg.series===undefined && traces,'Stability needs a trace plan');
    return {...out,series:analyzeTraces(traces).results};
  }
  check(Array.isArray(cfg.series)&&cfg.series.length>0&&cfg.series.length<=100,'Expected 1..100 series');
  let count=0;
  const series=cfg.series.map(r=>{
    only(r,['title','values','labels']);
    check(Array.isArray(r.values)&&r.values.length>0&&r.values.length<=20000,'Expected 1..20000 values');
    count+=r.values.length;
    check(count<=30000,'Too many values');
    if(r.labels!==undefined)check(Array.isArray(r.labels)&&r.labels.length===r.values.length,'Invalid labels');
    const samples=r.values.map((v,i)=>{
      check(typeof v==='string'&&v.length<=256&&/^-?\d+(\.\d+)?$/.test(v),'Use decimal strings');
      return {n:i+1,value:v,label:r.labels?name(r.labels[i]):String(i+1)};
    });
    return {title:name(r.title),samples};
  });
  return {...out,series};
}
export function renderVisual(cfg,traces){
  const payload=JSON.stringify(validate(cfg,traces)).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const html=shell().replace('@@DATA@@',()=>payload);
  check(Buffer.byteLength(html)<=24*1024*1024,'Visual too large');
  return html;
}
export function createVisual(folder){
  const w=workspace(folder);
  let html;
  const report=saveReview(folder,'visual',(cfg,read)=>{
    const traces=cfg.template==='stability'?JSON.parse(read('.myco-records/stability.json').toString().replace(/^\uFEFF/,'')):undefined;
    html=renderVisual(cfg,traces);
    return {kind:'visual',template:cfg.template,sha256:hash(html)};
  });
  const path=w.local('.myco-hub/visual/index.html'),tmp=path+'.'+randomUUID();
  fs.writeFileSync(tmp,html,{flag:'wx'});
  fs.renameSync(tmp,path);
  return report;
}
