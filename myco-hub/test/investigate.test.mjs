import {test} from 'node:test';
import assert from 'node:assert/strict';
import {review} from '../../myco-research/reconcile.mjs';
import {sensitivity,paired} from '../../myco-numerics/sensitivity.mjs';
import {series} from '../../myco-compare/series.mjs';
import {compareTable} from '../../myco-compare/index.mjs';
import {hash} from '../core.mjs';
import {analyze} from '../../myco-numerics/index.mjs';
const src={key:'a',family:'Book',text:'Measure A.1',primary:true,inspected:true,assessment:'supports'};
const query='measure a.1';
test('table compares exact decimals and sums paired rows without dividing by zero',()=>{
 const table=[{id:'a',price:'9007199254740993.10',old:'9007199254740993.00'},
   {id:'b',price:'-0.10',old:'0'}];
 const bytes=Buffer.from(JSON.stringify(table));
 const spec={file:'values.json',sha256:hash(bytes),key:'id',value:'price',baselineColumn:'old',
   unit:'currency',expectedIds:['a','b'],direction:'lower',additive:true};
 const {summary,details}=compareTable(spec,()=>bytes);
 assert.equal(details[1].ratio,null);
 assert.equal(summary.best.id,'b');
 assert.equal(summary.worst.delta,'0.10');
 assert.equal(summary.totals.value,'9007199254740993.00');
 assert.equal(summary.totals.ratio,'1');
 assert.equal(summary.improved,1);
 assert.equal(summary.worsened,1);
});
test('one baseline compares alternatives without adding them, reports missing controls and drift',()=>{
 const values=[{id:'b',qty:6,ok:true},{id:'a',qty:9,ok:true},{id:'c',qty:9,ok:true}];
 const bytes=Buffer.from(JSON.stringify({values}));
 const spec={file:'scores.json',sha256:hash(bytes),rows:'values',key:'id',value:'qty',
   baselineId:'a',unit:'items',expectedIds:['a','b','c'],direction:'lower',require:{ok:true}};
 const result=compareTable(spec,()=>bytes);
 assert.equal(result.summary.compared,2);
 assert.equal(result.summary.tied,1);
 assert.equal(result.summary.best.ratio,'2/3');
 assert.equal(result.summary.totals,undefined);
 assert.throws(()=>compareTable({...spec,additive:true},()=>bytes));
 assert.equal(compareTable(spec,()=>Buffer.from('changed')).summary.state,'stale');
 for(const changes of [{require:{ok:false}},{expectedIds:['a','b','d']}]){
   const missing=compareTable({...spec,...changes},()=>bytes);
   assert.equal(missing.summary.state,'incomplete');
   assert.equal(missing.details,undefined);
 }
 values[0].id='a';
 const duplicate=Buffer.from(JSON.stringify({values}));
 assert.throws(()=>compareTable({...spec,sha256:hash(duplicate)},()=>duplicate),/Duplicate/);
});
test('coverage, mirrors and conflicts',()=>{
 const result=review({query,sources:[src,{...src,key:'b',family:'book'},{...src,key:'c',text:'Measure A.10'}]});
 assert.equal(result.evidence,'one declared family');
 assert.deepEqual(result.matches[2].missing,['a.1']);
 assert.equal(review({query,sources:[src,{...src,key:'b',assessment:'contradicts'}]}).evidence,'conflict');
 assert.equal(review({query,sources:[{...src,inspected:false}]}).evidence,'unverified');
});
test('disagreement retains original discussion and requires known source',()=>{
 const event={thread:'local-review',claim:'x',reply:'y',verdict:'disagrees',source:'a'};
 assert.deepEqual(review({query,sources:[src],history:[event]}).events,[event]);
 assert.throws(()=>review({query,sources:[src],history:[{...event,source:'missing'}]}));
});
test('round half to even at either sign without floating conversion',()=>{
 for(const [actual,expected] of [['-2.5','-2'],['-3.5','-4'],['9007199254740993.5','9007199254740994']]){
  const [r]=sensitivity({actual,expected,tolerance:'0',places:[0]});
  assert.equal(r.rounded,expected);assert.equal(r.changed,true);
 }
 assert.throws(()=>sensitivity({actual:'1',expected:'1',tolerance:'0',places:[-1]}));
});
test('paired controls require a true nonzero product',()=>{
 const {target,trial}=paired({left:'3',right:'-2.5',total:'-7.50'});
 assert.deepEqual(trial.value,{left:'1.5',right:'-5.0'});
 assert.equal(analyze({...target,componentValues:trial.value}).state,trial.expected);
 for(const left of ['0','4'])assert.throws(()=>paired({left,right:'2',total:'6'}));
});
test('ordered comparison shows repeats and rejects duplicate versions',()=>{
 const rows=['a','a','ab'].map((file,i)=>({file,version:String(i)}));
 const w={read:s=>Buffer.from(s)};
 assert.deepEqual(series(rows,w).slice(1).map(r=>[r.byteDelta,r.sameBytes]),[[0,true],[1,false]]);
 assert.throws(()=>series([rows[0],rows[0]],w));
});
test('prior-art matrix compares authored features independently of keyword hits',()=>{
 const [m]=review({query,features:['method','presentation'],sources:[{...src,priorFeatures:['method']}]}).matches;
 assert.deepEqual(m.overlap,['method']);
 assert.deepEqual(m.unaccounted,['presentation']);
});
