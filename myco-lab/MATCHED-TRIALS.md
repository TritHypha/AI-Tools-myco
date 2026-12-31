# Matched trials and evidence scope

Use `summarizeStrata(record)` from [strata.mjs](strata.mjs) for a breakdown by family, clock and executable layout. It preserves the Lab verdict. Each input contributes one mean duration across both orders for each implementation and clock. Compare median paired throughput ratios against both originals, clone drift and nearest-rank p95 durations. A layout counts as a win when both median gains are positive. Never count clocks as extra cases.

Existing two-way experiments still use the original schema. For a controlled comparison set `control` to true, supply a primary `clock` and include the executable layout in each planned case. The project adapter is responsible for verifying that the copy has identical code, was independently placed and ran on the same inputs. Lab checks the supplied observations. It does not infer execution or approve deployments.

```json
{
  "tool": "lab", "id": "drawing", "title": "Render trial", "unit": "ms",
  "control": true, "clock": "wall",
  "casePlan": [{"case": "image-1", "family": "render", "layout": "reverse"}],
  "pairs": [
    {"case":"image-1","order":"AB","valid":true,"sameOutput":true,
     "a":100,"b":80,"copy":101,"copySameOutput":true,
     "extraClocks":[{"clock":"cpu","a":90,"b":72,"copy":91}]},
    {"case":"image-1","order":"BA","valid":true,"sameOutput":true,
     "a":100,"b":80,"copy":101,"copySameOutput":true,"sameOutputAcrossOrders":true,
     "extraClocks":[{"clock":"cpu","a":90,"b":72,"copy":91}]}
  ]
}
```

One case means one sample across both orders and all clocks. Choose distinct case IDs for distinct inputs or layouts. Ratios use the sums over orders separately for each clock. A duration drop from 100 to 80 saves 20% of the time and raises throughput by 25%. The original and its copy each get a comparison. Ties, direction reversals, a missing cross-order check or an effect within the original-to-copy spread force review. A cleanly measured loss is still a measurement. A conservative per-case flag is separate from any project-defined statistical decision across cases.

## Probe budget

To inspect instrumentation use a planned trial with a `profile` such as `{"source":"a","maxDisturbancePercent":2,"stages":["read","draw"],"counters":["loads"]}` and add a `probe` to each pair such as `{"source":"a","total":101,"stages":[{"name":"read","elapsed":20},{"name":"draw","elapsed":79}],"counters":{"loads":0}}`. The adapter must use the primary clock, the same workload and the same boundaries, reporting disjoint elapsed times. Use null for unavailable counters. The unallocated time remains visible. If probe cost reaches the size of the observed difference or exceeds the declared budget, attribution is inconclusive. The raw paired durations are unchanged.

## Evidence and decisions

* Context accepts an optional project-relative `scopeFile` containing `{"schema":1,"required":["drawing"]}`. Keep it independent of `include`. Missing required records or an inconclusive included result trigger review. Pinning tracks the file. A limited summary excludes missing IDs.
* Memory accepts optional `trials` alongside its existing evidence, decision, why, reopen and watch fields. Each trial carries workload, parent, candidate, outcome, gates, failures, reason, retest and evidence IDs. Use accepted with no failures, rejected with failed gate names or inconclusive. A recorded rejection documents history. Add a watch on the associated experiment if the decision should reopen when its status changes.
* For path checks use Diagnostics with a planned workload, verifier and feature observations. Match the normal invocation and its receipt. A direct isolated probe cannot establish end-to-end path coverage. Keep all real evidence in the project.

Run `npm run test:hub` from the repository root.

Before measuring generated variants, [check for duplicate compiled files and unsafe reorderings](PREPARE.md). Keep identical controls in the measurement plan.

When a result changes sign across environments, [measure two factors on matched inputs](FACTORIAL.md) to see which conditions reverse the ranking.
