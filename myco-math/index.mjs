import {check,list} from '../myco-hub/core.mjs';

export const title='Mathematics · exact steps';
const limit=8192;
function gcd(a,b){
  while(b)[a,b]=[b,a%b];
  return a<0n?-a:a;
}
function rational(n,d=1n){
  check(d!==0n,'Division by zero');
  if(d<0n){n=-n;d=-d;}
  const g=gcd(n,d);
  n/=g;d/=g;
  check(n.toString(2).length<=limit && d.toString(2).length<=limit,'Result exceeds size limit');
  return [n,d];
}
function parse(s){
  check(typeof s==='string' && s.length<=500 && /^-?\d+(?:\.\d+|\/\d+)?$/.test(s),'Use an integer, decimal or fraction string');
  if(s.includes('/'))return rational(...s.split('/').map(BigInt));
  const digits=s.split('.')[1]?.length??0;
  return rational(BigInt(s.replace('.','')),10n**BigInt(digits));
}
const format=([n,d])=>d===1n?String(n):n+'/'+String(d);
const add=([a,b],[c,d])=>rational(a*d+b*c,b*d);
const sub=([a,b],[c,d])=>rational(a*d-b*c,b*d);
const mul=([a,b],[c,d])=>rational(a*c,b*d);
const div=([a,b],[c,d])=>rational(a*d,b*c);

export const rationalArithmetic=Object.freeze({gcd,rational,parse,format,add,sub,mul,div});

function determinant(rows){
  const n=rows.length;
  let det=rational(1n);
  for(let col=0;col<n;col++){
    let pivot=col;
    while(pivot<n && rows[pivot][col][0]===0n)pivot++;
    if(pivot===n)return rational(0n);
    if(pivot!==col){
      [rows[pivot],rows[col]]=[rows[col],rows[pivot]];
      det=mul(det,rational(-1n));
    }
    const p=rows[col][col];
    det=mul(det,p);
    for(let i=col+1;i<n;i++){
      const factor=div(rows[i][col],p);
      for(let j=col+1;j<n;j++)rows[i][j]=sub(rows[i][j],mul(factor,rows[col][j]));
    }
  }
  return det;
}
function integer([n,d],max){
  check(d===1n && n>=0n && n<=BigInt(max),'Expected a bounded nonnegative integer');
  return Number(n);
}
function evaluate(op,args){
  if(op==='det'){
    check(Array.isArray(args)&&args.length>0&&args.length<=12,'Expected 1–12 rows');
    check(args.every(row=>Array.isArray(row)&&row.length===args.length),'Expected square matrix');
    return determinant(args);
  }
  check(args.length<=64,'Too many operands');
  if(op==='factorial'){
    check(args.length===1,'Expected one operand');
    const n=integer(args[0],500);
    let result=1n;
    for(let i=2;i<=n;i++)result*=BigInt(i);
    return rational(result);
  }
  if(op==='sum'||op==='product')return list(args).reduce(op==='sum'?add:mul);
  check(args.length===2,'Expected two operands');
  const [a,b]=args;
  if(op==='difference')return sub(a,b);
  if(op==='divide')return div(a,b);
  if(op==='power'){
    let n=integer(b,256),base=a,value=rational(1n);
    check(n!==0 || a[0]!==0n,'Undefined zero power');
    while(n){
      if(n%2)value=mul(value,base);
      n=Math.floor(n/2);
      if(n)base=mul(base,base);
    }
    return value;
  }
  throw new Error('Unknown mathematical operation');
}
const validName=s=>typeof s==='string' && /^[A-Za-z][A-Za-z0-9_]{0,47}$/.test(s);
function calculate(record,cache,prior=null,dirty=null){
  const values=new Map(),steps=[];
  const vars=record.variables===undefined?{}:record.variables;
  check(vars && typeof vars==='object' && !Array.isArray(vars) && Object.keys(vars).length<=128,'Invalid variables');
  for(const [key,s] of Object.entries(vars)){
    check(validName(key),'Invalid variable name');
    values.set(key,parse(s));
  }
  function operand(x){
    if(typeof x==='string' && x.startsWith('$')){
      const key=x.slice(1);
      check(values.has(key),'Unknown or forward reference');
      return values.get(key);
    }
    return parse(x);
  }
  check(list(record.steps).length<=128,'Too many steps');
  for(const step of record.steps){
    check(step && validName(step.name) && !values.has(step.name),'Invalid or duplicate step name');
    const {name,op,args}=step;
    if(prior && !dirty.has(name)){
      const old=prior.steps[steps.length];
      const [n,d='1']=old.actual.split('/');
      values.set(name,[BigInt(n),BigInt(d)]);
      steps.push(old);
      continue;
    }
    check(Object.keys(step).every(k=>['name','op','args','expected'].includes(k)),'Unknown step field');
    check(Array.isArray(args) && args.length<=(op==='det'?12:64),'Invalid operands');
    const inputs=op==='det'?args.map(row=>{
      check(Array.isArray(row)&&row.length===args.length,'Expected square matrix');
      return row.map(operand);
    }):args.map(operand);
    // Reuse only expensive operations with identical, resolved rational inputs.
    const key=cache && ['det','power','factorial'].includes(op)
      ?JSON.stringify([op,inputs],(_,v)=>typeof v==='bigint'?String(v):v):null;
    let result=key?cache.get(key):undefined;
    if(!result){
      result=evaluate(op,inputs);
      if(key && key.length<=16384){
        if(cache.size>=128)cache.delete(cache.keys().next().value);
        cache.set(key,result);
      }
    }
    values.set(name,result);
    const actual=format(result),expected=format(parse(step.expected));
    const refs=[...new Set(args.flat().filter(x=>x.startsWith('$')).map(x=>x.slice(1)))];
    steps.push({name,op,refs,actual,expected,matched:actual===expected});
  }
  const failures=steps.filter(s=>!s.matched).map(s=>s.name);
  const finalMatched=steps.at(-1).matched;
  return {state:failures.length?'control failed':'matched',finalMatched,failures,steps};
}

export function analyze(record){return calculate(record,null);}

// One evaluator per project/batch. No shared state between callers.
export function evaluator(){
  const cache=new Map();
  return record=>calculate(record,cache);
}
export function compact(result){
  const final=result.steps.at(-1);
  return {state:result.state,checked:result.steps.length,final:final.actual,
    finalMatched:result.finalMatched,failed:result.steps.filter(s=>!s.matched)
      .map(({name,actual,expected})=>({name,actual,expected}))};
}

// The plan is immutable. A revision may change literal input values only.
export function plan(input){
  const record=structuredClone(input);
  let previous=analyze(record);
  const parents=Object.fromEntries(previous.steps.map(s=>[s.name,s.refs]));
  function revise(patch){
    check(patch&&typeof patch==='object'&&!Array.isArray(patch),'Expected a variable patch');
    const dirty=new Set();
    for(const [key,value] of Object.entries(patch)){
      check(Object.hasOwn(record.variables??{},key),'Unknown variable');
      if(format(parse(value))!==format(parse(record.variables[key])))dirty.add(key);
    }
    for(const step of previous.steps)if(step.refs.some(key=>dirty.has(key)))dirty.add(step.name);
    const variables={...record.variables,...patch};
    const result=calculate({...record,variables},null,previous,dirty);
    record.variables=variables;
    previous=result;
    return {recomputed:result.steps.filter(s=>dirty.has(s.name)).map(s=>s.name),result:structuredClone(result)};
  }
  return {parents:structuredClone(parents),initial:structuredClone(previous),revise};
}
