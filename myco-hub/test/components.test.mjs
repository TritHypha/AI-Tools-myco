import {test} from 'node:test';
import assert from 'node:assert/strict';
import {analyze} from '../../myco-numerics/index.mjs';
import {analyze as mutate} from '../../myco-mutation/index.mjs';
const row={tool:'numerics',actual:'12',expected:'12',tolerance:'0',
  componentChecks:{units:{expected:'3',tolerance:'0'},rate:{expected:'4',tolerance:'0.01'}},
  componentValues:{units:'3',rate:'4.01'}};
const swapped={units:'6',rate:'2'};
test('exact boundary and unchanged scalar shape',()=>{
 assert.deepEqual(analyze({actual:'1',expected:'1',tolerance:'0'}),{state:'within tolerance',differenceUnits:'0',scale:0});
 assert.equal(analyze(row).state,'within tolerance');
});
test('matched total with changed inputs reaches mutation evaluator',()=>{
 const x=analyze({...row,componentValues:swapped});
 assert.equal(x.totalState,'within tolerance');
 assert.deepEqual(x.components.map(c=>[c.name,c.state]),[['rate','outside tolerance'],['units','outside tolerance']]);
 assert.equal(mutate({target:'a',trials:[{field:'componentValues',value:swapped,expected:'component mismatch'}]},
 {source:()=>row,run:analyze}).state,'detected');
 assert.equal(analyze({...row,actual:'13',componentValues:swapped}).state,'outside tolerance');
});
test('absent, malformed and substituted keys cannot pass',()=>{
 for(const componentValues of [undefined,null,[],{}, {units:'3'}, {units:'3',other:'4'}, {units:false,rate:'4'}, {...swapped,extra:'2'}])
   assert.throws(()=>analyze({...row,componentValues}));
 assert.throws(()=>analyze({...row,componentChecks:undefined}));
});
