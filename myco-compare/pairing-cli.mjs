#!/usr/bin/env node
import {review} from './pairing.mjs';

const [folder,flag,...rest]=process.argv.slice(2);
const usage='myco-pairing PROJECT [--json]';
try {
  if (folder==='--help') console.log(usage);
  else {
    if (!folder || folder.startsWith('-') || (flag && flag!=='--json') || rest.length) throw Error(usage);
    const result=review(folder);
    const s=result.summary;
    if (flag) console.log(JSON.stringify(result));
    else if (result.state==='error') console.error('myco-pairing',s.reason);
    else console.log('myco-pairing',s.verdict,'·',s.paired+'/'+s.expected,'paired ·',
      s.joint.changed,'changed · joint frequencies',s.joint.equalFrequencies?'equal':'different',
      '· first changed reference row',s.joint.firstChangedRow??'none');
    process.exitCode=result.state==='checked'?0:result.state==='review'?1:2;
  }
} catch (error) {
  console.error(error.message);
  process.exitCode=2;
}
