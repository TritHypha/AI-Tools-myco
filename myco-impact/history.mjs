import {check,label,list} from '../myco-hub/core.mjs';
export function prioritize(history,known){
  const {asOf,halfLifeDays,changes}=history;
  check(Number.isSafeInteger(asOf)&&asOf>=0&&Number.isFinite(halfLifeDays)&&halfLifeDays>=1,'Expected cutoff seconds and positive half life');
  const rows=new Map(),seen=new Set();
  for(const c of list(changes)){
    const commit=label(c.commit);
    check(!seen.has(commit),'Duplicate change');
    seen.add(commit);
    check(Number.isSafeInteger(c.time)&&c.time>=0&&c.time<=asOf,'Invalid or future change');
    for(const path of new Set(list(c.files).map(label))){
      if(!known.has(path))continue;
      const item=rows.get(path)??{path,count:0,score:0};
      item.count++;
      item.score+=2**(-(asOf-c.time)/(86400*halfLifeDays));
      rows.set(path,item);
    }
  }
  return [...rows.values()].sort((a,b)=>b.score-a.score||b.count-a.count||(a.path<b.path?-1:a.path>b.path?1:0));
}
