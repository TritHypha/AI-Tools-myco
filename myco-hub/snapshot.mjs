import {check,hash} from './core.mjs';

// Detect drift in files observed during a load. This is not a filesystem transaction.
export function observedWorkspace(w){
 const reads=new Map();
 function read(file){
  const bytes=w.read(file),digest=hash(bytes);
  check(!reads.has(file)||reads.get(file)===digest,'Input changed during snapshot');
  reads.set(file,digest);return bytes;
 }
 function verify(){
  for(const [file,digest] of reads)check(hash(w.read(file))===digest,'Input changed during snapshot');
  return {state:'checked',files:reads.size,scope:'Observed files only; no filesystem transaction'};
 }
 return {...w,read,json:file=>JSON.parse(read(file).toString('utf8').replace(/^\uFEFF/,'')),verify};
}
