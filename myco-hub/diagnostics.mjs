import {check,hash} from './core.mjs';
import {exitEvidence} from './exit-evidence.mjs';
import {liveness} from './liveness.mjs';

function resources(samples){
  const numeric=x=>Number.isFinite(x)&&x>=0;
  const rows=Array.isArray(samples)?samples:[];
  let first,last,peakMiB=null,valid=true;
  for(const row of rows){
    if(!numeric(row?.elapsed)||!numeric(row.cpu_s)||row.memory_mib!=null&&!numeric(row.memory_mib)||
       last&&(row.elapsed<=last.elapsed||row.cpu_s<last.cpu_s)){valid=false;break;}
    if(numeric(row.memory_mib))peakMiB=Math.max(peakMiB??0,row.memory_mib);
    first??=row;
    last=row;
  }
  const interval=valid&&rows.length>=2;
  return {state:interval&&peakMiB!==null?'sampled':'insufficient',points:rows.length,
    peakMiB:valid?peakMiB:null,cpuSeconds:interval?last.cpu_s-first.cpu_s:null};
}

export function diagnostics(json,reference,read){
  const legacy=typeof reference==='string';
  check(legacy||reference&&typeof reference==='object'&&!Array.isArray(reference),'Invalid diagnostic reference');
  const run=legacy?reference:reference.id;
  check(typeof run==='string' && /^[\w-]{1,82}$/.test(run),'Invalid run ID');
  const file='.myco-diagnostics/runs/'+run+'.json';
  const bytes=read?.(file);
  const data=bytes?JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,'')):json(file);
  check(data.schema===1 && data.id===run && Array.isArray(data.functions),'Invalid diagnostic receipt');
  check(data.functions.every(fn=>fn&&Number.isSafeInteger(fn.calls)&&fn.calls>=0),'Invalid diagnostic call count');
  const expected=legacy?{}:reference.expected;
  check(expected&&typeof expected==='object'&&!Array.isArray(expected),'Expected diagnostic identity');
  const fields=['archive','workload','mode','sha256'];
  check(Object.keys(expected).every(k=>fields.includes(k)),'Unknown diagnostic identity field');
  check(legacy||Object.keys(expected).length>0,'Supply expected diagnostic identity');
  const actual={archive:data.archive??null,workload:data.workload??null,mode:data.mode??null,sha256:bytes?hash(bytes):null};
  const checks=Object.entries(expected).map(([field,value])=>{
    check(typeof value==='string'&&value.trim().length>0,'Invalid expected diagnostic identity');
    if(field==='sha256')check(/^[a-f0-9]{64}$/.test(value),'Expected SHA-256');
    return {field,expected:value,actual:actual[field],state:actual[field]==null?'unknown':actual[field]===value?'matched':'mismatch'};
  });
  const state=legacy?'unscoped':checks.some(c=>c.state==='mismatch')?'mismatch':checks.some(c=>c.state==='unknown')?'unknown':'matched';
  const completion=data.state==='finished'?'finished':data.state==='failed'?'failed':'unverified';
  const inventory=data.coverage===true;
  if(!legacy&&reference.requireInventory!==undefined)check(typeof reference.requireInventory==='boolean','Expected boolean requireInventory');
  const warnings=[];
  if(!legacy&&reference.requireResources!==undefined)check(typeof reference.requireResources==='boolean','Expected boolean requireResources');
  const usage=reference.requireResources===true?resources(data.samples):null;
  const missingResources=usage?.state==='insufficient';
  if(missingResources)warnings.push('Required CPU interval or memory samples are missing or invalid.');
  if(state==='unscoped')warnings.push('No expected artifact, workload or mode supplied. Counts describe this receipt only.');
  if(state==='mismatch'||state==='unknown')warnings.push('Diagnostic identity does not establish the requested scope.');
  if(completion!=='finished')warnings.push('Capture completion is '+completion+'. Check worker exits and output separately.');
  const exit=exitEvidence(data);
  if(!legacy&&reference.requireSuccessfulExit!==undefined)check(typeof reference.requireSuccessfulExit==='boolean','Expected boolean requireSuccessfulExit');
  const exitReview=!legacy&&reference.requireSuccessfulExit===true&&(exit.status!=='exited'||exit.code!==0);
  if(exitReview)warnings.push('Required successful worker exit was not recorded.');
  if(data.mode==='watch')warnings.push("Watching does not establish the target's exit status.");
  if(reference.requireInventory===true&&!inventory)warnings.push('Required function inventory is absent.');
  const live=!legacy&&reference.liveness!==undefined?liveness(reference.liveness):null;
  const liveReview=live!==null&&(live.checkpoint!=='fresh'||live.process!=='matched-present-at-observation');
  if(live)warnings.push('Liveness describes supplied observations only, not a current process check or an exit.');
  if(liveReview)warnings.push('Checkpoint or process identity evidence is stale, missing, future-dated or mismatched.');
  return {run,label:data.label,mode:data.mode,state:data.state,seconds:data.elapsed,
    inventoryReported:inventory,listed:data.functions.length,
    called:data.functions.filter(fn=>fn.calls>0).length,
    completion,identity:{state,actual,checks},exitEvidence:exit,...(live?{liveness:live}:{}),...(usage?{resources:usage}:{}),
    issueCount:Array.isArray(data.issues)?data.issues.length:null,warnings,
    review:state==='mismatch'||state==='unknown'||completion!=='finished'||reference.requireInventory===true&&!inventory||liveReview||exitReview||missingResources};
}
