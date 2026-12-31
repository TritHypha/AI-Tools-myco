import {check, list} from '../myco-hub/core.mjs';

const ten=n=>10n**BigInt(n);
const abs=n=>n<0n?-n:n;
function number(s){
  check(typeof s==='string' && s.length<=256 && /^-?\d+(?:\.\d+)?$/.test(s),'Use plain decimal strings');
  const places=s.split('.')[1]?.length??0;
  return {n:BigInt(s.replace('.','')),d:ten(places),places};
}
function places(n){
  check(Number.isInteger(n)&&n>=0&&n<=255,'Invalid decimal places');
  return n;
}
function round(n,d,p,up=false){
  const x=abs(n)*ten(p);
  let q=x/d;
  const twice=2n*(x%d);
  if(twice>d||twice===d&&(up||q%2n===1n))q++;
  const s=q.toString().padStart(p+1,'0');
  return (n<0n&&q?'-':'')+(p?s.slice(0,-p)+'.'+s.slice(-p):s);
}
export function display(source,p){
  const {n,d}=number(source);
  return round(n,d,places(p));
}

// All endpoints share a denominator. Four corners also handle negative
// multipliers, zero crossings and signed measured quantities.
export function minimumPrecision({inputs,answer,numerator='1',denominator='1',maxPlaces=40}){
  places(maxPlaces);
  check(list(inputs).length<=12,'At most 12 inputs');
  const a=number(numerator),b=number(denominator),target=number(answer);
  check(b.n!==0n,'Zero denominator');
  const refs=inputs.map(i=>number(i.source));
  const printed=inputs.map(i=>i.printed);
  const matches=printed.map((s,k)=>display(inputs[k].source,number(s).places)===s);
  function evaluate(values){
    let lo=a.n*b.d*(b.n<0n?-1n:1n),hi=lo,mid=lo,d=a.d*abs(b.n);
    for(const v of values){
      const m=number(v),x=m.n*2n;
      const corners=[lo*(x-1n),lo*(x+1n),hi*(x-1n),hi*(x+1n)];
      lo=corners.reduce((l,r)=>l<r?l:r);
      hi=corners.reduce((l,r)=>l>r?l:r);
      mid*=x;d*=2n*m.d;
    }
    const stable=lo*2n*target.d>(2n*target.n-1n)*d && hi*2n*target.d<(2n*target.n+1n)*d;
    return {stable,even:round(mid,d,target.places),halfUp:round(mid,d,target.places,true),
      range:{lower:String(lo),upper:String(hi),denominator:String(d)}};
  }
  function search(indices){
    const limit=Math.min(maxPlaces,...indices.map(i=>refs[i].places));
    for(let p=0;p<=limit;p++){
      const trial=printed.slice();
      for(const i of indices)trial[i]=round(refs[i].n,refs[i].d,p);
      if(evaluate(trial).stable)return {places:p,values:trial};
    }
    return null;
  }
  return {...evaluate(printed),matches,minimum:inputs.map((_,i)=>search([i])),
    common:search(inputs.map((_,i)=>i))};
}
