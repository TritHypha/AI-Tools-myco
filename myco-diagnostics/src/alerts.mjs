import fs from "node:fs";
import path from "node:path";
import {randomUUID} from "node:crypto";
import {atomic} from "./core.mjs";

function folder(store,write=false) {
  const dir=path.join(store.base,"alerts");
  if(write)fs.mkdirSync(dir,{mode:0o700,recursive:true});
  if(!fs.existsSync(dir))return null;
  const stat=fs.lstatSync(dir);
  if(!stat.isDirectory()||stat.isSymbolicLink())throw Error("Expected local alerts folder");
  return dir;
}
function validate(data) {
  if(!Number.isSafeInteger(data.at)||data.at<0||!["pass","running","review","error"].includes(data.level))
    throw Error("Bad alert");
  const row={at:data.at,level:data.level};
  for(const key of ["code","label","detail"]){
    if(typeof data[key]!=="string")throw Error("Bad alert field");
    row[key]=data[key].replace(/[\x00-\x1f\x7f]/g," ").slice(0,320);
  }
  return row;
}
export function record(store,label,level,code,detail) {
  const data=validate({at:Date.now(),level,code,label,detail});
  atomic(path.join(folder(store,true),data.at+"-"+randomUUID()+".json"),JSON.stringify(data));
  if(["error","review"].includes(level))console.error("[workbench]",level,data.label,data.code,data.detail);
  return data;
}
export function signals(store,run) {
  if(run.state==="failed")record(store,run.label,"error",run.mode+"-failed",run.issues.at(-1)?.type||"Unexpected process exit "+run.exit);
  const seen=new Set();
  for(const item of run.issues){
    if(!/^(?:AssertionError|TypeError|IndexError|AttributeError|KeyError|UnboundLocalError|NameError|OverflowError|ZeroDivisionError|MemoryError|Incomplete trace|No complete process sample|Missing function trace|Unmatched trace)$/.test(item.type))continue;
    const key=item.type+" "+item.source;
    if(!seen.has(key))record(store,run.label,"review",item.type,String(item.source));
    seen.add(key);
  }
}
const memo=new WeakMap();
export function alerts(store,now=Date.now()) {
  const dir=folder(store);
  if(!dir)return {latest:null,issues:[],count:0};
  const names=fs.readdirSync(dir).filter(s=>s.endsWith(".json")).sort().reverse();
  let cache=memo.get(store);
  if(!cache){cache=new Map();memo.set(store,cache);}
  const rows=names.map(name=>{
    // Writers publish unique immutable files by atomic rename.
    if(cache.has(name))return cache.get(name);
    const p=path.join(dir,name), st=fs.lstatSync(p);
    if(!st.isFile()||st.size>16384)throw Error("Bad receipt");
    const data=validate(JSON.parse(fs.readFileSync(p,"utf8")));
    cache.set(name,data);
    return data;
  });
  const latest=rows[0]||null;
  const issues=rows.filter(x=>["review","error"].includes(x.level));
  if(latest?.level==="running"&&now-latest.at>180000)
    issues.unshift({...latest,level:"review",code:"stale",detail:"No checkpoint for three minutes. Verify the worker."});
  return {latest,issues:issues.slice(0,20),count:issues.length};
}
