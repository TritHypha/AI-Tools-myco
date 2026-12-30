// Workload instrumentation. Eligibility and contribution are project decisions.
export function feature(path,eligible,reason='') {
  if(typeof path!=='string'||!path||typeof eligible!=='boolean')throw Error('Expected feature and eligibility');
  const row={path,mode:'normal',eligible,entered:false,completed:false,used:eligible?null:false,
    reason,traceComplete:false};
  return {
    row,
    async run(operation){
      if(!eligible)throw Error('Ineligible feature selected');
      if(row.entered)throw Error('Use one observation per feature attempt');
      row.entered=true;
      const value=await operation();row.completed=true;return value;
    },
    finish(used){
      if(typeof used!=='boolean'||used&&!row.completed)throw Error('Invalid contribution');
      row.used=used;row.traceComplete=true;
      return {...row};
    },
  };
}
