import {isDeepStrictEqual as equal} from 'node:util';
import {analyze} from './index.mjs';
import {check,hash,label} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';

function index(source){
  check(source&&typeof source==='object','Expected a worksheet or collection');
  const collection=Array.isArray(source)||Object.hasOwn(source,'records');
  const rows=Array.isArray(source)?source:collection?source.records:[source];
  check(Array.isArray(rows)&&rows.length<=2048,'Invalid worksheet collection');
  const result=new Map();
  let steps=0;
  for(const r of rows){
    check(r && typeof r==='object'&&!Array.isArray(r),'Expected a worksheet object');
    if(Object.hasOwn(r,'tool')&&r.tool!=='math'){
      check(collection,'Expected a math worksheet');
      continue;
    }
    const id=r.id===undefined&&rows.length===1?'worksheet':label(r.id);
    check(id.length<=256 && !result.has(id),'Invalid or duplicate worksheet ID: '+id);
    steps+=Array.isArray(r.steps)?r.steps.length:0;
    check(steps<=4096,'Compare at most 4096 steps per file');
    result.set(id,r);
  }
  return result;
}
function evaluate(r){
  if(!r)return {};
  try{
    const value=analyze(r);
    return {steps:new Map(value.steps.map(s=>[s.name,s])),final:value.steps.at(-1).actual,failed:value.failures};
  }catch(error){
    if(error.constructor!==Error)throw error;
    return {error:error.message};
  }
}
function reordered(a,b){
  return !equal([...a.keys()].filter(k=>b.has(k)),[...b.keys()].filter(k=>a.has(k)));
}
function category(x){
  return typeof x==='string'&&x.startsWith('$')?'reference':'literal';
}
function dimensions(args){
  return Array.isArray(args)?args.map(v=>Array.isArray(v)?v.length:null):'invalid';
}
function compareRecord(id,baseline,current){
  const before=evaluate(baseline),after=evaluate(current);
  const changes=[];
  function add(kind,field,left,right){
    changes.push({kind,field,before:left??null,after:right??null});
  }
  if(before.error||after.error)add('invalid','evaluation',before.error,after.error);
  if(!baseline||!current)add(baseline?'missing':'added','record',baseline?.id,current?.id);
  else{
    // Preserve authored spelling. 1/2 and 0.5 have the same rational value
    // but different source literals. Metadata such as the title is ignored.
    const variables=r=>r.variables&&typeof r.variables==='object'&&!Array.isArray(r.variables)?r.variables:{};
    const a=variables(baseline),b=variables(current);
    for(const key of new Set([...Object.keys(a),...Object.keys(b)])){
      const left=Object.hasOwn(a,key),right=Object.hasOwn(b,key);
      if(!left||!right)add('identifier','variables.'+key,left?a[key]:null,right?b[key]:null);
      else if(a[key]!==b[key])add('input','variables.'+key,a[key],b[key]);
    }
    const steps=r=>new Map((Array.isArray(r.steps)?r.steps:[]).filter(s=>typeof s?.name==='string').map(s=>[s.name,s]));
    const old=steps(baseline),fresh=steps(current);
    if(reordered(old,fresh))add('order','steps',[...old.keys()],[...fresh.keys()]);
    for(const name of new Set([...old.keys(),...fresh.keys()])){
      const x=old.get(name),y=fresh.get(name);
      if(!x||!y){
        add(x?'missing':'added','steps.'+name,x?.name,y?.name);
        continue;
      }
      if(x.op!==y.op)add('operator',name+'.op',x.op,y.op);
      const left=dimensions(x.args),right=dimensions(y.args);
      if(!equal(left,right))add('shape',name+'.args',left,right);
      if(Array.isArray(x.args)&&Array.isArray(y.args)){
        // Compare order independently of the kind of operand. Avoid sorting
        // values for evaluation, since the operation need not commute.
        const shape=v=>v.map(t=>JSON.stringify(t)).sort();
        if(!equal(x.args,y.args)&&equal(shape(x.args),shape(y.args)))
          add('order',name+'.args',x.args,y.args);
        function operands(u,v,key){
          for(let j=0;j<Math.max(u.length,v.length);j++){
            if(equal(u[j],v[j]))continue;
            const f=key+'['+j+']';
            if(Array.isArray(u[j])&&Array.isArray(v[j])&&key===name+'.args'){
              operands(u[j],v[j],f);
            }else{
              const l=category(u[j]),r=category(v[j]);
              if(j<u.length&&j<v.length&&l!==r)add('shape',f,l,r);
              add(l==='reference'||r==='reference'?'reference':'literal',f,u[j],v[j]);
            }
          }
        }
        operands(x.args,y.args,name+'.args');
      }
      if(x.expected!==y.expected)add('expected',name+'.expected',x.expected,y.expected);
      const v=before.steps?.get(name),w=after.steps?.get(name);
      if(v&&w&&v.actual!==w.actual)add('computed',name+'.actual',v.actual,w.actual);
    }
    // Missing and added steps stay visible even for an apparent rename.
    if(old.size===fresh.size){
      const oldKeys=[...old.keys()],newKeys=[...fresh.keys()];
      oldKeys.forEach((key,i)=>{
        if(!fresh.has(key)&&!old.has(newKeys[i]))add('identifier','steps['+i+'].name',key,newKeys[i]);
      });
    }
  }
  return {id,originalFinal:before.final??null,final:after.final??null,
    originalFailed:before.failed??null,failed:after.failed??null,changes};
}

export function compareMath(baseline,current){
  const old=index(baseline),fresh=index(current);
  check(old.size>0,'Baseline contains no math worksheets');
  const ids=[...new Set([...old.keys(),...fresh.keys()])];
  const orderChanged=reordered(old,fresh);
  const prior=[...old.keys()].filter(k=>fresh.has(k));
  const next=[...fresh.keys()].filter(k=>old.has(k));
  const records=[],issues=[];
  const summary={records:ids.length,matched:0,drift:0,invalid:0,hidden:0,changed:0,missing:0,added:0};
  for(const id of ids){
    const r=compareRecord(id,old.get(id),fresh.get(id));
    if(orderChanged&&prior.indexOf(id)!==next.indexOf(id))
      r.changes.push({kind:'order',field:'records',before:prior.indexOf(id),after:next.indexOf(id)});
    const kinds=new Set(r.changes.map(c=>c.kind));
    const missing=!fresh.has(id),added=!old.has(id);
    r.state=kinds.has('invalid')?'invalid':kinds.size?'drift':'matched';
    r.hidden=r.state==='drift'&&!added&&!missing&&r.originalFinal===r.final;
    r.outcome=r.state!=='drift'?r.state:missing?'missing':added?'added':
      r.originalFinal!==r.final?'final changed':kinds.has('computed')?'hidden at final':'value-preserving';
    summary[r.state]++;
    if(r.hidden)summary.hidden++;
    if(r.outcome==='final changed')summary.changed++;
    if(missing)summary.missing++;
    if(added)summary.added++;
    if(r.state!=='matched'){
      const message=id+' · '+r.outcome+' ('+[...kinds].join(', ')+')';
      issues.push({id,kind:r.outcome,file:id,message});
    }
    records.push(r);
  }
  return {state:summary.invalid?'invalid':summary.drift?'drift':'matched',records,summary,issues};
}

export function mathDrift(folder){
  return saveReview(folder,'math-drift',(cfg,read)=>{
    check(Object.keys(cfg).every(k=>['schema','baseline','current','sha256'].includes(k)),'Unknown drift setting');
    const key=file=>label(file).replaceAll('\\','/').toLowerCase();
    const a=key(cfg.baseline),b=key(cfg.current);
    check(a!==b && ![a,b].some(p=>p.startsWith('.myco-hub/')),'Use distinct worksheet files outside the cache');
    const baseline=read(cfg.baseline);
    check(typeof cfg.sha256==='string'&&/^[\da-f]{64}$/.test(cfg.sha256)&&hash(baseline)===cfg.sha256,
      'Baseline digest mismatch. Review the original worksheet.');
    const current=read(cfg.current);
    const parse=bytes=>JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
    const report=compareMath(parse(baseline),parse(current));
    for(const issue of report.issues)issue.file=cfg.current;
    return {...report,baseline:cfg.baseline,current:cfg.current,baselineHash:cfg.sha256,currentHash:hash(current)};
  });
}
