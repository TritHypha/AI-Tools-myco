#!/usr/bin/env node
import {documentReport} from './document.mjs';
const [folder,config,...extra]=process.argv.slice(2);
if(!folder || folder==='--help' || extra.length){
  console.log('myco-document PROJECT [relative-config.json]');
  if(folder!=='--help')process.exitCode=2;
}else try{
  const report=documentReport(folder,config);
  for(const doc of report.documents){
    console.log(doc.file);
    console.log('  Fields that match the reference:',doc.rows.filter(f=>f.match).length,'of',doc.rows.length);
    for(const f of doc.rows.filter(x=>!x.match))console.log('  Check line',f.line,f.name,'shows',f.printed,'but the reference rounds to',f.expected);
    for(const p of doc.products){
      console.log(' ',p.id,p.stable?'keeps the same rounded answer throughout the input range.':'needs review. The input range reaches a rounding boundary or misses the reference answer.');
      if(!p.stable){
        console.log('    With ties to even:',p.even,' With ties away from zero:',p.halfUp);
        if(p.common)console.log('    Try',p.fields.map((f,i)=>f+' = '+p.common.values[i]).join(', '));
        else console.log('    No shared precision passed within the search limits. Check the formula and source digits.');
      }
      if(p.common)console.log('    Fewest decimal places when each input uses the same count:',p.common.places);
    }
  }
  console.log('These checks cover the selected numbers. Review the formula and assumptions separately.');
  console.log('Private report: .myco-hub/document-precision/latest.json');
  if(report.state!=='matched')process.exitCode=1;
}catch(e){console.error('Check incomplete.',e.message);process.exitCode=2;}
