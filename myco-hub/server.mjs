import {equations} from './equation-reports.mjs';
import {reviews} from './private-reports.mjs';
import {latest as numericalReport} from '../myco-numerics/project.mjs';
import {spaceSummary,spaceDetails} from '../myco-space/storage.mjs';
import {audit} from '../myco-review/index.mjs';
import http from 'node:http';
import fs from 'node:fs';
import {once} from 'node:events';
import {load} from './hub.mjs';
import {workspace,check} from './core.mjs';

export async function serve(folder,port=0){
  const root=workspace(folder).root;
  load(root);
  check(Number.isInteger(port)&&port>=0&&port<=65535,'Invalid port');
  const html=fs.readFileSync(new URL('index.html',import.meta.url));
  const server=http.createServer((req,res)=>{
    const host='127.0.0.1:'+server.address().port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'");
    if(req.method!=='GET'||req.headers.host!==host||(req.headers.origin&&req.headers.origin!=='http://'+host)){
      res.writeHead(403).end();return;
    }
    if(req.url==='/'){res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(html);return;}
    if(req.url==='/equations'){
      try{const body=JSON.stringify(equations(root));res.writeHead(200,{'Content-Type':'application/json'}).end(body);}
      catch{if(!res.headersSent)res.writeHead(422);res.end();}
      return;
    }
    if(req.url==='/writing'){
      try{const body=JSON.stringify(reviews(root));res.writeHead(200,{'Content-Type':'application/json'}).end(body);}
      catch{if(!res.headersSent)res.writeHead(422);res.end();}
      return;
    }
    if(req.url==='/numerics'){
      try{const body=JSON.stringify(numericalReport(root));res.writeHead(200,{'Content-Type':'application/json'}).end(body);}
      catch{if(!res.headersSent)res.writeHead(422);res.end();}
      return;
    }
    if(req.url==='/space'){
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(spaceSummary(root)));return;
    }
    if(req.url==='/space/details'){
      try{
        const page=spaceDetails(root);
        res.setHeader('Content-Security-Policy',"sandbox allow-scripts; default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'");
        res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'}).end(page);
      }catch{res.writeHead(422).end('No valid completed inventory.');}
      return;
    }
    if(req.url!=='/report'&&req.url!=='/audit'){res.writeHead(404).end();return;}
    try{
      const data=req.url==='/audit'?audit(root):load(root).report();
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));
    }catch{res.writeHead(422).end('Run inspect to diagnose the project records.');}
  });
  server.listen(port,'127.0.0.1');
  await once(server,'listening');
  console.log('http://127.0.0.1:'+server.address().port+'/');
  return server;
}
