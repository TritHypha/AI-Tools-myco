/** A separate coverage overlay. Never change the matched timing sample. */
export function triage(input) {
  const {archive, baseline, probes, expected}=input;
  const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
  const pair=(task,fn)=>JSON.stringify([task,fn]);
  if(!digest(archive)||!Array.isArray(baseline)||!baseline.length||!Array.isArray(probes)
     ||!Number.isSafeInteger(expected)||expected!==probes.length)throw Error("Incomplete coverage input");
  const tasks=new Map(),entries=new Map(),seen=new Set();
  for(const f of baseline){
    const {task,fn,hash,file,line}=f;
    if(!task||!fn||!file||!Number.isSafeInteger(line)||line<1||!digest(hash)||f.archive!==archive)
      throw Error('Invalid or stale baseline');
    const key=pair(task,fn);
    if(entries.has(key))throw Error('Duplicate baseline function');
    if(!tasks.has(task))tasks.set(task,{task,original:0,solve:0,direct:0,missing:0});
    if(f.coverage==='missing')tasks.get(task).original++;
    else if(!['solve','direct'].includes(f.coverage))throw Error("Unknown coverage");
    entries.set(key,{task,fn,file,line,hash,initial:f.coverage,status:f.coverage,evidence:[]});
  }
  for(const p of probes){
    const key=pair(p.task,p.id);
    if(!p.id||seen.has(key)||!tasks.has(p.task)||p.archive!==archive||!digest(p.receipt)
       ||p.complete!==true||p.replayed!==true||!['solve','direct'].includes(p.mode)
       ||!Array.isArray(p.calls)||p.calls.length===0)throw Error('Stale, duplicate or incomplete follow-up');
    seen.add(key);
    for(const {fn,count} of p.calls){
      if(!Number.isSafeInteger(count)||count<=0||!fn)throw Error('Bad call count');
      const f=entries.get(pair(p.task,fn));
      if(!f||f.initial!=='missing')continue;
      f.evidence.push({mode:p.mode,id:p.id,count,receipt:p.receipt});
      if(f.status!=='solve')f.status=p.mode;
    }
  }
  const rows=[...entries.values()].filter(f=>f.initial==='missing');
  const copies=new Map();
  for(const r of rows){
    tasks.get(r.task)[r.status]++;
    if(r.status==='missing')copies.set(r.hash,(copies.get(r.hash)||0)+1);
  }
  for(const r of rows)r.openCopies=copies.get(r.hash)||0;
  const summary=[...tasks.values()].sort((a,b)=>b.missing-a.missing||a.task.localeCompare(b.task));
  const totals=Object.fromEntries(['original','solve','direct','missing'].map(k=>[k,summary.reduce((a,t)=>a+t[k],0)]));
  return {archive,build:input.build,probes:seen.size,totals,distinctMissing:copies.size,summary,rows};
}
