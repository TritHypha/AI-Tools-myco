import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {hash,workspace} from '../myco-hub/core.mjs';
import {pairing,review} from '../myco-compare/pairing.mjs';
import {toolRecords} from '../myco-diagnostics/src/tool-records.mjs';

const ref=[{id:1,x:'red',y:10},{id:2,x:'blue',y:20},{id:3,x:'red',y:10}];
const swap=[{...ref[1],id:1},{...ref[0],id:2},ref[2]];
function setup(right=ref,left=ref,extra={}) {
  const bytes=v=>Buffer.from(typeof v==='string'?v:JSON.stringify(v));
  const data={left:bytes(left),right:bytes(right)};
  const pin=file=>({file,sha256:hash(data[file])});
  return [{schema:1,left:pin('left'),right:pin('right'),keys:['id'],outputs:['x','y'],count:3,...extra},
    file=>data[file]];
}
const report=(...args)=>pairing(...setup(...args)).summary;

test('row order is irrelevant and repeated outputs retain multiplicity',()=>{
  assert.equal(report([...ref].reverse()).verdict,'match');
  const s=report([ref[0],ref[1],{...ref[1],id:3}]);
  assert.equal(s.verdict,'changed');
  assert.equal(s.joint.distinctRight,2);
  assert.equal(s.joint.deficit,1);
  assert.equal(s.joint.surplus,1);
});
test('a swap preserves all output frequencies but changes two assignments',()=>{
  const r=pairing(...setup(swap));
  assert.equal(r.state,'review');
  assert.equal(r.summary.verdict,'reassigned');
  assert.equal(r.summary.joint.changed,2);
  assert.equal(r.summary.joint.firstChangedRow,1);
  assert.equal(r.summary.joint.equalFrequencies,true);
});
test('separate columns can hide changes to the joint distribution',()=>{
  const s=report([{...ref[0],y:20},{...ref[1],y:10},ref[2]]);
  assert.equal(s.verdict,'recombined');
  assert.deepEqual(s.columns.map(c=>c.changed),[0,2]);
  assert.equal(s.joint.equalFrequencies,false);
});
test('different keys or two identical truncated files cannot pass',()=>{
  const s=report([{...ref[0],id:4},ref[1],ref[2]]);
  assert.equal(s.verdict,'incomplete');
  assert.equal(s.missing,1);
  assert.equal(s.unexpected,1);
  assert.equal(report(ref.slice(1),ref.slice(1)).verdict,'incomplete');
  assert.equal(report(ref.slice(1)).paired,2);
});
test('compare exact JSON types, nested records and composite identities',()=>{
  const a=[{id:1,tag:'a|b',x:{n:[1,'2'],a:true}},{id:'1',tag:'a|b',x:null}];
  const b=[a[1],{...a[0],x:{a:true,n:[1,'2']}}];
  const plan={keys:['id','tag'],outputs:['x'],count:2};
  assert.equal(report(b,a,plan).verdict,'match');
  b[1].x.n[1]=2;
  assert.equal(report(b,a,plan).verdict,'changed');
});
test('bad pins, unsafe numbers, extra fields and duplicate identifiers fail closed',()=>{
  assert.throws(()=>report([ref[0],ref[0]]),/Duplicate identity/);
  assert.throws(()=>report('[{"id":1,"id":2}]'),/Duplicate JSON/);
  assert.throws(()=>report('[{"id":1,"x":1.0,"y":0}]'),/strings/);
  assert.throws(()=>report([{...ref[0],ignored:2}]),/undeclared/);
  assert.throws(()=>report(ref,ref,{outputs:['id']}),/overlapping/);
  const [plan,read]=setup();
  plan.left.sha256='0'.repeat(64);
  assert.throws(()=>pairing(plan,read),/Stale/);
});
test('CLI exit codes, private receipts, stale data and duplicate plans',t=>{
  const root=mkdtempSync(join(tmpdir(),'myco-pairs-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const w=workspace(root);
  const cli=fileURLToPath(new URL('../myco-compare/pairing-cli.mjs',import.meta.url));
  for (const [rows,expected] of [[ref,0],[swap,1]]) {
    const [cfg,read]=setup(rows);
    for(const f of ['left','right']) writeFileSync(w.local(f),read(f));
    w.save('.myco-records','evidence-pairing.json',cfg);
    const r=spawnSync(process.execPath,[cli,root,'--json'],{encoding:'utf8'});
    assert.equal(r.status,expected,r.stderr);
    assert.equal(toolRecords(root)[0].state,JSON.parse(r.stdout).state);
  }
  writeFileSync(w.local('right'),'[]');
  assert.equal(toolRecords(root)[0].state,'input changed');
  assert.equal(spawnSync(process.execPath,[cli,root]).status,2);
  writeFileSync(w.local('.myco-records/evidence-pairing.json'),'{"schema":1,"schema":1}');
  assert.match(review(root).summary.reason,/Duplicate comparison plan/);
});
