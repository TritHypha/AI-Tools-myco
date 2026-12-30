import {check,hash,label} from '../myco-hub/core.mjs';

// Re-evaluate immutable data, never commands or filenames chosen by the fixture.
export function pair(r,{read,run}){
  const claim=r.evaluator==='evidence'&&r.controls?.claim===true;
  const expected={numerics:'within tolerance',lab:'measured',compare:'identical',evidence:claim?'measured':'located'};
  check(Object.hasOwn(expected,r.evaluator),'Unsupported fixture evaluator');
  const pass=expected[r.evaluator],failure=label(r.failure);
  check(failure!==pass && failure!=='error','Expected a specific failure');
  function attempt(ref){
    const bytes=read(ref.file);
    check(hash(bytes)===ref.sha256,'Fixture digest mismatch');
    const data=JSON.parse(bytes.toString('utf8'));
    check(data && typeof data==='object' && !Array.isArray(data) && !Object.hasOwn(data,'tool'),'Expected evaluator fields');
    for(const key of Object.keys(data))check(!Object.hasOwn(r.controls,key),'Fixture overrides shared controls');
    return run({...data,...r.controls,tool:r.evaluator}).state;
  }
  check(r.controls && typeof r.controls==='object' && !Array.isArray(r.controls),'Expected shared controls');
  if(r.evaluator==='numerics')check(['expected','tolerance'].every(k=>Object.hasOwn(r.controls,k)),'Pin numeric reference and tolerance');
  if(r.evaluator==='compare')check(Object.hasOwn(r.controls,'right'),'Pin comparison reference');
  if(claim)check(['source','reference','unit','plan'].every(k=>Object.hasOwn(r.controls,k)),'Pin claim source, reference, unit and plan');
  else if(r.evaluator==='evidence')check(['sha256','anchor'].every(k=>Object.hasOwn(r.controls,k)),'Pin expected source and anchor');
  const before=attempt(r.before),after=attempt(r.after);
  return {state:before===failure && after===pass?'reproduced':'review',before,after,failure,pass};
}
