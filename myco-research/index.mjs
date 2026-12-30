import {watch} from '../myco-hub/watch.mjs';
import {list,label,check} from '../myco-hub/core.mjs';
export const title='Research priorities';
export function analyze(r,{byId}={}){
  const ranked=list(r.questions).map(q=>{
    check([q.impact,q.uncertainty,q.cost].every(x=>Number.isInteger(x)&&x>=1&&x<=5),'Use ratings 1 to 5');
    return {question:label(q.question),test:label(q.test),score:q.impact*q.uncertainty/q.cost};
  }).sort((a,b)=>b.score-a.score);
  const review=watch(r,byId);
  return review.length?{state:'review',review,ranked}:{state:'ranked',ranked};
}
