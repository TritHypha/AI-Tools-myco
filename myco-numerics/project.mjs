import fs from 'node:fs';
import {workspace,check,hash,digest} from '../myco-hub/core.mjs';
import {discover,reconcile} from './inventory.mjs';
import {precision,boundaries,cancellation} from './precision.mjs';
import {stress} from './stress.mjs';

const dir='.myco-hub/numerical-stress';
const tools=()=>Object.fromEntries(['project','inventory','precision','index','stress','binary32'].map(key=>
  [key,hash(fs.readFileSync(new URL(key+'.mjs',import.meta.url)))]));
const parse=b=>JSON.parse(b.toString('utf8').replace(/^\uFEFF/,''));
const select=({id,actual,expected,tolerance,componentChecks,componentValues})=>
  ({id,actual,expected,tolerance,...(componentChecks===undefined&&componentValues===undefined?{}:{componentChecks,componentValues})});
export function inventory(folder){return discover(workspace(folder));}

export function project(folder){
  const w=workspace(folder),scope=discover(w),start=Date.now(),versions=tools();
  const reports=[],alerts=[],hidden=[],risks=[],gaps=[],pinned=[];
  const totals={decimal:0,decimalFailed:0,binary:0,binaryFailed:0,readings:0,decimalOutside:0,
    boundaryTests:0,uniqueBoundaryTests:0,boundaryFailed:0,unsupported:0,unexpected:0};
  const formats=Object.fromEntries(['binary32','binary64'].map(name=>[name,{loss:0,changedVerdict:0,overflow:0,underflow:0}]));
  const known=new Map();
  function reading(file,id,field,row){
    const key=JSON.stringify([row.actual,row.expected,row.tolerance]);
    let data=known.get(key);
    if(!data){
      const p=precision(row),tests=boundaries(row);
      totals.uniqueBoundaryTests+=tests.filter(x=>!x.unsupported).length;
      data={p,tests};known.set(key,data);
    }
    const {p,tests}=data;
    totals.readings++;totals.decimalOutside+=Number(!p.decimal);
    for(const t of tests){
      if(t.unsupported)totals.unsupported++;
      else{
        totals.boundaryTests++;
        if(!t.passed){totals.boundaryFailed++;alerts.push({file,id,field,test:t});}
      }
    }
    for(const [format,s] of Object.entries(formats)){
      const v=p[format];
      s.loss+=Number(v.loss);s.changedVerdict+=Number(v.within!==p.decimal);
      if(['overflow','underflow'].includes(v.state))s[v.state]++;
      if(v.loss||v.within!==p.decimal||v.state==='underflow')risks.push({file,id,field,format,actual:row.actual,
        expected:row.expected,tolerance:row.tolerance,decimal:p.decimal,...v});
    }
  }
  function apply(file,suite,prior,expect={},sourceHash){
    check(Array.isArray(suite.cases??[])&&Array.isArray(suite.checks??[]),'Invalid suite lists');
    const out=stress(suite,{includeInputs:!!prior?.results?.some(x=>Object.hasOwn(x,'input'))});
    if(prior){
      check(prior.suiteSHA256===out.suiteSHA256,'Baseline belongs to a different suite');
      check(prior.results.length===out.results.length,'Baseline coverage changed');
      check(prior.version===out.version&&prior.tests===out.tests,'Baseline schema or test count changed');
    }
    const byId=new Map((suite.checks??[]).map(c=>[c.id,c]));
    let unexpected=0;
    for(const [i,r] of out.results.entries()){
      const ref=prior?.results[i];
      if(prior)check(ref?.id===r.id,'Baseline IDs or order changed');
      if(r.kind==='decimal'){
        totals.decimal++;totals.decimalFailed+=Number(!r.passed);
        const c=byId.get(r.id);
        reading(file,r.id,'total',c);
        for(const [field,spec] of Object.entries(c.componentChecks??{}))
          reading(file,r.id,field,{...spec,actual:c.componentValues[field]});
        const mismatch=cancellation(c,r);
        if(mismatch)hidden.push({file,id:r.id,...mismatch});
      }else{
        totals.binary+=r.rows.length;totals.binaryFailed+=r.rows.filter(x=>!x.passed).length;
      }
      const wanted=Object.hasOwn(expect,r.id)?expect[r.id]:'within tolerance';
      const ok=prior?digest(r)===digest(ref):r.kind==='decimal'?r.state===wanted:r.rows.every(x=>x.passed);
      if(!ok){unexpected++;alerts.push({file,id:r.id,state:r.state??'binary32',expected:prior?'saved result':r.kind==='decimal'?wanted:'all plans pass'});}
    }
    totals.unexpected+=unexpected;
    reports.push({file,sourceHash,suiteSHA256:out.suiteSHA256,tests:out.tests,failedLimits:out.failures,unexpected,baseline:!!prior});
  }
  for(const file of scope.configs){
    try{
      const raw=w.read(file),cfg=parse(raw);
      check(cfg.schema===1&&Array.isArray(cfg.records),'Invalid Hub configuration');
      const rows=[],expect=Object.create(null);
      for(const r of cfg.records.filter(x=>x.tool==='numerics')){
        rows.push(select(r));
        for(const m of cfg.records.filter(x=>x.tool==='mutation'&&x.target===r.id)){
          for(const [i,t] of m.trials.entries()){
            check(['actual','componentValues'].includes(t.field)&&['component mismatch','outside tolerance'].includes(t.expected),'Unsupported numerical mutation');
            const id=m.id+'-'+i;
            rows.push({...select(r),id,[t.field]:t.value});expect[id]=t.expected;
          }
        }
      }
      if(rows.length)apply(file,{checks:rows},null,expect,hash(raw));
    }catch(e){gaps.push({file,error:e.message});}
  }
  for(const {file,baseline,sha256} of scope.suites){
    try{
      const raw=w.read(file);
      check(raw.length<=16*1024*1024,'Suite exceeds 16 MiB');
      let prior=null;
      if(baseline){
        const b=w.read(baseline);
        check(hash(b)===sha256,'Missing or changed baseline SHA-256');
        pinned.push({baseline,sha256});
        prior=parse(b);
      }else check(!sha256,'No baseline supplied');
      apply(file,parse(raw),prior,{},hash(raw));
    }catch(e){gaps.push({file,error:e.message});}
  }
  if(!reports.length)gaps.push({file:'project',error:'No usable numerical suites'});
  const manifests=reconcile(w,scope.manifests);
  const conflicts=manifests.conflicting.length;
  check(digest(versions)===digest(tools()),'Tools changed during run');
  const state=gaps.length||totals.unsupported?'incomplete':totals.unexpected||totals.boundaryFailed?'numerical failure':
    (manifests.issues.length||conflicts)?'integrity review':'matched';
  const report={schema:1,state,generated:new Date().toISOString(),elapsedMs:Date.now()-start,
    versions,scope,pinned,totals,formats,uniqueReadings:known.size,reports,alerts,hidden,risks,gaps,manifests};
  w.local(dir,true);
  const guard=w.local(dir+'/.gitignore');
  if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
  check(fs.readFileSync(guard,'utf8').trim()==='*','Stress cache needs a private ignore rule');
  w.save(dir,'latest.json',report);
  return report;
}
export function latest(folder){
  const w=workspace(folder);
  if(!fs.existsSync(w.local(dir+'/latest.json')))return {state:'missing'};
  const r=w.json(dir+'/latest.json');
  check(r.schema===1&&r.totals&&Array.isArray(r.reports),'Invalid stress report');
  return {...r,toolChanged:digest(r.versions)!==digest(tools())};
}
