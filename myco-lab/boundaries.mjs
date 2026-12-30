import {check,label} from '../myco-hub/core.mjs';

export function boundaryCases(rule){
 label(rule.id);check(Array.isArray(rule.field)&&rule.field.length&&rule.field.every(k=>typeof k==='string'&&k.length&&!['__proto__','prototype','constructor'].includes(k)),'Expected a field path');
 const {value,step}=rule;
 check(Number.isFinite(value)&&Number.isFinite(step)&&step>0,'Expected finite threshold and positive step');
 check(['<','<=','>','>=','=='].includes(rule.operator),'Unknown boundary operator');
 const values=[value-step,value,value+step];
 check(values.every(Number.isFinite)&&new Set(values).size===3,'Expected three finite distinct boundary values');
 const compare=n=>({'<':n<value,'<=':n<=value,'>':n>value,'>=':n>=value,'==':n===value})[rule.operator];
 return values.map((n,i)=>{
  const input=structuredClone(rule.template);let p=input;
  for(const key of rule.field.slice(0,-1)){check(p&&Object.hasOwn(p,key),'Field path missing from template');p=p[key];}
  check(p&&Object.hasOwn(p,rule.field.at(-1)),'Field missing from template');
  p[rule.field.at(-1)]=n;
  return {id:rule.id+'-'+['below','at','above'][i],input,expected:compare(n),
   expectationScope:'Declared rule only. Validate project constraints before execution.'};
 });
}
