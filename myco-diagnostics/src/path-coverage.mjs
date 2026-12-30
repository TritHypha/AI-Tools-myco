// Evaluate declared feature observations. Workload and receipt authenticity belong to the adapter.
const phases = ['eligible', 'entered', 'completed', 'used'];
const flags = [...phases, 'valid', 'clean', 'traceComplete'];
const label = x => typeof x === 'string' && x.length > 0 && x === x.trim();
function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function index(rows, kind) {
  requireValue(Array.isArray(rows), kind + ' must be an array');
  const byId = new Map();
  for (const row of rows) {
    requireValue(label(row?.id), kind + ' requires a nonempty case ID');
    requireValue(!byId.has(row.id), 'duplicate ' + kind + ' ID: ' + row.id);
    byId.set(row.id, row);
  }
  return byId;
}

function evaluate(config, spec, observation) {
  const { id, expect } = spec;
  const result = (verdict, reasons) => ({ id, expect, verdict, reasons });
  const unknown = reason => result('inconclusive', [reason]);
  if (!observation) return unknown('missing observation');
  const r = observation;
  for (const key of flags) {
    requireValue(r[key] == null || typeof r[key] === 'boolean', id + ': expected boolean or null for ' + key);
  }
  requireValue(r.mode == null || ['normal', 'direct'].includes(r.mode), id + ': invalid mode');
  if (r.artifact !== config.artifact) return unknown('missing or different artifact');
  if (r.path !== config.path) return unknown('missing or different feature');
  if (r.input !== spec.input) return unknown('missing or different input');
  if (r.mode !== 'normal') return unknown(r.mode === 'direct' ? 'direct probe only' : 'unknown mode');
  if (!label(r.receipt)) return unknown('missing evidence reference');

  // Selection contrary to eligibility is a genuine possible defect.
  // Completion without entry or contribution without completion is inconsistent data.
  requireValue(!(r.entered === false && (r.completed || r.used)) &&
               !(r.completed === false && r.used), id + ': inconsistent phase order');
  const required = expect === 'skip' ? [false, false, false, false]
    : expect === 'use' ? [true, true, true, true] : [true, true, true];
  const gaps = [];
  const failures = [];
  for (const [i, wanted] of required.entries()) {
    const key = phases[i];
    if (r[key] == null) gaps.push('unknown ' + key);
    else if (r[key] !== wanted) failures.push(key + ' expected ' + wanted);
  }
  if (expect === 'skip' && !label(r.reason)) gaps.push('missing skip reason');
  if (r.traceComplete !== true) gaps.push('trace completeness unverified');
  for (const key of ['clean', 'valid']) {
    if (r[key] == null) gaps.push('unknown ' + key);
    else if (!r[key]) failures.push(key === 'clean' ? 'job failed' : 'output failed verification');
  }
  return result(failures.length ? 'disproven' : gaps.length ? 'inconclusive' : 'verified',
                [...failures, ...gaps]);
}

export function assess(config) {
  requireValue(config?.schema === 1, 'expected schema 1');
  requireValue(label(config.artifact) && label(config.path), 'expected artifact and path');
  const plan = index(config.plan, 'plan');
  requireValue(plan.size > 0, 'empty plan');
  const observed = index(config.observed, 'observation');
  for (const id of observed.keys()) requireValue(plan.has(id), 'unplanned case: ' + id);
  const cases = [];
  for (const spec of plan.values()) {
    requireValue(label(spec.input) && ['skip', 'complete', 'use'].includes(spec.expect),
                 spec.id + ': invalid input or expectation');
    cases.push(evaluate(config, spec, observed.get(spec.id)));
  }
  const positives = cases.filter(x => x.expect !== 'skip');
  const reasons = positives.length ? [] : ['no positive case planned'];
  const verdict = cases.some(x => x.verdict === 'disproven') ? 'disproven'
    : reasons.length || cases.some(x => x.verdict !== 'verified') ? 'inconclusive' : 'verified';
  return { artifact: config.artifact, path: config.path, verdict, reasons, cases };
}
