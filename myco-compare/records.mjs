import {isDeepStrictEqual} from 'node:util';
import {check, label, list} from '../myco-hub/core.mjs';
import {pinned} from '../myco-lab/engines.mjs';
import {literal} from '../myco-token-watcher/lossless.mjs';

// Every field must have an explicit role. Identity is a tuple, never a joined string.
export function dataset(desc,read,keys,fields){
  const bytes=pinned(desc,read);
  check(literal(bytes,'').duplicates===0,'Duplicate JSON key');
  const text=bytes.toString('utf8').replace(/^\uFEFF/,'');
  // Only safe integer literals. Require strings for decimal text and larger values.
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?/g)){
    if(token[0]!=='"')check(Number.isSafeInteger(+token)&&String(+token)===token,'Use strings for noncanonical or unsafe numbers');
  }
  const rows=list(JSON.parse(text));
  check(rows.length<=50000,'At most 50000 rows');
  const index=new Map();
  for(const [i,row] of rows.entries()){
    check(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===fields.length&&
      fields.every(f=>Object.hasOwn(row,f)),'Missing or undeclared field at row '+(i+1));
    const tuple=keys.map(k=>row[k]);
    check(tuple.every(x=>Number.isSafeInteger(x)||(typeof x==='string'&&x.trim()&&x.length<=128)),'Invalid identity');
    const id=JSON.stringify(tuple);
    check(!index.has(id),'Duplicate identity at row '+(i+1));
    index.set(id,row);
  }
  return index;
}

function compare(cfg,read,ordered){
  const {left,right,count,keys,same,vary=[]}=cfg;
  check(Object.keys(cfg).every(k=>['schema','left','right','count','keys','same','vary','inputs'].includes(k)),'Unknown comparison option');
  const inputs=cfg.inputs??[];
  check(Array.isArray(inputs)&&inputs.length<=48,'Expected at most 48 supporting inputs');
  for(const input of inputs)pinned(input,read);
  check(Number.isSafeInteger(count)&&count>=1&&count<=50000,'Specify expected row count');
  check(left?.file!==right?.file,'Supply two source files');
  check(list(keys).length<=8&&list(same).length&&Array.isArray(vary)&&(!ordered||!vary.length),'Invalid field roles');
  const fields=[...keys,...same,...vary];
  check(fields.length<=64&&fields.every(f=>label(f).length<=64)&&new Set(fields).size===fields.length,'Invalid or overlapping fields');
  const a=dataset(left,read,keys,fields),b=dataset(right,read,keys,fields);
  const changed=Object.fromEntries(vary.map(k=>[k,0]));
  let first=null,issues=0,paired=0;
  const issue=(kind,row,identity,field,observed)=>{
    issues++;
    first??={kind,row,identity:JSON.parse(identity),field,observed};
  };
  const ids=[...b.keys()];
  let i=0;
  for(const [id,x] of a){
    const y=b.get(id);
    if(!y)issue('missing',i+1,id);
    else{
      paired++;
      if(ordered&&ids[i]!==id)issue('order',i+1,id,undefined,ids[i]&&JSON.parse(ids[i]));
      for(const k of same)if(!isDeepStrictEqual(x[k],y[k]))issue('changed',i+1,id,k);
      for(const k of vary)if(!isDeepStrictEqual(x[k],y[k]))changed[k]++;
    }
    i++;
  }
  for(const [j,id] of ids.entries())if(!a.has(id))issue('unexpected',j+1,id);
  if(a.size!==count||b.size!==count){
    issues++;
    first??={kind:'count',expected:count,left:a.size,right:b.size};
  }
  return {state:issues?'review':'checked',keys,same,vary,
    summary:{expected:count,left:a.size,right:b.size,paired,issues,first,changed}};
}

export const ordered=(cfg,read)=>compare(cfg,read,true);
export const transformed=(cfg,read)=>compare(cfg,read,false);
