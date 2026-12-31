import test from 'node:test';
import assert from 'node:assert/strict';
import {example,study,integrate,simulateProject} from './index.mjs';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
test('oscillator converges with expected orders',()=>{
 for(const [method,n] of [['verlet',2],['rk4',4]]){
  const r=study({...example,method});assert.equal(r.state,'within');assert.ok(Math.abs(r.estimatedOrder-n)<.1);assert.ok(Math.abs(r.finalCentre-Math.cos(6))<.00001);
 }
});
test('asymmetric internal forces preserve centre in free motion',()=>{
 const r=study({...example,position:[0,2],velocity:[1,1],masses:[3,1],force:[0],bonds:[{i:0,j:1,rest:1.75,k:1}]});
 assert.ok(Math.abs(r.finalCentre-6.5)<1e-11);assert.equal(r.state,'within');
});
test('step budget and wrong thresholds fail visibly',()=>{
 assert.ok(study({...example,steps:5}).reasons.includes('energy drift'));
 for(const x of [{masses:[0]},{force:[Infinity]},{steps:0},{foo:5},{method:'x'},{bonds:[{i:0,j:2,k:1,rest:0}]}])assert.throws(()=>study({...example,...x}));
});
test('bond crossing policy does not suppress reporting',()=>{
 const c={...example,masses:[1,1],position:[0,1],velocity:[1,0],force:[0],bonds:[{i:0,j:1,k:0,rest:1}]};
 assert.deepEqual(study(c).reasons,['bond crossing']);
 const r=study({...c,allowCrossings:true});assert.equal(r.state,'within');assert.ok(r.levels[2].firstCrossing>0);
});
test('callback mode handles time, prevents observer edits and rejects invalid acceleration',()=>{
 const args={position:[0],velocity:[0],duration:2,steps:100,acceleration:(_,t)=>[t],method:'rk4',observe:(j,t,x)=>x[0]=99};
 assert.ok(Math.abs(integrate(args).position[0]-4/3)<1e-12);
 assert.throws(()=>integrate({...args,acceleration:()=>[NaN]}));
});
test('project report includes plan digest and rejects duplicate ids',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'myco-simulation-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));fs.mkdirSync(path.join(dir,'.myco-records'));
 const save=cases=>fs.writeFileSync(path.join(dir,'.myco-records/maths-simulation.json'),JSON.stringify({schema:1,cases}));
 save([example]);const r=simulateProject(dir);assert.equal(r.inputs[0].sha256.length,64);assert.equal(r.state,'within');
 save([example,example]);assert.throws(()=>simulateProject(dir));
});
