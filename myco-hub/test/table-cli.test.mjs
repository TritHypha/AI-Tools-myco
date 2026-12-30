import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {hash} from '../core.mjs';

test('JSON engines without source metadata retain decimal precision and escaped text',async()=>{
  const parse=JSON.parse;
  let compareTable;
  try{
    JSON.parse=(text,fn)=>parse(text,fn&&((k,v)=>fn(k,v)));
    ({compareTable}=await import('../../myco-compare/index.mjs?legacy'));
  }finally{JSON.parse=parse;}
  const id='a"10.50';
  const bytes=Buffer.from('[{"id":"a\\"10.50","old":1,"value":1.000000000000000003,"note":"-19"}]');
  const spec={file:'values.json',sha256:hash(bytes),key:'id',value:'value',unit:'m',
    baselineColumn:'old',expectedIds:[id],direction:'higher',require:{note:'-19'}};
  const result=compareTable(spec,()=>bytes);
  assert.equal(result.details[0].delta,'0.000000000000000003');
  assert.equal(result.summary.improved,1);
});

test('table CLI keeps original decimal literals, escapes text and refuses stale results',t=>{
  const root=mkdtempSync(join(tmpdir(),'myco-exact-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const source='[{"id":"a","reading":9007199254740993.10,"comment":"a b 👋"},{"id":"b","reading":9007199254740993.11}]';
  const table={file:'data.json',key:'id',value:'reading',unit:'items',direction:'higher',
    baselineId:'a',expectedIds:['a','b'],sha256:hash(source)};
  const records=[{id:'change',title:'<example>',tool:'compare',table}];
  mkdirSync(join(root,'.myco-records'));
  writeFileSync(join(root,'.myco-records','project.json'),JSON.stringify({schema:1,records}));
  writeFileSync(join(root,table.file),source);
  const cli=fileURLToPath(new URL('../../myco-compare/table.mjs',import.meta.url));
  const run=(...args)=>spawnSync(process.execPath,[cli,root,'change',...args],{encoding:'utf8'});
  const sample=run('--row','b');
  assert.equal(sample.status,0,sample.stderr);
  const data=JSON.parse(sample.stdout);
  assert.equal(data.row.delta,'0.01');
  assert.deepEqual(Object.keys(data),['file','sha256','row']);
  const html=run('--html');
  assert.equal(html.status,0,html.stderr);
  assert.match(html.stdout,/&lt;example&gt;/);
  assert.doesNotMatch(html.stdout,/<example>/);
  assert.equal(run('--row','unknown').status,1);
  if(process.env.TIKTOKEN_CACHE_DIR&&process.env.MYCO_MATH_PYTHON){
    const tokens=run('--tokens');
    assert.equal(tokens.status,0,tokens.stderr);
    const stats=JSON.parse(tokens.stdout);
    assert.equal(stats.bytes.full,Buffer.byteLength(source));
    assert.equal(stats.bytes.compact,Buffer.byteLength(run().stdout.trim()));
    assert.equal(stats.saved,stats.counts.full-stats.counts.compact);
  }
  writeFileSync(join(root,table.file),source+' ');
  const stale=run('--html');
  assert.equal(stale.status,2);
  assert.equal(stale.stdout,'');
  assert.equal(JSON.parse(stale.stderr).state,'stale');
});
