import {Worker} from "node:worker_threads";
const checking=new Map();
import {readJson,get,history,sha,here} from "./core.mjs";
import fs from "node:fs";
import path from "node:path";
import {load,records} from "../../myco-hub/hub.mjs";
import {workspace} from "../../myco-hub/core.mjs";
import {toolRecords} from "./tool-records.mjs";
const memo=new Map();
export function catalog(store){
  const all=history(store,512);
  const key=sha(store.base+JSON.stringify(all));
  const bridge=path.join(store.base,"engineering.json");
  const project=fs.existsSync(bridge)?readJson(bridge):null;
  if(!memo.has(key)){
    const rows=[];
    for (const {id,time} of all){
      try{
        const run=get(store,id);
        rows.push({id,time,slug:run.slug,label:run.label,mode:run.mode,archive:run.archive,state:run.state,workload:run.workload,
          elapsed:run.elapsed,peak:run.peak,coverage:run.coverage,cases:run.cases.length,events:run.issues.length,
          runtime:run.runtime,observation:run.observation,
          regressions:run.regressions?.events?.length||0,functions:run.functions.length,
          measured:run.functions.filter(f=>f.calls>0).length});
      }catch{rows.push({id,time,label:"Unreadable receipt",state:"invalid"});}
    }
    memo.clear();
    memo.set(key,rows);
  }
  const tools=toolRecords(store.root);
  return {key:sha(key+JSON.stringify(project)+JSON.stringify(tools)),tools,project,name:path.basename(store.root),
    identity:{project:sha(store.root),cache:sha(store.base)},runs:memo.get(key)};
}
export function claimEvidence(root){
  const config=records+'/project.json';
  if(!fs.existsSync(path.join(root,config)))return {rows:[],omitted:0};
  try{
    const hub=load(root);
    const entries=workspace(root).json(config).records.filter(r=>r.tool==='evidence'&&r.claim===true);
    const rows=entries.slice(0,64).map(({id})=>{
      const record=hub.source(id);
      if(record.tool!=='evidence'||record.claim!==true)throw Error('Claim record changed');
      try{return {title:record.title,...hub.byId(id,'evidence')};}
      catch{return {title:record.title,state:'unavailable'};}
    });
    return {rows,omitted:entries.length-rows.length};
  }catch{return {rows:[],omitted:0,unavailable:true};}
}
export function workbench(store,route,send){
  if(route==="/"||route==="/workbench"){
    const read=name=>fs.readFileSync(path.join(here,name),"utf8");
    const script=read('simulator.mjs').replace(/^export /gm,'')+'\n'+read('simulator-view.js');
    return send(200,"text/html",read("workbench.html").replace('/* local simulation */',()=>script));
  }
  if(route==="/audit"){
    if(!checking.has(store.base)){
      checking.set(store.base,new Promise((resolve,reject)=>{
        const reader=new Worker(new URL('./verify-worker.mjs',import.meta.url),{workerData:store});
        const timer=setTimeout(()=>{reader.terminate();reject(Error('Timed out'));},30000);
        reader.once('message',resolve);
        reader.once('error',reject);
        reader.once('exit',()=>{clearTimeout(timer);reject(Error('Audit ended'));});
      }).finally(()=>checking.delete(store.base)));
    }
    return checking.get(store.base).then(x=>send(200,"application/json",JSON.stringify(x)),()=>send(422,"text/plain","Missing or unreadable project evidence"));
  }
  if(route==="/catalog"){
    try{return send(200,"application/json",JSON.stringify(catalog(store)));}
    catch{return send(422,"text/plain","Invalid project index");}
  }
  if(route==='/experiments'){
    const receipts=[];
    for(const {id} of history(store,512)){
      try{
        const run=get(store,id);
        if(run.mode==='experiment'||run.mode==='coverage')receipts.push({id:run.id,label:run.label,state:run.state,
          time:run.updated,archive:run.archive,experiment:run.experiment,pathCoverage:run.pathCoverage,issues:run.issues});
      }catch{ /* Existing catalog identifies unreadable files. */ }
      if(receipts.length>=64)break;
    }
    return send(200,'application/json',JSON.stringify({identity:sha(store.root),receipts,claims:claimEvidence(store.root)}));
  }
  return send(404,"text/plain","Unknown page");
}
