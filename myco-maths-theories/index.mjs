// Closed arithmetic expression trees. Includes sample 0 and the last point.
import {integrate,study} from '../myco-maths-simulation/index.mjs';
import {check,id} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
const variables=['time','meanX','meanV','meanA','varianceX','varianceV','thirdX','totalMass','kinetic','bond','potential','energy','initialEnergy'];
const ops={add:(x,y)=>x+y,sub:(x,y)=>x-y,mul:(x,y)=>x*y,div:(x,y)=>x/y};
function expression(tree,quota,depth=0){
 check(depth<=16&&--quota.n>=0,'Expression too large');
 if(Number.isFinite(tree))return ()=>tree;
 if(typeof tree==='string'&&variables.includes(tree))return s=>s[tree];
 check(Array.isArray(tree)&&tree.length===3&&typeof tree[0]==='string'&&Object.hasOwn(ops,tree[0]),'Unknown expression');
 const f=ops[tree[0]],a=expression(tree[1],quota,depth+1),b=expression(tree[2],quota,depth+1);
 return s=>{const z=f(a(s),b(s));check(Number.isFinite(z),'Nonfinite expression');return z};
}
export function evaluate(c,tests){
 const {masses:m,force,bonds=[]}=c;
 check(Array.isArray(tests)&&tests.length>=1&&tests.length<=16,'Expected 1..16 theories');
 const seen=new Set(),quota={n:512};
 const checks=tests.map(t=>{
  check(Object.keys(t).every(k=>['id','lhs','rhs','tolerance'].includes(k))&&Number.isFinite(t.tolerance)&&t.tolerance>=0,'Invalid hypothesis');
  check(!seen.has(id(t.id)),'Duplicate hypothesis');seen.add(t.id);
  return {a:expression(t.lhs,quota),b:expression(t.rhs,quota),report:{id:t.id,tolerance:t.tolerance,maxError:-1,failures:0,firstFailure:null,firstReturn:null}};
 });
 const sim=study(c),totalMass=m.reduce((s,x)=>s+x,0);
 const sum=f=>m.reduce((s,w,i)=>s+w*f(i),0),mean=f=>sum(f)/totalMass;
 // Direct coefficient powers here give a second evaluation of potential energy.
 let initialEnergy;
 const acceleration=x=>{
   const acc=x.map(z=>force.reduce((s,k,j)=>s+k*z**j,0));
   for(const e of bonds){
    const f=e.k*(x[e.j]-x[e.i]-e.rest);
    acc[e.i]+=f/m[e.i];acc[e.j]-=f/m[e.j];
   }
   return acc;
 };
 const steps=c.steps*4;
 integrate({...c,steps,acceleration,observe:(step,time,x,v)=>{
   const acc=acceleration(x),meanX=mean(i=>x[i]),meanV=mean(i=>v[i]),meanA=mean(i=>acc[i]);
   const varianceX=mean(i=>(x[i]-meanX)**2),varianceV=mean(i=>(v[i]-meanV)**2),thirdX=mean(i=>(x[i]-meanX)**3);
   const kinetic=sum(i=>v[i]**2/2),bond=bonds.reduce((s,e)=>s+e.k*(x[e.j]-x[e.i]-e.rest)**2/2,0);
   const potential=-sum(i=>force.reduce((s,k,j)=>s+k*x[i]**(j+1)/(j+1),0));
   const energy=kinetic+potential+bond;initialEnergy??=energy;
   const state={time,meanX,meanV,meanA,varianceX,varianceV,thirdX,totalMass,kinetic,bond,potential,energy,initialEnergy};
   check(Object.values(state).every(Number.isFinite),'Invalid observation');
   for(const {a,b,report:r} of checks){
    const error=Math.abs(a(state)-b(state));
    check(Number.isFinite(error),'Invalid comparison');
    if(error>r.maxError){r.maxError=error;r.peakStep=step;r.peakTime=time;}
    if(error>r.tolerance){r.failures++;r.firstFailure??=step;}
    else if(r.failures)r.firstReturn??=step;
   }
 }});
 const results=checks.map(c=>c.report);
 return {id:c.id,method:sim.method,simulation:sim.state,simulationReasons:sim.reasons,samples:steps+1,results,
   state:sim.state==='within'&&results.every(x=>!x.failures)?'within':'review'};
}
export function theories(folder){
 return saveReview(folder,'maths-theories',(cfg,read)=>{
  check(Object.keys(cfg).every(k=>['schema','tests'].includes(k))&&Array.isArray(cfg.tests)&&cfg.tests.length>0&&cfg.tests.length<=32,'Invalid theory plan');
  const source=JSON.parse(read('.myco-records/maths-simulation.json').toString('utf8').replace(/^\uFEFF/,''));
  check(source.schema===1&&Array.isArray(source.cases)&&new Set(source.cases.map(c=>c.id)).size===source.cases.length,'Ambiguous simulation cases');
  const used=new Set();
  const results=cfg.tests.map(x=>{
   const c=source.cases.find(c=>c.id===x.case);
   check(c&&!used.has(x.case)&&Object.keys(x).every(k=>k==='case'||k==='checks'),'Invalid simulation link');
   used.add(x.case);return evaluate(c,x.checks);
  });
  return {kind:'maths-theories',state:results.some(r=>r.state==='review')?'review':'within',results};
 });
}
