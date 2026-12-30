import {check,label} from '../myco-hub/core.mjs';
export const title='Exact decimal checks';
function compare(r){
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

export function analyze(r){
  const total=compare(r);
  if(!Object.hasOwn(r,'componentChecks') && !Object.hasOwn(r,'componentValues')) return total;
  const specs=r.componentChecks, values=r.componentValues;
  for(const obj of [specs,values])
    check(obj && typeof obj==='object' && !Array.isArray(obj),'Expected component maps');
  const keys=Object.keys(specs).sort();
  check(keys.length>0 && keys.length===Object.keys(values).length,'Component set mismatch');
  const components=keys.map(name=>{
    check(label(name)===name.trim() && Object.hasOwn(values,name),'Component set mismatch');
    const spec=specs[name];
    check(spec && typeof spec==='object' && !Array.isArray(spec),'Invalid component rule');
    return {name,...compare({actual:values[name],expected:spec.expected,tolerance:spec.tolerance})};
  });
  const failed=components.some(c=>c.state==='outside tolerance');
  const state=failed && total.state==='within tolerance'?'component mismatch':total.state;
  return {...total,state,totalState:total.state,components};
}
