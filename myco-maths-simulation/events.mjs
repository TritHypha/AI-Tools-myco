// Pure numerical helpers shared by the simulator and offline visualisations.
function requireEvent(ok,message){if(!ok)throw Error(message)}
function vector(v){
 requireEvent(Array.isArray(v)&&v.length>0&&v.length<=128&&v.every(Number.isFinite),'Expected finite coordinates');
 return v;
}
function distance(a,b){
 requireEvent(vector(a).length===vector(b).length,'Different dimensions');
 const d=Math.hypot(...a.map((x,i)=>x-b[i]));
 requireEvent(Number.isFinite(d),'Distance overflow');
 return d;
}
function tolerance(t){
 requireEvent(Number.isFinite(t)&&t>=0,'Specify a finite nonnegative tolerance');
 return t;
}
// Distances are expressed in the caller's units. Missing evidence stays unknown.
export function distinguish(a,b,eps){
 const gaps={};
 for(const key of ['position','view','velocity','acceleration']){
  if(key==='position'||a[key]!==undefined||b[key]!==undefined){
   tolerance(eps[key]);gaps[key]=distance(a[key],b[key]);
  }
 }
 let kind;
 if(gaps.position>eps.position)kind=gaps.view!==undefined&&gaps.view<=eps.view?'projection-only':'separate';
 else if(gaps.velocity===undefined)kind='position-match';
 else if(gaps.velocity>eps.velocity)kind='velocity-separates';
 else if(gaps.acceleration===undefined)kind='position-velocity-match';
 else if(gaps.acceleration>eps.acceleration)kind='acceleration-separates';
 else kind='unresolved';
 return {kind,gaps};
}
// Return all smallest subsets that distinguish the supplied finite list of rows.
export function separatingColumns(rows,eps){
 const n=vector(eps).length;
 requireEvent(n<=10&&Array.isArray(rows)&&rows.length>=2&&rows.length<=64,'Expected 2..64 rows and up to ten columns');
 eps.forEach(tolerance);
 for(const r of rows)requireEvent(vector(r).length===n,'Column count differs');
 const masks=new Set();
 for(let i=0;i<rows.length;i++)for(let j=0;j<i;j++){
   let mask=0;
   for(let k=0;k<n;k++)if(Math.abs(rows[i][k]-rows[j][k])>eps[k])mask|=1<<k;
   if(!mask)return [];
   masks.add(mask);
 }
 const choices=[];let best=n+1;
 for(let set=1;set<1<<n;set++){
   const fields=eps.map((_,i)=>i).filter(i=>set&(1<<i));
   if(fields.length>best||![...masks].every(x=>set&x))continue;
   if(fields.length<best){best=fields.length;choices.length=0}
   choices.push(fields);
 }
 return choices;
}
// Scalar positions only. A sign change brackets an exchange of order on a continuous path.
// Exact zero samples are reported once per episode and kept apart from interpolated reversals.
export function crossingMonitor(n,{limit=2000}={}){
 requireEvent(Number.isInteger(n)&&n>=1&&n<=128&&Number.isInteger(limit)&&limit>0&&limit<=100000,'Invalid monitor budget');
 let last=null,total=0;
 const events=[],pairs=new Map();
 function add(i,j,kind,time,x,v,a,bracket){
   requireEvent([time,x,...v,...(a||[])].every(Number.isFinite),'Nonfinite event');
   const key=(i+1)+'-'+(j+1);
   let b=pairs.get(key);
   if(!b){b={pair:key,count:0,first:time,last:time};pairs.set(key,b)}
   b.count++;b.last=time;total++;
   if(total<=limit)events.push({pair:key,i,j,kind,time,x,v,a,bracket});
 }
 function step(time,x,v,a){
   requireEvent(Number.isFinite(time)&&(!last||time>last.time),'Time must increase');
   for(const q of [x,v,...(a===undefined?[]:[a])])requireEvent(vector(q).length===n,'State size changed');
   for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
     const g=x[j]-x[i],h=last?last.x[j]-last.x[i]:0;
     requireEvent(Number.isFinite(g),'Gap overflow');
     if(g===0&&(!last||h!==0)){
       add(i,j,'sample',time,x[i],[v[i],v[j]],a?[a[i],a[j]]:null,[time,time]);
     }else if(h<0&&g>0||h>0&&g<0){
       const f=h/(h-g);
       requireEvent(Number.isFinite(h-g)&&Number.isFinite(f),'Interpolation overflow');
       const mix=(u,w)=>u*(1-f)+w*f;
       const pair=(p,q)=>[mix(p[i],q[i]),mix(p[j],q[j])];
       add(i,j,'bracket',mix(last.time,time),mix(last.x[i],x[i]),pair(last.v,v),
         last.a&&a?pair(last.a,a):null,[last.time,time]);
     }
   }
   last={time,x:x.slice(),v:v.slice(),a:a?.slice()};
 }
 function finish(){
   return {total,truncated:events.length<total,pairs:[...pairs.values()].map(x=>({...x})),
     events:events.slice().sort((a,b)=>a.time-b.time||a.i-b.i||a.j-b.j)};
 }
 return {step,finish};
}
export function intervals(times,eps){
 tolerance(eps);
 requireEvent(Array.isArray(times)&&times.every((t,i)=>Number.isFinite(t)&&(!i||t>times[i-1])),'Expected increasing event times');
 const gaps=times.slice(1).map((t,i)=>t-times[i]);
 requireEvent(gaps.every(Number.isFinite),'Interval overflow');
 if(gaps.length<3)return {gaps,state:'insufficient'};
 const tail=gaps.slice(-3);
 return {gaps,state:Math.max(...tail)-Math.min(...tail)<=eps?'last-three-within':'last-three-vary'};
}
