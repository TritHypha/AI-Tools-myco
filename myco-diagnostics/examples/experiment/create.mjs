// Create a self-contained, synthetic demonstration. Refuses an existing target.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sha} from '../../src/core.mjs';
const root=path.resolve(process.argv[2]||'workbench-example');
fs.mkdirSync(root,{recursive:false});
fs.copyFileSync(fileURLToPath(new URL('../../src/features.mjs',import.meta.url)),path.join(root,'features.mjs'));
const files={
 'baseline.mjs':`import fs from 'node:fs';
const input=JSON.parse(fs.readFileSync(process.argv[2]));
const answer=[];for(const n of input){let i=0;while(i<answer.length&&answer[i]<=n)i++;answer.splice(i,0,n);}
console.log(JSON.stringify({answer,producer:'scalar'}));`,
 'candidate.mjs':`import fs from 'node:fs';import {feature} from './features.mjs';
const input=JSON.parse(fs.readFileSync(process.argv[2]));
const probe=feature('batch',input.length>=8,'below eight items');
const answer=input.length>=8?await probe.run(()=>input.toSorted((a,b)=>a-b)):input.toSorted((a,b)=>a-b);
console.log(JSON.stringify({answer,producer:input.length>=8?'batch':'scalar',features:[probe.finish(input.length>=8)]}));`,
 'verify.mjs':`import fs from 'node:fs';
const input=JSON.parse(fs.readFileSync(process.argv[2]));const output=JSON.parse(fs.readFileSync(process.argv[3]));
const answer=output.answer;const count=a=>{const c={};for(const n of a)c[n]=(c[n]||0)+1;return c;};
const valid=Array.isArray(answer)&&answer.length===input.length&&answer.every((n,i)=>i===0||answer[i-1]<=n)&&JSON.stringify(count(answer))===JSON.stringify(count(input));
console.log(JSON.stringify({valid,value:answer?.length,signature:JSON.stringify(answer),work:input.length,usedFeatures:output.producer==='batch'?['batch']:[]}));`,
};
for(const [name,s] of Object.entries(files))fs.writeFileSync(path.join(root,name),s);
const cases=[7,8,9].map(n=>{
 const input=Array.from({length:n},(_,i)=>n-i),file='case-'+n+'.json',body=JSON.stringify(input);
 fs.writeFileSync(path.join(root,file),body);return {id:'size-'+n,input:file,sha256:sha(body),expect:n>=8?'use':'skip'};
});
const job=(name,names=[name])=>({command:[process.execPath,name],files:Object.fromEntries(names.map(f=>[f,sha(fs.readFileSync(path.join(root,f)))]))});
const plan={schema:1,label:'Sorting boundary example',family:'sorting',basis:'fixed-work',direction:'minimise',timeoutMs:3000,repetitions:2,
 variants:{baseline:job('baseline.mjs'),candidate:job('candidate.mjs',['candidate.mjs','features.mjs'])},
 verifier:job('verify.mjs'),feature:{path:'batch'},cases};
fs.writeFileSync(path.join(root,'plan.json'),JSON.stringify(plan,null,2)+'\n');
console.log(root);
