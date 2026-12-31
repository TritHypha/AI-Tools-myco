import {check} from '../myco-hub/core.mjs';

export const title='Identifiability of positive products';
const MAX_ROWS=64, MAX_COLUMNS=32, MAX_EXPONENT=1_000_000;
const abs=n=>n<0n?-n:n;
const object=x=>x!==null && typeof x==='object' && !Array.isArray(x) &&
  [Object.prototype,null].includes(Object.getPrototypeOf(x));

function gcd(a,b){
  a=abs(a); b=abs(b);
  while(b) [a,b]=[b,a%b];
  return a;
}

// Multiply each row by a nonzero rational so its entries have no common factor.
// Keeping the whole row integral avoids both float comparisons and roundoff.
function primitive(row){
  const divisor=row.reduce(gcd,0n);
  if(!divisor)return row;
  const first=row.find(x=>x!==0n);
  const scale=first<0n?-divisor:divisor;
  return scale===1n?row:row.map(x=>x/scale);
}

function reduce(input,n){
  const rows=input.map(primitive), pivots=[];
  for(let j=0;j<n;j++){
    const p=pivots.length;
    const next=rows.findIndex((r,i)=>i>=p && r[j]!==0n);
    if(next<0)continue;
    [rows[p],rows[next]]=[rows[next],rows[p]];
    const pivot=rows[p];
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(i===p || !row[j])continue;
      const factor=gcd(pivot[j],row[j]);
      const a=pivot[j]/factor,b=row[j]/factor;
      rows[i]=primitive(row.map((x,c)=>x*a-pivot[c]*b));
    }
    pivots.push(j);
  }
  return {rows:rows.slice(0,pivots.length),pivots};
}

// For each free column set the other free coordinates to zero. Clear the
// denominators of the pivot coordinates with their least common multiple.
function kernel({rows,pivots},n){
  const basis=[];
  for(let j=0;j<n;j++){
    if(pivots.includes(j))continue;
    const v=Array(n).fill(0n);
    v[j]=1n;
    for(const [i,p] of pivots.entries()){
      const d=rows[i][p]/gcd(rows[i][p],rows[i][j]);
      v[j]=v[j]/gcd(v[j],d)*d;
    }
    for(const [i,p] of pivots.entries())v[p]=-rows[i][j]*v[j]/rows[i][p];
    basis.push(v);
  }
  return basis;
}

/** Structural uniqueness for consistent positive monomial observations.
 * A row {x:2,y:-1} means the ratio x^2/y has been observed. */
export function identify(record){
  check(object(record),'Expected a model object');
  const {id,equations,known=[]}=record;
  check(typeof id==='string'&&id.length<=128&&id.trim()!==''&&!/[\x00-\x1f]/.test(id),'Invalid model ID');
  check(Array.isArray(equations)&&equations.length>0&&equations.length<=MAX_ROWS,'Expected 1 to 64 equations');
  check(Array.isArray(known)&&known.length<=MAX_COLUMNS,'Invalid known variables');
  const names=new Set();
  for(const row of equations){
    check(object(row),'Each equation must map identifiers to integer exponents');
    const columns=Object.keys(row);
    check(columns.length>0 && columns.length<=MAX_COLUMNS,'Expected 1 to 32 entries per equation');
    for(const name of columns){
      check(/^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(name),'Invalid variable name');
      check(Number.isSafeInteger(row[name])&&Math.abs(row[name])<=MAX_EXPONENT,'Expected integer exponent with magnitude at most 1000000');
      names.add(name);
      check(names.size<=MAX_COLUMNS,'At most 32 distinct variables');
    }
  }
  check(known.every(k=>names.has(k))&&new Set(known).size===known.length,'Unknown or repeated known variable');
  const variables=[...names],n=variables.length;
  const matrix=equations.map(row=>variables.map(k=>Object.hasOwn(row,k)?BigInt(row[k]):0n));
  const base=reduce(matrix,n);
  const fixed=known.map(k=>variables.map(name=>name===k?1n:0n));
  const system=fixed.length?reduce([...base.rows,...fixed],n):base;
  const basis=kernel(system,n);
  for(const v of basis){
    for(const row of [...matrix,...fixed]){
      check(row.reduce((sum,a,i)=>sum+a*v[i],0n)===0n,'Invalid rescaling direction');
    }
  }
  const identifiable=variables.filter((_,i)=>basis.every(v=>v[i]===0n));
  const directions=basis.map(v=>Object.fromEntries(variables.map((k,i)=>[k,String(v[i])])));
  return {id,variables,known:[...known],equationRank:base.pivots.length,rank:system.pivots.length,
    free:basis.length,identifiable,inferred:identifiable.filter(k=>!known.includes(k)),
    ambiguous:variables.filter(k=>!identifiable.includes(k)),directions};
}
