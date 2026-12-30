import {hash,check,label} from '../myco-hub/core.mjs';
import {assessClaim} from './claim.mjs';
export const title='Source checks';
export function analyze(r,{read}){
  check(r.claim===undefined||typeof r.claim==='boolean','Expected boolean claim mode');
  if(r.claim)return assessClaim(r,{read});
  const bytes=read(r.file), sha256=hash(bytes);
  check(/^[a-f0-9]{64}$/.test(r.sha256),'Expected lowercase SHA-256');
  check(r.unique===undefined || typeof r.unique==='boolean','Expected boolean unique');
  if(r.unique){
    const anchor=Buffer.from(label(r.anchor));
    if(sha256!==r.sha256) return {state:'stale',sha256,line:null};
    const startByte=bytes.indexOf(anchor);
    if(startByte<0) return {state:'missing anchor',sha256,line:null};
    if(bytes.indexOf(anchor,startByte+1)>=0) return {state:'ambiguous',sha256,line:null};
    let line=1;
    for(let n=0;n<startByte;n++) if(bytes[n]===10) line++;
    return {state:'located',sha256,line,startByte,endByte:startByte+anchor.length};
  }
  const line=bytes.toString('utf8').split(/\r?\n/).findIndex(s=>s.includes(label(r.anchor)));
  return {state:sha256!==r.sha256?'stale':line<0?'missing anchor':'located',sha256,line:line<0?null:line+1};
}
