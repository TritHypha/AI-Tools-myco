import fs from 'node:fs';
import path from 'node:path';
import {workspace,hash} from '../../myco-hub/core.mjs';

// Read bounded summaries only. Never launch a project adapter from the workbench.
const kinds=['readiness','fields','artifacts','transfer','reduce','theorem','domains','decision','backend','ordered','transformed','patterns','pairing'];
const simple=['native','units','probability','machine','exposure','invariants','claims','visual-verification'];
// A dashboard refresh must not rescan a large dataset or show a stale result as current.
function checkInputs(w,inputs,config,memo){
  if(inputs.length>64)return 'inputs unchecked';
  if(new Set(inputs.map(x=>x.file)).size!==inputs.length)throw Error('Duplicate receipt input');
  const plan=inputs.find(v=>v.file===config);
  if(!plan)return 'plan changed';
  let status=null;
  for(const row of [plan,...inputs.filter(x=>x!==plan)]){
    const {file,sha256}=row;
    if(typeof file!=='string'||typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256))throw Error('Invalid record');
    if(!memo.seen.has(file)){
      const path=w.local(file);
      const stat=fs.statSync(path,{throwIfNoEntry:false});
      if(!stat?.isFile())return row===plan?'plan changed':'input changed';
      if(stat.size>memo.left||stat.size>1024*1024){
        status='inputs unchecked';
        continue;
      }
      const bytes=w.read(file);
      memo.left-=bytes.length;
      memo.seen.set(file,hash(bytes));
    }
    if(memo.seen.get(file)!==sha256)return row===plan?'plan changed':'input changed';
  }
  return status;
}
export function toolRecords(root){
  if(!fs.existsSync(path.join(root,'.myco-hub')))return [];
  let w;
  try{w=workspace(root)}catch{return []}
  const rows=[],memo={seen:new Map(),left:4*1024*1024};
  for(const kind of [...kinds.map(k=>'evidence-'+k),...simple]){
    const file='.myco-hub/'+kind+'/latest.json';
    try{
      const p=w.local(file);
      if(!fs.existsSync(p))continue;
      if(fs.statSync(p).size>256*1024){rows.push({kind,state:'large record',file});continue}
      const r=w.json(file);
      if(r.schema!==1||!Array.isArray(r.inputs)||!Number.isFinite(Date.parse(r.generated))||
         (r.kind!==kind&&'evidence-'+r.kind!==kind))throw Error();
      const config='.myco-records/'+kind+'.json';
      const stale=checkInputs(w,r.inputs,config,memo);
      const states=['checked','review','partial','timeout','rejected','error','within','matched','recorded','bounded'];
      rows.push({kind,state:stale??(states.includes(r.state)?r.state:'unknown'),file,
        generated:new Date(r.generated).toISOString(),inputs:r.inputs.length});
    }catch{rows.push({kind,state:'unavailable',file})}
  }
  return rows;
}
