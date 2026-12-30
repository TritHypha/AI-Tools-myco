// Offline evidence check. Never execute a workload or resolve a receipt supplied inside JSON.
import { readFileSync } from 'node:fs';

import { assess } from '../myco-diagnostics/src/path-coverage.mjs';

try {
  if(process.argv.length > 3) throw Error('supply one JSON file or use standard input');
  const raw = readFileSync(process.argv[2] ?? 0, 'utf8').replace(/^\uFEFF/, '');
  const report = assess(JSON.parse(raw));
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  process.exitCode = report.verdict === 'verified' ? 0 : 1;
} catch (error) {
  const message = error instanceof SyntaxError ? 'malformed JSON' : error.message;
  process.stdout.write(JSON.stringify({ verdict: 'invalid', error: message }) + '\n');
  process.exitCode = 2;
}
