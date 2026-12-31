import { readFileSync, realpathSync, existsSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { pathToFileURL } from 'node:url';

const fields = ['I','P','D','T','U','E'];
const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
function meaningful(v) {
  if (typeof v === 'string') return Boolean(v.trim());
  if (typeof v === 'boolean') return true;
  if (typeof v === 'number') return Number.isFinite(v) && (!Number.isInteger(v) || Number.isSafeInteger(v));
  return (Array.isArray(v) || object(v)) && Object.keys(v).length > 0 && Object.values(v).every(meaningful);
}
function valid(c) {
  return object(c) && Object.keys(c).length === fields.length &&
    fields.every(k => Object.hasOwn(c,k) && meaningful(c[k]));
}
export function compare(input) {
  if (!object(input) || !valid(input.plan) || !Array.isArray(input.runs) || input.runs.length < 2)
    throw Error('Provide a complete plan and two or more runs.');
  const seen = new Set(), differences = [];
  for (const run of input.runs) {
    const id = typeof run?.method === 'string' ? run.method.trim() : '';
    if (!id || seen.has(id) || !valid(run.conditions))
      throw Error('Each run needs a distinct method and complete I, P, D, T, U, E conditions.');
    seen.add(id);
    const changed = fields.filter(k=>!isDeepStrictEqual(run.conditions[k],input.plan[k]));
    if (changed.length) differences.push({method:id,changed});
  }
  return {verdict:differences.length?'mismatch':'matched',methods:seen.size,differences};
}
if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  try {
    if (process.argv.length>3) throw Error('Use one JSON file or standard input.');
    const result=compare(JSON.parse(readFileSync(process.argv[2]??0,'utf8').replace(/^\uFEFF/,'')));
    console.log(JSON.stringify(result));
    process.exitCode=result.verdict==='matched'?0:1;
  } catch (error) {
    console.log(JSON.stringify({verdict:'invalid',error:error instanceof SyntaxError?'Malformed JSON':error.message}));
    process.exitCode=2;
  }
}
