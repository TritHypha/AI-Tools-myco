import {workspace,check,id,hash} from '../myco-hub/core.mjs';
import {analyze} from '../myco-evidence/index.mjs';

// Read only. A changed source never updates its approved digest or its dependent claims.
export function trackSources(folder,plan='.myco-records/research-sources.json'){
 const w=workspace(folder),bytes=w.read(plan),data=JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/,''));
 check(data.schema===1&&Array.isArray(data.sources)&&data.sources.length&&data.sources.length<=1000,'Expected a bounded source list');
 const ids=new Set(),claims=new Set();
 const results=data.sources.map(r=>{
   check(!ids.has(id(r.id))&&typeof r.file==='string'&&typeof r.anchor==='string'&&r.anchor.trim()&&
     /^[a-f0-9]{64}$/.test(r.sha256)&&Array.isArray(r.claims)&&r.claims.length,'Invalid or duplicate research source');
   ids.add(r.id);
   const affected=[...new Set(r.claims.map(id))];
   let result;
   try{result=analyze({file:r.file,anchor:r.anchor,sha256:r.sha256,unique:true},w)}
   catch(e){result={state:e.code==='ENOENT'?'missing':'unavailable'}}
   if(result.state!=='located')for(const c of affected)claims.add(c);
   return {id:r.id,claims:affected,expected:r.sha256,...result};
 });
 return {schema:1,plan:hash(bytes),state:claims.size?'review':'located',review:[...claims].sort(),results};
}
