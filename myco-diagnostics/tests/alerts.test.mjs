import test from "node:test";
import {strict as assert} from "node:assert";
import {Readable,PassThrough} from "node:stream";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {cache,atomic} from "../src/core.mjs";
test("temporary Windows sharing denial retries the write only, permanent errors surface",t=>{
 const store=scratch(t),file=path.join(store.base,"current.json"),rename=fs.renameSync;
 let attempts=0;
 try{
  fs.renameSync=(a,b)=>{
   if(++attempts<=2)throw Object.assign(new Error("locked"),{code:"EPERM"});
   rename(a,b);
  };
  atomic(file,"one");
  assert.equal(attempts,3);
  assert.equal(fs.readFileSync(file,"utf8"),"one");
  fs.renameSync=()=>{throw Object.assign(new Error("out of space"),{code:"ENOSPC"});};
  assert.throws(()=>atomic(file,"two"),/out of space/);
  assert.equal(fs.readFileSync(file,"utf8"),"one");
  assert.equal(fs.readdirSync(store.base).filter(x=>x.endsWith(".tmp")).length,0);
 }finally{fs.renameSync=rename;}
});
import {stream} from "../src/capture.mjs";
import {alerts,record,signals} from "../src/alerts.mjs";
function scratch(t){
 const project=fs.mkdtempSync(path.join(os.tmpdir(),"myco-check-"));
 t.after(()=>fs.rmSync(project,{recursive:true,force:true}));
 return cache(project);
}
test("broken input survives failed capture",async t=>{
 const s=scratch(t);
 for(const a of ["","{bad", '{"event":"complete"}\n{}'])await assert.rejects(stream(s,"control",Readable.from([a])));
 assert.equal(alerts(s).count,3);
 assert.equal(alerts(s).latest.code,"stream-failed");
});
test("a review appears before EOF, retained after success",async t=>{
 const s=scratch(t),input=new PassThrough();
 const p=stream(s,"control",input);
 input.write('{"event":"alert","level":"review","code":"TypeError","detail":"local","payload":"secret"}\n');
 await new Promise(r=>setImmediate(r));
 assert.equal(alerts(s).count,1);
 assert.ok(!JSON.stringify(alerts(s)).includes("secret"));
 input.end('{"event":"complete"}\n');
 assert.equal((await p).state,"finished");
 record(s,"control","pass","complete","OK");
 assert.equal(alerts(s).count,1);
});
test("unexpected cases, known rejects and stale job",t=>{
 const s=scratch(t);
 signals(s,{state:"finished",label:"control",issues:[{type:"ValidationError"},{type:"TypeError",source:"exchange"},{type:"TypeError",source:"exchange"}]});
 assert.equal(alerts(s).count,1);
 const row=record(s,"control","running","start","suite");
 assert.equal(alerts(s,row.at+181000).issues[0].code,"stale");
});
test("fatal worker event rejects a later completion",async t=>{
 const s=scratch(t);
 await assert.rejects(stream(s,"control",Readable.from(['{"event":"alert","level":"error","code":"worker-exit","detail":"7"}\n{"event":"complete"}\n'])));
 assert.ok(alerts(s).issues.some(x=>x.code==="worker-exit"));
});
