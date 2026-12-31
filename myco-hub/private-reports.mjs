import fs from 'node:fs';
import {check,workspace,hash} from './core.mjs';

export function saveReview(folder,kind,run){
  const w=workspace(folder),dir='.myco-hub/'+kind,inputs=new Map();
  function read(file){
    if(!inputs.has(file))inputs.set(file,w.read(file));
    return inputs.get(file);
  }
  const config='.myco-records/'+kind+'.json';
  const cfg=JSON.parse(read(config).toString('utf8').replace(/^\uFEFF/,''));
  check(cfg.schema===1,'Expected schema 1');
  const report={schema:1,generated:new Date().toISOString(),...run(cfg,read),
    inputs:Array.from(inputs,([file,bytes])=>({file,sha256:hash(bytes)}))};
  w.local(dir,true);
  const guard=w.local(dir+'/.gitignore');
  if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
  check(fs.readFileSync(guard,'utf8').trim()==='*','Private cache guard required');
  w.save(dir,'latest.json',report);
  return report;
}

export function reviews(folder){
  const w=workspace(folder),hashes=new Map();
  return ['language','reference','document-precision'].map(kind=>{
    try{
      const file='.myco-hub/'+kind+'/latest.json';
      if(!fs.existsSync(w.local(file)))return {kind,state:'missing'};
      const r=w.json(file);
      check(r.schema===1,'Invalid report');
      const inputs=kind==='document-precision'?
        [{file:r.config,sha256:r.configHash},{file:r.source,sha256:r.sourceHash},...r.documents]:r.inputs;
      check(inputs.length>0,'No inputs');
      const changedLibrary=r.libraryHash&&
        hash(fs.readFileSync(new URL('../myco-reference/library.json',import.meta.url)))!==r.libraryHash;
      const stale=changedLibrary||inputs.some(({file,sha256})=>{
        if(!hashes.has(file))hashes.set(file,hash(w.read(file)));
        return hashes.get(file)!==sha256;
      });
      const items=kind==='document-precision'?r.documents.flatMap(d=>[
        ...d.rows.filter(f=>!f.match).map(f=>({file:d.file,line:f.line,message:f.name+' should read '+f.expected})),
        ...d.products.filter(p=>!p.stable).map(p=>({file:d.file,message:p.id+' needs a precision review'}))
      ]):r.issues;
      const summary=kind==='document-precision'?r.documents.length+' document(s)':
        kind==='language'?r.profile+' · '+r.documents.length+' document(s)':r.entries.length+' references · '+r.citations+' citations';
      return {kind,generated:r.generated,summary,state:stale?'outdated':r.state,count:items.length,items:items.slice(0,40)};
    }catch{return {kind,state:'unavailable'};}
  });
}
