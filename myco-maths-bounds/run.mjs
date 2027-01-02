import {saveReview} from '../myco-hub/private-reports.mjs';
import {literal} from '../myco-token-watcher/lossless.mjs';
import {check,hash} from '../myco-hub/core.mjs';
import {schema} from '../myco-numerics/exact.mjs';
import {readFileSync} from 'node:fs';

export function run(name,calculate){
  const kind='maths-'+name, usage='myco-'+kind+' PROJECT [--json]';
  const args=process.argv.slice(2),[folder,format]=args;
  const config='.myco-records/'+kind+'.json';
  try{
    if(args.length===1&&folder==='--help'){
      console.log(usage+'\nRead '+config+' and write a private project report.');
      return;
    }
    check(folder&&!folder.startsWith('-')&&(args.length===1||args.length===2&&format==='--json'),usage);
    const report=saveReview(folder,kind,(cfg,read)=>{
      check(!literal(read(config),'/schema').duplicates,'Duplicate JSON keys');
      schema(cfg,['schema','records']);
      check(Array.isArray(cfg.records)&&cfg.records.length>=1&&cfg.records.length<=128,'Use 1 to 128 records');
      const seen=new Set();
      const results=cfg.records.map(record=>{
        const result=calculate(record);
        check(!seen.has(result.id),'Duplicate record ID');
        seen.add(result.id);
        return result;
      });
      const sources=Object.fromEntries(['index.mjs','run.mjs',name+'.mjs','../myco-numerics/exact.mjs',
        '../myco-token-watcher/lossless.mjs','../myco-hub/core.mjs','../myco-hub/private-reports.mjs']
        .map(f=>[f,hash(readFileSync(new URL(f,import.meta.url)))]));
      return {kind,results,sources,node:process.version};
    });
    if(format)console.log(JSON.stringify(report));
    else{
      for(const row of report.results){
        const summary=name==='robustness'?'remaining '+row.remaining:name==='concentration'?
          'peak ratio '+(row.peakRatio??'undefined'):'common '+(row.common?.join(' to ')??'none');
        console.log(row.id+' · '+row.state+' · '+summary);
      }
      console.log('Private report .myco-hub/'+kind+'/latest.json');
    }
  }catch(e){
    console.error('Incomplete '+name+' check. '+e.message);
    process.exitCode=2;
  }
}
