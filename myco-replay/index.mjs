import {pair} from './pair.mjs';
import {fingerprint} from '../myco-hub/identity.mjs';
import {digest,id,check} from '../myco-hub/core.mjs';
export const title='Receipt replay';
export function analyze(r,ctx){
  if(r.evaluator!==undefined){
    check(r.pin===undefined,'Choose a pair or a pin');
    return pair(r,ctx);
  }
  const {json,byId,identity}=ctx;
  const saved=json('.myco-records/pins/'+id(r.pin)+'.json');
  if(saved.schema===2){
    const {seal,...payload}=saved;
    check(fingerprint(payload)===seal && digest(saved.result)===saved.digest && fingerprint(saved.result)===saved.identity.output,'Damaged identity pin');
    byId(saved.target);
    const current=identity(saved.target);
    const changes=Object.keys(current).filter(k=>current[k]!==saved.identity[k]);
    return {state:changes.length?'changed':'matched',target:saved.target,changes,scope:'computation'};
  }
  check(saved.schema===1 && digest(saved.result)===saved.digest,'Damaged pin');
  const actual=digest(byId(saved.target));
  return {state:actual===saved.digest?'matched':'changed',target:saved.target,expected:saved.digest,actual};
}
