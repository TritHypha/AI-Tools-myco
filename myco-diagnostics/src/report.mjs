import {alerts} from "./alerts.mjs";
import { workbench } from "./workbench.mjs";
import { diagnose, markdown } from "./diagnose.mjs";
import { atomic, get, here, history } from "./core.mjs";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";

function page(data) {
  const template=fs.readFileSync(path.join(here,"dashboard.html"),"utf8");
  return template.replace("/*DATA*/null",()=>JSON.stringify(data).replaceAll("<","\\u003c").replaceAll(">","\\u003e"));
}
function csvCell(item) {
  let s=Array.isArray(item)?item.join(" | "):String(item??"");
  if (/^\s*[+\-=@]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function report(store,run) {
  if (!run.analysis) run.analysis=diagnose(run);
  atomic(path.join(store.base,"report.md"),markdown(run));
  atomic(path.join(store.base,"runs",run.id+".md"),markdown(run));
  const html=path.join(store.base,"report.html");
  const headers=["file","line","fn","section","calls","mean","share","own","inclusive","total","max","threadCpu","wait","unwinds","cases","worstMean","worstCase","worstInclusive","worstInclusiveCase","triggers","hash"];
  const csv=[headers,...run.functions.map(r=>headers.map(h=>r[h]))].map(row=>row.map(csvCell).join(",")).join("\r\n");
  atomic(path.join(store.base,"functions.csv"),"\uFEFF"+csv+"\r\n");
  atomic(html,page(run));
  return html;
}
export function serve(store,port) {
  const server=http.createServer((req,res)=>{
    const host="127.0.0.1:"+server.address().port;
    const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY",
      "Content-Security-Policy":"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
    const send=(code,type,body)=>{res.writeHead(code,{...headers,"Content-Type":type+"; charset=utf-8"}); res.end(body);};
    if (req.method!=="GET" || req.headers.host!==host || (req.headers.origin && req.headers.origin!=="http://"+host)) return send(403,"text/plain","Local read-only viewer");
    if(req.url==="/alerts"){
      try {return send(200,"application/json",JSON.stringify(alerts(store)));}
      catch {return send(503,"application/json",'{"error":"Unreadable local alerts"}');}
    }
    if (req.url==="/monitor") return send(200,"text/html",page(null));
    if (["/","/workbench","/catalog","/audit","/experiments"].includes(req.url)) return workbench(store,req.url,send);
    const match=req.url.match(/^\/data\/([\w-]{1,82})$/);
    if (!match) return send(404,"text/plain","No route");
    try {
      const ids=history(store,20);
      const run=ids.length?get(store,match[1]):null;
      send(200,"application/json",JSON.stringify({run,ids:ids.map(r=>r.id)}));
    } catch {send(404,"text/plain","No run");}
  });
  server.on("error",e=>{console.error(e.message);process.exitCode=2;});
  server.listen(port,"127.0.0.1",()=>console.log("Myco Diagnostics · http://127.0.0.1:"+server.address().port+"/"));
  return server;
}
