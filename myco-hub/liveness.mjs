import {check} from './core.mjs';

// Assess supplied snapshots only. Never inspect processes or infer an exit.
export function liveness(input){
  check(input&&typeof input==='object'&&!Array.isArray(input),'Expected liveness evidence');
  const {asOf,staleAfter,checkpoint,expected,observed}=input;
  check(Number.isSafeInteger(asOf)&&asOf>=0&&Number.isSafeInteger(staleAfter)&&staleAfter>0,'Expected nonnegative observation time and positive freshness interval');
  const stamp=n=>Number.isSafeInteger(n)&&n>=0;
  const checkpointState=!stamp(checkpoint)?'unknown':checkpoint>asOf?'future':asOf-checkpoint>staleAfter?'stale':'fresh';
  const checkpointAgeMs=stamp(checkpoint)&&checkpoint<=asOf?asOf-checkpoint:null;
  let process='unknown',observationAgeMs=null;
  if(observed&&typeof observed==='object'&&!Array.isArray(observed)&&stamp(observed.at)){
    if(observed.at>asOf)process='future-observation';
    else{
      observationAgeMs=asOf-observed.at;
      if(observationAgeMs>staleAfter)process='stale-observation';
      else if(observed.state==='missing')process='missing-at-observation';
      else if(observed.state==='present'&&expected&&typeof expected==='object'&&
        Number.isSafeInteger(expected.pid)&&expected.pid>0&&typeof expected.start==='string'&&expected.start.trim().length>0&&
        Number.isSafeInteger(observed.pid)&&observed.pid>0&&typeof observed.start==='string'&&observed.start.trim().length>0)
        process=expected.pid===observed.pid&&expected.start===observed.start?'matched-present-at-observation':'identity-mismatch';
    }
  }
  return {checkpoint:checkpointState,checkpointAgeMs,process,observationAgeMs};
}
