import os from 'node:os';
import fs from 'node:fs';
import {workspace,hash,digest,check} from '../myco-hub/core.mjs';
import * as sim from '../myco-maths-simulation/index.mjs';
import {assess} from '../myco-maths-compatibility/index.mjs';
import {robustness,concentration,scaling} from '../myco-maths-bounds/index.mjs';
import {evaluate} from '../myco-maths-theories/index.mjs';
import {example,analyse} from '../myco-maths-quantum-correlations/index.mjs';
import {observe} from '../myco-maths-domain-photonics/index.mjs';

const defaultApi={robustness,concentration,scaling,assess,study:sim.study,integrate:sim.integrate,evaluate,analyse,example,observe};
const close=(a,b,tol=1e-12)=>check(Number.isFinite(a)&&Math.abs(a-b)<=tol,'Reference mismatch');
function rejects(fn){
  let threw=false;
  try{fn()}catch{threw=true}
  check(threw,'Invalid example was accepted');
}
const spring={id:'oscillator',position:[1],velocity:[0],method:'verlet',masses:[1],
  force:[0,-1],duration:1,steps:100,maxEnergyDrift:.00001,maxPositionDifference:.00001};

const probes={
  'robustness'(api){
    const p={id:'budget',margin:'1',terms:[{id:'clock',gain:'3',radius:'1/3'}]};
    check(api.robustness(p).state==='boundary','Strict threshold lost');
    p.terms[0].radius='1/6';
    const r=api.robustness(p);
    check(r.state==='protected'&&r.remaining==='1/2'&&r.terms[0].limit==='1/3','Budget mismatch');
    p.terms[0].radius='-1';
    rejects(()=>api.robustness(p));
  },
  'concentration'(api){
    const samples=[{id:'a',value:'-2',weight:'1'},{id:'b',value:'0',weight:'3'}];
    const r=api.concentration({id:'weights',samples});
    check(r.meanSquare==='1'&&r.peakRatio==='4'&&r.effectiveFraction==='1/4','Measure lost');
    samples[0].value='0';
    check(api.concentration({id:'empty',samples}).peakRatio===null,'Undefined ratio assigned');
  },
  'scaling'(api){
    const rows=[{id:'a',factor:'2',range:['3','3']},{id:'b',factor:'3',range:['2','2']}];
    check(api.scaling({id:'period',power:-1,rows}).common.join()==='6,6','Reciprocal scaling lost');
    check(api.scaling({id:'period',power:1,rows}).state==='incompatible','Wrong power accepted');
  },
  'compatibility'(api){
    const p={id:'meter',variables:['slope','bias'],alternatives:[
      {id:'down',box:[['-3','-1'],['-10','10']]},
      {id:'up',box:[['1','3'],['-10','10']]}
    ],readings:[
      {id:'one',weights:['1','1'],range:['-4','-4']},
      {id:'two',weights:['2','1'],range:['-2','-2']}
    ]};
    for(const r of p.readings)check(api.assess({...p,readings:[r]}).state==='ambiguous','Premature decision');
    const joint=api.assess(p);
    check(joint.state==='single'&&joint.compatible.join()==='up'&&
      joint.cases[1].witness.join()==='2,-6','Incorrect shared parameters');
    p.readings[1].range=['-4','-4'];
    check(api.assess(p).state==='incompatible','Missed forbidden zero slope');
    rejects(()=>api.assess({...p,readings:[p.readings[0],p.readings[0]]}));
  },
  'simulation'(api){
    for(const method of ['verlet','rk4']){
      const result=api.study({...spring,method});
      close(result.finalCentre,Math.cos(1),1e-6);
      check(result.state==='within','Harmonic control rejected');
      const free=api.integrate({position:[.5],velocity:[-2],duration:1,steps:10,method,acceleration:()=>[0]});
      close(free.position[0],-1.5);
      close(free.velocity[0],-2);
    }
    rejects(()=>api.study({...spring,masses:[0]}));
  },
  'theories'(api){
    const proof={id:'ok',lhs:'meanA',rhs:['mul',-1,'meanX'],tolerance:1e-12};
    const r=api.evaluate(spring,[proof,{...proof,id:'bad',rhs:'meanX'}]);
    check(r.samples===401&&r.results[0].failures===0&&r.results[1].failures===401&&
      r.state==='review','Theory failed to separate correct and incorrect signs');
    rejects(()=>api.evaluate(spring,[{...proof,lhs:'unknown'}]));
  },
  'quantum-correlations'(api){
    const r=api.example({id:'bell',kind:'bell'});
    close(r.S,2*Math.sqrt(2));
    check(r.noSignalling&&!r.aboveQuantum,'Bell control');
    close(api.analyse(Array.from({length:4},()=>[1,0,0,0])).S,2);
    close(api.example({id:'mix',kind:'bell',visibility:0}).S,0);
    rejects(()=>api.analyse(Array.from({length:4},()=>[1,0,0,1])));
  },
  'domain-photonics'(api){
    for(const sign of [-1,1]){
      const a=api.observe({kind:'analogue',reference:-2,amplitude:sign*.5});
      close(a.intensity,.25); close(a.difference,-4*sign); close(a.sign,sign);
      const adc={kind:'digital',value:sign*.008,gain:1,step:.1,limit:2};
      check(api.observe(adc).sign===null,'Rounded sign invented');
      close(api.observe({...adc,gain:10}).code,sign);
      check(api.observe({...adc,gain:500}).clipped,'Saturation missed');
    }
    const photons=probabilities=>api.observe({kind:'photon-number',probabilities});
    close(photons([0,1]).g2,0);close(photons([.5,0,.5]).g2,1);
    check(photons([1]).g2===null,'Vacuum must be unresolved');
    rejects(()=>photons([.7,.6]));
  }
};

const root=new URL('../',import.meta.url);
export function inventory(){
  const bins=JSON.parse(fs.readFileSync(new URL('package.json',root),'utf8')).bin;
  const names=Object.keys(bins).filter(k=>k.startsWith('myco-maths-')&&k!=='myco-maths-watch')
    .map(k=>k.slice('myco-maths-'.length));
  const files=['package.json','myco-hub/core.mjs','myco-hub/private-reports.mjs'];
  for(const entry of fs.readdirSync(root,{withFileTypes:true})){
    if(!entry.isDirectory()||!entry.name.startsWith('myco-maths-'))continue;
    for(const file of fs.readdirSync(new URL(entry.name+'/',root)))
      if(file.endsWith('.mjs'))files.push(entry.name+'/'+file);
  }
  if(!files.includes('myco-numerics/exact.mjs'))files.push('myco-numerics/exact.mjs');
  const sources=files.sort().map(f=>[f,hash(fs.readFileSync(new URL(f,root)))]);
  const runtime={platform:process.platform,arch:process.arch,os:os.release(),cpu:os.cpus()[0]?.model,
    node:process.version,v8:process.versions.v8,binary:hash(fs.readFileSync(process.execPath))};
  return {names,sources,runtime,revision:digest(sources)};
}
export function probe(names,overrides={}){
  const api={...defaultApi,...overrides};
  return [...new Set([...names,...Object.keys(probes)])].sort().map(name=>{
    try{
      check(names.includes(name)&&Object.hasOwn(probes,name),'No registered probe or missing tool');
      probes[name](api);
      return {name,pass:true};
    }catch(e){return {name,pass:false,reason:e.message}}
  });
}
export function watch(folder,{ifDue=false,now=Date.now()}={}){
  const w=workspace(folder), meta=inventory(),key=digest(meta.runtime);
  const dir='.myco-hub/maths-watch', file=key+'.json';
  w.local(dir,true);
  const guard=w.local(dir+'/.gitignore');
  if(!fs.existsSync(guard))fs.writeFileSync(guard,'*\n',{flag:'wx'});
  check(fs.readFileSync(guard,'utf8').trim()==='*','Private guard required');
  if(ifDue && fs.existsSync(w.local(dir+'/'+file))){
    try{
      const {receipt,...old}=w.json(dir+'/'+file),age=now-Date.parse(old.generated);
      if(receipt===digest(old)&&old.state==='pass'&&old.revision===meta.revision&&
        digest(old.runtime)===key&&age>=0&&age<86400000)return {...old,receipt,reused:true};
    }catch{ /* unreadable local status requires a live run */ }
  }
  const results=probe(meta.names);
  const report={schema:1,generated:new Date(now).toISOString(),...meta,results,
    state:results.length>0&&results.every(r=>r.pass)?'pass':'review'};
  report.receipt=digest(report);
  w.save(dir,file,report);
  return {...report,reused:false};
}
