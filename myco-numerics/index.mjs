import {check,label} from '../myco-hub/core.mjs';
export const title='Exact decimal checks';
export function analyze(r){
  const parts=[r.actual,r.expected,r.tolerance].map(x=>{
    check(label(x).length<=1000 && /^-?\d+(\.\d+)?$/.test(x),'Use plain decimal strings');
    return [BigInt(x.replace('.','')),x.split('.')[1]?.length??0];
  });
  const scale=Math.max(...parts.map(x=>x[1]));
  const [a,b,t]=parts.map(([n,s])=>n*10n**BigInt(scale-s));
  check(t>=0n,'Negative tolerance');
  const delta=a>b?a-b:b-a;
  return {state:delta<=t?'within tolerance':'outside tolerance',differenceUnits:String(delta),scale};
}
