import {check} from '../myco-hub/core.mjs';
import {plan} from './index.mjs';

export function explore(record,{variable,values}){
  check(Object.hasOwn(record.variables??{},variable)&&Array.isArray(values)&&values.length>0&&values.length<=64,'Choose a variable and 1–64 samples');
  const p=plan(record);
  const samples=[{value:record.variables[variable],result:p.initial,recomputed:[]}];
  for(const value of values){
    try{samples.push({value,...p.revise({[variable]:value})});}
    catch(e){samples.push({value:String(value),error:e.message});}
  }
  const data=JSON.stringify({title:record.title,variable,samples}).replaceAll('<','\\u003c');
  check(data.length<4000000,'Reduce the number of samples');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Myco Math | Input explorer</title>
<style>
body{margin:5vw auto;padding:0 5vw;max-width:880px;background:#f5f5ee;color:#183539;font:16px/1.5 system-ui;overflow-wrap:anywhere}
small{letter-spacing:.14em;color:#396861}h1{line-height:1.12;font-size:clamp(26px,5vw,46px)}
input{width:100%;margin:18px 0;accent-color:#087368}section{padding:18px;margin:10px 0;border-radius:10px;background:white;border-left:5px solid #afc5bd}
.changed{border-color:#087368}strong{font-size:20px}code{display:block;font-size:16px;color:#086254}.bad{color:#ab3916}
</style><small>MYCO MATH / INPUT EXPLORER</small><h1></h1>
<p>Move through hypothetical inputs. Each step keeps its original target. Recalculation counts follow sample order.</p>
<label for="sample"></label><input type="range" min="0" value="0" id="sample">
<main aria-live="polite"></main>
<script>
const {title,variable,samples}=${data};
const slider=document.querySelector('input'), main=document.querySelector('main');
document.querySelector('h1').textContent=title;
slider.max=samples.length-1;
function add(parent,tag,text,cls=''){
 const node=document.createElement(tag);node.className=cls;node.textContent=text;parent.append(node);return node;
}
function render(){
 const {value,result,recomputed,error}=samples[slider.value];
 document.querySelector('label').textContent=variable+' = '+value+(slider.value==='0'?' · original':' · sample '+slider.value);
 main.replaceChildren();
 if(error)return add(main,'p',error,'bad');
 add(main,'strong',result.state+' · '+recomputed.length+' of '+result.steps.length+' steps recomputed');
 for(const s of result.steps){
  const dirty=recomputed.includes(s.name);
  const card=add(main,'section','',dirty?'changed':'');
  add(card,'div',(s.refs.join(', ')||'constants')+' → '+s.name+' ('+s.op+')'+(dirty?' · recomputed':''));
  add(card,'code',s.actual+(s.matched?' · matches':' ≠ '+s.expected),s.matched?'':'bad');
 }
}
slider.oninput=render;render();
</script></html>`;
}
