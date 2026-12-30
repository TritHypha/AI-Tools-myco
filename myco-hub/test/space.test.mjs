import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawnSync} from 'node:child_process';
import {scan} from '../../myco-space/index.mjs';

function fixture(t){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'space test '));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'});
  const put=(file,data='sample')=>{
    const p=path.join(root,file);
    fs.mkdirSync(path.dirname(p),{recursive:true});
    fs.writeFileSync(p,data);
  };
  return {root,git,put};
}
const file=(r,name)=>r.files.find(f=>f.file===name);

test('preview handles nested ignore rules, exceptions and valuable ignored data',t=>{
  const {root,put}=fixture(t);
  put('.gitignore','*.log\n!.special.log\n.myco-records/\n');
  put('nested/.gitignore','*.csv\n!public.csv\n');
  put('nested/Ü test.csv');put('nested/public.csv');put('.special.log');
  put('.myco-records/archive.log');put('__pycache__/foo.pyc');
  put('sources/notes.tmp');put('.env');put('nested/data.log');
  const r=scan(root);
  assert.ok(r.preview);
  assert.equal(file(r,'nested/Ü test.csv').git,'ignored');
  assert.match(file(r,'nested/Ü test.csv').rule,/nested\/.gitignore:1/);
  assert.equal(file(r,'nested/public.csv').git,'eligible');
  assert.equal(file(r,'.special.log').git,'eligible');
  assert.equal(file(r,'.myco-records/archive.log').action,'keep');
  assert.equal(file(r,'sources/notes.tmp').action,'keep');
  assert.equal(file(r,'.env').action,'keep');
  assert.equal(file(r,'nested/data.log').action,'review');
  assert.equal(r.totals.cache.bytes,6);
  assert.deepEqual(scan(root).files,r.files);
  assert.ok(!fs.existsSync(path.join(root,'.git')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'.myco-space/inventory.json'))).files,r.files);
});
test('actual Git index wins over ignores, including from a subfolder',t=>{
  const {root,git,put}=fixture(t);
  git('init','-q');
  put('sub/__pycache__/tracked.pyc');
  git('add','-f','sub/__pycache__/tracked.pyc');
  put('.gitignore','*.pyc\n');put('sub/__pycache__/local.pyc');
  put('sub/plain');put('.git/info/exclude','plain\n');
  const before=git('status','--porcelain','--untracked-files=all');
  const r=scan(path.join(root,'sub'));
  assert.equal(r.preview,false);
  assert.equal(file(r,'__pycache__/tracked.pyc').git,'tracked-match');
  assert.equal(file(r,'__pycache__/tracked.pyc').action,'keep');
  assert.equal(file(r,'__pycache__/local.pyc').git,'ignored');
  assert.equal(file(r,'plain').git,'ignored');
  assert.equal(git('status','--porcelain','--untracked-files=all'),before);
  assert.equal(r.totals.cache.count,1);
  git('add','-f','sub/.myco-space/index.html');
  assert.throws(()=>scan(path.join(root,'sub')),/tracked/);
});
test('skips nested repositories, hard links and junction targets',t=>{
  const {root,put}=fixture(t);
  put('sub/.git','gitdir: elsewhere');put('sub/secret');put('__pycache__/x.pyc');
  fs.linkSync(path.join(root,'__pycache__/x.pyc'),path.join(root,'copy'));
  fs.symlinkSync(root,path.join(root,'loop'),'junction');
  const r=scan(root);
  assert.equal(r.skipped.length,2);
  assert.equal(r.files.length,2);
  assert.equal(r.totals.keep.count,2);
});
test('refuses a linked cache and an unowned folder',t=>{
  const {root,put}=fixture(t);
  put('.myco-space/index.html','owned');
  assert.throws(()=>scan(root),/take over/);
  const other=fixture(t);
  fs.symlinkSync(root,path.join(other.root,'.myco-space'),'junction');
  assert.throws(()=>scan(other.root),/Links/);
});

test('preview matches Git lists and a disposable derived cache can be recovered',t=>{
  const {root,put,git}=fixture(t);
  put('.gitignore','*.log\n.pytest_cache/\n');
  put('data/.gitignore','*.csv\n!public.csv\n');
  put('data/public.csv','beta\nalpha\n');
  put('data/private.csv','local');
  put('keep.log','evidence');
  const source=path.join(root,'data/public.csv');
  const original=fs.readFileSync(source);
  const derived='.pytest_cache/sorted';
  const build=()=>put(derived,fs.readFileSync(source,'utf8').trim().split('\n').sort().join('\n'));
  build();
  const saved=fs.readFileSync(path.join(root,derived));
  const preview=scan(root);
  assert.equal(preview.totals.cache.bytes,saved.length);
  assert.equal(preview.totals.cache.count,1);
  fs.unlinkSync(path.join(root,derived));
  const reduced=scan(root);
  assert.equal(preview.totals.all.bytes-reduced.totals.all.bytes,saved.length);
  assert.equal(preview.totals.all.count-reduced.totals.all.count,1);
  build();
  assert.deepEqual(fs.readFileSync(source),original);
  assert.deepEqual(fs.readFileSync(path.join(root,derived)),saved);
  assert.deepEqual(scan(root).files,preview.files);
  assert.ok(!fs.existsSync(path.join(root,'.git')));
  git('init','-q','--template=');
  git('config','core.excludesFile','');
  const list=(...flags)=>git('ls-files','-z',...flags).split('\0').filter(Boolean).sort();
  const paths=(r,state)=>r.files.filter(f=>f.git===state).map(f=>f.file).sort();
  const ignored=()=>list('--others','--ignored','--exclude-standard').filter(f=>!f.startsWith('.myco-space/'));
  assert.deepEqual(paths(preview,'ignored'),ignored());
  assert.deepEqual(paths(preview,'eligible'),list('--others','--exclude-standard'));
  git('add','-f','keep.log');
  const live=scan(root);
  assert.deepEqual(paths(live,'tracked-match'),list('--cached','--ignored','--exclude-standard'));
  assert.deepEqual(paths(live,'ignored'),ignored());
  assert.deepEqual(paths(live,'untracked'),list('--others','--exclude-standard'));
  assert.equal(file(live,'keep.log').action,'keep');
  git('add','--all');
  assert.ok(!list('--cached').some(f=>f.startsWith('.myco-space/')));
});

test('release distinguishes missing, unexpected, private and altered files',t=>{
 const {root,put}=fixture(t);
 const release=['want.json','got.json'];
 const want=[{file:'app.js',sha256:'a'.repeat(64)},'lib/runtime.js'];
 put('want.json',JSON.stringify(want));put('got.json',JSON.stringify(want));
 assert.equal(scan(root,{release}).release.passed,true);
 put('got.json',JSON.stringify(['app.js','nested/.myco-space/index.html','docs/.ENV','extras']));
 const r=scan(root,{release}).release;
 assert.equal(r.passed,false);
 assert.deepEqual(r.missing,['lib/runtime.js']);
 assert.deepEqual(r.mismatched,['app.js']);
 assert.deepEqual(r.privatePaths,['nested/.myco-space/index.html','docs/.ENV']);
 assert.equal(r.unexpected.length,3);
 for(const paths of [['../secret'],['C:/secret'],['a','A'],['file','file'],['dir//app']]){
   put('got.json',JSON.stringify(paths));
   assert.throws(()=>scan(root,{release}),/manifest path/);
 }
});

test('saved scans detect equal-length edits, nested ignores and changed Git status',t=>{
 const {root,put,git}=fixture(t);
 git('init','-q');
 put('data/a','aaaa');put('data/b','bbbb');put('data/c','cccc');
 put('data/.gitignore','b\n');
 const opts={hashDir:'data',compare:'before',incremental:true};
 scan(root,{save:'before',hashDir:'data'});
 assert.throws(()=>scan(root,{save:'before'}),/already exists/);
 assert.throws(()=>scan(root,{compare:'../outside'}),/Invalid ID/);
 assert.throws(()=>scan(root,{incremental:true}),/requires/);
 assert.throws(()=>scan(root,{hashDir:'../outside'}),/Unsafe/);
 const first=scan(root,opts);
 assert.equal(first.hashing.reused,4);
 assert.deepEqual(first.changes.rows,[]);
 put('data/a','zzzz');put('data/.gitignore','c\n');
 git('add','data/b');
 put('data/added','new');
 const fast=scan(root,opts);
 const full=scan(root,{...opts,incremental:false});
 assert.deepEqual(fast.files,full.files);
 assert.deepEqual(fast.changes,full.changes);
 assert.equal(fast.changes.rows.find(f=>f.file==='data/a').kind,'content');
 assert.equal(fast.changes.netBytes,3);
 assert.equal(file(fast,'data/c').git,'ignored');
 assert.equal(file(fast,'data/b').git,'tracked');
 assert.ok(fast.hashing.reused>=1);
 assert.equal(fast.history[0].key,'before');
 assert.equal(git('ls-files','--others','--exclude-standard','.myco-space'),'');
});

test('partial coverage and changes in mode stay visible',t=>{
 const {root,git,put}=fixture(t);
 put('out/keep','1');put('size','1');put('gone','12');
 scan(root,{save:'original'});
 put('out/.git','nested');put('size','123');
 fs.unlinkSync(path.join(root,'gone'));git('init','-q');
 const r=scan(root,{compare:'original'});
 assert.ok(r.changes.partial&&r.changes.modeChanged);
 assert.equal(r.changes.netBytes,-1);
 assert.equal(r.changes.rows.find(f=>f.file==='out/keep').kind,'no longer visible');
 assert.ok(r.changes.rows.some(f=>f.kind==='removed'&&f.file==='gone'));
 assert.ok(r.changes.rows.some(f=>f.kind.includes('resized')));
});

test('ZIP mode reads actual bytes and rejects traversal without extraction',t=>{
 const python=process.env.MYCO_SPACE_PYTHON||'python';
 if(spawnSync(python,['-I','-B','-V']).status!==0)return t.skip('Python unavailable');
 const {root,put}=fixture(t);
 const make=name=>execFileSync(python,['-I','-B','-c',
  "import sys,zipfile;z=zipfile.ZipFile('sample.zip','w');z.writestr(sys.argv[1],b'abc');z.close()",name],{cwd:root});
 put('wanted','ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  sample.txt');
 const opts={release:['wanted','sample.zip']};
 make('sample.txt');
 assert.equal(scan(root,opts).release.verified,1);
 assert.ok(!fs.existsSync(path.join(root,'sample.txt')));
 make('../escape');assert.throws(()=>scan(root,opts),/Unsafe/);
 make('.myco-records/notes');assert.equal(scan(root,opts).release.privatePaths.length,1);
});

test('CLI preserves the last report on input failure and flags a review with exit 2',t=>{
 const {root,put}=fixture(t);
 const cli=fileURLToPath(new URL('../../myco-space/cli.mjs',import.meta.url));
 const call=(...args)=>spawnSync(process.execPath,[cli,root,...args],{encoding:'utf8'});
 put('required.json','["main.js"]');put('found.json','["other.js"]');
 assert.equal(call('--save','first').status,0);
 assert.match(call('--history').stdout,/first/);
 assert.equal(call('--release','required.json','found.json','--compare','first').status,2);
 const read=()=>fs.readFileSync(path.join(root,'.myco-space/inventory.json'),'utf8');
 const before=read();
 assert.deepEqual(JSON.parse(before).release.missing,['main.js']);
 assert.equal(call('--save','first').status,1);
 assert.equal(call('--compare','unknown').status,1);
 assert.equal(call('--release','required.json').status,1);
 assert.equal(read(),before);
});

test('failed publication keeps last committed inventory, rejects another writer and recovers',async t=>{
 const {spaceSummary}=await import('../../myco-space/storage.mjs');
 const {root,put}=fixture(t);
 assert.equal(spaceSummary(root).status,'missing');
 put('secret-name.txt','one');
 const a=scan(root);
 const p=name=>path.join(root,'.myco-space',name);
 assert.equal(spaceSummary(root,Date.parse(a.generated)+86400001).stale,true);
 put('.myco-space/writer.lock',String(process.pid));
 assert.throws(()=>scan(root),/EEXIST/);
 assert.throws(()=>scan(root,{recover:true}),/EEXIST/);
 assert.equal(spaceSummary(root).status,'running');
 fs.unlinkSync(p('writer.lock'));
 put('second','two');
 const rename=fs.renameSync;
 try{
  fs.renameSync=(from,to)=>{
   if(to===p('index.html'))throw Error('simulated ENOSPC');
   return rename(from,to);
  };
  assert.throws(()=>scan(root),/ENOSPC/);
 }finally{fs.renameSync=rename;}
 assert.equal(spaceSummary(root).status,'failed');
 assert.equal(JSON.parse(fs.readFileSync(p('inventory.json'))).scanId,a.scanId);
 assert.equal(spaceSummary(root).totals.all.count,1);
 put('.myco-space/writer.lock','2147483647');
 assert.equal(spaceSummary(root).status,'interrupted');
 const restored=scan(root,{recover:true});
 assert.deepEqual(restored,a);
 assert.equal(JSON.parse(fs.readFileSync(p('inventory.json'))).scanId,a.scanId);
 assert.ok(fs.readFileSync(p('index.html'),'utf8').includes('Storage history'));
 assert.equal(spaceSummary(root).status,'restored');
 assert.equal(scan(root).totals.all.count,2);
 put('.myco-space/completed.json.gz','bad');
 assert.equal(spaceSummary(root).status,'invalid');
 assert.throws(()=>scan(root,{recover:true}));
});

test('retention preview keeps named baselines and recent history without deletion',async t=>{
 const {retention,snapshots}=await import('../../myco-space/index.mjs');
 const {root,put}=fixture(t);
 for(const [i,key] of ['base','middle','new'].entries()){
  put('input',key);scan(root,{save:key});
  fs.utimesSync(path.join(root,'.myco-space/history',key+'.json.gz'),100+i,100+i);
 }
 const before=snapshots(root);
 const plan=retention(root,1,['base']);
 assert.deepEqual(plan.rows.map(x=>x.decision),['recent','review','pinned']);
 assert.equal(plan.reviewBytes,before[1].bytes);
 assert.throws(()=>retention(root,0));assert.throws(()=>retention(root,1,['missing']));
 assert.deepEqual(snapshots(root),before);
});
