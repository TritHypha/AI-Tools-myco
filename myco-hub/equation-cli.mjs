import {check,list} from './core.mjs';
import {saveReview} from './private-reports.mjs';

const safe = message => String(message).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu,' ');

// Entrypoints supply the operation. Records are data and cannot select a file,
// module, command, output directory or function to execute.
export function equationCLI(kind, calculate, describe) {
  check(['inverse','identifiability','measurement-plan','mutation-stages'].includes(kind),'Unknown equation operation');
  const args=process.argv.slice(2);
  const [folder,format]=args;
  if(args.length===1 && folder==='--help'){
    console.log('myco-'+kind+' PROJECT [--json]');
    console.log('Read PROJECT/.myco-records/'+kind+'.json and save a private report.');
    return;
  }
  if(!folder || folder.startsWith('--') || args.length>2 || args.length===2 && format!=='--json'){
    console.error('Usage: myco-'+kind+' PROJECT [--json]');
    process.exitCode=2;
    return;
  }
  try{
    const report=saveReview(folder,kind,cfg=>{
      check(Object.keys(cfg).every(k=>k==='schema'||k==='records'),'Use only schema and records');
      const records=list(cfg.records), ids=new Set();
      check(records.length<=256,'Split plans with more than 256 records');
      let bytes=0;
      const results=records.map((record,index)=>{
        try{
          const key=record?.id;
          check(typeof key==='string' && key.trim() && key.length<=128 && safe(key)===key,'Use a short printable record ID');
          check(!ids.has(key),'Duplicate record ID');
          ids.add(key);
          const result=calculate(record);
          bytes+=Buffer.byteLength(JSON.stringify(result,null,2));
          check(bytes<=32*1024*1024,'Split large reports into smaller plans');
          return result;
        }catch(error){
          throw new Error('Record '+(index+1)+': '+error.message);
        }
      });
      return {kind,results};
    });
    if(format==='--json')console.log(JSON.stringify(report));
    else{
      for(const row of report.results)console.log(safe(describe(row)));
      console.log('Private report: .myco-hub/'+kind+'/latest.json');
    }
  }catch(error){
    console.error('Incomplete '+kind+' analysis. '+safe(error.message));
    process.exitCode=2;
  }
}
