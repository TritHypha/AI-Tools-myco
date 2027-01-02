#!/usr/bin/env node
import {equationCLI} from '../myco-hub/equation-cli.mjs';
import {identify} from './index.mjs';
import {compareObservations} from './observations.mjs';

function calculate(record){
  if(record?.mode==='observations')return compareObservations(record);
  if(record && Object.hasOwn(record,'mode'))throw new Error('Unknown identifiability mode');
  return identify(record);
}
function describe(record){
  if(record.mode!=='observations'){
    return record.id+' · Free directions: '+record.free+' · Inferred: '+(record.inferred.join(', ')||'none')+
      ' · Ambiguous: '+(record.ambiguous.join(', ')||'none');
  }
  const brief=record.id+' · Separated pairs: '+record.separated+'/'+record.compared+' · Unresolved: '+record.unresolved+
    ' · Channels for separable pairs: '+record.minimumForSeparable.size;
  if(!record.ordered)return brief;
  const first=record.ordered.find(row=>row.newlySeparated)?.channel??'none';
  const losses=record.ordered.reduce((sum,row)=>sum+row.lostSeparation,0);
  const returns=record.ordered.reduce((sum,row)=>sum+row.gainedSeparation-row.newlySeparated,0);
  return brief+' · First split: '+first+' · Loss events: '+losses+' · Return events: '+returns;
}

equationCLI('identifiability',calculate,describe);
