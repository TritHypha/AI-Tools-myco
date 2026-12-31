import {saveReview} from '../myco-hub/private-reports.mjs';
import {id,check,list} from '../myco-hub/core.mjs';
import {display} from './printed.mjs';

// Machin's formula. Each alternating term is bounded outwards and the
// remainder lies between zero and the first omitted term.
const ceil=(n,d)=>(n+d-1n)/d;
function atan(q,S){
  let a=0n,b=0n,p=q;
  for(let i=0n;;i++){
    const den=(2n*i+1n)*p,lo=S/den,hi=ceil(S,den);
    if(i%2n){a-=hi;b-=lo;}else{a+=lo;b+=hi;}
    if(!lo)return [a,b];
    p*=q*q;
  }
}
function plain(x,d){
  const s=x.toString().padStart(d+1,'0');
  return s.slice(0,-d)+'.'+s.slice(-d);
}
export function piCheck({places=16,numerator=1,denominator=1,observed}={}){
  check(Number.isInteger(places)&&places>=0&&places<=100,'Use 0 to 100 places');
  for(const x of [numerator,denominator])check(Number.isInteger(x)&&x>=1&&x<=1000000,'Use positive multipliers through 1000000');
  const d=places+24,S=10n**BigInt(d);
  const [a,b]=atan(5n,S),[c,e]=atan(239n,S);
  const n=BigInt(numerator),m=BigInt(denominator);
  const lower=plain((16n*a-4n*e)*n/m,d),upper=plain(ceil((16n*b-4n*c)*n,m),d);
  const reference=display(lower,places)===display(upper,places)?display(lower,places):null;
  const value=observed===undefined?null:display(observed,places);
  return {places,numerator,denominator,lower,upper,reference,value,
    state:reference===null?'inconclusive':value===null?'reference':value===reference?'match':'different'};
}
export function piReview(folder){
  return saveReview(folder,'pi',cfg=>{
    check(Object.keys(cfg).every(k=>['schema','records'].includes(k))&&list(cfg.records).length<=256,'Expected up to 256 records');
    const seen=new Set();
    const results=cfg.records.map(r=>{
      check(Object.keys(r).every(k=>['id','places','numerator','denominator','observed'].includes(k)),'Unknown field');
      const key=id(r.id);check(!seen.has(key),'Duplicate id');seen.add(key);
      return {id:key,...piCheck(r)};
    });
    return {kind:'pi',results};
  });
}
