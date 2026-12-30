import {check,hash,id,label,list} from '../myco-hub/core.mjs';

const fields=['observed','labelled','decided','correct'];
const count=n=>Number.isSafeInteger(n)&&n>=0;
const ratio=(n,d)=>d ? n/d : null;

function pin(ref,read){
  check(ref && typeof ref.sha256==='string' && /^[a-f0-9]{64}$/.test(ref.sha256),'Expected a pinned evidence source');
  return hash(read(label(ref.file)))===ref.sha256;
}

export function assessClaim(record,{read}){
  const unit=label(record.unit);
  const plan=new Map();
  for(const entry of list(record.plan)){
    const caseId=id(entry.case);
    check(!plan.has(caseId)&&count(entry.total)&&entry.total>0,'Invalid or duplicate planned case');
    plan.set(caseId,entry.total);
  }
  const total=Array.from(plan.values()).reduce((sum,n)=>sum+n,0);
  check(count(total),'Claim population exceeds supported integer range');
  check(Array.isArray(record.observations),'Expected claim observations array');
  const observations=new Map(), unexpected=[];
  const counts=Object.fromEntries(fields.map(key=>[key,0]));
  for(const row of record.observations){
    const caseId=id(row.case);
    check(!observations.has(caseId),'Duplicate observation case');
    observations.set(caseId,row);
    const values=fields.map(key=>row[key]);
    check(values.every(count)&&values.slice(1).every((n,i)=>n<=values[i]),'Inconsistent claim counts');
    if(!plan.has(caseId)){
      unexpected.push(caseId);
      continue;
    }
    check(row.observed<=plan.get(caseId),'Observation exceeds planned population');
    for(const key of fields)counts[key]+=row[key];
  }
  const missing=Array.from(plan.keys()).filter(key=>!observations.has(key));
  check(record.checks && typeof record.checks==='object'&&!Array.isArray(record.checks),'Expected claim controls');
  const checks=list(Object.entries(record.checks));
  for(const [key,passed] of checks){
    id(key);
    check(typeof passed==='boolean','Expected boolean control result');
  }
  const failedChecks=checks.filter(([,passed])=>!passed).map(([key])=>key);
  const sourceMatches=pin(record.source,read);
  check(!counts.labelled||record.reference,'Labelled observations require a pinned reference');
  const referenceMatches=record.reference===undefined ? null : pin(record.reference,read);
  let state='measured';
  if(!sourceMatches||referenceMatches===false)state='stale';
  else if(missing.length||unexpected.length)state='incomplete';
  else if(failedChecks.length)state='control failed';
  else if(!counts.labelled)state='unlabelled';
  else if(!counts.decided)state='abstained';
  return {state,unit,total,...counts,
    observationCoverage:ratio(counts.observed,total),
    labelCoverage:ratio(counts.labelled,counts.observed),
    decisionCoverage:ratio(counts.decided,counts.labelled),
    accuracyWhenDecided:state==='measured'?ratio(counts.correct,counts.decided):null,
    missing,unexpected,failedChecks,sourceMatches,referenceMatches};
}
