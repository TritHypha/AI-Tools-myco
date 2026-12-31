import fs from 'node:fs';
import {check,hash,id,label,list,workspace} from '../myco-hub/core.mjs';
import {minimumPrecision,display} from './printed.mjs';

function keys(x,allowed){
  check(x && typeof x==='object' && !Array.isArray(x) &&
    Object.keys(x).every(k=>allowed.includes(k)),'Unknown or invalid document setting');
}
function fields(text,templates){
  const lines=text.split(/\r?\n/);
  const values=new Map();
  for(const template of list(templates)){
    const parts=label(template).split(/\{([a-z][a-z0-9_-]*)\}/g);
    check(parts.length>=3 && parts.length<=41 && template.length<=8192,'Expected a line with named fields');
    const names=parts.filter((_,i)=>i%2);
    const literals=parts.filter((_,i)=>!(i%2));
    const found=[];
    for(const [index,line] of lines.entries()){
      if(!line.startsWith(literals[0]))continue;
      let rest=line.slice(literals[0].length);
      const row=[];
      for(const suffix of literals.slice(1)){
        const num=/^-?\d+(?:\.\d+)?/.exec(rest)?.[0];
        if(!num || !rest.slice(num.length).startsWith(suffix))break;
        row.push(num);rest=rest.slice(num.length+suffix.length);
      }
      if(!rest && row.length===names.length)found.push({line:index+1,row});
    }
    check(found.length===1,'Missing or ambiguous line for '+names.join(', '));
    names.forEach((name,i)=>{
      check(!values.has(name),'Duplicate field '+name);
      values.set(name,{printed:found[0].row[i],line:found[0].line});
    });
  }
  return values;
}

export function checkDocument(text,source,plan){
  keys(plan,['lines','fields','products']);
  const values=fields(text,plan.lines);
  const rows=[];
  check(Object.keys(plan.fields).length===values.size,'Field count mismatch');
  for(const [name,v] of values){
    check(Object.hasOwn(plan.fields,name),'Unmapped field '+name);
    const spec=plan.fields[name];
    keys(spec,['path','places','half']);
    let raw=source;
    for(const part of list(spec.path)){
      check(typeof part==='string'&&raw!==null&&typeof raw==='object'&&Object.hasOwn(raw,part),'Unknown reference '+name);
      raw=raw[part];
    }
    check(typeof raw==='string','Use decimal strings in the source');
    if(spec.half!==undefined){
      check(spec.half===true && /^\d+(\.\d+)?$/.test(raw)&&raw.length<=254,'Invalid half source');
      const n=(raw.split('.')[1]?.length??0)+1;
      const s=String(BigInt(raw.replace('.',''))*5n).padStart(n+1,'0');
      raw=s.slice(0,-n)+'.'+s.slice(-n);
    }
    v.source=raw;
    const expected=display(raw,spec.places??(v.printed.split('.')[1]?.length??0));
    rows.push({name,line:v.line,printed:v.printed,expected,match:v.printed===expected});
  }
  const get=name=>{check(values.has(name),'Missing operand '+name);return values.get(name);};
  const seen=new Set();
  const products=(plan.products??[]).map(item=>{
    keys(item,['id','inputs','output','numerator','denominator','maxPlaces']);
    check(!seen.has(id(item.id)),'Duplicate product');seen.add(item.id);
    const inputs=list(item.inputs).map(get);
    const target=get(item.output);
    const answer=rows.find(x=>x.name===item.output).expected;
    return {id:item.id,fields:item.inputs,output:item.output,answer,printed:target.printed,
      ...minimumPrecision({...item,inputs,answer})};
  });
  const state=rows.some(x=>!x.match)?'mismatch':products.some(x=>!x.stable)?'review':'matched';
  return {state,rows,products};
}

export function documentReport(folder,config='.myco-records/documents.json'){
  const w=workspace(folder);
  const bytes=w.read(config);
  const parse=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
  const cfg=parse(bytes);
  keys(cfg,['schema','source','sha256','plans','documents']);
  check(cfg.schema===1,'Unsupported document schema');
  const source=w.read(cfg.source);
  check(hash(source)===cfg.sha256,'Reference hash mismatch');
  const ref=parse(source),seen=new Set();
  const documents=list(cfg.documents).map(entry=>{
    keys(entry,['id','file','plan']);
    check(!seen.has(id(entry.id)),'Duplicate document');seen.add(entry.id);
    check(Object.hasOwn(cfg.plans,id(entry.plan)),'Missing plan');
    const raw=w.read(entry.file);
    return {id:entry.id,file:entry.file,sha256:hash(raw),
      ...checkDocument(raw.toString('utf8').replace(/^\uFEFF/,''),ref,cfg.plans[entry.plan])};
  });
  const state=documents.some(d=>d.state==='mismatch')?'mismatch':documents.some(d=>d.state==='review')?'review':'matched';
  const result={schema:1,state,generated:new Date().toISOString(),config,configHash:hash(bytes),source:cfg.source,sourceHash:hash(source),documents};
  const dir='.myco-hub/document-precision';
  w.local(dir,true);
  const guard=w.local(dir+'/.gitignore');
  if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
  check(fs.readFileSync(guard,'utf8').trim()==='*','Missing private cache guard');
  w.save(dir,'latest.json',result);
  return result;
}
