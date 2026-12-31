/** Offline stress tests. Reads data, never executes project code. */
import {readFileSync,writeFileSync,statSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {analyze} from './index.mjs';
import {bits,fromBits,compare,evaluate,leafCount,limits,observed,reference,round32,requireThat as check} from './binary32.mjs';

function shape(o,keys){
  check(o && typeof o==='object'&&!Array.isArray(o),'Expected an object');
  for(const key of Object.keys(o))check(keys.includes(key),'Unknown field '+key);
}
function name(id,seen) {
  check(typeof id==='string' && id.trim()===id && id.length>0 && id.length<161 && !seen.has(id),'Empty or duplicate ID');
  seen.add(id);
}
function hash(x){return createHash('sha256').update(JSON.stringify(x)).digest('hex');}

// Adversarial search, not a worst-case certificate. For each distinct leaf length
// greedily push prefix rounding upwards, vary the final term and retain the
// least exact sum at each rounded state. Pruning is exact within the sampled set.
export function hunt({tree,cap,window=128}){
  const length=leafCount(tree);
  check(length<=512 && typeof cap==='number' && Number.isFinite(cap) && cap>0 && cap<=1e30,'Search needs 1..512 terms and a positive finite cap up to 1e30');
  check(Number.isInteger(window)&&window>=2&&window<=256,'Search window must be 2..256');
  const top=bits(cap)-Number(Math.fround(cap)>cap);
  check(top>=window,'Cap too small for search window');
  const values=Array.from({length:window},(_,i)=>fromBits(top-i));
  const terms=reference(values).products;
  const memo=new Map();
  function states(t){
    const key=JSON.stringify(t);
    if(memo.has(key))return memo.get(key);
    const found=new Map();
    function keep(z,exact,seq){
      const old=found.get(z);
      if(!old || old.exact>exact)found.set(z,{z,exact,seq});
    }
    if(!Array.isArray(t)){
      let z=0n, exact=0n;
      const prefix=[];
      for(let i=1;i<t;i++){
        let best=0, loss=round32(z+terms[0])-z-terms[0];
        for(let j=1;j<window;j++){
          const d=round32(z+terms[j])-z-terms[j];
          if(d>loss){loss=d;best=j;}
        }
        z=round32(z+terms[best]);exact+=terms[best];prefix.push(values[best]);
      }
      for(let i=0;i<window;i++)keep(round32(z+terms[i]),exact+terms[i],[...prefix,values[i]]);
    }else{
      const a=states(t[0]), b=states(t[1]);
      for(const l of a)for(const r of b)keep(round32(l.z+r.z),l.exact+r.exact,l.seq.concat(r.seq));
    }
    const result=[...found.values()];
    memo.set(key,result);
    return result;
  }
  return states(tree).reduce((a,b)=>a.z-a.exact>=b.z-b.exact?a:b).seq;
}
function vectors(c){
  if(c.search!==undefined){
    check(c.a===undefined && c.b===undefined && c.generate===undefined,'Supply only one input source');
    shape(c.search,['tree','cap','window']);
    return {a:hunt(c.search)};
  }
  if(c.generate===undefined)return {a:c.a,b:c.b};
  check(c.a===undefined&&c.b===undefined,'Supply only one input source');
  shape(c.generate,['pattern','length','seed','amplitude']);
  const {pattern,length,seed=1,amplitude=1}=c.generate;
  check(Number.isSafeInteger(length)&&length>=1&&length<=65536,'Invalid generator length');
  check(Number.isSafeInteger(seed)&&seed>0&&seed<=0xffffffff,'Invalid generator seed');
  check(typeof amplitude==='number'&&Number.isFinite(amplitude)&&amplitude>0,'Invalid amplitude');
  let s=seed;
  return {a:Array.from({length},(_,i)=>{
    s^=s<<13;s^=s>>>17;s^=s<<5;
    switch(pattern){
      case 'random':return Math.fround(amplitude*((s>>>0)/2147483648-1));
      case 'constant':return Math.fround(amplitude);
      case 'cancellation':return Math.fround([amplitude,amplitude*2**-25,-amplitude][i%3]);
      case 'spike':return Math.fround(i===(length>>1)?amplitude:amplitude*2**-24);
      case 'alternating':return Math.fround(i%2?-amplitude:amplitude);
      default:throw new Error('Unknown pattern');
    }
  })};
}
export function stress(suite,{includeInputs=false}={}){
  shape(suite,['cases','checks']);
  const cases=suite.cases??[],checks=suite.checks??[];
  check(Array.isArray(cases)&&Array.isArray(checks)&&cases.length+checks.length>0&&cases.length+checks.length<=1024,'Supply 1..1024 cases or checks');
  const ids=new Set(), results=[];
  let failures=0,tests=0;
  for(const c of cases){
    shape(c,['id','a','b','search','generate','tolerance','scale','plans','observed']);
    name(c.id,ids);
    const limit=limits(c.tolerance,c.scale);
    const {a,b}=vectors(c), {products,exact}=reference(a,b);
    const rows=[],plans=c.plans??[],readings=c.observed??[],seen=new Set();
    check(Array.isArray(plans)&&Array.isArray(readings)&&plans.length+readings.length>0&&plans.length+readings.length<=128,'Supply 1..128 plans or observed results');
    for(const p of plans){
      shape(p,['id','tree','rounding']);name(p.id,seen);
      try{
        const z=evaluate(products,p.tree,p.rounding);
        rows.push({id:p.id,kind:'model',...compare(z,exact,limit)});
      }catch(e){
        if(!(e instanceof RangeError)||e.message!=='binary32 overflow')throw e;
        rows.push({id:p.id,kind:'model',passed:false,reason:e.message});
      }
    }
    for(const p of readings){
      shape(p,['id','value']);name(p.id,seen);
      rows.push({id:p.id,kind:'observed',...compare(observed(p.value),exact,limit)});
    }
    const input={a:a.map(Math.fround),...(b?{b:b.map(Math.fround)}:{})};
    results.push({id:c.id,length:a.length,inputsSHA256:hash(input),...(includeInputs?{input}:{}),
      reference:Number(exact)*2**-298,exactUnits:String(exact),rows});
    failures+=rows.filter(r=>!r.passed).length;tests+=rows.length;
  }
  for(const c of checks){
    shape(c,['id','actual','expected','tolerance','componentChecks','componentValues']);
    name(c.id,ids);
    const result=analyze(c),passed=result.state==='within tolerance';
    results.push({id:c.id,kind:'decimal',passed,...result});
    tests++;if(!passed)failures++;
  }
  return {version:1,unitExponent:-298,suiteSHA256:hash(suite),tests,failures,passed:failures===0,results};
}
function main(argv){
  const usage='node myco-numerics/stress.mjs SUITE.json [--inputs] [--out NEW-FILE.json]';
  if(argv.length===1&&argv[0]==='--help'){console.log(usage);return;}
  const [file,...args]=argv;
  check(file&&!file.startsWith('--'),usage);
  let includeInputs=false,out;
  while(args.length){
    const arg=args.shift();
    if(arg==='--inputs'&&!includeInputs)includeInputs=true;
    else if(arg==='--out'&&!out&&args.length&&!args[0].startsWith('--'))out=args.shift();
    else throw new Error(usage);
  }
  check(statSync(file).size<=16*1024*1024,'Suite exceeds 16 MiB');
  const suite=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''));
  const report=stress(suite,{includeInputs});
  const data=JSON.stringify(report,null,2)+'\n';
  if(out){
    writeFileSync(resolve(out),data,{flag:'wx'});
    console.log(JSON.stringify({tests:report.tests,failures:report.failures,out}));
  }else process.stdout.write(data);
  process.exitCode=report.passed?0:1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}
}
