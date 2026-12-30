/** Operate on completed call intervals. A crossing is a review trigger, never proof of an OS fault. */
export function intervals(row,threshold=50) {
  const periods=new Map();
  for (const [i,,,,,p] of row.curve||[]) periods.set(i,Math.max(periods.get(i)||0,p));
  const buckets=new Map();
  for (const [i,t,own,cpu,n] of row.curve||[]) {
    const width=periods.get(i);
    if (!(width>0)) continue;
    const slot=Math.floor((t+1e-9)/width);
    const id=i+"-"+slot;
    const b=buckets.get(id)||{i,slot,width,t:slot*width,own:0,cpu:0,n:0};
    b.own+=own; b.cpu+=cpu; b.n+=n;
    buckets.set(id,b);
  }
  const out=Array.from(buckets.values()).sort((a,b)=>a.i-b.i||a.slot-b.slot);
  let prev;
  for (const b of out) {
    b.wait=Math.max(0,b.own-b.cpu);
    b.pct=b.own?100*b.wait/b.own:0;
    b.hot=b.pct>=threshold && b.wait>=10;
    b.cross=!!(b.hot && (!prev || b.i!==prev.i || b.slot!==prev.slot+1 || !prev.hot));
    prev=b;
  }
  return out;
}
export function diagnose(run,threshold=50) {
  const flags=[];
  const measured=run.functions.filter(r=>r.calls);
  const unmeasured=run.functions.filter(r=>!r.calls);
  const entries=[];
  for (const r of measured) {
    const bins=intervals(r,threshold);
    let active;
    for (const b of bins) {
      if (b.cross) {
        active={fn:r.fn,source:r.file+":"+r.line,section:r.section,case:run.cases[b.i]?.name,start:b.t,end:b.t,wait:0,cpu:0,bins:0};
        entries.push(active);
      }
      if (b.hot) {
        active.end=b.t+b.width; active.wait+=b.wait; active.cpu+=b.cpu; active.bins++;
      }
    }
    const wait=bins.filter(b=>b.hot).reduce((s,b)=>s+b.wait,0);
    r.triggers=r.triggers.filter(t=>t!=="Wait candidate");
    if (wait) r.triggers.push("Wait candidate");
    if (r.triggers.length) {
      const advice=r.section==="supervisor"?"Check child lifetime and cleanup. Exclude supervisor overlap from worker cost.":
        wait?"Compare with native solver time, blocking calls and scheduling counters. Confirm on an unprofiled repeat.":
        r.unwinds?"Inspect exception paths and verify recovery output.":
        r.share>=1||r.calls>=100000?"Check repeated work, allocations and cache reuse. Time the smallest change separately.":
        "Inspect child timings and the slowest input before changing this caller.";
      flags.push({fn:r.fn,section:r.section,source:r.file+":"+r.line,own:r.own,wait,why:r.triggers,advice});
    }
  }
  entries.sort((a,b)=>b.wait-a.wait);
  flags.sort((a,b)=>Number(a.section==="supervisor")-Number(b.section==="supervisor")||b.wait-a.wait||b.own-a.own);
  const samples=run.cases.length>1?run.cases.map(c=>c.samples||[]):[run.samples];
  const counters={};
  for (const key of ["user_s","kernel_s","throttles","throttled_s"]) {
    const sums=samples.filter(list=>list.length>1 && list[0][key]!=null && list.at(-1)[key]!=null)
      .map(list=>list.at(-1)[key]-list[0][key]);
    counters[key]=sums.length?sums.reduce((a,b)=>a+b,0):null;
  }
  const notices=[];
  if (run.mode==="watch") notices.push("Watching records an observation, not the target's exit status. Verify the target's result and exit independently.");
  if (run.state==="failed") notices.push("Execution or capture failed. Inspect the exit status and incomplete trace before comparing results.");
  if (run.issues.length) notices.push(run.issues.length+" event records require classification. Handled exceptions may be expected.");
  if (counters.throttles>0) notices.push("CPU quota throttling occurred in the sampled container. Attribution to a specific function remains open.");
  if (!measured.some(r=>r.curve.length)) notices.push("Function CPU timing unavailable. Waiting cannot be inferred from process CPU or elapsed time alone.");
  if (unmeasured.length) notices.push(unmeasured.length+" functions were absent from these cases. Check eligibility, callers, imports and fallbacks.");
  if (!run.coverage) notices.push("No complete function inventory supplied. Zero-call coverage is unknown.");
  return {threshold,minWaitMs:10,measured:measured.length,missing:unmeasured.map(r=>r.fn),flags,entries,counters,notices};
}
const ms=x=>Number.isFinite(x)?x.toFixed(3):"unknown";
const safe=x=>String(x??"").replace(/[\x00-\x1f|<>[\]()*_#`\\]/g,c=>"\\"+c);
export function markdown(run) {
  const d=run.analysis;
  const lines=["# "+safe(run.label),"",safe(run.state)+" · "+ms(run.elapsed)+" s · "+d.measured+" measured · "+d.missing.length+" unmeasured · "+d.entries.length+" wait episodes","",
    ...d.notices.map(n=>"- "+n),"","## Automatic assessment","",
    "The filter requires at least "+d.threshold+"% estimated wait and 10 ms of waiting per completion bin. Each window shows when work finished. Elapsed time minus thread CPU includes blocking, preemption and native work on other threads. It cannot establish kernel fault.","",
    "| Counter | Observed |","|---|---:|",...Object.entries(d.counters).map(([k,v])=>"| "+safe(k)+" | "+ms(v)+" |"),"",
    "## Wait episodes by estimated wait","","| Function | Source | Case | Completion window (s) | Thread CPU (ms) | Wait (ms) |","|---|---|---|---|---:|---:|",
    ...d.entries.map(e=>"| "+[safe(e.fn),safe(e.source),safe(e.case),ms(e.start)+"–"+ms(e.end),ms(e.cpu),ms(e.wait)].join(" | ")+" |"),
    "","## Function review queue","","| Function | Source | Own ms | Triggers | Next check |","|---|---|---:|---|---|",
    ...d.flags.map(f=>"| "+[safe(f.fn),safe(f.source),ms(f.own),f.why.join(", "),f.advice].join(" | ")+" |"),
    "","## Observed errors and exceptions","",...run.issues.map(i=>"- "+safe(i.case)+" "+safe(i.type)+" × "+i.count+" at "+safe(i.source)),
    "","## Unmeasured","",...d.missing.map(f=>"- "+safe(f)),""];
  return lines.join("\n");
}
