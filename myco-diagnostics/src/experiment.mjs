import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {performance} from 'node:perf_hooks';
import {atomic,createRun,save,sha} from './core.mjs';
import {assess} from './path-coverage.mjs';
import {record} from './alerts.mjs';

const need=(x,message)=>{if(!x)throw Error(message);};
const text=x=>typeof x==='string'&&x.length>0;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const median=a=>{const s=[...a].sort((x,y)=>x-y),n=s.length;return (s[Math.floor(n/2)]+s[Math.ceil(n/2)-1])/2;};
function local(store,file){
  need(text(file),'Expected a local file');
  const p=fs.realpathSync(path.resolve(store.root,file));
  need(p.startsWith(store.root+path.sep)&&fs.statSync(p).isFile(),'File must belong to project');
  return p;
}
function pinned(store,files){
  need(files&&typeof files==='object'&&!Array.isArray(files)&&Object.keys(files).length,'Supply pinned source files');
  for(const [file,hash] of Object.entries(files))need(hex(hash)&&sha(fs.readFileSync(local(store,file)))===hash,'Changed source: '+file);
}
export function prepare(store,plan){
  need(plan?.schema===1&&text(plan.label)&&text(plan.family),'Expected schema, label and family');
  need(['fixed-work','fixed-input','fixed-budget'].includes(plan.basis),'Expected fixed-work, fixed-input or fixed-budget');
  need(['minimise','maximise'].includes(plan.direction),'Expected objective direction');
  need(Number.isSafeInteger(plan.timeoutMs)&&plan.timeoutMs>=100&&plan.timeoutMs<=300000,'Expected timeoutMs from 100 to 300000');
  need(Number.isSafeInteger(plan.repetitions)&&plan.repetitions>=2&&plan.repetitions<=20,'Expected 2 to 20 repetitions');
  need(Array.isArray(plan.cases)&&plan.cases.length>0&&plan.cases.length<=128,'Expected 1 to 128 cases');
  need(new Set(plan.cases.map(x=>x.id)).size===plan.cases.length,'Duplicate case');
  need(plan.cases.length*plan.repetitions*4<=2048,'At most 2048 planned jobs');
  const jobs={...plan.variants,verifier:plan.verifier};
  need(Object.keys(jobs).sort().join(',')==='baseline,candidate,verifier','Supply baseline, candidate and independent verifier');
  for(const job of Object.values(jobs)){
    need(Array.isArray(job.command)&&job.command.length>0&&job.command.every(text),'Expected command argument array');
    need(path.isAbsolute(job.command[0]),'Use an absolute executable path');
    const exe=fs.realpathSync(job.command[0]);need(fs.statSync(exe).isFile(),'Expected executable');
    pinned(store,job.files);
    for(const arg of job.command.slice(1))if(fs.existsSync(path.resolve(store.root,arg))&&fs.statSync(path.resolve(store.root,arg)).isFile())
      need(Object.keys(job.files).some(f=>local(store,f)===fs.realpathSync(path.resolve(store.root,arg))),'Command source missing from pins');
  }
  const runtime=Object.fromEntries(Object.entries(jobs).map(([key,job])=>[key,sha(fs.readFileSync(job.command[0]))]));
  const artifacts=Object.fromEntries(Object.entries(jobs).map(([key,job])=>[key,sha(JSON.stringify([job,runtime[key]]))]));
  const schedule=[];
  for(const c of plan.cases){
    need(text(c.id)&&hex(c.sha256),'Expected case ID and input SHA-256');
    need(sha(fs.readFileSync(local(store,c.input)))===c.sha256,'Changed input: '+c.id);
    if(plan.feature)need(text(plan.feature.path)&&['skip','complete','use'].includes(c.expect),'Expected feature and independent case expectation');
    for(let repeat=0;repeat<plan.repetitions;repeat++){
      const order=repeat%2?['control','candidate','baseline','control']:['baseline','candidate','control','baseline'];
      order.forEach((variant,slot)=>schedule.push({case:c.id,repeat,slot,variant,input:c.sha256,
        artifact:artifacts[variant==='control'?'baseline':variant]}));
    }
  }
  return {plan:structuredClone(plan),runtime,artifacts,schedule,planHash:sha(JSON.stringify(plan)),project:sha(store.root)};
}
function stop(child){
  if(!child.pid)return;
  if(process.platform==='win32'){
    const killer=spawn(path.join(process.env.SystemRoot,'System32','taskkill.exe'),['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});
    killer.on('error',()=>child.kill());
  }else{try{process.kill(-child.pid,'SIGKILL');}catch{child.kill('SIGKILL');}}
}
function invoke(command,args,root,timeoutMs,env,signal){
  return new Promise(resolve=>{
    const start=performance.now();let stdout='',stderr='',error=null,timedOut=false;
    const child=spawn(command[0],[...command.slice(1),...args],{cwd:root,env:{...process.env,...env},shell:false,
      detached:process.platform!=='win32',windowsHide:true,stdio:['ignore','pipe','pipe']});
    const abort=()=>{error='Interrupted';stop(child);};
    signal.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(()=>{timedOut=true;stop(child);},timeoutMs);
    child.on('error',e=>{error=e.code||'Spawn failed';});
    for(const [stream,key] of [[child.stdout,'stdout'],[child.stderr,'stderr']])stream.on('data',chunk=>{
      if(key==='stdout')stdout+=chunk.toString('utf8');else stderr+=chunk.toString('utf8');
      if(stdout.length+stderr.length>2_000_000){error='Output exceeded 2 MB';stop(child);}
    });
    child.once('close',(exit,exitSignal)=>{
      clearTimeout(timer);signal.removeEventListener('abort',abort);
      resolve({exit,signal:exitSignal,ms:performance.now()-start,timedOut,error,stdout,stderr});
    });
    if(signal.aborted)abort();
  });
}
export function summary(prepared,rows){
  const {plan,schedule}=prepared;const gaps=[],keys=new Set();
  const key=r=>JSON.stringify([r.case,r.repeat,r.slot,r.variant]);
  const expected=new Map(schedule.map(r=>[key(r),r]));
  for(const row of rows){
    const k=key(row),want=expected.get(k);
    if(keys.has(k)||!want||row.artifact!==want.artifact||row.input!==want.input)gaps.push('Duplicate or mismatched job identity');
    keys.add(k);
    if(row.exit!==0||row.timedOut||row.error||row.valid!==true||!Number.isFinite(row.value)||!Number.isFinite(row.ms)||row.ms<=0)gaps.push('Incomplete or invalid execution');
    if(plan.feature&&row.variant==='candidate'&&(row.featureError||!row.feature||row.feature.cases.some(c=>c.verdict!=='verified')))gaps.push('Feature execution evidence incomplete or contradicted');
  }
  if(plan.feature&&!plan.cases.some(c=>c.expect!=='skip'))gaps.push('No qualifying feature case planned');
  if(keys.size!==schedule.length||rows.length!==schedule.length)gaps.push('Missing planned observations');
  const cases=[];let controlPairs=0;
  for(const c of plan.cases){
    const data=rows.filter(r=>r.case===c.id);
    if((plan.basis==='fixed-work'||plan.basis==='fixed-input')&&data.length){
      const first=data[0];
      if(!Number.isSafeInteger(first.work)||first.work<1||!text(first.signature)||data.some(r=>r.work!==first.work||r.signature!==first.signature||(plan.basis==='fixed-work'&&r.value!==first.value)))gaps.push('Unequal verified work or results: '+c.id);
    }
    const trials=[],controls=[],objectives=[];
    for(let repeat=0;repeat<plan.repetitions;repeat++){
      const group=data.filter(r=>r.repeat===repeat);
      const a=group.filter(r=>r.variant==='baseline'),b=group.find(r=>r.variant==='candidate'),z=group.filter(r=>r.variant==='control');
      if(!a.length||!b||!z.length)continue;
      const am=median(a.map(r=>r.ms)),zm=median(z.map(r=>r.ms));
      trials.push(100*(1-b.ms/am));controls.push(100*Math.abs(1-zm/am));controlPairs++;
      objectives.push((b.value-median(a.map(r=>r.value)))*(plan.direction==='minimise'?-1:1)||0);
    }
    if(trials.length)cases.push({case:c.id,family:plan.family,pairs:trials.length,timeSavedPct:median(trials),
      controlSpreadPct:median(controls),objectiveDifference:median(objectives),
      wins:objectives.filter(n=>n>0).length,losses:objectives.filter(n=>n<0).length});
  }
  const eligible=gaps.length===0;
  const rowsOk=cases.length?cases:[];
  return {eligible,gaps:[...new Set(gaps)],controlPairs,cases:rowsOk,
    families:rowsOk.length?[{family:plan.family,cases:rowsOk.length,objectiveDifference:median(rowsOk.map(x=>x.objectiveDifference)),
      worstDifference:Math.min(...rowsOk.map(x=>x.objectiveDifference)),timeSavedPct:median(rowsOk.map(x=>x.timeSavedPct)),
      controlSpreadPct:median(rowsOk.map(x=>x.controlSpreadPct))}]:[],
    verdict:!eligible?'incomplete':cases.some(x=>x.losses)?'review':cases.every(x=>Math.abs(x.timeSavedPct)<=x.controlSpreadPct)?'within control variation':'measured; confirm on unseen inputs'};
}
export async function experiment(store,plan){
  plan=structuredClone(plan);
  const prepared=prepare(store,plan),run=createRun(plan.label,'experiment');
  run.archive=prepared.planHash;run.workload=sha(JSON.stringify(plan.cases));run.slug=plan.family;
  run.experiment={prepared,rows:[],summary:summary(prepared,[])};
  const folder=path.join(store.base,run.id);fs.mkdirSync(folder,{mode:0o700});
  const controller=new AbortController(),interrupt=()=>controller.abort();process.once('SIGINT',interrupt);
  const started=performance.now();save(store,run);
  try{
    for(const scheduled of prepared.schedule){
      if(controller.signal.aborted)throw Error('Interrupted');
      const variant=scheduled.variant==='control'?'baseline':scheduled.variant;
      const job=plan.variants[variant],c=plan.cases.find(x=>x.id===scheduled.case);
      pinned(store,job.files);pinned(store,plan.verifier.files);
      const input=local(store,c.input);need(sha(fs.readFileSync(input))===c.sha256,'Input changed during experiment');
      const out=path.join(folder,String(run.experiment.rows.length)+'.json');
      const env={MYCO_CASE:c.id,MYCO_ARTIFACT:scheduled.artifact,MYCO_INPUT:c.sha256,MYCO_BUDGET_MS:String(plan.timeoutMs)};
      const result=await invoke(job.command,[input],store.root,plan.timeoutMs,env,controller.signal);
      const row={...scheduled,ms:result.ms,exit:result.exit,timedOut:result.timedOut,error:result.error,valid:null,
        stderr:result.stderr.slice(-2000),output:sha(result.stdout),events:[]};
      // Keep the exact candidate output even on a failed or interrupted job.
      atomic(out,result.stdout);
      if(result.exit===0&&!result.timedOut&&!result.error){
        const check=await invoke(plan.verifier.command,[input,out],store.root,plan.timeoutMs,{},controller.signal);
        row.verifierExit=check.exit;row.verifierMs=check.ms;
        try{
          const v=JSON.parse(check.stdout);
          row.valid=check.exit===0&&!check.timedOut&&!check.error&&v.valid===true&&Number.isFinite(v.value);
          row.value=v.value;row.signature=v.signature;row.work=v.work;
          if(plan.feature&&variant==='candidate'){
            const output=JSON.parse(result.stdout);
            try{
              need(Array.isArray(output.features),'Missing feature observations');
              const observed=output.features.filter(e=>e.path===plan.feature.path).map(e=>({...e,id:c.id,input:c.sha256,artifact:scheduled.artifact,receipt:run.id,
                used:Array.isArray(v.usedFeatures)?v.usedFeatures.includes(plan.feature.path):null,
                clean:true,valid:row.valid,mode:e.mode??'normal'}));
              row.feature=assess({schema:1,path:plan.feature.path,artifact:scheduled.artifact,plan:[{id:c.id,input:c.sha256,expect:c.expect}],observed});
              row.events=output.features;
            }catch(e){row.featureError=String(e.message);}
          }
        }catch{row.valid=false;row.error='Invalid checker or feature record';}
      }
      run.experiment.rows.push(row);run.experiment.summary=summary(prepared,run.experiment.rows);
      run.elapsed=(performance.now()-started)/1000;save(store,run);
      pinned(store,job.files);pinned(store,plan.verifier.files);
      need(sha(fs.readFileSync(input))===c.sha256,'Input changed during job');
      if(row.valid!==true||row.error||row.exit!==0)throw Error('Execution or independent verification failed');
    }
    for(const [name,job] of Object.entries({...plan.variants,verifier:plan.verifier}))
      need(sha(fs.readFileSync(job.command[0]))===prepared.runtime[name],'Runtime changed during experiment');
    run.state=run.experiment.summary.eligible?'finished':'failed';
  }catch(e){run.state='failed';run.issues.push({type:'Experiment stopped',source:String(e.message),count:1});}
  finally{
    process.off('SIGINT',interrupt);run.elapsed=(performance.now()-started)/1000;
    run.experiment.summary=summary(prepared,run.experiment.rows);save(store,run);
    if(run.issues.length){run.experiment.summary.eligible=false;run.experiment.summary.verdict='incomplete';run.experiment.summary.gaps.push(...run.issues.map(x=>x.source));save(store,run);}
    record(store,run.label,run.state==='failed'?'error':'review','experiment',run.experiment.summary.verdict);
  }
  return run;
}
