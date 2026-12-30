import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {init,load} from '../hub.mjs';
import {analyze,evaluator,compact} from '../../myco-math/index.mjs';
const example={tool:'math',title:'Invoice',id:'bill',variables:{count:'3',rate:'4'},
 steps:[{name:'quantity',op:'sum',args:['$count'],expected:'3'},
 {name:'price',op:'sum',args:['$rate'],expected:'4'},
 {name:'total',op:'product',args:['$quantity','$price'],expected:'12'}]};
const bad={...example,id:'wrong',variables:{count:'6',rate:'2'}};
const one=(op,args,expected='0')=>({steps:[{name:'result',op,args,expected}]});
test('exact rationals, decimal inputs, cancellation and limits',()=>{
 for(const fixture of [one('sum',['0.1','0.2'],'3/10'),one('divide',['-1','-3'],'1/3'),
 one('difference',['9007199254740993','9007199254740992'],'1'),one('factorial',['0'],'1'),
 one('power',['-2/3','3'],'-8/27'),one('factorial',['6'],'720')])
  assert.equal(analyze(fixture).state,'matched');
 const result=compact(analyze(bad));
 assert.equal(result.finalMatched,true);assert.equal(result.state,'control failed');
 assert.deepEqual(result.failed.map(x=>x.name),['quantity','price']);
});
test('pivot, singular, fractional and nontrivial determinant',()=>{
 for(const [matrix,expected] of [[[['0','1'],['1','0']],'-1'],[[['1','2'],['2','4']],'0'],
 [[['1/2','0'],['2','3']],'3/2'],[[['1','2','3'],['0','1','4'],['5','6','0']],'1']])
   assert.equal(analyze(one('det',matrix,expected)).state,'matched');
});
test('bad operations, inputs and references are never passes',()=>{
 for(const rec of [one('eval',['1','1']),one('power',['0','0']),one('divide',['1','0']),
 one('sum',[false]),one('sum',['1/0']),one('sum',['$result']),one('sum',['1e9']),
 one('factorial',['501']),one('det',[['1'],['1']]),one('sum',['1'],'0.5x'),
 one('power',['1'+'0'.repeat(30),'256']),{steps:[...example.steps,...example.steps],variables:example.variables}])
  assert.throws(()=>analyze(rec));
});
test('memoization keys include resolved inputs and recheck the expected value',()=>{
 const run=evaluator();
 for(const [base,expected] of [['2','4'],['3','9'],['2','9'],['2','4']]){
  const rec={...one('power',['$base','2'],expected),variables:{base}};
  assert.deepEqual(run(rec),analyze(rec));
 }
});
test('project integration, failed mutation, replay and CLI focus',t=>{
 const root=mkdtempSync(join(tmpdir(),'myco-math-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 init(root);
 const records=[example,bad,{id:'paired',tool:'mutation',title:'control',target:'bill',
  trials:[{field:'variables',value:bad.variables,expected:'control failed'}]}];
 const save=()=>writeFileSync(join(root,'.myco-records','project.json'),JSON.stringify({schema:1,name:'Test',records}));
 save();const hub=load(root);assert.equal(hub.byId('paired').state,'detected');
 hub.pin('bill','baseline');
 records.push({id:'recheck',tool:'replay',title:'Replay',pin:'baseline'});save();
 assert.equal(load(root).byId('recheck').state,'matched');
 const cli=fileURLToPath(new URL('../../myco-math/cli.mjs',import.meta.url));
 const cmd=(...args)=>spawnSync(process.execPath,[cli,root,...args],{encoding:'utf8'});
 assert.equal(cmd('bill').status,0);
 const selected=cmd('wrong','--step','total');
 assert.equal(selected.status,2);assert.equal(JSON.parse(selected.stdout).step.matched,true);
 assert.equal(cmd('bill','--step','unknown').status,1);
 assert.equal(cmd('--all').stdout,cmd('--all','--cache').stdout);
 assert.equal(cmd('absent').status,1);
});
test('offline report escapes project text and reveals a false match',async()=>{
 const {html}=await import('../../myco-math/report.mjs');
 const page=html('<script>',[{id:'sample',title:'A & B',...analyze(bad)}]);
 assert.ok(page.includes('Final value still matches'));
 assert.ok(!page.includes('<script>')&&page.includes('A &amp; B'));
});
