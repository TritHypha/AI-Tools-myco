// Run from any folder with node --test path/to/check-path-coverage.test.mjs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

const cli = fileURLToPath(new URL('./check-path-coverage.mjs', import.meta.url));
const guide = readFileSync(new URL('./PATH-COVERAGE-CHECK.md', import.meta.url), 'utf8');
const example = () => JSON.parse(guide.split('```json')[1].split('```')[0]);

function check(input, exit, verdict) {
  const result = spawnSync(process.execPath, [cli], {
    input: JSON.stringify(input), encoding: 'utf8', timeout: 8000,
  });
  assert.equal(result.status, exit, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.verdict, verdict);
  return report;
}

test('the portable batch example passes', () => check(example(), 0, 'verified'));

test('a cache lookup can complete without contributing a hit', () => {
  const data = example();
  data.path = 'cache';
  for (const row of data.observed) row.path = data.path;
  data.plan[1].expect = 'complete';
  data.observed[1].used = false;
  check(data, 0, 'verified');
  data.plan[1].expect = 'use';
  check(data, 1, 'disproven');
});

for (const [name, change, verdict] of [
  ['probe alone', x => x.observed[1].mode = 'direct', 'inconclusive'],
  ['negative cases only', x => { x.plan.pop(); x.observed.pop(); }, 'inconclusive'],
  ['incomplete observation', x => x.observed[1].traceComplete = false, 'inconclusive'],
  ['missing observation', x => x.observed.pop(), 'inconclusive'],
  ['missing counter', x => delete x.observed[1].entered, 'inconclusive'],
  ['missing receipt', x => x.observed[1].receipt = '', 'inconclusive'],
  ['missing skip reason', x => delete x.observed[0].reason, 'inconclusive'],
  ['old build', x => x.observed[1].artifact = 'other', 'inconclusive'],
  ['wrong input', x => x.observed[1].input = 'other', 'inconclusive'],
  ['wrong path', x => x.observed[1].path = 'other', 'inconclusive'],
  ['early exit with valid checkpoint', x => x.observed[1].clean = false, 'disproven'],
  ['unexpected selection', x => x.observed[0].eligible = true, 'disproven'],
  ['invalid output', x => x.observed[1].valid = false, 'disproven'],
  ['fallback preserves result', x => Object.assign(x.observed[1],
    { entered: false, completed: false, used: false }), 'disproven'],
  ['missing and invalid evidence', x => { x.observed[1].completed = null; x.observed[1].valid = false; }, 'disproven'],
]) {
  test(name, () => {
    const input = example();
    change(input);
    check(input, 1, verdict);
  });
}

for (const [name, change] of [
  ['duplicate replaces missing', x => x.observed[1] = x.observed[0]],
  ['duplicate planned ID', x => x.plan.push(x.plan[1])],
  ['unplanned observation', x => x.observed[1].id = 'extra'],
  ['string boolean', x => x.observed[1].clean = 'true'],
  ['invalid expectation', x => x.plan[1].expect = 'maybe'],
  ['unsupported schema', x => x.schema = 20],
  ['impossible phase order', x => x.observed[1].completed = false],
  ['empty plan', x => x.plan = []],
]) {
  test(name, () => {
    const input = example();
    change(input);
    check(input, 2, 'invalid');
  });
}
