import {check, id, list} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {rationalArithmetic} from '../myco-math/index.mjs';

const {gcd,rational,parse,format,add,sub,mul,div}=rationalArithmetic;
const zero=rational(0n), one=rational(1n), two=rational(2n);
const signOf=n=>n>0n?1:n<0n?-1:0;
const abs=n=>n<0n?-n:n;
const allowed=(value,keys)=>check(value && typeof value==='object' && !Array.isArray(value) &&
  Object.keys(value).every(k=>keys.includes(k)),'Unexpected polynomial field');

function trim(p) {
  while(p.length && p.at(-1)===0n) p.pop();
  return p;
}

function primitive(p) {
  trim(p);
  for(const c of p) check(abs(c).toString(2).length<=65_536,'Polynomial arithmetic exceeds size limit');
  const divisor=p.reduce((common,c)=>gcd(common,c),0n);
  return divisor>1n?p.map(c=>c/divisor):p;
}

function integerCoefficients(values) {
  const denominator=values.reduce((common,[,d])=>common/gcd(common,d)*d,1n);
  return values.map(([n,d])=>n*(denominator/d));
}

function choose(n,k) {
  let c=1n;
  for(let j=1;j<=k;j++) c=c*BigInt(n-j+1)/BigInt(j);
  return c;
}

function toPower(controls) {
  const degree=controls.length-1, powers=Array(controls.length).fill(0n);
  for(const [i,c] of controls.entries()){
    const head=choose(degree,i)*c;
    for(let j=0;j<=degree-i;j++){
      const term=head*choose(degree-i,j);
      powers[i+j]+=j%2?-term:term;
    }
  }
  return primitive(powers);
}

const derivative=p=>p.slice(1).map((c,j)=>c*BigInt(j+1));

function evaluateSign(p,[numerator,denominator]) {
  let value=p.at(-1), scale=denominator;
  for(let j=p.length-2;j>=0;j--){
    value=value*numerator+p[j]*scale;
    scale*=denominator;
  }
  return signOf(value);
}

// The first nonzero derivative gives the one-sided sign at a root.
function side(p,x,direction) {
  let current=p, parity=1, multiplicity=0;
  while(current.length){
    const result=evaluateSign(current,x);
    if(result) return {sign:result*parity,multiplicity};
    current=derivative(current);
    parity*=direction;
    multiplicity++;
  }
  throw new Error('A zero polynomial has no one-sided sign');
}

function remainder(a,b) {
  let p=a.slice();
  const lead=b.at(-1), scale=abs(lead), direction=BigInt(signOf(lead));
  while(p.length>=b.length){
    const offset=p.length-b.length;
    const factor=p.at(-1)*direction;
    // A positive scale preserves the sign of the ordinary remainder.
    p=p.map(c=>c*scale);
    for(const [i,c] of b.entries()) p[i+offset]-=factor*c;
    p=primitive(p);
  }
  return p;
}

function sturm(p) {
  const firstDerivative=primitive(derivative(p)), sequence=[p];
  if(firstDerivative.length) sequence.push(firstDerivative);
  while(sequence.length>1){
    const old=remainder(sequence.at(-2),sequence.at(-1));
    if(!old.length) break;
    sequence.push(old.map(c=>-c));
  }
  return sequence;
}

function variations(sequence,x,direction) {
  let last=0, count=0;
  for(const p of sequence){
    const sign=side(p,x,direction).sign;
    if(last && sign!==last) count++;
    last=sign;
  }
  return count;
}

export function inspectPolynomial(row) {
  allowed(row,['id','domain','basis','coefficients','maxWidth']);
  const key=id(row.id);
  check(Array.isArray(row.domain)&&row.domain.length===2,'Expected two domain endpoints');
  const [start,end]=row.domain.map(parse);
  const length=sub(end,start);
  const maxWidth=parse(row.maxWidth??'0.000001');
  check(length[0]>0n,'Polynomial domain must increase');
  check(maxWidth[0]>0n,'Bracket width must be positive');
  const basis=row.basis??'power';
  check(basis==='power'||basis==='bernstein','Expected power or bernstein basis');
  const values=list(row.coefficients);
  check(values.length<=17,'Polynomial degree exceeds 16');
  check(values.length>0,'Expected at least one coefficient');
  const integers=integerCoefficients(values.map(parse));
  const p=basis==='bernstein'?toPower(integers):primitive(integers);
  const domain=[format(start),format(end)];
  if(!p.length) return {id:key,domain,state:'coincident',degree:null,
    distinctRoots:null,roots:[],unresolved:[]};

  const sequence=sturm(p);
  const physical=t=>format(add(start,mul(length,t)));
  const count=(a,b)=>variations(sequence,a,1)-variations(sequence,b,-1);
  const roots=[], unresolved=[];
  function exactRoot(t,left,right){
    const location=physical(t);
    const {multiplicity}=side(p,t,1);
    const type=left===null||right===null?'boundary':left===right?'touch':'crossing';
    roots.push({type,bracket:[location,location],signBefore:left,signAfter:right,multiplicity});
  }

  const atStart=!evaluateSign(p,zero), atEnd=!evaluateSign(p,one);
  if(atStart) exactRoot(zero,null,side(p,zero,1).sign);
  const interior=count(zero,one);
  check(interior>=0,'Root count failed');
  function isolate(a,b,n,depth){
    if(!n) return;
    const width=mul(length,sub(b,a));
    if(n===1 && sub(width,maxWidth)[0]<=0n){
      const left=side(p,a,1).sign,right=side(p,b,-1).sign;
      roots.push({type:left===right?'touch':'crossing',bracket:[physical(a),physical(b)],
        signBefore:left,signAfter:right,multiplicity:null});
      return;
    }
    if(depth===104){
      unresolved.push({bracket:[physical(a),physical(b)],distinctRoots:n});
      return;
    }
    const mid=div(add(a,b),two);
    const hits=!evaluateSign(p,mid);
    const before=count(a,mid),after=count(mid,b);
    check(before>=0 && after>=0 && before+after+Number(hits)===n,'Subinterval counts disagree');
    isolate(a,mid,before,depth+1);
    if(hits) exactRoot(mid,side(p,mid,-1).sign,side(p,mid,1).sign);
    isolate(mid,b,after,depth+1);
  }
  isolate(zero,one,interior,0);
  if(atEnd) exactRoot(one,side(p,one,-1).sign,null);
  const accounted=roots.length+unresolved.reduce((n,r)=>n+r.distinctRoots,0);
  const expected=interior+Number(atStart)+Number(atEnd);
  check(accounted===expected,'Incomplete root accounting');
  return {id:key,domain,state:unresolved.length?'unresolved':'checked',degree:p.length-1,
    distinctRoots:expected,roots,unresolved};
}

export function analyzeCrossings(config) {
  allowed(config,['schema','records']);
  check(config.schema===1,'Expected schema 1');
  const records=list(config.records);
  check(records.length<=64,'At most 64 polynomial intervals per plan');
  const seen=new Set();
  const results=records.map(row=>{
    const verified=inspectPolynomial(row);
    check(!seen.has(verified.id),'Duplicate polynomial ID');
    seen.add(verified.id);
    return verified;
  });
  const summary={intervals:results.length,crossings:0,touches:0,boundary:0,coincident:0,unresolvedRoots:0};
  for(const result of results){
    summary.coincident+=Number(result.state==='coincident');
    for(const root of result.roots){
      if(root.type==='crossing') summary.crossings++;
      else if(root.type==='touch') summary.touches++;
      else summary.boundary++;
    }
    summary.unresolvedRoots+=result.unresolved.reduce((sum,item)=>sum+item.distinctRoots,0);
  }
  return {kind:'polynomial-crossings',scope:'Exact supplied polynomial on each local interval',
    state:summary.unresolvedRoots?'unresolved':'checked',summary,results};
}

export const crossingReview=folder=>saveReview(folder,'polynomial-crossings',analyzeCrossings);

export const crossingExample={schema:1,records:[
  {id:'two-crossings',domain:['0','1'],basis:'power',coefficients:['3/16','-1','1']},
  {id:'touch',domain:['0','1'],basis:'bernstein',coefficients:['1/4','-1/4','1/4']}
]};
