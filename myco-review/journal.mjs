import fs from 'node:fs';
import {check,id,label,workspace,hash} from '../myco-hub/core.mjs';
import {load} from '../myco-hub/hub.mjs';
import {fingerprint} from '../myco-hub/identity.mjs';

const dir='.myco-records/reviews';
function chain(w,key){
  const folder=dir+'/'+id(key);
  if(!fs.existsSync(w.local(folder)))return [];
  const names=fs.readdirSync(w.local(folder)).filter(x=>x.endsWith('.json')).sort();
  let previous=null;
  return names.map((name,i)=>{
    check(name===String(i+1).padStart(8,'0')+'.json','Review sequence gap');
    const row=w.json(folder+'/'+name);
    const {seal,...data}=row;
    check(data.key===key&&data.previous===previous&&seal===fingerprint(data),'Damaged review history');
    previous=seal;
    return row;
  });
}
export function inspectReviews(folder){
  const w=workspace(folder),hub=load(folder),matches=new Map();
  const rows=w.json('.myco-records/project.json').records.filter(r=>['evidence','memory'].includes(r.tool)).map(r=>{
    const events=chain(w,r.id),last=events.at(-1);
    try{
      const result=hub.byId(r.id),identity=fingerprint(hub.identity(r.id));
      let ready=result.state==='recorded',count=null;
      if(r.tool==='evidence'&&r.claim===true){
        ready=result.state==='measured';
      }else if(r.tool==='evidence'){
        const bytes=w.read(r.file);
        check(hash(bytes)===result.sha256,'Source changed while reading');
        const anchor=Buffer.from(label(r.anchor));
        const first=bytes.indexOf(anchor);
        count=first<0?'none':bytes.indexOf(anchor,first+1)<0?'one':'multiple';
        ready=result.state==='located'&&count==='one';
        if(!matches.has(result.sha256))matches.set(result.sha256,[]);
        matches.get(result.sha256).push(r.id);
      }
      const state=!ready?'unresolved':!last?'pending':last.identity!==identity?'stale':last.decision;
      return {key:r.id,tool:r.tool,state,identity,count,events,previous:last?.seal??null};
    }catch{return {key:r.id,tool:r.tool,state:'unavailable',events,previous:last?.seal??null};}
  });
  return {rows,sharedSources:[...matches.values()].filter(a=>a.length>1)};
}
export function appendReview(folder,key,request){
  const w=workspace(folder),sub=dir+'/'+id(key);
  w.local(sub,true);
  const lock=w.local(sub+'/writer.lock');
  const fd=fs.openSync(lock,'wx');
  try{
    const current=inspectReviews(folder).rows.find(x=>x.key===key);
    check(current && current.identity && current.previous===request.previous && current.identity===request.identity,'Reload review before writing');
    const allowed=current.tool==='memory'?['retain','reopen','defer']:['support','contradict','defer'];
    check(allowed.includes(request.decision),'Invalid decision');
    check(current.state!=='unresolved'||request.decision==='defer','Resolve evidence before deciding');
    const data={key,previous:current.previous,identity:current.identity,decision:request.decision,
      reviewer:label(request.reviewer),reason:label(request.reason),when:new Date().toISOString()};
    const row={...data,seal:fingerprint(data)};
    const tmp=w.local(sub+'/next.tmp');
    const dest=w.local(sub+'/'+String(current.events.length+1).padStart(8,'0')+'.json');
    fs.writeFileSync(tmp,JSON.stringify(row)+'\n',{flag:'wx'});
    try {fs.linkSync(tmp,dest);} finally {fs.unlinkSync(tmp);}
    return row;
  }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
