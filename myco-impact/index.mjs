import {prioritize} from './history.mjs';
import {label,list,check} from '../myco-hub/core.mjs';
export const title='Change impact';
export function analyze(r,{json}={}){
  const users=new Map();
  for(const edge of list(r.edges)){
    check(Array.isArray(edge)&&edge.length===2,'Use [consumer, dependency]');
    const [user,dep]=edge.map(label);
    if(!users.has(dep)) users.set(dep,[]);
    users.get(dep).push(user);
  }
  const known=new Set(list(r.changed).map(label)),queue=[...known],affected=[];
  for(const dep of queue) for(const user of users.get(dep)??[]){
    if(!known.has(user)){known.add(user);queue.push(user);affected.push(user)}
  }
  const history=r.history===undefined?{}:{priorities:prioritize(json(label(r.history)),known)};
  return {state:'mapped',...history,affected,tests:(r.tests??[]).filter(t=>known.has(t))};
}
