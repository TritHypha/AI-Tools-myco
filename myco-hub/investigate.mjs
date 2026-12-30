import {workspace,check,id,digest} from './core.mjs';
import {review} from '../myco-research/reconcile.mjs';
import {sensitivity,paired} from '../myco-numerics/sensitivity.mjs';
import {series} from '../myco-compare/series.mjs';
import {analyze as mutate} from '../myco-mutation/index.mjs';
import {analyze as numeric} from '../myco-numerics/index.mjs';
import {load} from './hub.mjs';

const reasons={
  definition:'Check record fields and declared inputs.',
  inputs:'Compare the bytes and paths of input files.',
  dependencies:'Inspect referenced records and their own identities.',
  logic:'Compare evaluator and shared Hub source revisions.',
  runtime:'Compare Node version, platform and architecture.',
  output:'Compare computed results before accepting the new output.'
};
export function investigate(root,file){
  const w=workspace(root),q=w.json(file);
  const out={schema:1,requestDigest:digest(q)};
  check(q && typeof q==='object' && Object.keys(q).length>0,'Empty investigation');
  for(const key of Object.keys(q)){
    switch(key){
      case 'research':out.research=review(q.research);break;
      case 'rounding':out.rounding=sensitivity(q.rounding);break;
      case 'versions':out.versions=series(q.versions,w);break;
      case 'product':{
        const {target,trial}=paired(q.product);
        out.product={target,trial,result:mutate({target:'baseline',trials:[trial]},{source:()=>target,run:numeric})};
        break;
      }
      case 'replay':{
        const hub=load(root),key=id(q.replay);
        check(hub.source(key).tool==='replay','Expected replay record');
        const result=hub.byId(key);
        out.replay={state:result.state,changes:(result.changes??[]).map(part=>({part,next:reasons[part]??'Inspect the original record.'}))};
        break;
      }
      default:throw new Error('Unknown investigation field');
    }
  }
  w.save('.myco-hub/investigate','latest.json',out);
  return out;
}
