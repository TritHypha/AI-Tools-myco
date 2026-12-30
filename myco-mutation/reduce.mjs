import {check,hash} from '../myco-hub/core.mjs';
import {isDeepStrictEqual} from 'node:util';

const encode=x=>JSON.stringify(x);
const copy=x=>JSON.parse(encode(x));
const size=x=>Buffer.byteLength(encode(x));
function at(root,path){return path.reduce((x,k)=>x[k],root);}
function replace(root,path,value,remove=false){
 if(!path.length)return copy(value);
 const r=copy(root),p=at(r,path.slice(0,-1)),key=path.at(-1);
 if(remove)delete p[key];else Object.defineProperty(p,key,{value:copy(value),enumerable:true,writable:true,configurable:true});
 return r;
}
// Broad deletion chunks first, then single entries and scalar simplifications.
// Project validation decides which changes preserve a meaningful input.
function* candidates(root,path=[]){
 const value=at(root,path);
 if(Array.isArray(value)){
  for(let chunk=value.length;chunk>=1;chunk=chunk===1?0:Math.ceil(chunk/2))
   for(let start=0;start<value.length;start+=chunk)
    yield replace(root,path,[...value.slice(0,start),...value.slice(start+chunk)]);
  for(let i=0;i<value.length;i++)yield* candidates(root,[...path,i]);
 }else if(value&&typeof value==='object'){
  for(const key of Object.keys(value)){yield replace(root,[...path,key],null,true);yield* candidates(root,[...path,key]);}
 }else if(typeof value==='number'){
  for(const n of [0,Math.trunc(value/2)])if(n!==value)yield replace(root,path,n);
 }else if(typeof value==='string'){
  for(const s of ['',value.slice(0,Math.floor(value.length/2))])if(s!==value)yield replace(root,path,s);
 }else if(value===true)yield replace(root,path,false);
}

export async function minimize(input,evaluate,options){
 check(typeof evaluate==='function'&&typeof options?.failure==='string'&&options.failure.length>0,'Expected evaluator and failure identity');
 const maxCalls=options.maxCalls??100;
 check(Number.isSafeInteger(maxCalls)&&maxCalls>=4&&maxCalls<=1000,'Expected 4 to 1000 calls');
 const raw=encode(input);check(typeof raw==='string'&&size(input)<=1000000,'Expected JSON input up to 1 MB');
 // No lossy JSON values or cycles. Inputs are data, never executable instructions.
 const original=copy(input);check(isDeepStrictEqual(original,input),'Expected lossless plain JSON input');
 const history=[];let calls=0,current=copy(original),halted=false,exhausted=false;
 async function probe(value,phase){
  if(calls>=maxCalls||options.expired?.()){halted=true;return null;}
  calls++;
  let result;
  try{result=await evaluate(copy(value));
   check(result&&typeof result.valid==='boolean'&&(result.failure===null||typeof result.failure==='string'),'Invalid evaluator outcome');
  }catch{result={valid:false,failure:null,error:'evaluation error'};}
  history.push({phase,digest:hash(encode(value)),bytes:size(value),valid:result.valid,
    failure:result.failure,outcome:result.error?'error':!result.valid?'invalid':result.failure===options.failure?'same failure':'different outcome'});
  return result.valid&&result.failure===options.failure;
 }
 for(let i=0;i<2;i++)if(!await probe(current,'initial'))return {state:'inconclusive',reason:'Original failure was not reproduced twice',original,reduced:current,calls,history};
 while(!halted){
  let changed=false;const seen=new Set();
  for(const trial of candidates(current)){
   if(calls>=maxCalls-2||options.expired?.()){halted=true;break;}
   const encoded=encode(trial);
   if(size(trial)>=size(current)||seen.has(encoded))continue;
   seen.add(encoded);
   if(await probe(trial,'candidate')){
    current=trial;history.at(-1).outcome='accepted';changed=true;break;
   }
  }
  if(!changed&&!halted){exhausted=true;break;}
 }
 const a=await probe(current,'final'),b=await probe(current,'final');
 return {state:a&&b?'reduced':'inconclusive',reason:a&&b?null:'Final witness was not reproduced twice',
  failure:options.failure,original,reduced:current,originalBytes:size(original),reducedBytes:size(current),
  calls,history,search:exhausted?'no smaller generated candidate reproduces the failure':'budget exhausted',
  globalMinimum:false};
}
