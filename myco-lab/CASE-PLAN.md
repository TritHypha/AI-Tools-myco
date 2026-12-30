# Comparing every planned case

A missing execution order is visible in a pair. A job that disappears in both orders leaves no row to check. Use `casePlan` when you know the intended population in advance.

## Input

Add this optional field to a Lab record. Declare it before collection, independently of the surviving rows. Keep case identifiers unique across the plan. Each case belongs to exactly one family. Identifiers and family labels are nonblank strings compared exactly, including case and spacing.

```json
{
  "id": "cost",
  "tool": "lab",
  "title": "Processing time",
  "unit": "ms",
  "casePlan": [
    {"case": "one", "family": "small"},
    {"case": "two", "family": "large"}
  ],
  "pairs": [
    {"case":"one","order":"AB","a":10,"b":12,"valid":true,"sameOutput":true},
    {"case":"one","order":"BA","a":10,"b":12,"valid":true,"sameOutput":true},
    {"case":"two","order":"AB","a":100,"b":70,"valid":true,"sameOutput":true},
    {"case":"two","order":"BA","a":100,"b":70,"valid":true,"sameOutput":true}
  ]
}
```

Supply the same units and comparable work in both orders. A is the baseline and B the candidate. The [JS runner](measure.mjs) supplies pairs and cross-order output checks. Attach your independent case plan to its receipt before storing it. Preserve raw replicates and controls in the project. If there are replicates, declare the reduction in advance or give every matched pair of orders its own planned case ID.

## Interpretation

* Without `casePlan` the original evaluator and result shape apply. Prior pins are never rewritten. Pins that track evaluator code can report logic changes when the implementation changes.
* Plans must be nonempty. Duplicate cases or orders and malformed costs are errors. Failed validation or a failed output comparison returns `invalid` with no timing summary. The plan does not independently verify the adapter's output checks.
* `coverage` lists missing cases, missing orders for present cases and unexpected cases. `completeCases` counts only planned cases with both orders. When coverage differs from the plan, including an empty observations array, the result is `inconclusive`, the pooled median and `mixedDirections` are null and `families` is empty.
* With full coverage the pooled median retains one percentage per order. Each family counts each case once. For a case, saving is `100 × (1 − (B_AB + B_BA) / (A_AB + A_BA))`. Positive means less cost. Within a family Lab reports the median across cases, win/loss/tie counts and the smallest saving, breaking worst-case ties by plan order.
* A sign change between orders for any case, including a tie in only one order, remains inconclusive. Positive and negative family medians together set `mixedDirections` and make the comparison inconclusive even when the pooled median looks good. The example above has family savings of −20% and +30%.
* `measured` describes comparable observations. A family may contain losses even with a positive median. Inspect the worst case and the counts. No noise threshold, statistical significance, deployment rule or workload weighting is implied. Keep the original plan and source observations separately for audit. A jointly edited plan and observations can agree even when both are wrong.

See the [Hub CLI](../myco-hub/README.md) for record storage, inspection and replay. Run `node --test myco-lab/plan.test.mjs` from the repository root for focused checks.
