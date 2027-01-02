#!/usr/bin/env node
import {check} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {literal} from '../myco-token-watcher/lossless.mjs';
import {schema} from '../myco-numerics/exact.mjs';
import {assess} from './index.mjs';

const kind='maths-compatibility';
const usage='myco-maths-compatibility PROJECT [--json]';
try{
  const args=process.argv.slice(2);
  if(args.length===1&&args[0]==='--help'){
    console.log(usage+'\nRead .myco-records/'+kind+'.json and check shared parameters.');
  }else{
    const [project,format]=args;
    check(project&&!project.startsWith('--')&&(args.length===1||args.length===2&&format==='--json'),usage);
    const report=saveReview(project,kind,(cfg,read)=>{
      const input=read('.myco-records/'+kind+'.json');
      check(!literal(input,'/schema').duplicates,'Duplicate JSON keys');
      schema(cfg,['schema','records']);
      check(Array.isArray(cfg.records)&&cfg.records.length>0&&cfg.records.length<=128,'Use 1 to 128 records');
      const seen=new Set();
      const results=cfg.records.map(r=>{
        const result=assess(r);
        check(!seen.has(result.id),'Repeated record ID');
        seen.add(result.id);
        return result;
      });
      return {kind,results};
    });
    if(format)console.log(JSON.stringify(report));
    else{
      for(const r of report.results)console.log(r.id+' · '+r.state+' · '+(r.compatible.join(', ')||'none'));
      console.log('Private report .myco-hub/'+kind+'/latest.json');
    }
  }
}catch(error){
  console.error('Incomplete compatibility check. '+error.message);
  process.exitCode=2;
}
