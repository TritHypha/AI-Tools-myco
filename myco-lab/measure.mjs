import {isDeepStrictEqual} from 'node:util';
import {check,label,list} from '../myco-hub/core.mjs';

// Trusted caller supplies functions. Project JSON can never select executable code.
export async function measure(cases,baseline,candidate,validate){
  const pairs=[],seen=new Set();
  for(const sample of list(cases)){
    const key=label(sample.id);
    check(!seen.has(key),'Duplicate case');
    seen.add(key);
    let baselineOutput;
    for(const order of ['AB','BA']){
      const results={},times={};
      for(const side of order){
        const input=structuredClone(sample.input);
        const fn=side==='A'?baseline:candidate;
        const start=process.hrtime.bigint();
        const result=await fn(input);
        times[side]=Number(process.hrtime.bigint()-start);
        results[side]=structuredClone(result);
      }
      const validA=await validate(structuredClone(sample.input),structuredClone(results.A));
      const validB=await validate(structuredClone(sample.input),structuredClone(results.B));
      const pair={case:key,order,a:times.A,b:times.B,valid:validA===true&&validB===true,
        sameOutput:isDeepStrictEqual(results.A,results.B)};
      // A equals B within each order. Compare the two A results to link both pairs.
      if(order==='AB') baselineOutput=results.A;
      else pair.sameOutputAcrossOrders=isDeepStrictEqual(baselineOutput,results.A);
      pairs.push(pair);
    }
  }
  return {unit:'ns',pairs};
}
