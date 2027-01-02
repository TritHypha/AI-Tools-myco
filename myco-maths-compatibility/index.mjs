// Two shared real parameters. All constraints are inclusive rational half-planes.
import {check,id} from '../myco-hub/core.mjs';
import {parse,rat,cmp,text,schema} from '../myco-numerics/exact.mjs';

function pair(value,read){
  check(Array.isArray(value)&&value.length===2,'Expected a pair');
  return [read(value[0]),read(value[1])];
}
function number(s){
  check(typeof s==='string'&&s.length<=96,'Use exact numeric strings up to 96 characters');
  return parse(s);
}
function interval(value){
  const ends=pair(value,number);
  check(cmp(...ends)<=0,'Reversed interval');
  return ends;
}
function records(values,max,convert){
  check(Array.isArray(values)&&values.length>0&&values.length<=max,'Expected 1 to '+max+' entries');
  const used=new Set();
  return Array.from(values,row=>{
    const name=id(row?.id);
    check(!used.has(name),'Repeated ID '+name);
    used.add(name);
    return convert(row);
  });
}

// Clear denominators once so each inequality uses only three integers.
function strip([a,b],[low,high],source){
  const row=([r,s],sign)=>({coeff:[sign*a[0]*b[1]*s,sign*b[0]*a[1]*s],
    rhs:sign*r*a[1]*b[1],source});
  return [row(low,-1n),row(high,1n)];
}
const zero=rat(0n),one=rat(1n);
function domain([x,y]){
  return [...strip([one,zero],x,'@x'),...strip([zero,one],y,'@y')];
}

// Project onto one axis. Pair every lower bound on the other axis with every
// upper bound. Zero coefficients already constrain the retained axis directly.
function project(rows,axis){
  let lo,hi,conflict;
  const other=1-axis,positive=[],negative=[];
  function constrain(a,r,sources){
    if(!a){
      if(r<0n)conflict=sources;
      return;
    }
    const value=rat(r,a);
    if(a>0n){
      if(!hi||cmp(value,hi.value)<0)hi={value,sources};
    }else if(!lo||cmp(value,lo.value)>0)lo={value,sources};
    if(lo&&hi&&cmp(lo.value,hi.value)>0)conflict=[...lo.sources,...hi.sources];
  }
  for(const row of rows){
    const b=row.coeff[other];
    if(b)(b>0n?positive:negative).push(row);
    else constrain(row.coeff[axis],row.rhs,[row.source]);
    if(conflict)return {conflict};
  }
  for(const up of positive)for(const down of negative){
    const u=-down.coeff[other],d=up.coeff[other];
    constrain(u*up.coeff[axis]+d*down.coeff[axis],u*up.rhs+d*down.rhs,[up.source,down.source]);
    if(conflict)return {conflict};
  }
  return {ends:[lo.value,hi.value]};
}
function solve(alt,measurements){
  schema(alt,['id','box']);
  const rows=[...domain(pair(alt.box,interval)),...measurements];
  const x=project(rows,0);
  if(x.conflict)return {id:alt.id,conflict:[...new Set(x.conflict)]};
  const y=project(rows,1);
  // Projected minima need not coexist. Recover y on the slice at x_min.
  const [n,d]=x.ends[0];
  let witnessY;
  for(const {coeff:[a,b],rhs} of rows)if(b<0n){
    const bound=rat(d*rhs-a*n,d*b);
    if(!witnessY||cmp(bound,witnessY)>0)witnessY=bound;
  }
  const [m,e]=witnessY;
  check(rows.every(({coeff:[a,b],rhs})=>a*n*e+b*m*d<=rhs*d*e),'Internal witness mismatch');
  return {id:alt.id,ranges:[x.ends.map(text),y.ends.map(text)],witness:[text(x.ends[0]),text(witnessY)]};
}

export function assess(record){
  schema(record,['id','variables','alternatives','readings']);
  const variables=pair(record.variables,id);
  check(variables[0]!==variables[1],'Repeated variable ID');
  const measurements=records(record.readings,32,row=>{
    schema(row,['id','weights','range']);
    return strip(pair(row.weights,number),interval(row.range),row.id);
  }).flat();
  const cases=records(record.alternatives,16,alt=>solve(alt,measurements));
  const compatible=cases.filter(c=>c.witness).map(c=>c.id);
  return {id:id(record.id),variables,state:compatible.length===0?'incompatible':
    compatible.length===1?'single':'ambiguous',compatible,cases};
}
