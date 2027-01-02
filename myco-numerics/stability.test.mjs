import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeTraces,example,inspectTrace} from './stability.mjs';
import {analyzeCrossings,crossingExample,inspectPolynomial} from './polynomial-crossings.mjs';
const r=example.records[0];
test('first agreement, departure, return, and supplied bound are distinct',()=>{
 const t=inspectTrace(r);
 assert.deepEqual(t.episodes,[{matched:2,lost:3,returned:4}]);
 assert.deepEqual([t.firstMatch,t.observedSuffix,t.firstBoundedMatch,t.returns],[2,4,5,1]);
 assert.equal(t.samples[1].bound,'unresolved');
});
test('multiple losses and unmatched final samples do not invent returns',()=>{
 const t=inspectTrace({id:'many',places:0,reference:'2',values:['2','1','1','2','3','2','4']});
 assert.equal(t.episodes.length,3);assert.equal(t.returns,2);assert.equal(t.observedSuffix,null);
 assert.equal(t.episodes[2].returned,null);assert.equal(t.firstBoundedMatch,null);
});
test('exact ties, known conflicts and missing evidence after a bounded match',()=>{
 const t=inspectTrace({id:'ties',places:1,reference:'-0.2',values:['-0.25','-0.24','-0.35'],
  intervals:[['-0.25','-0.22'],null,['-0.35','-0.35']]});
 assert.equal(t.samples[0].rounded,'-0.2');assert.equal(t.samples[2].rounded,'-0.4');
 assert.equal(t.lostBound,2);assert.equal(t.conflicts,1);
});
test('precision beyond binary64 and explicitly retrospective comparisons',()=>{
 const a='1.00000000000000000009',b='1.00000000000000000010';
 const t=inspectTrace({id:'fine',places:20,values:[a,b,a],compare:'last'});
 assert.equal(Number(a),Number(b));assert.equal(t.returns,1);assert.equal(t.basis,'last observation');
 assert.equal(t.firstBoundedMatch,null);
});
test('ambiguous plans, duplicate ids and reversed bounds are rejected',()=>{
 for(const patch of [{values:[1]},{intervals:[]},{places:-1},{compare:'last'},{intervals:[null,null,null,null,['1.251','1.25']]}])
  assert.throws(()=>inspectTrace({...r,...patch}));
 assert.throws(()=>analyzeTraces({...example,records:[r,r]}));
 assert.equal(analyzeTraces(example).state,'review');
});

test('polynomial audit sees two crossings between agreeing endpoint samples',()=>{
 const result=analyzeCrossings(crossingExample);
 assert.equal(result.state,'checked');
 assert.deepEqual(result.summary,{intervals:2,crossings:2,touches:1,boundary:0,coincident:0,unresolvedRoots:0});
 assert.deepEqual(result.results[0].roots.map(x=>x.bracket),[['1/4','1/4'],['3/4','3/4']]);
 assert.deepEqual(result.results[1].roots,[{
   type:'touch',bracket:['1/2','1/2'],signBefore:1,signAfter:1,multiplicity:2
 }]);
});
test('isolates nondyadic crossings and touches, and reports physical times',()=>{
 const result=inspectPolynomial({id:'nonunit',domain:['-5','5'],
   coefficients:['-0.028','0.32','-1.1','1'],maxWidth:'0.000001'});
 assert.deepEqual(result.roots.map(r=>r.type),['touch','crossing']);
 assert.deepEqual(result.roots.map(r=>[r.signBefore,r.signAfter]),[[-1,-1],[-1,1]]);
 const approx=s=>{const [n,d='1']=s.split('/');return Number(n)/Number(d)};
 for(const [i,root] of result.roots.entries()){
  const [a,b]=root.bracket.map(approx), expected=[-3,2][i];
  assert.ok(a<=expected && expected<=b && b-a<=0.000001);
 }
});
test('continuous ties and exact domain boundaries have distinct statuses',()=>{
 const tie=inspectPolynomial({id:'tie',domain:['0','1'],coefficients:['0','0']});
 assert.equal(tie.state,'coincident');assert.equal(tie.distinctRoots,null);
 const result=inspectPolynomial({id:'endpoints',domain:['0','1'],coefficients:['0','-1','1']});
 assert.deepEqual(result.roots.map(r=>[r.type,r.bracket[0],r.signBefore,r.signAfter]),
   [['boundary','0',null,-1],['boundary','1',-1,null]]);
 assert.equal(inspectPolynomial({id:'constant',domain:['0','1'],coefficients:['1']}).distinctRoots,0);
});
test('root clusters beyond the split limit keep an unresolved count',()=>{
 const den=10n**40n;
 const a=den/2n+1n,b=den/2n+2n;
 const result=inspectPolynomial({id:'cluster',domain:['0','1'],
   coefficients:[(a*b)+'/'+(den*den),(-(a+b))+'/'+den,'1'],maxWidth:'1/'+(10n**45n)});
 assert.equal(result.state,'unresolved');
 assert.equal(result.distinctRoots,2);
 assert.equal(result.unresolved[0].distinctRoots,2);
});
test('handles large exact coefficients and preserves leading zero Bernstein terms',()=>{
 const controls=inspectPolynomial({id:'trailing-control',domain:['0','1'],basis:'bernstein',
   coefficients:['1','0','0']});
 assert.equal(controls.degree,2);
 assert.equal(controls.roots[0].multiplicity,2);

 // Multiply (4s - 1)(4s - 3) by a dense polynomial that is positive on [0, 1].
 const coefficients=Array(13).fill(0n);
 for(let j=0;j<=10;j++){
   const c=2n**BigInt(253-7*j)+BigInt(10+j)**23n;
   coefficients[j]+=3n*c;
   coefficients[j+1]-=16n*c;
   coefficients[j+2]+=16n*c;
 }
 const result=inspectPolynomial({id:'dense',domain:['0','1'],coefficients:coefficients.map(String)});
 assert.deepEqual(result.roots.map(r=>[r.type,r.bracket[0],r.signBefore,r.signAfter]),
   [['crossing','1/4',1,-1],['crossing','3/4',-1,1]]);
});
test('rejects ambiguous plans, non-string coefficients and reversed domains',()=>{
 const plan=crossingExample.records[0];
 for(const fields of [{coefficients:[.2,1]},{domain:['1','0']},{maxWidth:'0'},{basis:'unknown'},
                      {coefficients:Array(18).fill('1')}])
   assert.throws(()=>inspectPolynomial({...plan,...fields}));
 assert.throws(()=>analyzeCrossings({schema:1,records:[plan,plan]}));
});
