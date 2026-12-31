// Offline fixed-step simulation. Data plans carry numbers only. Custom callbacks stay in trusted code.
import {check,id} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {crossingMonitor} from './events.mjs';
export {crossingMonitor,distinguish,separatingColumns,intervals} from './events.mjs';
const valid=n=>typeof n==='number'&&Number.isFinite(n);
const arr=(v,n)=>Array.isArray(v)&&v.length===n&&v.every(valid);
function fields(x,names){
 check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).every(k=>names.includes(k)),'Unexpected field');
}
const add=(x,f,h)=>x.map((q,i)=>q+h*f[i]);
function force(fn,x,t){
 const a=fn(x,t);
 check(arr(a,x.length),'Invalid acceleration');
 return a;
}
function advance(method,x,v,t,h,fn){
 const a=force(fn,x,t);
 if(method==='verlet'){
  const mid=add(v,a,h/2),next=add(x,mid,h);
  return [next,add(mid,force(fn,next,t+h),h/2)];
 }
 const b=force(fn,add(x,v,h/2),t+h/2),v2=add(v,a,h/2);
 const c=force(fn,add(x,v2,h/2),t+h/2),v3=add(v,b,h/2),v4=add(v,c,h);
 const d=force(fn,add(x,v3,h),t+h);
 const combine=(z,i,j,k,l)=>z.map((u,r)=>u+h*(i[r]+2*j[r]+2*k[r]+l[r])/6);
 return [combine(x,v,v2,v3,v4),combine(v,a,b,c,d)];
}
export function integrate({position,velocity,steps,duration,method='verlet',acceleration,observe}){
 const n=position?.length;
 check(n>0&&n<=128&&arr(position,n)&&arr(velocity,n),'Expected finite equal-length state vectors');
 check(Number.isSafeInteger(steps)&&steps>=1&&steps<=1000000&&steps*n<=6000000&&valid(duration)&&duration>0&&duration/steps>0,'Invalid duration or step budget');
 check(['verlet','rk4'].includes(method)&&typeof acceleration==='function','Unknown solver or missing acceleration');
 let x=position.slice(),v=velocity.slice();
 const h=duration/steps;
 for(let j=0;j<=steps;j++){
  const t=j===steps?duration:j*h;
  check(arr(x,n)&&arr(v,n),'Nonfinite trajectory at step '+j);
  if(observe)observe(j,t,x.slice(),v.slice());
  if(j<steps)[x,v]=advance(method,x,v,t,h,acceleration);
 }
 return {position:x,velocity:v};
}
export function study(plan,{crossings=false}={}){
 fields(plan,['id','method','position','velocity','masses','force','bonds','steps','duration','maxEnergyDrift','maxPositionDifference','allowCrossings']);
 const {position,velocity,masses,steps,duration,method='verlet',force:f,bonds=[],maxEnergyDrift,maxPositionDifference,allowCrossings=false}=plan;
 id(plan.id);
 const n=masses?.length;
 check(n>0&&n<=64&&arr(masses,n)&&masses.every(m=>m>0)&&arr(position,n)&&arr(velocity,n),'Invalid state or mass');
 check(f?.length>=1&&f.length<=12&&arr(f,f.length),'Invalid acceleration coefficients');
 check(valid(maxEnergyDrift)&&maxEnergyDrift>=0&&valid(maxPositionDifference)&&maxPositionDifference>=0&&typeof allowCrossings==='boolean','Declare both thresholds and crossing policy');
 check(Number.isSafeInteger(steps)&&steps>=2&&steps<=100000&&Array.isArray(bonds)&&bonds.length<=256&&steps*(n+bonds.length)<=600000,'Plan exceeds budget');
 for(const e of bonds){
  fields(e,['i','j','rest','k']);
  check([e.i,e.j].every(j=>Number.isInteger(j)&&j>=0&&j<n)&&e.i!==e.j&&valid(e.k)&&e.k>=0&&valid(e.rest),'Invalid bond');
 }
 const accel=x=>{
  const a=x.map(y=>f.reduceRight((s,k)=>s*y+k,0));
  for(const {i,j,rest,k} of bonds){const pull=k*(x[j]-x[i]-rest);a[i]+=pull/masses[i];a[j]-=pull/masses[j];}
  return a;
 };
 const energy=(x,v)=>x.reduce((s,y,j)=>s+masses[j]*(.5*v[j]**2-y*f.reduceRight((r,k,i)=>r*y+k/(i+1),0)),0)
  +bonds.reduce((s,e)=>s+.5*e.k*(x[e.j]-x[e.i]-e.rest)**2,0);
 const E=energy(position,velocity);
 check(valid(E),'Nonfinite initial energy');
 let prior,final,monitor;
 if(crossings){
   check(steps*n*(n-1)*2<=15000000,'Too many pair comparisons');
   monitor=crossingMonitor(n);
 }
 const results=[];
 for(const scale of [1,2,4]){
  const samples=new Float64Array(n*(steps+1));
  let drift=0,diff=0,cross=null,peakTime=0;
  final=integrate({position,velocity,duration,method,steps:steps*scale,acceleration:accel,
   observe:(idx,t,x,v)=>{
    if(monitor&&scale===4)monitor.step(t,x,v,accel(x));
    const de=Math.abs(energy(x,v)-E);
    check(valid(de),'Nonfinite energy drift');
    if(de>drift){drift=de;peakTime=t;}
    if(cross===null&&bonds.some(e=>e.rest!==0&&(x[e.j]-x[e.i])*Math.sign(e.rest)<=0))cross=t;
    if(idx%scale===0){
     const o=n*(idx/scale);samples.set(x,o);
     if(prior)for(let j=0;j<n;j++)diff=Math.max(diff,Math.abs(prior[o+j]-x[j]));
    }
   }});
  check(valid(diff),'Nonfinite comparison');
  results.push({steps:steps*scale,maxEnergyDrift:drift,peakTime,firstCrossing:cross,maxPositionDifference:prior?diff:null});prior=samples;
 }
 const last=results[2],reasons=[];
 if(last.maxEnergyDrift>maxEnergyDrift)reasons.push('energy drift');
 if(last.maxPositionDifference>maxPositionDifference)reasons.push('position difference');
 if(!allowCrossings&&results.some(r=>r.firstCrossing!==null))reasons.push('bond crossing');
 const a=results[1].maxPositionDifference,b=last.maxPositionDifference;
 if(b>=a&&b>maxPositionDifference)reasons.push('no refinement improvement');
 const mass=masses.reduce((s,x)=>s+x,0),centre=final.position.reduce((s,x,i)=>s+x*masses[i],0)/mass;
 check(valid(centre)&&valid(mass),'Invalid centre');
 return {...(monitor?{crossings:monitor.finish()}:{}),id:plan.id,state:reasons.length?'review':'within',reasons,method,energyStart:E,finalCentre:centre,
  estimatedOrder:a>0&&b>0?Math.log2(a)-Math.log2(b):null,limits:{maxEnergyDrift,maxPositionDifference,allowCrossings},levels:results};
}
export function simulateProject(folder,options){
 return saveReview(folder,'maths-simulation',cfg=>{
  fields(cfg,['schema','cases']);
  check(Array.isArray(cfg.cases)&&cfg.cases.length>=1&&cfg.cases.length<=32,'Expected 1..32 cases');
  const seen=new Set();
  const results=cfg.cases.map(c=>{check(!seen.has(c.id),'Duplicate case');seen.add(c.id);return study(c,options)});
  return {kind:'maths-simulation',state:results.some(r=>r.state==='review')?'review':'within',results};
 });
}
export const example={id:'unit-spring',method:'verlet',position:[1],velocity:[0],masses:[1],force:[0,-1],duration:6,steps:600,maxEnergyDrift:.000002,maxPositionDifference:.00002};
