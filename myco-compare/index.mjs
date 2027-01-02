import {check,hash,label,list} from '../myco-hub/core.mjs';
export {pairing} from './pairing.mjs';
export const title='File and table comparison';
export function analyze(r,{read}){
  if(r.table!==undefined)return compareTable(r.table,read).summary;
  const a=read(r.left),b=read(r.right);
  const lines=b=>new Set(b.toString('utf8').split(/\r?\n/).map(s=>s.trim()).filter(Boolean));
  const left=lines(a),right=lines(b);
  const shared=[...left].filter(l=>right.has(l)).length;
  return {state:a.equals(b)?'identical':'different',left:hash(a),right:hash(b),shared,onlyLeft:left.size-shared,onlyRight:right.size-shared};
}

// A pinned input and explicit row plan keep a short report from hiding dropped rows.
const numberToken=Symbol('source number');
const retainsSource=JSON.parse('1',(_k,_v,ctx)=>ctx?.source)==='1';
function parseTable(text){
  if(retainsSource)return JSON.parse(text,(_k,v,ctx)=>
    typeof v==='number'?{[numberToken]:ctx.source}:v);
  // Older engines round literals before a reviver can inspect them. Validate
  // syntax first, then wrap only number tokens outside quoted JSON strings.
  JSON.parse(text);
  const tokens=/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g;
  const numbers=[];
  const normalized=text.replace(tokens,t=>{
    if(t.startsWith('"'))return t;
    numbers.push(t);
    return String(numbers.length-1);
  });
  return JSON.parse(normalized,(_k,v)=>typeof v==='number'?{[numberToken]:numbers[v]}:v);
}
function decimal(value){
  const s=value?.[numberToken]??value;
  check(typeof s==='string'&&s.length<=100&&/^-?\d+(\.\d+)?$/.test(s),
    'Use plain decimal strings or plain JSON decimal numbers');
  return {n:BigInt(s.replace('.','')),places:s.split('.')[1]?.length??0};
}
function ratio(value,base){
  if(!base)return null;
  let a=value<0n?-value:value,b=base<0n?-base:base;
  while(b)[a,b]=[b,a%b];
  const factor=base<0n?-a:a;
  return String(value/factor)+(base===factor?'':'/'+String(base/factor));
}
function field(row,key){
  check(row&&typeof row==='object'&&Object.hasOwn(row,label(key)),'Missing table field '+key);
  return row[key];
}
export function compareTable(spec,read){
  const {file,sha256,rows,key,value,baselineId,baselineColumn,unit,direction,expectedIds,require:required={},additive=false}=spec;
  const fields=['file','sha256','rows','key','value','baselineId','baselineColumn','unit','direction','expectedIds','require','additive'];
  check(Object.keys(spec).every(k=>fields.includes(k)),'Unknown table setting');
  check(['lower','higher'].includes(direction)&&typeof additive==='boolean','Specify lower or higher');
  check((baselineId===undefined)!==(baselineColumn===undefined),'Choose exactly one baseline');
  if(baselineColumn!==undefined)check(label(baselineColumn)!==value,'Choose distinct columns');
  else check(!additive,'Do not total alternatives against one reference row');
  check(required && typeof required==='object'&&!Array.isArray(required)&&
    Object.values(required).every(v=>typeof v==='boolean'||typeof v==='string'),'Expected boolean or string checks');
  check(/^[a-f0-9]{64}$/.test(label(sha256)),'Expected source SHA-256');
  const bytes=read(label(file)),source=hash(bytes);
  if(source!==sha256)return {summary:{state:'stale',file,sha256:source}};
  const input=parseTable(bytes.toString('utf8').replace(/^\uFEFF/,''));
  const data=list(rows===undefined?input:field(input,rows));
  check(list(expectedIds).length<=50000 && data.length<=50000,'Table exceeds 50000 rows');
  const ids=new Set(expectedIds.map(x=>label(x)));
  check(ids.size===expectedIds.length,'Duplicate expected ID');
  const seen=new Set(),failed=[];
  let places=0;
  const entries=data.map((row,index)=>{
    const name=label(field(row,key));
    check(!seen.has(name),'Duplicate table ID');seen.add(name);
    for(const [k,wanted] of Object.entries(required)){
      if(!Object.hasOwn(row,k)||row[k]!==wanted)failed.push({id:name,field:k});
    }
    const amount=decimal(field(row,value));
    const base=baselineColumn===undefined?null:decimal(field(row,baselineColumn));
    places=Math.max(places,amount.places,base?.places??0);
    return {name,index,amount,base};
  });
  const missing=[...ids].filter(x=>!seen.has(x)),unexpected=[...seen].filter(x=>!ids.has(x));
  if(missing.length||unexpected.length||failed.length){
    return {summary:{state:'incomplete',file,sha256,missing:missing.length,unexpected:unexpected.length,
      failed:failed.length,examples:[...missing,...unexpected,...failed].slice(0,5)},issues:{missing,unexpected,failed}};
  }
  const reference=baselineId===undefined?null:entries.find(x=>x.name===label(baselineId));
  check(baselineId===undefined||reference,'Missing baseline row');
  const scale=x=>x.n*10n**BigInt(places-x.places);
  const format=n=>{
    const s=String(n<0n?-n:n).padStart(places+1,'0');
    return (n<0n?'-':'')+(places?s.slice(0,-places)+'.'+s.slice(-places):s);
  };
  const measures=(a,b)=>({value:format(a),baseline:format(b),delta:format(a-b),ratio:ratio(a,b)});
  let sum=0n,baseSum=0n,best,worst,improved=0,tied=0,worsened=0;
  const details=[];
  for(const row of entries){
    if(row===reference)continue;
    const a=scale(row.amount),b=scale(reference?.amount??row.base),gain=direction==='lower'?b-a:a-b;
    if(gain>0n)improved++;else if(gain<0n)worsened++;else tied++;
    const detail={id:row.name,index:row.index,...measures(a,b)};
    details.push(detail);
    if(!best||gain>best.gain)best={gain,detail};
    if(!worst||gain<worst.gain)worst={gain,detail};
    sum+=a;baseSum+=b;
  }
  check(details.length,'No comparison rows');
  const summary={state:'measured',file,sha256,unit:label(unit),direction,key,value,rows,baselineId,baselineColumn,
    compared:details.length,improved,tied,worsened,best:best.detail,worst:worst.detail,
    ...(additive?{totals:measures(sum,baseSum)}:{})};
  return {summary,details};
}
