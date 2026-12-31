/** Project-local, content-addressed numerical evidence. Data only, no project code execution. */
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {workspace,hash,digest,check,label,id,list} from '../myco-hub/core.mjs';
import {analyze} from './index.mjs';
import {stress} from '../myco-numerics/stress.mjs';
import {occurrences} from './occurrences.mjs';

const engines=['pass.mjs','occurrences.mjs','index.mjs','../myco-numerics/stress.mjs',
  '../myco-numerics/binary32.mjs','../myco-numerics/index.mjs','../myco-hub/core.mjs'];
const folder='.myco-records/math-passes';
const defaults='.myco-records/math-pass.json';
function known(o,allowed){
  check(o&&typeof o==='object'&&!Array.isArray(o),'Expected an object');
  for(const key of Object.keys(o))check(allowed.includes(key),'Unknown field '+key);
}
function rationalSteps(record){
  const evaluated=analyze(record),prior=new Map();
  function arg(x){
    if(Array.isArray(x))return x.map(arg);
    if(x.startsWith('$'))return prior.has(x.slice(1))?['step',prior.get(x.slice(1))]:['variable',x.slice(1)];
    return ['constant',x];
  }
  return record.steps.map((s,i)=>{
    const recipe=['rational-v1',s.op,s.args.map(arg)];
    const equationHash=digest(recipe);
    prior.set(s.name,equationHash);
    return {case:record.id??'record',test:s.name,kind:'rational',operation:s.op,equationHash,
      passed:evaluated.steps[i].matched,recordMatched:evaluated.state==='matched'};
  });
}
function numericalRows(suite){
  const r=stress(suite);
  return r.results.flatMap((c,i)=>{
    if(c.kind==='decimal')return [{case:c.id,test:'decimal',kind:c.kind,
      equationHash:digest(['absolute-comparison-v1',(c.components??[]).map(x=>x.name)]),passed:c.passed}];
    const entry=suite.cases[i];
    return c.rows.map((row,j)=>{
      const plan=entry.plans?.[j], operation=entry.b?'dot':'sum';
      const recipe=plan?['binary32-v1',operation,plan.tree,plan.rounding??'fused']:
        ['observed-reference-v1',operation,c.length];
      return {case:c.id,test:row.id,kind:row.kind,operation,length:c.length,equationHash:digest(recipe),
        familyHash:digest(['real-reference-v1',operation,c.length]),passed:row.passed,
        inputsSHA256:c.inputsSHA256,normalizedError:row.normalizedError??null,reason:row.reason??null};
    });
  });
}
export function inspect(project,manifest=defaults){
  const w=workspace(project),files=new Map();
  function file(p){
    if(!files.has(p)){
      const buf=w.read(p);
      files.set(p,{bytes:buf,sha256:hash(buf)});
    }
    return files.get(p);
  }
  function json(p){return JSON.parse(file(p).bytes.toString('utf8').replace(/^\uFEFF/,''));}
  const plan=json(manifest);
  known(plan,['records','scan']);
  const tools=Object.fromEntries(engines.map(path=>[path,hash(readFileSync(new URL(path,import.meta.url)))]));
  const seen=new Set(),records=[];
  for(const unit of list(plan.records)){
    known(unit,['id','source','anchor','assumptions','evidence','type','dependencies','bindings','pins']);
    check(!seen.has(id(unit.id)),'Duplicate record ID');seen.add(unit.id);
    const source=file(unit.source);
    const lines=source.bytes.toString('utf8').split(/\r?\n/);
    const linesOf=anchor=>{
      const matches=lines.flatMap((s,i)=>s.includes(label(anchor))?[i+1]:[]);
      check(matches.length>0,'Source anchor missing for '+unit.id);
      return matches;
    };
    const locations=linesOf(unit.anchor);
    const inputs=json(unit.evidence);
    const provenance={id:unit.id,source:unit.source,sourceHash:source.sha256,anchor:unit.anchor,locations,
      assumptions:label(unit.assumptions),evidence:unit.evidence,evidenceHash:file(unit.evidence).sha256,
      dependencies:(unit.dependencies??[]).map(path=>[path,file(path).sha256]),type:unit.type};
    check(['rational','stress'].includes(unit.type),'Expected rational or stress record');
    const rows=unit.type==='rational'?rationalSteps(inputs):numericalRows(inputs);
    if(unit.pins!==undefined || rows.some(x=>x.kind==='observed')){
      const pinned=[[unit.source,source.sha256],[unit.evidence,provenance.evidenceHash],...provenance.dependencies];
      check(unit.pins&&typeof unit.pins==='object'&&!Array.isArray(unit.pins),'Observed results require source, evidence and dependency pins');
      check(Object.keys(unit.pins).length===pinned.length&&pinned.every(([p,h])=>unit.pins[p]===h),
          'Stale or incomplete pin set for '+unit.id+'. Re-run the measurement.');
    }
    const bindings=unit.bindings??[];
    const assigned=new Set();
    for(const link of bindings){
      known(link,['prefix','anchor']);
      const sourceLines=linesOf(link.anchor);
      const matches=rows.filter(r=>r.case.startsWith(label(link.prefix)));
      check(matches.length,'Empty binding '+link.prefix);
      for(const row of matches){
        check(!assigned.has(row),'Ambiguous source binding');
        assigned.add(row);row.lines=sourceLines;
      }
    }
    if(bindings.length)check(assigned.size===rows.length,'Unbound cases');
    const state=rows.every(r=>r.passed)?'checked':'failed';
    const receipt={...provenance,state,rows};
    // Discovery is part of the ledger, separate from each numerical verdict.
    const evaluators=Object.fromEntries(Object.entries(tools).filter(([key])=>key!=='occurrences.mjs'));
    records.push({...receipt,stamp:digest(['math-check-v1',evaluators,receipt])});
  }
  const scan=plan.scan??[];
  check(Array.isArray(scan)&&new Set(scan).size===scan.length,'Expected distinct scan paths');
  const candidates=scan.flatMap(path=>occurrences(file(path).bytes.toString('utf8'),path));
  const report={version:1,manifest,tools,scan,files:[...files].map(([path,x])=>[path,x.sha256]),records,candidates};
  return {...report,stamp:digest(report)};
}
export function stamp(project,report){
  const w=workspace(project);
  const {stamp:key,...body}=report;
  check(key===digest(body),'Invalid report hash');
  const name=key+'.json',path=folder+'/'+name;
  if(existsSync(w.local(path)))check(digest(w.json(path))===digest(report),'Stored report changed');
  else w.save(folder,name,report,true);
  return path;
}
export function verify(project,key){
  check(/^[a-f0-9]{64}$/.test(key),'Supply a full lowercase ledger hash');
  const w=workspace(project),r=w.json(folder+'/'+key+'.json');
  const {stamp:saved,...body}=r;
  check(key===saved&&key===digest(body),'Stored report changed');
  const changed=r.files.filter(([p,h])=>{
    try{return hash(w.read(p))!==h;}catch{return true;}
  }).map(([p])=>p);
  if(changed.length)return {current:false,changed};
  const fresh=inspect(project,r.manifest);
  return {current:fresh.stamp===key,changed,failed:fresh.records.filter(r=>r.state==='failed').map(r=>r.id)};
}
export function trace(report,query=''){
  const hits=new Map();
  function add(key,group,where,description){
    if(!hits.has(key))hits.set(key,{key,group,description,uses:[]});
    hits.get(key).uses.push(where);
  }
  for(const rec of report.records)for(const row of rec.rows){
    const location={id:rec.id,file:rec.source,lines:row.lines??rec.locations,
      case:row.case,test:row.test,passed:row.passed,kind:row.kind,stamp:rec.stamp};
    add(row.equationHash,'checked expression or reference',location,row.test);
    if(row.familyHash)add(row.familyHash,'reference family',location,row.operation+' '+row.length);
  }
  for(const x of report.candidates){
    const location={file:x.file,line:x.line,syntaxHash:x.syntaxHash,expression:x.expression};
    add(x.patternHash,'unchecked syntax pattern',location,x.expression);
  }
  const q=query.toLowerCase();
  return [...hits.values()].filter(g=>!q||JSON.stringify(g).toLowerCase().includes(q))
    .sort((a,b)=>b.uses.length-a.uses.length);
}
export function coverage(report,query=''){
  const sources=[...new Set([...report.records.map(x=>x.source),...report.scan])];
  return trace(report,query).map(g=>{
    const files=new Set(g.uses.map(x=>x.file));
    return {key:g.key,group:g.group,description:g.description,uses:g.uses.length,
      failures:g.uses.filter(x=>x.passed===false).length,foundIn:[...files],noMatch:sources.filter(x=>!files.has(x))};
  });
}
function main([action,project,arg,...rest]){
  const usage='node myco-math/pass.mjs <index|stamp|find|where|verify> PROJECT [query or ledger hash]';
  if(action==='--help'){console.log(usage);return;}
  check(project&&rest.length===0&&['index','stamp','find','where','verify'].includes(action),usage);
  if(action==='verify'){
    const status=verify(project,arg);
    console.log(JSON.stringify(status));process.exitCode=status.current&&!status.failed.length?0:1;return;
  }
  check(!arg||action==='find'||action==='where',usage);
  const report=inspect(project),groups=trace(report,arg);
  if(action==='find'){console.log(JSON.stringify(groups,null,2));return;}
  if(action==='where'){console.log(JSON.stringify(coverage(report,arg),null,2));return;}
  const summary={stamp:report.stamp,records:report.records.map(r=>({id:r.id,state:r.state,
    checks:r.rows.length,failures:r.rows.filter(x=>!x.passed).length,stamp:r.stamp})),
    patterns:groups.filter(g=>g.group==='unchecked syntax pattern').length,occurrences:report.candidates.length};
  if(action==='stamp')summary.path=stamp(project,report);
  console.log(JSON.stringify(summary,null,2));
  if(summary.records.some(x=>x.failures))process.exitCode=1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}
}
