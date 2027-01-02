import {saveReview} from '../myco-hub/private-reports.mjs';
import {check} from '../myco-hub/core.mjs';
import {compareEquivalence,preimage} from './index.mjs';

export function command(kind){
  const args=process.argv.slice(2);
  const help='myco-'+kind+' PROJECT [--json]';
  if(args.length===1&&args[0]==='--help'){console.log(help);return;}
  try{
    const [folder,format]=args;
    check(folder&&!folder.startsWith('-')&&(args.length===1||args.length===2&&format==='--json'),help);
    const report=saveReview(folder,kind,config=>{
      check(Object.keys(config).every(k=>['records','schema'].includes(k))&&Array.isArray(config.records)
        &&config.records.length>0&&config.records.length<=4096,'Expected 1–4096 records');
      const results=config.records.map(kind==='equivalence'?compareEquivalence:preimage);
      check(new Set(results.map(x=>x.id)).size===results.length,'Repeated record ID');
      return {kind,results};
    });
    if(format) console.log(JSON.stringify(report));
    else console.log(kind+' · '+report.results.length+' cases · .myco-hub/'+kind+'/latest.json');
  }catch(error){
    console.error(('Incomplete '+kind+' review. '+error.message).replace(/[\p{Cc}\p{Cf}]/gu,' '));
    process.exitCode=2;
  }
}
