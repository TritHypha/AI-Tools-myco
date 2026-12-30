// The local server embeds the same pure cost model as the CLI.
let scenario=null,reviewChoice='',contextRun='',contextFn='',simSeq=0;
const fields=[['baseMs','Baseline · ms'],['calls','Evaluations'],['sharePct','Affected time · %'],['avoidPct','Work removed · %'],['extraNs','Overhead each · ns'],['setupMs','Setup · ms'],['uncertaintyPct','Cost variation · %']];
const defaults=()=>project?.simulationExample||{baseMs:100,calls:1000,sharePct:50,avoidPct:10,extraNs:1000,setupMs:0,uncertaintyPct:50};
function simulation(){
 const example=project?.simulationExample;
 if(!scenario)scenario={...defaults()};
 const profiles=project?.evolutionProfiles||[];
 const options=profiles.length?profiles.map(x=>[x.receipt,x.task]):runs().slice(0,60).map(x=>[x.id,x.label]);
 if(!options.some(([id])=>id===contextRun))contextRun=options[0]?.[0]||'';
 return heading('Engineering review','Use a trace to choose a question. Model one idea before spending time on a build.')+
 panel(title('Which changes deserve a test?','The shortlist uses function names and counters. Confirm the cause in source. No code changes or model requests.')+
 '<div class="labfields reviewfields"><label>Task or run<select id="reviewRun">'+options.map(([id,t])=>opt(id,t,contextRun)).join('')+'</select></label><label>Worker function<select id="reviewFn"></select></label></div><div id="ideas"></div>')+
 panel(title('Engineering checklist','Twenty possibilities to consider. Expand an idea for the risk and a test.', '<input id="ideasQuery" type="search" aria-label="Search ideas" placeholder="Find an idea">')+'<div id="library" class="ideaGrid"></div>')+
 panel(title('Break-even simulator',example?'Start with the measured shuttle example or enter your own assumptions.':'Illustrative numbers. Enter your own assumptions.',btn('Reset example','id="resetSim"','control'))+
 '<p id="simScope" class="line"></p><div class="labfields">'+fields.map(([key,label])=>'<label>'+label+'<input type="number" min="0" step="'+(key==='calls'?'1':'any')+'" id="sim-'+key+'" value="'+esc(scenario[key])+'"></label>').join('')+'</div><div id="resultSim" aria-live="polite"></div>'+
 '<p class="line">Estimated time = baseline − affected time × work removed + setup + evaluations × overhead. Variation changes savings and cost in opposite directions. The range is a sensitivity check. It does not predict solution quality or establish statistical confidence.</p>')+
 (example?panel(title('Shuttle example · three held-back workloads','Fit on five workload runs. Predictions use original timings and state counts only. All four variants returned identical plans within each case.')+table(['Case','Baseline ms','Predicted ms','Observed ms','Error'],example.checks.map(x=>[esc(x.case),num(x.baseMs,3),num(x.estimateMs,3),num(x.actualMs,3),num(x.errorPct,2)+'%']))):'')
}
function paintEstimate(){
 try{
   const values=Object.fromEntries(fields.map(([k])=>[k,$('sim-'+k).valueAsNumber]));
   const p=simulate(values);
   scenario={...scenario,...values};
   const threshold=p.breakEvenPct;
   const marker=threshold==null?'':('<i style="left:'+Math.min(100,threshold)+'%"></i>');
   $('resultSim').innerHTML='<div class="stats">'+stat('Estimated time',num(p.estimateMs,3)+' ms',p.verdict)+stat('Net saving',num(p.savedPct,2)+'%',num(p.netMs,3)+' ms per workload')+stat('Break-even',threshold===null?'Unavailable':threshold>100?'Over 100%':num(threshold,2)+'%','Of affected work')+stat('Sensitivity · ms',num(p.lowMs,2)+' – '+num(p.highMs,2),'Under the selected variation')+'</div>'+
    '<div class="line"><b>Work removed</b> &nbsp; '+num(values.avoidPct,1)+'% · '+(threshold==null?'No affected work':threshold>100?'Break-even is out of reach':'Marker shows break-even')+'<div class="threshold"><span style="width:'+values.avoidPct+'%"></span>'+marker+'</div>Gross saving '+num(p.recovered,3)+' ms · extra cost '+num(p.overhead,3)+' ms · '+(p.maxExtraNs<0?'Setup alone exceeds savings':'Maximum overhead '+num(p.maxExtraNs,1)+' ns per evaluation')+'</div>';
 }catch(e){$('resultSim').textContent=e.message}
}
function library(){
 const term=$('ideasQuery').value.toLowerCase();
 $('library').innerHTML=playbook.filter(p=>[p.category,p.title,p.when,p.test,p.risk].join(' ').toLowerCase().includes(term)).map(p=>
 '<details><summary>'+esc(p.title)+' <small>· '+esc(p.category)+'</small></summary><p>'+esc(p.when)+'</p><p><b>Risk</b> &nbsp; '+esc(p.risk)+'</p><p><b>Check</b> &nbsp; '+esc(p.test)+'</p></details>').join('')||'<p>No matching ideas.</p>';
}
async function reviewRun(){
 const seq=++simSeq;
 const id=$('reviewRun').value;
 contextRun=id;
 const run=id?(await read('/data/'+encodeURIComponent(id))).run:null;
 if(seq!==simSeq||tab!==7)return;
 const fns=(run?.functions||[]).filter(f=>f.section==='worker').sort((a,b)=>b.own-a.own);
 $('reviewFn').innerHTML=fns.map(f=>opt(f.fn,f.fn+' · '+(f.calls?num(f.own,2)+' ms':'unmeasured'),contextFn)).join('');
 function preview(){
    contextFn=$('reviewFn').value;
    const f=fns.find(x=>x.fn===contextFn)||{};
    const q=consider(f);
    $('ideas').innerHTML='<p class="line">'+esc(q.reason)+'</p>'+
    q.shortlist.map(p=>'<details class="line" open><summary>'+esc(p.title)+'</summary><p>'+esc(p.reason)+' '+esc(p.when)+'</p><p><b>Risk</b> &nbsp; '+esc(p.risk)+' &nbsp; <b>Check</b> &nbsp; '+esc(p.test)+'</p></details>').join('')+
    '<details class="line"><summary>AI review prompt</summary><textarea id="aiBrief" readonly aria-label="AI review prompt"></textarea>'+btn('Copy review prompt','id="copyBrief"','control')+'</details>'+
    (f.calls&&f.own>0?'<div class="line">'+btn('Use this function as baseline','id="useBaseline"','control')+' &nbsp; <small>Only own time and call count are transferred. Enter the proposed change yourself.</small></div>':'');
    $('aiBrief').value=(run?run.label+' · '+run.archive+'\n\n':'')+q.brief;
    $('copyBrief').onclick=async()=>{const t=$('aiBrief');t.focus();t.select();try{await navigator.clipboard.writeText(t.value);$('copyBrief').textContent='Copied'}catch{$('copyBrief').textContent='Selected · press Ctrl+C'}};
    if($('useBaseline'))$('useBaseline').onclick=()=>{
       reviewChoice=f.fn+' · profiled own time. Enter savings and costs for one hypothesis. No speedup assumed.';
       scenario={baseMs:f.own,calls:f.calls,sharePct:100,avoidPct:0,extraNs:0,setupMs:0,uncertaintyPct:50};
       setValues();$('simScope').scrollIntoView({block:'center'});
    }
 }
 $('reviewFn').onchange=preview;preview()
}
function setValues(){
 $('simScope').textContent=reviewChoice||(project?.simulationExample?'Shuttle example · adding a route bound. Evaluations count baseline search states. Overhead is fitted from measured differences.':'Manual illustration · replace values before use.');
 for(const [key]of fields)$('sim-'+key).value=scenario[key];
 paintEstimate()
}
function initSimulator(){
 $('reviewRun').onchange=()=>{contextFn='';reviewRun().catch(err)};
 $('ideasQuery').oninput=library;
 for(const [k] of fields)$('sim-'+k).oninput=paintEstimate;
 $('resetSim').onclick=()=>{reviewChoice='';scenario={...defaults()};setValues()};
 setValues();library();reviewRun().catch(err)
}
