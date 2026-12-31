import {check,id,list} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {display} from './printed.mjs';

const only=(s,keys)=>check(s && typeof s==='object' && !Array.isArray(s) &&
  Object.keys(s).every(k=>keys.includes(k)),'Unknown trace field');
const scaled=(x,p)=>BigInt(x.replace('.',''))*10n**BigInt(p-(x.split('.')[1]?.length??0));
const extent=x=>x.split('.')[1]?.length??0;

// Indices are one-based sample numbers. Comparisons are exact decimal operations.
// A reference can be an observation, so a match never implies convergence.
export function inspectTrace(record){
  only(record,['id','title','values','places','reference','compare','intervals']);
  const key=id(record.id),{places,intervals}=record;
  const title=record.title??key;
  check(typeof title==='string' && title.trim() && title.length<=180 && !/\p{Cc}/u.test(title),'Invalid title');
  check(Number.isInteger(places)&&places>=0&&places<=120,'Expected 0..120 places');
  const raw=list(record.values);
  check(raw.length<=20000,'Too many samples');
  const last=record.compare==='last';
  check(last?record.reference===undefined:record.compare===undefined&&typeof record.reference==='string',
    'Supply reference or select compare: last');
  const target=display(last?raw.at(-1):record.reference,places);
  if(intervals!==undefined)check(Array.isArray(intervals)&&intervals.length===raw.length,'Interval count mismatch');
  const samples=[],episodes=[];
  let firstMatch=null,lastMismatch=null,firstBoundedMatch=null,firstBoundedConflict=null;
  let previous=false,start=null,lastStart=null,conflicts=0,lostBound=0;
  for(const [i,value] of raw.entries()){
    const n=i+1,rounded=display(value,places),match=rounded===target;
    if(match){
      firstMatch??=n;
      if(!previous)lastStart=n;
      if(start!==null){episodes.at(-1).returned=n;start=null;}
    }else{
      lastMismatch=n;
      if(previous){
        start=n;
        episodes.push({matched:lastStart,lost:n,returned:null});
      }
    }
    previous=match;
    let bound='unknown';
    const iv=intervals?.[i];
    if(iv!==null&&iv!==undefined){
      check(Array.isArray(iv)&&iv.length===2,'Expected two interval endpoints');
      const [lo,hi]=iv,lower=display(lo,places),upper=display(hi,places);
      const p=Math.max(extent(lo),extent(hi));
      check(scaled(lo,p)<=scaled(hi,p),'Reversed interval');
      bound=lower===upper?(lower===target?'match':'conflict'):'unresolved';
      if(bound==='match'&&match)firstBoundedMatch??=n;
      if(bound==='conflict'){conflicts++;firstBoundedConflict??=n;}
    }
    if(firstBoundedMatch!==null&&(!match||bound!=='match'))lostBound++;
    samples.push({n,value,rounded,match,bound});
  }
  return {id:key,title,places,reference:target,basis:last?'last observation':'supplied reference',
    firstMatch,lastMismatch,observedSuffix:previous?lastStart:null,firstBoundedMatch,firstBoundedConflict,
    conflicts,lostBound,episodes,returns:episodes.filter(e=>e.returned!==null).length,samples};
}

export function analyzeTraces(config){
  only(config,['schema','records']);
  check(config.schema===1,'Expected schema 1');
  const records=list(config.records);
  check(records.length<=100,'At most 100 traces');
  const seen=new Set();
  let count=0;
  const results=records.map(record=>{
    count+=list(record?.values).length;
    check(count<=30000,'Split inputs above 30000 samples');
    const result=inspectTrace(record);
    check(!seen.has(result.id),'Duplicate trace ID');
    seen.add(result.id);
    return result;
  });
  const total=f=>results.reduce((s,r)=>s+f(r),0);
  const summary={samples:count,losses:total(r=>r.episodes.length),returns:total(r=>r.returns),
    conflicts:total(r=>r.conflicts),unmatchedEnd:total(r=>Number(r.observedSuffix===null)),
    lostBound:total(r=>r.lostBound)};
  const state=summary.losses||summary.conflicts||summary.unmatchedEnd||summary.lostBound?'review':'observed';
  return {kind:'stability',state,summary,results};
}
export const stability=folder=>saveReview(folder,'stability',analyzeTraces);
export const example={schema:1,records:[{id:'series',title:'Successive estimates',places:2,
  reference:'1.25',values:['1.23','1.25','1.26','1.25','1.25'],
  intervals:[null,['1.23','1.27'],null,null,['1.249','1.251']]}]};
