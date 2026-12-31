import {check} from '../myco-hub/core.mjs';
import {saveReview} from '../myco-hub/private-reports.mjs';

// Bounded table for sample indices and small classroom examples.
export function primeIndex({start=1,end,track=[]}){
  const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
  check(valid(start)&&valid(end)&&end>=start,'Expected inclusive integer range 0..1000000');
  check(Array.isArray(track)&&track.length<=20000&&track.every(n=>valid(n)&&start<=n&&n<=end),
    'Tracked indices must be in the range');
  const crossed=new Uint8Array(end+1),primes=[];
  for(let i=2;i*i<=end;i++)if(!crossed[i])
    for(let j=i*i;j<=end;j+=i)crossed[j]=1;
  for(let n=Math.max(start,2);n<=end;n++)if(!crossed[n])primes.push(n);
  const observations=track.map(n=>({n,status:n<2?'neither':crossed[n]?'composite':'prime'}));
  return {start,end,count:primes.length,primes,observations};
}
export function primes(folder){
  return saveReview(folder,'primes',cfg=>{
    check(Object.keys(cfg).every(k=>['schema','start','end','track'].includes(k)),'Unknown prime field');
    return {kind:'primes',...primeIndex(cfg)};
  });
}
