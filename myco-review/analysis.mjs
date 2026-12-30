import path from 'node:path';
import {check,id,label,list,hash} from '../myco-hub/core.mjs';
import {analyze as impact} from '../myco-impact/index.mjs';
import {analyze as lab} from '../myco-lab/index.mjs';
import {diagnostics} from '../myco-hub/diagnostics.mjs';

export function mapImpact(w,spec){
  const index=w.json('.mycomap/targets/'+label(spec.target)+'/index.json');
  check(index.schemaVersion===6&&index.plane==='X'&&index.status==='ok'&&
    index.token===spec.target&&path.resolve(index.worktree)===w.root,'Expected this project working index');
  const edges=[],tests=new Set(),paths=new Set();
  for(const f of list(index.files)){
    paths.add(label(f.path));
    for(const dep of f.relations.dependencies??[])edges.push([f.path,label(dep.target)]);
    for(const test of f.relations.testedBy??[]){
      edges.push([label(test.target),f.path]);tests.add(test.target);
    }
  }
  const changed=list(spec.changed).map(label);
  const supplied=spec.observed??[];
  check(Array.isArray(supplied),'Expected trace edges');
  const observed=supplied.map(pair=>{
    check(Array.isArray(pair)&&pair.length===2,'Expected [test, dependency]');
    return pair.map(label);
  });
  const scope=(links,names)=>links.length?impact({changed,edges:links,tests:[...names]}):
    {affected:[],tests:changed.filter(x=>names.has(x))};
  const predicted=scope(edges,tests);
  const combined=scope([...edges,...observed],new Set([...tests,...observed.map(x=>x[0])]));
  const extra=combined.tests.filter(x=>!predicted.tests.includes(x));
  const unknown=changed.filter(x=>!paths.has(x));
  const changedBytes=[];
  for(const f of index.files)if(changed.includes(f.path)){
    try{if(hash(w.read(f.path))!==f.sha256)changedBytes.push(f.path);}
    catch{changedBytes.push(f.path);}
  }
  return {state:extra.length||unknown.length||changedBytes.length?'review':'mapped',predicted:predicted.tests,
    observedOnly:extra,unknown,changedBytes,tests:combined.tests,affected:combined.affected};
}

export function compareCopies(w,files){
  const seen=new Map();
  return list(files).map(file=>{
    const bytes=w.read(label(file)),sha256=hash(bytes);
    const original=seen.get(sha256)??null;
    if(!original)seen.set(sha256,file);
    return {file,sha256,original};
  });
}

export function compareRuns(w,hub,spec){
  const record=hub.source(id(spec.record));
  check(record.tool==='lab'&&record.unit==='ms','Expected millisecond pairs');
  const refs=list(spec.runs),used=new Set(),tolerance=spec.toleranceMs??0;
  check(Number.isFinite(tolerance)&&tolerance>=0,'Invalid time tolerance');
  check(refs.length===record.pairs.length,'Incomplete receipt mapping');
  const issues=[];
  const pairs=record.pairs.map((pair,i)=>{
    const row=refs[i];
    check(row.case===pair.case&&row.order===pair.order,'Case or order mismatch');
    const times={};
    for(const side of ['a','b']){
      const ref=row[side];
      check(!used.has(label(ref.id)),'Reused receipt');
      used.add(ref.id);
      const expected={archive:label(spec[side]),workload:label(pair.case),mode:'run',sha256:label(ref.sha256)};
      const d=diagnostics(w.json,{id:ref.id,expected},w.read);
      const ms=d.seconds*1000;
      const good=!d.review&&d.exitEvidence.status==='exited'&&d.exitEvidence.code===0&&
        Number.isFinite(d.seconds)&&ms>0&&Number.isFinite(ms)&&Math.abs(ms-pair[side])<=tolerance;
      if(!good) issues.push({case:row.case,order:row.order,side});
      times[side]=ms;
    }
    return {...pair,...times};
  });
  const original=lab(record);
  const observed=issues.length?null:lab({...record,pairs});
  const complete=!!record.casePlan && original.checkedAcrossOrders===record.casePlan.length;
  return {state:complete&&original.state==='measured'&&observed?.state==='measured'&&
    Math.sign(original.medianSavingPercent)===Math.sign(observed.medianSavingPercent)?'consistent':'review',
    complete,issues,original,observed};
}

export function retrieval(hub,r){
  const context=hub.source(id(r.record));
  check(context.tool==='context','Expected a context record');
  const actual=new Set(list(context.include).map(id)),expected=new Set(list(r.expected).map(id));
  const missing=[...expected].filter(k=>!actual.has(k));
  const hits=expected.size-missing.length;
  return {precision:hits/actual.size,recall:hits/expected.size,missing,extra:[...actual].filter(k=>!expected.has(k))};
}
