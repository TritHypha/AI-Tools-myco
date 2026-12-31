import test from 'node:test';
import assert from 'node:assert/strict';
import {pairedFactors} from './factorial.mjs';

function data(){
 const plan=['first','second'].map((key,i)=>({case:key,layout:String(i)}));
 const rows=plan.flatMap(p=>['00','10','01','11'].map((cell,i)=>({
    case:p.case,cell,valid:true,reference:[10,11,9,8][i],copy:[10,11,9,8][i],candidate:10
 })));
 return {plan,rows,factors:['input','output'],clock:'wall',unit:'ns'};
}
test('matched cells retain the crossing and interaction in percentage points',()=>{
 const input=data(),original=structuredClone(input),res=pairedFactors(input);
 assert.deepEqual(input,original);
 assert.equal(res.cases,2);
 assert.equal(res.cells['11'].winningLayouts,0);
 assert.equal(res.cells['10'].winningLayouts,2);
 assert.ok(Math.abs(res.effects.interaction+20)<1e-8);
 assert.equal(res.reversal,true);
 assert.deepEqual(res.worstCell,'11');
});
test('interaction is computed before the median, and order is irrelevant',()=>{
 const t=data();
 t.plan.push({case:'extra',layout:'1'});
 t.rows.push(...t.rows.slice(-4).map(r=>({...r,case:'extra'})));
 for(const r of t.rows){
   const i=['first','second','extra'].indexOf(r.case);
   r.reference=r.copy=({ '00':[10,10,10],'10':[10,20,30],'01':[10,30,20],'11':[10,40,40] })[r.cell][i];
 }
 const out=pairedFactors(t);
 assert.equal(out.effects.interaction,0);
 assert.deepEqual(pairedFactors({...t,rows:t.rows.reverse()}),out);
});
test('disagreement between controls excludes a win and is visible',()=>{
 const t=data();for(const r of t.rows)if(r.cell==='10')r.copy=5;
 const r=pairedFactors(t);
 assert.equal(r.cells['10'].winningLayouts,0);
 assert.equal(r.cells['10'].controlDisagreement,true);
 assert.equal(r.reversal,false);
});
test('missing, unexpected, duplicate and invalid measurements are rejected',()=>{
 for(const change of [t=>t.rows.pop(),t=>t.rows.push(t.rows[0]),t=>t.rows[0].case='other',
   t=>t.rows[0].cell='xx',t=>t.rows[0].cell=10,t=>t.rows[0].valid=false,t=>t.plan.push(t.plan[0]),
   t=>t.factors[0]=t.factors[1],t=>t.rows[0].reference=Infinity,t=>t.rows[0].candidate=0,
   t=>t.rows[0].candidate=Number.MIN_VALUE]){
   const t=data();change(t);assert.throws(()=>pairedFactors(t));
 }
});
