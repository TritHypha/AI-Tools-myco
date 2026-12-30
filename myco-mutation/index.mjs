import {check,label,list} from '../myco-hub/core.mjs';
export const title='Negative controls';
export function analyze(r,{source,run}){
  const original=source(r.target);
  const states={evidence:original.claim?'measured':'located',numerics:'within tolerance',math:'matched',lab:'measured'};
  check(Object.hasOwn(states,original.tool),'Unsupported mutation target');
  const pass=states[original.tool];
  check(run(original).state===pass,'Baseline must pass');
  const trials=list(r.trials).map(t=>{
    const field=label(t.field);
    check(Object.hasOwn(original,field)&&!['tool','id','title'].includes(field)&&Object.hasOwn(t,'value'),'Unknown field');
    check(JSON.stringify(t.value)!==JSON.stringify(original[field]),'Unchanged control');
    // A failed evaluator is never evidence that the intended check fired.
    const expected=label(t.expected);
    check(expected!==pass,'Expected a failing state');
    let state;
    try {state=run({...original,[field]:t.value}).state;}
    catch {return {field,expected,state:'error',detected:false};}
    return {field,expected,state,detected:state===expected};
  });
  return {state:trials.every(t=>t.detected)?'detected':'review',trials};
}
