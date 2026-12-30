import {hash} from '../myco-hub/core.mjs';
export const title='File comparison';
export function analyze(r,{read}){
  const a=read(r.left),b=read(r.right);
  const lines=b=>new Set(b.toString('utf8').split(/\r?\n/).map(s=>s.trim()).filter(Boolean));
  const left=lines(a),right=lines(b);
  const shared=[...left].filter(l=>right.has(l)).length;
  return {state:a.equals(b)?'identical':'different',left:hash(a),right:hash(b),shared,onlyLeft:left.size-shared,onlyRight:right.size-shared};
}
