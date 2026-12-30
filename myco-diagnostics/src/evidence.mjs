// Expose measurement limitations alongside each result. No hidden normalisation or value substitution.
export function evidence(run) {
  const sources=run.cases.map(c=>{
    const points=c.samples??(run.cases.length===1?run.samples:[])??[];
    const obs=points.filter(s=>Number.isFinite(s.memory_mib)).length;
    const notes=[];
    if(obs<5)notes.push(obs?"Sparse memory samples":"Memory unavailable");
    if(!Number.isFinite(c.cost))notes.push("No replayed objective");
    if(points.some((s,i)=>i>0&&Number.isFinite(s.cpu_s)&&Number.isFinite(points[i-1].cpu_s)&&s.cpu_s<points[i-1].cpu_s))
      notes.push("CPU total decreased");
    return {name:c.name,obs,peak:c.peak,child:c.childPeak??null,notes};
  });
  const issues=run.issues.map(e=>{
    const observer=["Incomplete trace","Unmatched trace"].includes(e.type);
    const kind=observer?"Observer":e.kind==="handled"?"Handled":e.kind==="unhandled"?"Unhandled":"Unclassified";
    const next=observer?"Repeat capture and check the source fingerprint.":kind==="Unhandled"?"Check exit status and the last verified checkpoint.":
      e.type==="TimeoutError"?"Check the budget, saved answer and child cleanup.":
      e.type==="ValidationError"||e.type==="Infeasible"?"Check proposal rejection against the independent replay.":"Inspect the caller and reproduce on this case.";
    return {...e,classification:kind,next};
  });
  return {sources,issues};
}

// ABBA / BAAB blocks. One aggregate per independent process, never one vote per inner iteration.
export function paired(rows){
  if(!Array.isArray(rows)||rows.length<4||rows.length%4)throw Error("Incomplete ABBA blocks");
  const [a,b]=rows;
  if(!a.signature||a.build==null||b.build==null||a.build===b.build)throw Error("Expected two versions with output signatures");
  const diffs=[],spread=[];
  for(let i=0;i<rows.length;i+=4){
    const r=rows.slice(i,i+4);
    if(r.some(x=>x.signature!==a.signature||!Number.isFinite(x.ms)||x.ms<=0||x.iterations!==a.iterations))throw Error("Different output, timing or iteration count");
    if(r[0].build!==r[3].build||r[1].build!==r[2].build||r[0].build===r[1].build||r.some(x=>![a.build,b.build].includes(x.build)))throw Error("Unbalanced execution order");
    for(let j=0;j<4;j+=2){
      const [left,right]=r[j].build===a.build?[r[j],r[j+1]]:[r[j+1],r[j]];
      diffs.push(100*(1-right.ms/left.ms));
      spread.push(Math.log(Math.max(left.ms,right.ms)/Math.min(left.ms,right.ms)));
    }
  }
  const ordered=[...diffs].sort((x,y)=>x-y),n=diffs.length;
  const wins=diffs.filter(x=>x>0).length,losses=diffs.filter(x=>x<0).length;
  const sorted=spread.sort((x,y)=>x-y);
  const medianSpread=100*Math.expm1((sorted[n/2-1]+sorted[n/2])/2);
  return {medianSpread,before:a.build,after:b.build,pairs:n,wins,losses,medianSaved:(ordered[n/2-1]+ordered[n/2])/2,
    outcome:n<4?"Few pairs":wins===n?"Faster in every pair":losses===n?"Slower in every pair":"Mixed",diffs};
}
