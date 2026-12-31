import {analyze} from '../myco-math/index.mjs';
import {check,label,list} from '../myco-hub/core.mjs';

// Keep this separate from the pass/fail mutation controls. A baseline may
// already contain a deliberately wrong field and still be worth comparing.
function canonical(value){
  return analyze({steps:[{name:'x',op:'sum',args:[value],expected:'0'}]}).steps[0].actual;
}
function increment(value){
  const [n,d='1']=value.split('/');
  const a=String(BigInt(n)+BigInt(d));
  return d==='1'?a:a+'/'+d;
}
function fresh(names,stem){
  let key=stem;
  for(let i=1;names.has(key);i++)key=stem+i;
  return key;
}
function validateSize(record){
  const steps=list(record.steps);
  check(steps.length<=64,'Stage audit supports up to 64 steps');
  check(Object.keys(record.variables??{}).length<=127,'Reserve one variable for the alias control');
  let cells=0,work=0;
  for(const s of steps){
    const n=list(s.args).length;
    if(s.op==='det'){
      cells+=n*n;
      work+=n*n*n;
    }else{
      cells+=n;
      work+=n;
    }
  }
  // Each cell can yield up to five trials. Charge every trial for a full
  // uncached evaluation, including all downstream determinants.
  const budget=5*cells+3*steps.length;
  check(budget<=1024 && budget*work<=500000,'Stage audit budget exceeded. Split the worksheet.');
}

export function mutateStages(record){
  check(record && (!Object.hasOwn(record,'tool') || record.tool==='math'),'Expected a math record');
  const id=record.id===undefined?'unnamed':label(record.id);
  check(id.length<=256,'Record ID too long');
  validateSize(record);
  const base=analyze(record),originalFinal=base.steps.at(-1).actual;
  const names=new Set([...Object.keys(record.variables??{}),...record.steps.map(s=>s.name)]);
  const alias=fresh(names,'probe'),unknown=fresh(names,'unknownInput'),renamed=fresh(names,'renamedStage');
  const values=new Map(Object.entries(record.variables??{}).map(([k,v])=>['$'+k,canonical(v)]));
  const summary={'final changed':0,'same arithmetic':0,'hidden at final':0,rejected:0};
  const results=[];
  for(const [i,s] of record.steps.entries()){
    const originalValue=base.steps[i].actual;
    function trial(kind,edit,detail){
      const step=structuredClone(s);
      const steps=record.steps.slice();
      steps[i]=step;
      const altered={steps,variables:record.variables};
      edit(step,altered);
      let got,reason;
      try{got=analyze(altered);}
      catch(error){
        // A malformed expression is distinct from a changed numerical result.
        if(error.constructor!==Error)throw error;
        reason=error.message;
      }
      const diffs=got?got.steps.flatMap((x,j)=>x.actual===base.steps[j].actual?[]:[base.steps[j].name]):[];
      const final=got?.steps.at(-1).actual??null;
      const outcome=!got?'rejected':!diffs.length?'same arithmetic':
        final===originalFinal?'hidden at final':'final changed';
      if(kind==='same-value identifier')check(outcome==='same arithmetic','Alias control diverged');
      if(kind==='missing identifier')check(reason==='Unknown or forward reference','Missing reference control failed');
      summary[outcome]++;
      results.push({stage:s.name,kind,...detail,outcome,originalValue,actual:got?.steps[i].actual??null,
        originalFinal,final,diffs,originalFailed:base.failures,failed:got?.failures??null,...(reason?{reason}:{})});
    }

    const matrix=s.op==='det',rows=matrix?s.args:[s.args];
    // Replace just one occurrence, even when the same name appears twice.
    for(const [j,row] of rows.entries())for(const [k,arg] of row.entries()){
      const value=arg.startsWith('$')?values.get(arg):canonical(arg);
      const changed=increment(value);
      check(value.length<=500 && changed.length<=500,'Resolved operand too large for a literal mutation');
      function substitute(kind,to,extra){
        trial(kind,(step,m)=>{
          (matrix?step.args[j]:step.args)[k]=to;
          if(extra)m.variables={...record.variables,...extra};
        },{operand:matrix?[j,k]:[k],from:arg,to,...(extra?{extra}:{})});
      }
      substitute('number',changed);
      substitute('same-value identifier','$'+alias,{[alias]:value});
      substitute('missing identifier','$'+unknown);
      const available=[...values].filter(([name])=>name!==arg);
      const other=available.find(([,v])=>v!==value);
      const same=available.find(([,v])=>v===value);
      if(other)substitute('swapped identifier',other[0]);
      if(same)substitute('equal existing identifier',same[0]);
    }
    const replacement={sum:s.args.length===2?'difference':'product',product:'sum',difference:'sum',
      divide:'product',power:'product',factorial:'sum',det:'sum'}[s.op];
    trial('operator',step=>step.op=replacement,{from:s.op,to:replacement});
    trial('renamed step',step=>step.name=renamed,{from:s.name,to:renamed});
    if(matrix&&s.args.length>=2){
      trial('row exchange',step=>{
        [step.args[0],step.args[1]]=[step.args[1],step.args[0]];
      },{from:[0,1],to:[1,0]});
    }
    values.set('$'+s.name,originalValue);
  }
  return {id,stages:base.steps.length,tests:results.length,summary,results};
}
