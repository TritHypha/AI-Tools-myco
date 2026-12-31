import {check} from '../myco-hub/core.mjs';
import {analyze} from './index.mjs';

// A decimal is a signed integer and a base-ten scale. Never parse via Number.
function parse(s){
  check(typeof s==='string'&&s.length<=1000&&/^-?\d+(\.\d+)?$/.test(s),'Plain decimal required');
  return [BigInt(s.replace('.','')),s.split('.')[1]?.length??0];
}
const abs=x=>x<0n?-x:x;
function text(n,p){
  const s=abs(n).toString().padStart(p+1,'0');
  return (n<0n?'-':'')+(p?s.slice(0,-p)+'.'+s.slice(-p):s);
}
const ten=p=>10n**BigInt(p);
function equal([a,p],[b,q]){return a*ten(q)===b*ten(p);}

// Round the original decimal directly to the requested IEEE format, ties to even.
// Return an exact fraction of integers, including for subnormals.
function rounded([value,p],width){
  const [precision,min,max]=width===32?[24,-126,127]:[53,-1022,1023];
  let a=abs(value),b=ten(p);
  if(!a)return [0n,1n];
  let e=a.toString(2).length-b.toString(2).length;
  if(e>=0?a<(b<<BigInt(e)):(a<<BigInt(-e))<b)e--;
  const shift=Math.max(e,min)-precision+1;
  const num=1n<<BigInt(Math.max(shift,0)),den=1n<<BigInt(Math.max(-shift,0));
  a*=den;b*=num;
  let q=a/b;
  const twice=2n*(a%b);
  if(twice>b||(twice===b&&q%2n))q++;
  if(q*num>=den<<BigInt(max+1))return null;
  return [(value<0n?-q:q)*num,den];
}
export function precision(row){
  const actual=parse(row.actual),[n,p]=actual,[x,y]=parse(row.expected),[t,d]=parse(row.tolerance);
  check(t>=0n,'Negative tolerance');
  const decimal=abs(n*ten(y)-x*ten(p))*ten(d)<=t*ten(p+y);
  function assess(bits){
    const z=rounded(actual,bits);
    if(!z)return {state:'overflow',within:false,loss:true};
    const [a,b]=z;
    const error=abs(a*ten(p)-n*b);
    const drift=error*ten(d)>t*b*ten(p);
    const within=abs(a*ten(y)-x*b)*ten(d)<=t*b*ten(y);
    return {state:!error?'exact':!a?'underflow':'rounded',within,loss:drift,
      ...(error?{errorNumerator:String(error),errorDenominator:String(b*ten(p))}:{})};
  }
  return {decimal,binary32:assess(32),binary64:assess(64)};
}

export function boundaries({expected,tolerance}){
  const [x,p]=parse(expected),[t,q]=parse(tolerance);
  check(t>=0n,'Negative tolerance');
  const d=Math.max(p,q)+1,a=x*ten(d-p),b=t*ten(d-q);
  const points=b?[[-b-1n,false],[-b,true],[-b+1n,true],[b-1n,true],[b,true],[b+1n,false]]:
      [[-1n,false],[0n,true],[1n,false]];
  return points.map(([offset,want])=>{
    const actual=text(a+offset,d);
    if(actual.length>1000)return {actual,want,unsupported:true};
    const got=analyze({expected,tolerance,actual}).state==='within tolerance';
    return {actual,want,got,passed:want===got};
  });
}

export function cancellation(row,result){
  if(result.state!=='component mismatch')return;
  const failed=result.components.filter(c=>c.state==='outside tolerance').map(c=>c.name);
  const matches=[];
  const keys=Object.keys(row.componentChecks);
  if(failed.length>=2&&keys.length<=64){
    for(const mode of ['sum','product']){
      const reduce=list=>list.reduce(([a,p],[b,q])=>mode==='sum'?
        [a*ten(Math.max(0,q-p))+b*ten(Math.max(0,p-q)),Math.max(p,q)]:[a*b,p+q]);
      const want=reduce(keys.map(k=>parse(row.componentChecks[k].expected)));
      const got=reduce(keys.map(k=>parse(row.componentValues[k])));
      if(equal(want,got)&&equal(want,parse(row.expected))&&equal(got,parse(row.actual)))matches.push(mode);
    }
  }
  return {failed,matches};
}
