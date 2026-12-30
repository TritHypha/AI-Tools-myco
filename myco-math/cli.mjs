#!/usr/bin/env node
import {advanced,usage} from './advanced.mjs';
import {html} from './report.mjs';
import {workspace,check,id} from '../myco-hub/core.mjs';
import {analyze,evaluator,compact} from './index.mjs';
const [folder,selection,...options]=process.argv.slice(2);
const help='myco-math PROJECT ID|--all [--full | --step NAME | --html] [--cache]\n'+usage;
function main(){
  if(folder==='--help'){console.log(help);process.exit(0);}
  check(folder && selection,help);
  if(advanced(folder,selection,options))return;
  const args=options.filter(s=>s!=='--cache');
  const report=args.length===1&&args[0]==='--html';
  const full=args.length===1&&args[0]==='--full';
  const singleStep=args.length===2&&args[0]==='--step'&&selection!=='--all';
  check(!args.length||report||full||singleStep,help);
  const w=workspace(folder),config=w.json('.myco-records/project.json');
  check(config.schema===1&&Array.isArray(config.records),'Invalid project');
  const seen=new Set(),rows=[];
  const run=options.includes('--cache')?evaluator():analyze;
  for(const record of config.records){
    const key=id(record.id);
    check(!seen.has(key),'Duplicate ID');seen.add(key);
    if(record.tool!=='math'||(selection!=='--all'&&key!==selection))continue;
    const result=run(record);
    let output=report?{title:record.title,...result}:full?result:compact(result);
    if(singleStep){
      const step=result.steps.find(s=>s.name===args[1]);
      check(step,'Unknown step');
      output={state:result.state,step};
    }
    rows.push({id:key,...output});
  }
  check(rows.length,'No matching math record');
  console.log(report?html(config.name,rows):JSON.stringify(selection==='--all'?rows:rows[0]));
  if(rows.some(r=>r.state!=='matched'))process.exitCode=2;
}
try{main()}catch(e){console.error(e.message);process.exitCode=1;}
