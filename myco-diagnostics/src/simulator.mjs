/** Pure quick estimates. Durations in ms, per-call overhead in ns. */
export function simulate(x){
  const {baseMs,calls,sharePct,avoidPct,extraNs,setupMs,uncertaintyPct}=x;
  const values=[baseMs,calls,sharePct,avoidPct,extraNs,setupMs,uncertaintyPct];
  if(!values.every(v=>Number.isFinite(v)&&v>=0)||!Number.isSafeInteger(calls)||calls<1||baseMs<=0||
     sharePct>100||avoidPct>100||uncertaintyPct>100)throw Error("Enter a positive time, whole call count, percentages from 0 to 100 and nonnegative costs.");
  const opportunity=baseMs*sharePct/100;
  const recovered=opportunity*avoidPct/100;
  const overhead=setupMs+calls*extraNs/1e6;
  const netMs=recovered-overhead;
  const uncertainty=uncertaintyPct/100;
  const lowMs=Math.max(0,baseMs-Math.min(opportunity,recovered*(1+uncertainty))+overhead*(1-uncertainty));
  const highMs=baseMs-recovered*(1-uncertainty)+overhead*(1+uncertainty);
  if(![overhead,recovered,highMs,lowMs,netMs].every(Number.isFinite))throw Error("Input outside numeric range.");
  const breakEvenPct=opportunity>0?100*overhead/opportunity:null;
  const savedPct=100*netMs/baseMs;
  const maxExtraNs=1e6*(recovered-setupMs)/calls;
  if(![savedPct,maxExtraNs,breakEvenPct??0].every(Number.isFinite))throw Error("Input outside numeric range.");
  return {estimateMs:baseMs-netMs,netMs,savedPct,lowMs,highMs,recovered,overhead,breakEvenPct,maxExtraNs,
    verdict:highMs<baseMs?'Faster in range':lowMs>baseMs?'Slower in range':'Uncertain'};
}

// Review prompts only. Do not assign invented savings to engineering ideas.
export const playbook=[
 ['Search','Prune expensive branches','A cheap lower bound can eliminate search states.','Loose bounds add arithmetic. Invalid bounds remove winners.','Count calls skipped and replay the optimum on small exact cases.'],
 ['Search','Remove a redundant guard','Two consecutive checks prove the same condition.','A rare fallback may rely on the guard.','Mutate the condition and run both boundary inputs.'],
 ['Search','Stop at a verified bound','A feasible solution can reach an independent bound.','An incomplete search can look optimal.','Interrupt search and confirm repair still runs.'],
 ['Search','Order promising candidates first','Early incumbents tighten later cutoffs.','Sorting can dominate short lists.','Compare time to first improvement and final cost.'],
 ['Memory','Cache repeated calls privately','The same inputs recur within a solve.','Keys may miss state changes or grow without limit.','Track unique keys, hit rate, peak memory and stale-key mutants.'],
 ['Memory','Precompute a lookup table','A stable mapping is queried repeatedly.','Initialization dominates small jobs.','Time construction separately and vary reuse count.'],
 ['Memory','Replace object lists with dense arrays','The same numeric fields are scanned together.','Conversions and index overflow may offset savings.','Compare peak RSS and test the largest valid index.'],
 ['Memory','Reuse a scratch buffer','Short-lived allocations repeat at fixed sizes.','Previous values may leak into partial updates.','Poison reused storage between calls and compare output.'],
 ['Algorithm','Use prefix sums and binary search','Repeated ranges over sorted data.','Tiny queues can favour a scan.','Test empty queues, ties and inclusive endpoints.'],
 ['Algorithm','Update only affected records','An edit changes a small subset of state.','Incomplete dependencies can corrupt later decisions.','Replay the full state after random edits and rollback.'],
 ['Algorithm','Represent membership with bits','Small dense sets allow bit operations.','XOR toggles a duplicate instead of rejecting it.','Test duplicate entries, bit limits and empty sets.'],
 ['Solver','Warm start from a verified answer','Related integer models share a feasible plan.','Presolve or changed bounds can discard a start.','Compare cold and warm runs, native bounds and replayed cost.'],
 ['Solver','Eliminate dominated choices','Options have identical constraints and different costs.','Hidden side constraints may distinguish them.','Compare all signatures and exhaust tiny instances.'],
 ['Solver','Reduce model construction calls','Batch sparse rows into native calls.','Conversion and copies consume memory.','Measure assembly, transfer, native solve and decoding separately.'],
 ['Runtime','Prime an import once','The same dependency loads repeatedly in one worker.','Cold starts pay setup for unused paths.','Count loads by process and compare first and subsequent work.'],
 ['Runtime','Move a hot loop to native code','Large arithmetic loops dominate self time.','Boundary copies, startup and rounding can erase gains.','Sweep batch sizes and compare exact objectives and deadlines.'],
 ['Runtime','Parallelise independent chunks','Independent work fits within available CPU capacity.','Contention, serial phases and worker startup.','Measure wall time, CPU time, memory and deterministic output.'],
 ['I/O','Batch redundant writes','Repeated writes contain unchanged validated data.','A crash can lose a checkpoint.','Force a stop and verify recovery of the latest complete answer.'],
 ['I/O','Overlap independent reads','A real blocking read overlaps independent computation.','Scheduling overhead adds latency to CPU-bound work.','Trace blocked time, cancellation and result ordering.'],
 ['Validation','Validate an immutable snapshot once','Exactly the same bytes would be checked twice.','Mutable aliases or another instance can bypass validation.','Change one byte, input and task identity. Confirm rejection.']
].map(([category,title,when,risk,test])=>({category,title,when,risk,test}));

/** Prompt construction only. No source changes, subprocesses or network calls. */
export function consider(f={}){
  const fn=String(f.fn??'unselected');
  const calls=Number(f.calls),own=Number(f.own),share=Number(f.share);
  const measured=Number.isFinite(calls)&&calls>0&&Number.isFinite(own)&&own>0;
  const wait=measured&&f.hasCpu===true&&Number.isFinite(f.wait)&&f.wait>own*.4;
  const out=[];
  function add(ids,reason){
    for(const i of ids)if(!out.some(q=>q.title===playbook[i].title))out.push({...playbook[i],reason});
  }
  if(measured&&f.section!=='supervisor'){
    if(wait)add([18,17],"A wall versus thread CPU gap merits tracing waits first. Confirm real reads or writes.");
    if(/model|mip|highs|lp\.|restricted/i.test(fn))add([11,12,13],"Model-related name. Split assembly, native search and decode before choosing a change.");
    if(/search|partition|routes|pricing|\.visit|branch|\.cover|\.solve/i.test(fn))add([0,2,3],"Search-related name. Measure expanded states, cutoff frequency and incumbent quality.");
    if(/validate|verify|inspect|decode/i.test(fn))add([19,1],"Check actual repeat work and snapshot identity. Preserve validation semantics.");
    if(/worker\.main|import|init/i.test(fn))add([14,5],"Separate cold startup from work repeated inside this process.");
    if(/queue|dispatch|window|schedul|timetable/i.test(fn))add([8,9],"Look for repeated range or suffix work before allocating an index.");
    if(calls>=1000)add([4,5,7],"High call count. Measure key reuse and allocations before introducing storage.");
    if(!out.length&&share>=1)add([9,6],"Material own time. Verify that data traversal or copying is responsible.");
  }
  const shortlist=out.slice(0,3);
  const base=measured?calls+" calls, "+own.toFixed(4)+" ms self, "+(Number.isFinite(share)?share.toFixed(2)+"% of section":"unknown share"):"No usable timing. Establish coverage and reproduce the input first.";
  const reason=f.section==='supervisor'?"Supervisor time may be waiting on a worker. Follow the child and check cleanup first.":!measured?"Trace eligibility, call sites, deadlines and fallback paths.":!shortlist.length?"No clear fit. Consider leaving this code unchanged.":"These are hypotheses from names and counters. Inspect source and confirm the mechanism.";
  const brief=["Review "+fn+" in "+(f.file||"the selected workload")+" at line "+(f.line??"unknown")+".",base,reason,
    "Which change, if any, deserves one controlled experiment? Consider leaving it alone. Explain which ideas you reject and why.",
    ...shortlist.map(p=>"- "+p.title+". "+p.reason+" "+p.when+" Risk — "+p.risk+" Test — "+p.test),
    "Check related code and prior regressions. Propose one alternative outside the list if the evidence supports it.",
    "Separate elapsed time, memory, solution quality and validity. State missing measurements, likely costs, a break-even calculation and rollback conditions.",
    "Use matched inputs and both execution orders. Hold back new inputs. Count work and exceptions separately from unprofiled times. Never remove a correctness check on speed alone.",
    "Review only. Do not apply changes, run tests or upload anything from this prompt."].join("\n\n");
  return {shortlist,reason,brief};
}
