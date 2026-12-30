import {performance} from 'node:perf_hooks';
import {deepStrictEqual} from 'node:assert';
import {analyze,evaluator,compact} from './index.mjs';
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
for(const repeated of [true,false]){
  const rows=Array.from({length:80},(_,k)=>{
    const a=Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>String(i===j?3+(repeated?0:k):1)));
    const d=BigInt(+a[0][0]-1);
    return {steps:[{name:'volume',op:'det',args:a,expected:String((d+8n)*d**7n)}]};
  });
  const uncached=[],cached=[];
  function measure(reuse){
    const run=reuse?evaluator():analyze,t=performance.now();
    const results=rows.map(run);
    (reuse?cached:uncached).push(performance.now()-t);
    return results;
  }
  for(let i=0;i<22;i++){
    const first=measure(i%2===0),second=measure(i%2!==0);
    deepStrictEqual(first,second);deepStrictEqual(first.every(x=>x.state==='matched'),true);
  }
  console.log(repeated?'identical':'unique',{uncachedMs:median(uncached.slice(2)),cachedMs:median(cached.slice(2))});
}
const result=analyze({steps:Array.from({length:50},(_,i)=>({name:'sum'+i,op:'sum',args:[String(i),'1'],expected:String(i+1)}))});
console.log('50 successful steps, UTF-8 bytes',Buffer.byteLength(JSON.stringify(result)),Buffer.byteLength(JSON.stringify(compact(result))));
