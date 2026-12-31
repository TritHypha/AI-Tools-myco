/** Descriptive roll-up for controlled trial records. Never changes the Lab verdict. */
import {analyze} from './index.mjs';
import {check} from '../myco-hub/core.mjs';

function quantile(xs, q) {
  const a = xs.slice().sort((x, y) => x - y);
  if (q === .5) return a[(a.length-1)>>1]/2 + a[a.length>>1]/2;
  return a[Math.ceil(q*a.length)-1];
}
const median = xs => quantile(xs,.5);
function summarize(rows) {
  const time = (r,k) => r.orders[0][k]/2 + r.orders[1][k]/2;
  const column = k => rows.map(r => time(r,k));
  const ratio = (k,l) => median(rows.map(r => 100*(time(r,k)/time(r,l)-1)));
  const p95 = k => quantile(column(k),.95);
  const detail = {
    cases: rows.length,
    reference: median(column('a')), copy: median(column('copy')), candidate: median(column('b')),
    gainPercent: ratio('a','b'), copyGainPercent: ratio('copy','b'),
    savedPercent: -ratio('b','a'), copyDriftPercent: ratio('a','copy'),
    p95ChangePercent: 100*(p95('b')/p95('a')-1),
    copyP95ChangePercent: 100*(p95('b')/p95('copy')-1)
  };
  check(Object.values(detail).every(Number.isFinite),'Nonfinite trial summary');
  return detail;
}
export function summarizeStrata(record) {
  check(record?.control === true, 'Controlled Lab record required');
  const reviewed = analyze(record);
  const result = {state:reviewed.state, cases:0, groups:[], issues:reviewed.controls?.issues.length??0};
  if (reviewed.state === 'invalid' || !reviewed.controls?.cases) {
    return {...result, reason:reviewed.reason??'Incomplete case plan'};
  }
  const byGroup = new Map();
  for (const row of reviewed.controls.results) {
    const key = JSON.stringify([row.family,row.clock]);
    if (!byGroup.has(key)) byGroup.set(key,[]);
    byGroup.get(key).push(row);
  }
  for (const entries of byGroup.values()) {
    const bins = new Map();
    for (const row of entries) {
      if (!bins.has(row.layout)) bins.set(row.layout,[]);
      bins.get(row.layout).push(row);
    }
    const layouts = Array.from(bins, ([layout,rows]) => ({layout,...summarize(rows)}));
    result.groups.push({family:entries[0].family,clock:entries[0].clock,
      ...summarize(entries), layouts,
      winningLayouts:layouts.filter(x => Math.min(x.gainPercent,x.copyGainPercent)>0).length});
  }
  return {...result,cases:reviewed.controls.cases};
}
