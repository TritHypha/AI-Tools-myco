import {workspace,check,id} from '../myco-hub/core.mjs';
import {analyze,compact,plan} from './index.mjs';
import {python,certificate,lean} from './engines.mjs';
import {library,find} from './library.mjs';
import {explore} from './explore.mjs';

export const usage=[
 'myco-math PROJECT --find QUERY | --formula KEY | --symbolic FILE | --interval FILE',
 'myco-math PROJECT ID|--all --tokens | --audit | --lean | --graph',
 'myco-math PROJECT ID --lean-source | --revise FILE | --explore FILE'
].join('\n');
export function advanced(folder,selection,args){
  const direct=['--find','--formula','--symbolic','--interval'].includes(selection);
  const mode=direct?selection:args[0];
  const file=['--revise','--explore'].includes(mode);
  if(!direct&&!file&&!['--lean','--lean-source','--audit','--tokens','--graph'].includes(mode))return false;
  const w=workspace(folder);
  check(args.length===(direct?1:file?2:1),usage);
  const print=x=>console.log(JSON.stringify(x));
  if(direct){
    if(mode==='--find')print(find(library(w),args[0]));
    else if(mode==='--formula'){
      const entry=library(w).find(e=>e.key===args[0]);
      check(entry,'Unknown formula');
      print(entry.record);
    }else{
      const result=python(mode.slice(2),w.json(args[0]));
      if(result.equivalent===false)process.exitCode=2;
      print(result);
    }
    return true;
  }
  const all=selection==='--all';
  check(!all||(!file&&mode!=='--lean-source'),usage);
  const config=w.json('.myco-records/project.json'), seen=new Set();
  check(config.schema===1&&Array.isArray(config.records),'Invalid project');
  const records=config.records.filter(r=>{
    check(!seen.has(id(r.id)),'Duplicate ID');
    seen.add(r.id);
    return r.tool==='math'&&(all||r.id===selection);
  });
  check(records.length,'No matching math record');
  const shape=rows=>all?rows:rows[0];
  const rows=records.map(record=>{
    const key=record.id;
    if(mode==='--explore')return explore(record,w.json(args[1]));
    const p=file||mode==='--graph'?plan(record):null;
    const revision=file?p.revise(w.json(args[1])):null;
    const result=revision?.result??p?.initial??analyze(record);
    const summary={id:key,...compact(result)};
    if(result.state!=='matched')process.exitCode=2;
    switch(mode){
      case '--revise':return {...summary,recomputed:revision.recomputed};
      case '--graph':return {id:key,state:result.state,parents:p.parents};
      case '--lean-source':return certificate(record,result);
      case '--lean':return {...summary,...lean(certificate(record,result))};
      case '--audit':{
        const audit=python('audit',{record,result});
        if(audit.differences.length)process.exitCode=2;
        return {...summary,...audit};
      }
      case '--tokens':return {full:{id:key,...result},compact:summary};
    }
  });
  if(mode==='--tokens'){
    const payload=kind=>JSON.stringify(shape(rows.map(x=>x[kind])));
    print(python('tokens',{full:payload('full'),compact:payload('compact')}));
  }else if(mode==='--explore'||mode==='--lean-source')console.log(rows[0]);
  else print(shape(rows));
  return true;
}
