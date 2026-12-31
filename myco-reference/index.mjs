import path from 'node:path';
import {workspace,check,hash,id,label,list} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import fs from 'node:fs';
const libraryBytes=fs.readFileSync(new URL('library.json',import.meta.url));
const library=JSON.parse(libraryBytes.toString('utf8'));
const norm=s=>s.normalize('NFKC').toLowerCase();
const access=['public-link','catalogue','private','licensed'];
function address(s){
  const url=new URL(label(s));
  check(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password,'Expected HTTP reference without credentials');
  return url.href;
}
function entries(cfg){
  check(cfg.schema===1,'Expected schema 1');
  const items=[...(cfg.library===false?[]:library),...(cfg.entries??[])];
  const ids=new Set(),targets=new Set();
  for(const item of list(items)){
    check(!ids.has(id(item.id)),'Duplicate source ID '+item.id);ids.add(item.id);
    for(const k of ['title','publisher','locator','use'])label(item[k]);
    check(access.includes(item.access),'Unknown access type');
    check(item.url||item.file,'Missing URL or file');
    if(item.url){
      const key=address(item.url);
      check(!targets.has(key),'Duplicate URL '+key);targets.add(key);
    }
    if(item.file){
      check(/^[a-f0-9]{64}$/.test(item.sha256),'Pin local file '+item.id);
      check(!targets.has(item.file),'Duplicate local file');targets.add(item.file);
    }
    if(item.indexText)check(item.file&&item.indexText===true&&/\.(txt|md|csv)$/i.test(item.file),'Only explicitly approved text can be searched');
  }
  return items;
}
export function search(folder,query){
  const w=workspace(folder),cfg=w.json('.myco-records/reference.json');
  const tokens=norm(label(query)).trim().split(/\s+/);
  const hits=[];
  for(const e of entries(cfg)){
    const metadata=norm([e.id,e.title,e.publisher,e.locator,e.use,e.access,e.url,e.file].join(' '));
    let lines=[];
    if(e.indexText){
      const raw=w.read(e.file);
      check(hash(raw)===e.sha256,'Changed local source '+e.id);
      lines=raw.toString('utf8').split(/\r?\n/);
    }
    const missing=tokens.filter(t=>!metadata.includes(t));
    const i=missing.length?lines.findIndex(s=>missing.every(t=>norm(s).includes(t))):-1;
    if(!missing.length||i>=0)hits.push({...e,...(i>=0?{line:i+1,excerpt:lines[i].slice(0,220)}:{})});
  }
  return hits;
}
export function reference(folder){
  return saveReview(folder,'reference',auditSources);
}
export function auditSources(cfg,read){
    const all=entries(cfg),issues=[],byTarget=new Map(),citations=[];
    const issue=(file,line,message)=>issues.push({file,line,message});
    for(const item of all){
      if(item.url)byTarget.set(address(item.url),item);
      if(item.file){
        byTarget.set(item.file,item);
        if(item.directory){
          check(item.file.startsWith(item.directory)&&item.directory.endsWith('/')&&!byTarget.has(item.directory),'Invalid directory alias');
          byTarget.set(item.directory,item);
        }
        try{if(hash(read(item.file))!==item.sha256)issue(item.file,1,'Reference digest changed for '+item.id);}
        catch{issue(item.file,1,'Missing or unsafe reference '+item.id);}
      }
    }
    for(const file of cfg.documents??[]){
      let fence='';
      for(const [i,raw] of read(file).toString('utf8').split(/\r?\n/).entries()){
        const mark=raw.trimStart().match(/^(?:\x60{3,}|~{3,})/)?.[0];
        if(mark){if(!fence)fence=mark;else if(mark.startsWith(fence))fence='';continue;}
        if(fence)continue;
        for(const [,target] of raw.replace(/\x60[^\x60]*\x60/g,'').matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)){
          if(target.startsWith('#'))continue;
          let key;
          try{
            if(/^https?:/i.test(target))key=address(target);
            else{
              const rel=decodeURIComponent(target.split('#')[0]);
              check(!/[:\\]|^\//.test(rel),'Unsafe');
              key=path.posix.join(path.posix.dirname(file),rel);
              check(!key.startsWith('../'),'Outside');
            }
          }catch{issue(file,i+1,'Unsupported citation target');continue;}
          const item=byTarget.get(key);
          if(!item){issue(file,i+1,'Register the citation '+key);continue;}
          if(item.fragments&&!item.fragments.includes(target.split('#')[1]))
            issue(file,i+1,'Check the cited location in '+item.id);
          citations.push({file,line:i+1,id:item.id,target});
        }
      }
      if(fence)issue(file,1,'Unclosed Markdown code fence');
    }
    for(const item of all){
      for(const fragment of item.requiredFragments??[]){
        if(!citations.some(c=>c.id===item.id&&c.target.endsWith('#'+fragment)))
          issue(item.file??item.url,1,'Missing required location '+fragment);
      }
    }
    for(const required of cfg.required??[])if(!citations.some(c=>c.id===required))issue('.myco-records/reference.json',1,'Missing required citation '+required);
    const bindings=[];
    if(cfg.languageTerms){
      const language=JSON.parse(read('.myco-records/language.json').toString('utf8').replace(/^\uFEFF/,''));
      check(language.schema===1,'Invalid language plan');
      for(const t of language.terms??[]){
        if(!t.reference)continue;
        const entry=all.find(e=>e.id===t.reference);
        for(const file of t.documents??language.documents){
          check(language.documents.includes(file),'Unknown term document');
          const link=citations.find(c=>c.id===t.reference&&c.file===file);
          const changed=entry?.file&&issues.some(i=>i.file===entry.file);
          const state=!entry?'unknown source':changed?'check source':!link?'missing citation':'linked';
          if(state!=='linked')issue(file,1,t.term+' — '+state+' ('+t.reference+')');
          bindings.push({term:t.term,file,id:t.reference,state,citedAt:link?.line,
            title:entry?.title,locator:t.locator??entry?.locator,access:entry?.access});
        }
      }
    }
    return {libraryHash:cfg.library===false?null:hash(libraryBytes),state:issues.length?'review':'clear',bindings,entries:all,citations:citations.length,links:citations,issues};
}
