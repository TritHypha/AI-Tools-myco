import {check, hash, id, label, list, workspace} from '../myco-hub/core.mjs';

const commands={brief:'review-brief',geometry:'visual-geometry',mutations:'mutation-coverage'};
const key=(ctx,item)=>id(ctx)+'/'+id(item);
function unique(items,getId) {
  const map=new Map();
  for(const item of list(items)){
    const k=getId(item);
    check(!map.has(k),'Duplicate entry '+k);
    map.set(k,item);
  }
  return map;
}
function numeric(x,min=-Infinity) {
  check(Number.isFinite(x)&&x>=min,'Invalid coordinate or scale');
  return x;
}
function xy(pair){
  check(Array.isArray(pair)&&pair.length===2,'Expected two coordinates');
  return pair.map(x=>numeric(x));
}
// Render a reader copy from a positive list of fields. Never evaluate runner metadata.
function brief(plan,cases,answers){
  const lines=['# '+label(plan.title),'',label(plan.instructions)];
  for(const item of cases.values()){
    lines.push('','## '+item.id,'',label(item.question));
    if(answers){
      lines.push('','**Reviewer notes**','',label(item.answer));
      for(const field of ['assumptions','control','evidence','runner']){
        if(Object.hasOwn(item,field)) lines.push('',field+' — '+label(item[field]));
      }
    }
  }
  return lines.join('\n')+'\n';
}
function point(item,row,ctx){
  const expected=xy(item.expected);
  const tol=numeric(item.tolerance,0), resolution=numeric(item.resolution,0);
  check(['svg','css-px','device-px'].includes(item.unit),'Unknown coordinate unit');
  check(numeric(ctx.dpr)>0,'Invalid pixel ratio');
  if(!row) return {status:'missing'};
  check(item.unit===row.unit&&ctx.dpr===row.dpr,'Coordinate units or pixel ratio changed');
  const observed=xy(row.observed);
  const offset=numeric(Math.hypot(...observed.map((x,i)=>x-expected[i])));
  const status=offset<=tol?'match':offset<resolution?'unresolved':'displaced';
  return {status,expected,observed,offset,unit:item.unit,dpr:ctx.dpr};
}
function mutation(item,row){
  const wanted=unique(item.checks,c=>id(c.test));
  for(const c of wanted.values()) if(c.reason!==null) id(c.reason);
  const seen=row?unique(row.checks,c=>id(c.test)):new Map();
  for(const test of seen.keys()) check(wanted.has(test),'Unexpected check '+test);
  const checks=[];
  for(const [test,c] of wanted){
    const obs=seen.get(test);
    let status='missing';
    if(obs){
      check(typeof obs.ran==='boolean','Missing execution flag');
      if(!obs.ran) {
        check(obs.reason===null,'Unrun test cannot report a rejection');
        status='skipped';
      } else {
        if(obs.reason!==null) id(obs.reason);
        status=c.reason===obs.reason?'match':obs.reason===null?'escaped':
          c.reason===null?'unexpected-rejection':'wrong-reason';
      }
    }
    checks.push({test,status,expected:c.reason,actual:obs?.reason??null});
  }
  const issues=checks.filter(c=>c.status!=='match');
  return {status:issues.length?issues[0].status:'match',checks};
}
export function review(folder,kind,file,{answers=false}={}){
  check(Object.hasOwn(commands,kind),'Unknown check');
  const ws=workspace(folder);
  const bytes=ws.read(file);
  const plan=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
  check(plan.schema===1&&plan.kind===kind,'Wrong plan type');
  const cases=unique(plan.cases,item=>id(item.id));
  if(kind==='brief') return brief(plan,cases,answers);
  const contexts=unique(plan.contexts,c=>id(c.id));
  check(cases.size*contexts.size<=100000,'Plan too large');
  const raw=ws.read(plan.capture);
  const data=JSON.parse(raw.toString('utf8').replace(/^\uFEFF/,''));
  check(data.schema===1&&data.planSha256===hash(bytes),'Plan changed since capture');
  const sources=unique(plan.inputs,label);
  check(data.inputs&&typeof data.inputs==='object'&&!Array.isArray(data.inputs)&&
        Object.keys(data.inputs).length===sources.size,'Capture input set changed');
  for(const path of sources.keys()){
    check(Object.hasOwn(data.inputs,path)&&data.inputs[path]===hash(ws.read(path)),'Stale input '+path);
  }
  check(Array.isArray(data.rows),'Missing capture rows');
  const rows=data.rows.length?unique(data.rows,r=>key(r.context,r.id)):new Map();
  for(const row of rows.values()) check(contexts.has(row.context)&&cases.has(row.id),'Unplanned observation');
  const results=[], groups=new Map();
  for(const [context,ctx] of contexts) for(const [name,item] of cases){
    const k=key(context,name);
    const r=(kind==='geometry'?point:mutation)(item,rows.get(k),ctx);
    const group=id(item.group??'all');
    if(!groups.has(group)) groups.set(group,{total:0,matched:0,issues:[]});
    const counts=groups.get(group);
    counts.total++;
    if(r.status==='match') counts.matched++;
    else counts.issues.push(k);
    results.push({context,id:name,group,...r});
  }
  const issues=results.filter(r=>r.status!=='match').length;
  return {schema:1,kind,state:issues?'review':'checked',planSha256:hash(bytes),captureSha256:hash(raw),
    cases:results.length,issues,groups:Object.fromEntries(groups),results};
}
export function main(kind,args){
  const name='myco-'+commands[kind];
  const usage=name+' PROJECT [--plan RELATIVE.json] '+(kind==='brief'?'[--answers]':'[--json]');
  try{
    if(args.length===1&&args[0]==='--help'){console.log(usage);return}
    const [folder,...opts]=args;
    check(folder&&!folder.startsWith('-'),usage);
    const flag=kind==='brief'?'--answers':'--json';
    const extended=opts.at(-1)===flag;
    if(extended) opts.pop();
    check(!opts.length||(opts.length===2&&opts[0]==='--plan'&&!opts[1].startsWith('-')),usage);
    const out=review(folder,kind,opts[1]??'.myco-records/'+commands[kind]+'.json',{answers:extended});
    if(kind==='brief'){process.stdout.write(out);return}
    console.log(extended?JSON.stringify(out):[name,out.state,out.cases+' cases',out.issues+' to review',
      ...out.results.filter(r=>r.status!=='match').slice(0,5).map(r=>r.context+'/'+r.id+' '+r.status)].join(' · '));
    process.exitCode=out.issues?1:0;
  }catch(err){console.error(name,err.message);process.exitCode=2}
}
