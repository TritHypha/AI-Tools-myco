// Shared bounded rational and IEEE rounding primitives for the numerical adapters.
import {check} from '../myco-hub/core.mjs';
export const abs=x=>x<0n?-x:x;
const gcd=(a,b)=>{a=abs(a);b=abs(b);while(b)[a,b]=[b,a%b];return a};
export function rat(n,d=1n){
 check(d!==0n,'Division by zero');
 if(d<0n){n=-n;d=-d}
 const g=gcd(n,d);n/=g;d/=g;
 check(abs(n).toString(2).length<=8192&&d.toString(2).length<=8192,'Rational size limit');
 return [n,d];
}
export function parse(s){
 check(typeof s==='string'&&s.length<=500&&/^-?\d+(?:\.\d+|\/\d+)?$/.test(s),'Use an exact number string');
 if(s.includes('/'))return rat(...s.split('/').map(BigInt));
 const p=s.split('.')[1]?.length??0;return rat(BigInt(s.replace('.','')),10n**BigInt(p));
}
export const text=([a,b])=>b===1n?String(a):a+'/'+b;
export const add=([a,b],[c,d])=>rat(a*d+c*b,b*d);
export const sub=([a,b],[c,d])=>rat(a*d-c*b,b*d);
export const mul=([a,b],[c,d])=>rat(a*c,b*d);
export const div=([a,b],[c,d])=>rat(a*d,b*c);
export const cmp=([a,b],[c,d])=>a*d<c*b?-1:a*d>c*b?1:0;
export const same=(a,b)=>cmp(a,b)===0;
export function integer([n,d],mode='nearest-even'){
 check(['nearest-even','toward-zero','floor','ceil'].includes(mode),'Invalid rounding');
 let q=abs(n)/d,r=abs(n)%d;
 if(mode==='nearest-even'&&(r*2n>d||r*2n===d&&q%2n))q++;
 else if(mode==='floor'&&n<0n&&r||mode==='ceil'&&n>0n&&r)q++;
 return n<0n?-q:q;
}
export function format(type){
 if(type==='f32')return {kind:'float',precision:24,min:-126,max:127};
 if(type==='f64')return {kind:'float',precision:53,min:-1022,max:1023};
 const m=/^([ui])([1-9]\d?)$/.exec(type);
 check(m&&Number(m[2])<=64,'Use f32, f64, or integer width 1..64');
 const bits=Number(m[2]),signed=m[1]==='i';
 return {kind:'integer',bits,lo:signed?-(1n<<BigInt(bits-1)):0n,hi:(1n<<BigInt(bits-Number(signed)))-1n};
}
export function round(value,type,mode='nearest-even'){
 const f=format(type);
 if(f.kind==='integer'){
  const n=integer(value,mode);check(n>=f.lo&&n<=f.hi,'Integer range exceeded');
  return [n,1n];
 }
 check(mode==='nearest-even','Floating mode must be nearest-even');
 let [n,d]=value;
 if(!n)return [0n,1n];
 let e=abs(n).toString(2).length-d.toString(2).length;
 if(e>=0?abs(n)<(d<<BigInt(e)):(abs(n)<<BigInt(-e))<d)e--;
 const shift=Math.max(e,f.min)-f.precision+1;
 const unit=shift<0?rat(1n,1n<<BigInt(-shift)):rat(1n<<BigInt(shift));
 const rounded=mul([integer(div(value,unit)),1n],unit);
 const [a,b]=rounded;
 check(abs(a)<(b<<BigInt(f.max+1)),'Floating overflow');
 return rounded;
}
export function schema(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k)),'Unknown or malformed field');
}
