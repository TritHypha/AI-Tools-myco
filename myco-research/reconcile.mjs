import {check,label,list} from '../myco-hub/core.mjs';

// Preserve punctuation inside identifiers, so A.1 and A.10 remain distinct.
const tokens=s=>new Set(label(s).normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+(?:[._-][\p{L}\p{N}]+)*/gu)??[]);
export function review({query,sources,history=[],features=[]}){
  const terms=[...tokens(query)];
  check(terms.length>0 && terms.length<=64,'Expected 1 to 64 terms');
  check(Array.isArray(features),'Expected feature list');
  const proposed=[...new Set(features.map(f=>label(f).trim()))];
  const seen=new Set(),families=new Set(),conflicts=new Set();
  const matches=list(sources).map(s=>{
    const key=label(s.key),family=label(s.family).trim().normalize('NFKC').toLowerCase();
    check(!seen.has(key),'Duplicate source');
    seen.add(key);
    const words=tokens(s.text),missing=terms.filter(k=>!words.has(k));
    check(['supports','contradicts','unknown'].includes(s.assessment),'Unknown assessment');
    if(s.primary===true && s.inspected===true && !missing.length){
      if(s.assessment==='supports')families.add(family);
      if(s.assessment==='contradicts')conflicts.add(family);
    }
    const prior=s.priorFeatures??[];
    check(Array.isArray(prior),'Expected prior features');
    const known=new Set(prior.map(f=>label(f).trim()));
    const overlap=proposed.filter(f=>known.has(f));
    const unaccounted=proposed.filter(f=>!known.has(f));
    return {key,family,missing,overlap,unaccounted,coverage:missing.length===0?'complete':missing.length===terms.length?'none':'partial'};
  });
  check(Array.isArray(history),'Expected history');
  const events=history.map(e=>{
    check(['agrees','disagrees','partial','unresolved'].includes(e.verdict),'Invalid verdict');
    check(seen.has(e.source),'Unknown history source');
    return {thread:label(e.thread),claim:label(e.claim),reply:label(e.reply),verdict:e.verdict,source:e.source};
  });
  return {matches,events,supportingFamilies:[...families],contradictingFamilies:[...conflicts],
    evidence:conflicts.size?'conflict':families.size>1?'multiple declared families':families.size?'one declared family':'unverified'};
}
