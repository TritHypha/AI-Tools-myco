// Optional aggregate from explicit, per-event token deltas only. Never read chat logs.
import {check,id,workspace,hash} from '../myco-hub/core.mjs';
import fs from 'node:fs';
export function usage(folder,file,threshold=100000){
 const w=workspace(folder),raw=w.read(file),rows=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''));
 check(Number.isSafeInteger(threshold)&&threshold>0,'Invalid threshold');
 check(Array.isArray(rows)&&rows.length>0&&rows.length<=100000,'Expected 1..100000 events');
 const seen=new Set(),tasks=new Map();
 for(const row of rows){
  check(row&&Object.keys(row).every(k=>['event','task','input','output'].includes(k)),'Invalid event fields');
  check(!seen.has(id(row.event)),'Duplicate usage event');seen.add(row.event);
  const task=id(row.task),r=tasks.get(task)||{task,input:0,output:0,total:0,events:0,firstOver:null};
  for(const k of ['input','output']){
   check(Number.isSafeInteger(row[k])&&row[k]>=0,'Expected nonnegative integer deltas');
   r[k]+=row[k];r.total+=row[k];check(Number.isSafeInteger(r.total),'Unsafe total');
  }
  r.events++;
  if(r.total>threshold)r.firstOver??=row.event;
  tasks.set(task,r);
 }
 const records=[...tasks.values()].sort((a,b)=>b.total-a.total||a.task.localeCompare(b.task));
 const report={schema:1,scope:'supplied token deltas',threshold,sourceSha256:hash(raw),over:records.filter(x=>x.firstOver).length,records};
 const dir='.myco-hub/token-watcher';w.local(dir,true);
 const guard=w.local(dir+'/.gitignore');
 if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
 check(fs.readFileSync(guard,'utf8').trim()==='*','Cache guard required');
 w.save(dir,'usage.json',report);
 return report;
}
