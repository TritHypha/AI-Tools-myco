import {check,label,list} from '../myco-hub/core.mjs';
import {analyze} from './index.mjs';

function parse(x){
  check(label(x).length<=500 && /^-?\d+(\.\d+)?$/.test(x),'Plain decimal required');
  return [BigInt(x.replace('.','')),x.split('.')[1]?.length??0];
}
function decimal(n,d){
  const s=(n<0n?-n:n).toString().padStart(d+1,'0');
  return (n<0n?'-':'')+(d?s.slice(0,-d)+'.'+s.slice(-d):s);
}
export function sensitivity({actual,expected,tolerance,places}){
  const [n,d]=parse(actual);
  const baseline=analyze({actual,expected,tolerance});
  return list(places).map(p=>{
    check(Number.isInteger(p)&&p>=0&&p<=200,'Invalid places');
    const unit=10n**BigInt(Math.max(d-p,0)),abs=n<0n?-n:n;
    let q=abs/unit;
    const rem=2n*(abs%unit);
    if(rem>unit || (rem===unit && q%2n===1n))q++;
    const rounded=decimal((n<0n?-q:q)*10n**BigInt(Math.max(p-d,0)),p);
    const state=analyze({actual:rounded,expected,tolerance}).state;
    return {places:p,rounded,state,changed:state!==baseline.state};
  });
}
// Divide a by two and double b exactly. Require the supplied product to be correct.
export function paired({left,right,total}){
  const [a,x]=parse(left),[b,y]=parse(right);
  check(a!==0n && b!==0n,'Zero has no paired control');
  check(analyze({actual:decimal(a*b,x+y),expected:total,tolerance:'0'}).state==='within tolerance','Wrong reference product');
  const values={left,right},componentChecks=Object.fromEntries(Object.entries(values).map(([k,expected])=>[k,{expected,tolerance:'0'}]));
  const target={tool:'numerics',actual:total,expected:total,tolerance:'0',componentValues:values,componentChecks};
  const trial={field:'componentValues',value:{left:decimal(a*5n,x+1),right:decimal(b*2n,y)},expected:'component mismatch'};
  return {target,trial};
}
