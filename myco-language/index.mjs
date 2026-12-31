import {auditSources} from '../myco-reference/index.mjs';
import {check,label,list} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';

export const profiles={exposition:28,procedure:20,technical:35};
const escape=t=>t.replace(/[.*+?^$\x28\x29{}|[\]\\]/g,'\\$&');
const words=s=>s.match(/[\p{L}\p{N}]+(?:[.’'-][\p{L}\p{N}]+)*/gu)??[];
function contains(s,t,exact=false){
  return new RegExp('(?<![\\p{L}\\p{N}_])'+escape(label(t))+'(?![\\p{L}\\p{N}_])',exact?'u':'iu').test(s);
}
export function inspect(text,config,file='text'){
  const {profile,terms=[],known=[],symbols=[],ambiguous=[]}=config;
  check(Object.hasOwn(profiles,profile),'Select exposition, procedure or technical');
  const limit=config.maxWords??profiles[profile];
  check(Number.isInteger(limit)&&limit>0&&limit<=500,'Invalid word limit');
  const issues=[],seen=new Set(),defined=new Set(known);
  for(const t of terms){
    check(!seen.has(label(t.term).toLowerCase()),'Repeated term');
    seen.add(t.term.toLowerCase());
    if(t.definition)label(t.definition);
    for(const alt of t.alternatives??[])label(alt);
  }
  const add=(line,rule,message,term)=>issues.push({file,line,rule,message,...(term?{term}:{})});
  const first=new Set(),segmenter=new Intl.Segmenter('en',{granularity:'sentence'});
  let fence='',count=0,longest=0;
  for(const [i,raw] of text.split(/\r?\n/).entries()){
    const mark=raw.trimStart().match(/^(?:\x60{3,}|~{3,})/)?.[0];
    if(mark){if(!fence)fence=mark;else if(mark.startsWith(fence))fence='';continue;}
    if(fence)continue;
    const s=raw.replace(/\x60[^\x60]*\x60/g,' ').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/\*\*/g,'');
    const line=i+1;
    for(const t of terms){
      if(t.documents&&!t.documents.includes(file))continue;
      for(const alt of t.alternatives??[])if(contains(s,alt))add(line,'terminology','Check “'+alt+'”. Preferred term: '+t.term+'.',t.term);
      if(!t.definition)continue;
      const phrase=label(t.definition);
      if(s.toLowerCase().includes(phrase.toLowerCase())){
        if(first.has(t.term))add(line,'late-definition','Move the explanation of '+t.term+' to its first use.',t.term);
        defined.add(t.term);
      }
      if(contains(s,t.term)&&!defined.has(t.term)&&!first.has(t.term)){
        first.add(t.term);add(line,'definition','Explain '+t.term+' here. Look for “'+phrase+'”.',t.term);
      }
    }
    for(const t of ambiguous)if(contains(s,t))add(line,'ambiguous','Replace “'+t+'” with a specific quantity or action.');
    for(const token of new Set(s.match(/(?<![\p{L}\p{N}_])[A-Z]{2,}(?:\d+)?(?![\p{L}\p{N}_])/gu)??[])){
      const prefix=s.slice(0,s.indexOf(token));
      const initials=words(prefix).slice(-token.length).map(a=>a[0]).join('').toUpperCase();
      if(prefix.endsWith('(')&&initials===token)defined.add(token);
      if(!defined.has(token)&&!first.has(token)){
        first.add(token);add(line,'abbreviation','Expand '+token+' at first use or record it in known.');
      }
    }
    for(const sym of symbols)if(s.includes(label(sym))&&!defined.has(sym)&&!first.has(sym)){
      first.add(sym);add(line,'symbol','Explain '+sym+' or record the symbol as known.');
    }
    if(/^\s*(?:#|\|)/.test(s))continue;
    for(const {segment} of segmenter.segment(s)){
      const size=words(segment).length;
      if(!size)continue;
      count++;longest=Math.max(size,longest);
      if(size>limit)add(line,'length',size+' words. Consider splitting this sentence at a change of idea.');
      if(/^(?:This|That|It)\s+(?:is|was|does|means|shows|should)\b/i.test(segment.trim()))
        add(line,'referent','Check that the reader can identify what “'+segment.trim().split(/\s/)[0]+'” refers to.');
      if(profile==='procedure'&&/\b(?:and then|afterwards)\b/i.test(segment))add(line,'steps','Consider separate numbered actions.');
    }
  }
  if(!count)add(1,'coverage','No prose sentences found. Check the selected file.');
  if(fence)add(text.split('\n').length,'markup','Close the code block before relying on coverage.');
  return {file,sentences:count,longest,issues};
}

export function language(folder,override){
  return saveReview(folder,'language',(cfg,read)=>{
    const profile=override??cfg.profile;
    const docs=list(cfg.documents);
    check(new Set(docs).size===docs.length,'Duplicate document');
    const documents=docs.map(file=>inspect(read(file).toString('utf8'),{...cfg,profile},file));
    const issues=documents.flatMap(r=>r.issues);
    let sources;
    if(cfg.terms?.some(t=>t.reference)){
      const plan=JSON.parse(read('.myco-records/reference.json').toString('utf8').replace(/^\uFEFF/,''));
      check(plan.schema===1&&plan.languageTerms===true,'Enable languageTerms in reference.json');
      sources=auditSources(plan,read);
      for(const x of issues.filter(i=>i.term)){
        const b=sources.bindings.find(b=>b.file===x.file&&b.term===x.term);
        if(!b)continue;
        x.reference=b;
        x.message+=b.state==='linked'?' Related record: '+b.title+' ('+b.locator+'), cited on line '+b.citedAt+'.':' Review '+b.id+' before reuse. Status: '+b.state+'.';
      }
      for(const b of sources.bindings.filter(b=>b.state!=='linked'))
        issues.push({file:b.file,line:1,rule:'reference',message:'Check '+b.id+' for '+b.term+' ('+b.state+').'});
    }
    return {bindings:sources?.bindings??[],libraryHash:sources?.libraryHash,state:issues.length?'review':'clear',profile,issues,documents:documents.map(({issues,...r})=>r)};
  });
}
