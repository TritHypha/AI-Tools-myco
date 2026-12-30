#!/usr/bin/env node
import {check,id,workspace} from '../myco-hub/core.mjs';
import {compareTable} from './index.mjs';

const [project,key,...args]=process.argv.slice(2);
const help='node myco-compare/table.mjs PROJECT RECORD [--row ID | --full | --html | --tokens]';
const escape=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function html(title,{summary:s,details}){
  const tr=(x,tag='td')=>'<tr>'+x.map(v=>'<'+tag+'>'+escape(v??'undefined')+'</'+tag+'>').join('')+'</tr>';
  const row=r=>tr([r.id,r.baseline,r.value,r.delta,r.ratio]);
  return '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>'+escape(title)+'</title><style>body{font:16px/1.6 system-ui;color:#163b38;background:#f6f7f4;margin:4vw auto;max-width:980px;padding:0 4vw}'+
    'h1{font:normal clamp(28px,4vw,44px) Georgia}table{border-collapse:collapse;width:100%;background:white;font-variant-numeric:tabular-nums}'+
    'th,td{text-align:right;padding:8px;border-bottom:1px solid #d3dfda}td:first-child,th:first-child{text-align:left}th{color:white;background:#174a42}'+
    'div{overflow:auto}summary{cursor:pointer;font-weight:bold}p{overflow-wrap:anywhere}tfoot{font-weight:bold}small{color:#49615c}</style>'+
    '<main><h1>'+escape(title)+'</h1><p>'+s.compared+' comparisons · '+s.improved+' improved · '+s.tied+' tied · '+s.worsened+' worsened</p>'+
    '<p>'+escape(s.unit)+' · '+escape(s.direction)+' is better. Change is value minus baseline. Ratio is value divided by baseline.</p>'+
    '<div><table><thead>'+tr(['ID','Baseline','Value','Change','Ratio'],'th')+'</thead><tbody>'+details.map(row).join('')+'</tbody>'+
    (s.totals?'<tfoot>'+row({id:'Total',...s.totals})+'</tfoot>':'')+'</table></div>'+
    '<details><summary>Source and calculation fields</summary><p>'+escape(s.file)+' · '+escape(s.rows??'root array')+
    ' · '+escape(s.key)+' · '+escape(s.value)+' · baseline '+escape(s.baselineId??s.baselineColumn)+'</p>'+
    '<p>SHA-256 '+escape(s.sha256)+'</p></details><small>Local snapshot. Check the scope of the measurements before drawing conclusions.</small></main></html>';
}
try{
  if(project==='--help'){console.log(help);process.exit(0);}
  check(project&&key&&(!args.length||(args.length===1&&['--full','--html','--tokens'].includes(args[0]))||
    (args.length===2&&args[0]==='--row')),help);
  const w=workspace(project),config=w.json('.myco-records/project.json');
  const records=config.records.filter(r=>r.id===id(key));
  check(config.schema===1&&records.length===1&&records[0].tool==='compare'&&records[0].table,'Choose a table comparison record');
  let input;
  const result=compareTable(records[0].table,file=>input=w.read(file));
  if(result.summary.state!=='measured'){
    console.error(JSON.stringify(args[0]==='--full'?result:result.summary));
    process.exitCode=2;
  }else if(args[0]==='--tokens'){
    const {python}=await import('../myco-math/engines.mjs');
    // Strip whitespace outside strings only. Keep exact numbers and escapes.
    const full=input.toString('utf8').replace(/^\uFEFF/,'')
      .replace(/"(?:[^"\\]|\\.)*"|\s+/g,s=>s.startsWith('"')?s:'');
    const compact=JSON.stringify(result.summary);
    const measurement=python('tokens',{full,compact});
    console.log(JSON.stringify({...measurement,bytes:{full:Buffer.byteLength(full),compact:Buffer.byteLength(compact)}}));
  }else if(args[0]==='--html')console.log(html(records[0].title,result));
  else if(args[0]==='--row'){
    const row=result.details.find(r=>r.id===args[1]);
    check(row,'Unknown comparison ID');
    console.log(JSON.stringify({file:result.summary.file,sha256:result.summary.sha256,row}));
  }else console.log(JSON.stringify(args.length?result:result.summary));
}catch(err){console.error(err.message);process.exitCode=1;}
