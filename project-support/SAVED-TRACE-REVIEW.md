# Test a change using saved observations

[Project support](README.md) · [Everyday checklist](EVERYDAY-BUILD-CHECKLIST.md) · [Review workflow](MYCO-REVIEW-WORKFLOW.md#check-a-comparison)

Before repeating an expensive run, ask **which inputs to the proposed change would have been identical if the change had been live?** A saved trace is an ordered record of intermediate inputs, decisions and outcomes. When the required inputs are available, a small project adapter can replay the affected calculation, reject weak ideas and show which cases deserve a live test.

## Decide what can be reused

| Proposed change | What the saved evidence can answer | What still needs a new run |
|---|---|---|
| Change a formula or score | Recalculate from original inputs with verified units, precision and rounding. | Any claim that the new score changes future behaviour. |
| Route independent requests between two methods | Select between verified results for the same requests, using information available at decision time. | Routing overhead, shared resources, startup and live output checks. |
| Change a predictor, schedule or feedback loop | Replay from the last unchanged state if all affected state transitions can be recomputed. | Regenerate from the first affected step if later observations depend on earlier choices. |
| Change cache policy | Simulate hits and misses on an unchanged access sequence. | Measure latency, memory, eviction and any change to the access sequence. |

If a log records only the chosen method's result, the alternative outcome is **unknown**. If the two methods normally learn only when selected, replaying two always-updated histories changes the experiment. A direct test of that different policy can still be useful when labelled explicitly.

Hub Replay checks saved computation identities. [Myco Math](../myco-math/README.md) evaluates worksheets and [Compare](../myco-compare/README.md) compares supplied tables. The project supplies the trace reader, state model and independent verifier. None of these commands automatically simulates an arbitrary application.

## Run the smallest reliable check

1. **Name the decision.** Select a fixed original control and the strongest applicable verified incumbent before opening the check cases. Record the objective, units, preferred direction, tie policy, worst acceptable regression and total budget. For a hybrid, include each simpler component. If one comparator is unavailable, state which conclusions are blocked.
2. **Match the evidence.** Pin source, implementation, settings, input and trace digests. Verify the case list against the plan before aggregation. Match event identity, order, starting state and observed target where applicable. Treat missing, duplicate, substituted or truncated observations as a gap. Preserve both copies of a changed source until the discrepancy is explained.
3. **Reproduce the originals.** Replay each unchanged method against its retained output. Use exact equality for deterministic data or a tolerance fixed in advance. Test a deliberate fault such as a shifted event, corrupted value or wrong input digest. Confirm the verifier rejects it for the intended reason.
4. **Inspect gains and losses.** Keep paired changes in both directions, ties, worst case and coverage. Group by a common reference or a feature known before the decision. For a lower cost, Compare reports `trial − reference`. Negative is better. If reporting savings, reverse the sign and label the column. Sum only additive, disjoint work. Retain the actual measured objective alongside any analytical estimate.
5. **Freeze the rule and check it elsewhere.** A pattern discovered using one method's confidence may vanish when the live selector uses another method's confidence. Recompute the groups with the deployable signal. Test just below, at and above each threshold. Lock the rule, state updates and decision criteria before checking separate cases. Record previous exposure. Once used to revise a rule, those cases belong to development. Keep sealed evaluation data untouched.
6. **Make a scoped decision.** A failed check can justify **HOLD** and **KEEP TEST**. Missing evidence stays inconclusive. A successful replay can justify a live trial. Measure the assembled implementation with normal dispatch, independent output verification, both execution orders, resource limits and all packaging costs. Record trace collection, replay and end-to-end times separately.

## Worked example

Two planners process independent batches. Both produce valid outputs for the same work. Lower cost is better. Planner A is the original control and B is the incumbent. The proposed router uses A below ten items and B otherwise. Batch size is known before dispatch. The check requires a lower total than both planners with no case more than one unit worse than B. This is a synthetic example.

| Set | Items | A | B | Router | Router − A | Router − B |
|---|---:|---:|---:|---:|---:|---:|
| Discovery | 6 | 6 | 8 | 6 | 0 | −2 |
| Discovery | 14 | 12 | 8 | 8 | −4 | 0 |
| **Discovery total** | | **18** | **16** | **14** | **−4** | **−2** |
| Check | 9 | 8 | 6 | 8 | 0 | +2 |
| Check | 10 | 11 | 8 | 8 | −3 | 0 |
| **Check total** | | **19** | **14** | **16** | **−3** | **+2** |

**Hold the router.** It still beats A by three units, but B costs two units less. The nine-item case also breaks the per-case limit. Retain that case and the ten-item boundary. A change from `< 10` to `≤ 10` must select the wrong planner at ten. An eleven-item case should continue to select B under either rule.

To reproduce the check with Compare, save the following synthetic input as `costs.json` in a disposable project. Use the [table setup](../myco-compare/README.md#compare-a-table) to pin the file. Omit `rows` for this root array. Use `key: "id"`, `value: "routed"`, `direction: "lower"`, `unit: "cost units"`, `expectedIds: ["nine","ten"]`, `require: {"valid":true}` and `additive: true`. Create two records from that same source, one with `baselineColumn: "a"` and one with `baselineColumn: "b"`. Compare checks the supplied columns. Verify the route independently from `items`.

~~~json
[
  {"id":"nine","items":9,"a":8,"b":6,"routed":8,"valid":true},
  {"id":"ten","items":10,"a":11,"b":8,"routed":8,"valid":true}
]
~~~

## Make review cheaper

See the [maths and comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md) for tool commands and [storage review](MYCO-SPACE-REVIEW.md) for local records. Test exclusions on generated directories, including nested and mixed-case paths. A source directory named `myco-space` should remain searchable when the private cache `.myco-space` is excluded.

- **Reuse arithmetic selectively.** Compare cached and uncached results on repeated operands, unique operands and a realistic mix. Alternate order and confirm complete result equality. Include lookup, conversion, memory and invalidation costs. The [Math benchmark](../myco-math/bench.mjs) tests repeated and unique determinants. `--cache` reuses selected operations within one invocation. An incremental worksheet can recompute just the steps affected by a variable change.
- **Ask for the smallest useful answer.** Start with the summary. Inspect the worst row or a failed step, then open the full report when the decision needs it. Preserve the detailed evidence, its digest and a project-relative locator. A short result must still reveal the comparator, scope, failures and unknowns.
- **Measure the right quantity.** Compare the same question with the same tokenizer and serialization. Record full and compact counts, encoding, excluded message overhead and extra retrievals. Report byte counts separately when the tokenizer is unavailable. Fewer tokens alone do not establish a faster application.

## Receipt for the project

Keep original records and the completed receipt in the active project. Use a separate line for each set of cases and comparator.

~~~text
Decision, rule version and information available at selection time
Evidence mode, trace source and digest, first recomputed step, state assumptions
Case set, prior exposure, planned and matched counts, missing or rejected cases
Comparator, objective, units, direction, signed change, worst case and limit
Unchanged replay result, independent check, rejected fault and boundary cases
Capture cost, replay cost, measured live cost or unknown
Decision, retained counterexample, unresolved evidence and next falsifying test
Detailed record path and digest, summary cost and measurement method if relevant
~~~
