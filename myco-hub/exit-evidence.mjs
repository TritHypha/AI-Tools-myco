// Project-neutral interpretation of a Diagnostics receipt, not output validation.
export function exitEvidence(data){
  if(data.mode==='watch'){
    const allowed=['duration_elapsed','target_unavailable','sampler_error','interrupted'];
    const reason=allowed.includes(data.observation?.ended)?data.observation.ended:'unknown';
    return {status:'unobserved',reason};
  }
  // A profile can replace the recorded exit value when its trace is missing.
  // Other modes do not establish a directly spawned worker's exit.
  if(data.mode!=='run')return {status:'unobserved',reason:'not_recorded'};
  if(data.signal!=null){
    return typeof data.signal==='string' && /^SIG[A-Z0-9]{1,20}$/.test(data.signal)
      ? {status:'signaled',signal:data.signal}
      : {status:'unobserved',reason:'invalid_signal'};
  }
  if(Number.isSafeInteger(data.exit) && data.exit>=0 && data.exit<=255)
    return {status:'exited',code:data.exit};
  return {status:'unobserved',reason:'not_recorded'};
}
