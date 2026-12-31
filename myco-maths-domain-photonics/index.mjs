import {check,id} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';

// Compare recorded values. These three exercises describe different observables.
export function observe(c) {
  const {kind}=c, finite=Number.isFinite;
  const only=names=>check(Object.keys(c).every(k=>['kind','id',...names].includes(k)),'Unexpected field');
  if(kind==='analogue'){
    only(['amplitude','reference']);
    const {amplitude:a,reference:r}=c;
    check(finite(a)&&finite(r),'Expected real field and reference');
    const intensity=a*a, difference=4*r*a;
    check(finite(intensity)&&finite(difference)&&!(a!==0&&intensity===0)&&
      !(a!==0&&r!==0&&difference===0),'Field outside arithmetic range');
    return {intensity,difference,sign:r===0?null:Math.sign(difference)*Math.sign(r)||0};
  }
  if(kind==='digital'){
    only(['value','gain','step','limit']);
    const {value,gain,step,limit}=c;
    check([value,gain,step,limit].every(finite)&&gain>0&&step>0&&limit>=step,'Invalid converter');
    const scaled=value*gain, bins=limit/step;
    check(finite(scaled)&&Number.isSafeInteger(bins),'Use an integral finite number of bins per side');
    const clipped=Math.abs(scaled)>limit;
    const code=Math.sign(scaled)*Math.round(Math.min(Math.abs(scaled)/step,bins))||0;
    return {code,clipped,sign:code===0?null:Math.sign(code)};
  }
  only(['probabilities']);
  const p=c.probabilities;
  check(kind==='photon-number'&&Array.isArray(p)&&p.length>0&&p.length<=4096&&
    Array.from(p).every(x=>finite(x)&&x>=0&&x<=1)&&Math.abs(p.reduce((a,x)=>a+x,0)-1)<=1e-12,
    'Expected normalized photon-number probabilities starting at zero');
  const mean=p.reduce((a,x,n)=>a+n*x,0), pairs=p.reduce((a,x,n)=>a+n*(n-1)*x,0);
  const g2=mean===0?null:pairs/(mean*mean);
  check(g2===null||finite(g2),'Moment outside arithmetic range');
  return {mean,pairs,g2};
}

export function domain(folder){
  return saveReview(folder,'maths-domain-photonics',plan=>{
    check(Array.isArray(plan.cases)&&plan.cases.length>0&&plan.cases.length<=64,'Use 1..64 cases');
    const seen=new Set();
    const results=plan.cases.map(c=>{
      const key=id(c.id);
      check(!seen.has(key),'Repeated ID'); seen.add(key);
      return {id:key,kind:c.kind,...observe(c)};
    });
    return {kind:'maths-domain-photonics',state:'calculated',results};
  });
}
