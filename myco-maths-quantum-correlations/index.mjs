// Educational two-setting, two-outcome probability tables. No raw shot inference.
import {check,id} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
const sum=a=>a.reduce((s,x)=>s+x,0),eps=1e-12;
const signs=[[1,1],[1,-1],[-1,1],[-1,-1]],settings=[[0,0],[0,1],[1,0],[1,1]];
const chsh=e=>e[0]+e[1]+e[2]-e[3];
export function analyse(rows){
 check(Array.isArray(rows)&&rows.length===4&&rows.every(r=>Array.isArray(r)&&r.length===4&&r.every(t=>Number.isFinite(t)&&t>=0&&t<=1)&&Math.abs(sum(r)-1)<=eps),'Expected four normalised probability rows');
 const A=rows.map(r=>r[0]+r[1]),B=rows.map(r=>r[0]+r[2]);
 const marginalGap=Math.max(...[A[0]-A[1],A[2]-A[3],B[0]-B[2],B[1]-B[3]].map(Math.abs));
 const E=rows.map(r=>r[0]+r[3]-r[1]-r[2]);
 const S=chsh(E),abs=Math.abs(S);
 return {E,S,marginalGap,noSignalling:marginalGap<=eps,aboveLocal:abs>2+eps,aboveQuantum:abs>2*Math.SQRT2+eps};
}
export function localScores(){
 return Array.from({length:16},(_,mask)=>{
  const s=[0,1,2,3].map(j=>mask>>j&1?1:-1);
  return chsh(settings.map(([x,y])=>s[x]*s[2+y]));
 });
}
function basis(a,outcome){
 const z=a*Math.PI/360;
 return outcome===1?[Math.cos(z),Math.sin(z)]:[-Math.sin(z),Math.cos(z)];
}
export function example(c){
 const {kind,visibility:v=1,angles=[0,90,45,-45]}=c;
 check(['bell','pr','table'].includes(kind),'Unknown case');
 const keys=kind==='table'?['id','kind','rows']:kind==='bell'?['id','kind','visibility','angles']:['id','kind','visibility'];
 check(Object.keys(c).every(k=>keys.includes(k)),'Unexpected field');
 check(Number.isFinite(v)&&v>=0&&v<=1,'Invalid visibility');
 check(Array.isArray(angles)&&angles.length===4&&angles.every(t=>Number.isFinite(t)&&Math.abs(t)<=360),'Expected four angles in degrees');
 const rows=kind==='table'?c.rows:settings.map(([x,y])=>signs.map(([a,b])=>{
  const [u,w]=basis(angles[x],a),[r,s]=basis(angles[2+y],b);
  const p=kind==='pr'?(a*b===(x*y?-1:1)?.5:0):(u*r+w*s)**2/2;
  return v*p+(1-v)/4;
 }));
 return {id:id(c.id),kind,rows,...analyse(rows)};
}
export function correlations(folder){
 return saveReview(folder,'maths-quantum-correlations',cfg=>{
  check(Object.keys(cfg).every(k=>['schema','cases'].includes(k))&&Array.isArray(cfg.cases)&&cfg.cases.length&&cfg.cases.length<=64,'Expected 1..64 cases');
  const results=cfg.cases.map(example);
  check(new Set(results.map(r=>r.id)).size===results.length,'Duplicate case ID');
  const scores=localScores();
  return {kind:'maths-quantum-correlations',state:results.every(r=>r.noSignalling)?'checked':'review',
    localAssignments:scores.length,localMax:Math.max(...scores.map(Math.abs)),tolerance:eps,results};
 });
}
