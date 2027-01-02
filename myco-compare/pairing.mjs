// Compare output frequencies separately from output assignments to input identities.
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {check, hash, label, list, workspace} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';
import {literal} from '../myco-token-watcher/lossless.mjs';
import {pinned} from '../myco-lab/engines.mjs';
import {dataset} from './records.mjs';

// The decoder already rejects duplicate keys and unsafe numbers. Preserve scalar types
// and array order while making object property order irrelevant, even for nested data.
function encode(value) {
  return JSON.stringify(value, (_,item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
    return Object.fromEntries(Object.keys(item).sort().map(k => [k,item[k]]));
  });
}

function compare(a,b,select) {
  const balance = new Map();
  const left = new Set(), right = new Set();
  let changed = 0, firstChangedRow = null, row = 0;
  for (const [id,record] of a) {
    row++;
    const value = encode(select(record));
    left.add(value);
    balance.set(value,(balance.get(value) ?? 0)+1);
    if (b.has(id) && value !== encode(select(b.get(id)))) {
      changed++;
      firstChangedRow ??= row;
    }
  }
  for (const record of b.values()) {
    const value = encode(select(record));
    right.add(value);
    balance.set(value,(balance.get(value) ?? 0)-1);
  }
  let deficit = 0, surplus = 0;
  for (const n of balance.values()) {
    if (n>0) deficit += n;
    else surplus -= n;
  }
  return {changed,firstChangedRow,distinctLeft:left.size,distinctRight:right.size,
    equalFrequencies:!deficit && !surplus,deficit,surplus};
}

function pin(desc) {
  check(desc && typeof desc === 'object' && Object.keys(desc).every(k=>['file','sha256'].includes(k))
    && typeof desc.sha256 === 'string' && /^[0-9a-f]{64}$/.test(desc.sha256),'Expected file and SHA-256');
  label(desc.file);
}

export function pairing(plan,read) {
  check(plan.schema===1 && Object.keys(plan).every(k=>
    ['schema','keys','outputs','count','left','right','inputs'].includes(k)),'Invalid pairing plan');
  const {keys,outputs,count,left,right,inputs=[]}=plan;
  check(Number.isSafeInteger(count) && count>=1 && count<=50000,'Specify expected row count');
  check(list(keys).length<=8 && list(outputs).length<=16,'Too many key or output fields');
  const fields=[...keys,...outputs];
  check(fields.every(k=>label(k).length<=64) && new Set(fields).size===fields.length,
    'Invalid or overlapping fields');
  pin(left); pin(right);
  check(left.file!==right.file,'Supply two source files');
  check(Array.isArray(inputs) && inputs.length<=48,'Expected at most 48 supporting inputs');
  for (const desc of inputs) { pin(desc); pinned(desc,read); }
  const a=dataset(left,read,keys,fields), b=dataset(right,read,keys,fields);
  let paired=0;
  for (const id of a.keys()) if (b.has(id)) paired++;
  const complete=paired===count && a.size===count && b.size===count;
  const joint=compare(a,b,row=>outputs.map(k=>row[k]));
  const columns=outputs.map(field=>({field,...compare(a,b,row=>row[field])}));
  // A permutation conclusion needs complete identity coverage and a matching joint multiset.
  const verdict=!complete?'incomplete':!joint.changed?'match':
    joint.equalFrequencies?'reassigned':columns.every(c=>c.equalFrequencies)?'recombined':'changed';
  return {state:verdict==='match'?'checked':'review',keys,outputs,
    summary:{verdict,expected:count,left:a.size,right:b.size,paired,missing:a.size-paired,
      unexpected:b.size-paired,joint,columns}};
}

export function review(folder) {
  const kind='evidence-pairing', w=workspace(folder);
  const sources=['myco-compare/pairing.mjs','myco-compare/pairing-cli.mjs','myco-compare/records.mjs',
    'myco-hub/core.mjs','myco-hub/private-reports.mjs','myco-lab/engines.mjs',
    'myco-token-watcher/lossless.mjs','myco-numerics/exact.mjs'];
  const base=new URL('../',import.meta.url);
  const producer={
    kind:'pairing',runtime:{node:process.version,platform:process.platform,arch:process.arch},
    sources:sources.map(file=>({file,sha256:hash(readFileSync(new URL(file,base)))}))
  };
  const result=saveReview(folder,kind,(cfg,read)=>{
    try {
      check(!literal(read('.myco-records/'+kind+'.json'),'').duplicates,'Duplicate comparison plan key');
      return {...producer,...pairing(cfg,read)};
    } catch (error) {
      return {...producer,state:'error',summary:{reason:error.message.slice(0,500)}};
    }
  });
  w.save('.myco-hub/'+kind,'run-'+randomUUID()+'.json',result,true);
  return result;
}
