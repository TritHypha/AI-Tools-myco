import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const pkg=JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url)));
const samples={
  inverse:{id:'panel',value:'2',powers:{side:2},known:{}},
  identifiability:{id:'area',equations:[{width:1,height:1}]},
  'mutation-stages':{id:'orientation',tool:'math',steps:[
    {name:'signed',op:'det',args:[['0','-2'],['1','-1']],expected:'2'},
    {name:'squared',op:'power',args:['$signed','2'],expected:'4'}
  ]}
};
function setup(t,kind='inverse'){
  const folder=fs.mkdtempSync(join(tmpdir(),'myco equation '));
  t.after(()=>fs.rmSync(folder,{force:true,recursive:true}));
  const input=join(folder,'.myco-records',kind+'.json');
  const cache=join(folder,'.myco-hub',kind);
  const latest=join(cache,'latest.json');
  const cli=fileURLToPath(new URL('../'+pkg.bin['myco-'+kind], import.meta.url));
  fs.mkdirSync(join(folder,'.myco-records'));
  const set=obj=>fs.writeFileSync(input,JSON.stringify(obj));
  const run=(...args)=>spawnSync(process.execPath,[cli,...args],{encoding:'utf8',timeout:10000});
  return {folder,input,cache,latest,set,run};
}

for(const [kind,record] of Object.entries(samples)){
  test(kind+' exports and CLI agree, pin input bytes and keep the report private',async t=>{
    const {folder,input,cache,latest,set,run}=setup(t,kind);
    set({schema:1,records:[record]});
    const raw=fs.readFileSync(input);
    const command=run(folder,'--json');
    assert.equal(command.status,0,command.stderr);
    const saved=JSON.parse(fs.readFileSync(latest));
    const api=await import('myco/'+kind);
    const calculate=api.solve??api.identify??api.mutateStages;
    assert.deepEqual(saved.results,[JSON.parse(JSON.stringify(calculate(record)))]);
    assert.deepEqual(JSON.parse(command.stdout),saved);
    assert.equal(saved.inputs[0].sha256,createHash('sha256').update(raw).digest('hex'));
    assert.equal(fs.readFileSync(join(cache,'.gitignore'),'utf8').trim(),'*');
    assert.deepEqual(fs.readFileSync(input),raw);
    assert.deepEqual(fs.readdirSync(folder).sort(),['.myco-hub','.myco-records']);
    const plain=run(folder);
    assert.equal(plain.status,0);
    assert.match(plain.stdout,new RegExp(record.id));
    if(kind==='mutation-stages')assert.equal(saved.results[0].summary['hidden at final'],1);
  });
}

test('missing inputs, unwanted options and malformed plans do not create reports',t=>{
  const {folder,cache,run,set}=setup(t);
  assert.equal(run('--help').status,0);
  for(const args of [[],[folder],[folder,'--overwrite'],[folder,'--json','--bad']])
    assert.equal(run(...args).status,2);
  for(const obj of [{schema:1,records:[]},{schema:1,records:[samples.inverse],output:'outside'},
      {schema:2,records:[samples.inverse]},{schema:1,records:[samples.inverse,samples.inverse]}]){
    set(obj);
    assert.equal(run(folder).status,2);
  }
  assert.equal(fs.existsSync(cache),false);
});

test('a failed second record and a changed cache guard preserve the last valid run',t=>{
  const {folder,cache,latest,run,set}=setup(t);
  set({schema:1,records:[samples.inverse]});
  assert.equal(run(folder).status,0);
  const original=fs.readFileSync(latest);
  set({schema:1,records:[samples.inverse,{...samples.inverse,id:'bad',value:'1/0'}]});
  const failed=run(folder,'--json');
  assert.equal(failed.status,2);
  assert.equal(failed.stdout,'');
  assert.match(failed.stderr,/record 2/i);
  assert.deepEqual(fs.readFileSync(latest),original);
  fs.writeFileSync(join(cache,'.gitignore'),'# changed');
  set({schema:1,records:[samples.inverse]});
  assert.equal(run(folder).status,2);
  assert.deepEqual(fs.readFileSync(latest),original);
});

test('a linked output directory cannot redirect a report',t=>{
  const {folder,cache,run,set}=setup(t);
  set({schema:1,records:[samples.inverse]});
  fs.mkdirSync(join(folder,'.myco-hub'));
  const other=fs.mkdtempSync(join(tmpdir(),'myco equation other '));
  t.after(()=>fs.rmSync(other,{force:true,recursive:true}));
  fs.symlinkSync(other,cache,process.platform==='win32'?'junction':'dir');
  assert.equal(run(folder).status,2);
  assert.deepEqual(fs.readdirSync(other),[]);
});
