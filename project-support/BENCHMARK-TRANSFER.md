# When a local winner loses on another machine

[Project support](README.md) · [Release and scoring](RELEASE-AND-SCORING.md#when-the-ranking-reverses) · [Review a comparison](MYCO-REVIEW-WORKFLOW.md#check-a-comparison)

**Hold rank predictions and entries based on the disputed comparison.** Keep the working version. Start with the smallest case that changed sign. Add a second case with a different working set. Keep any new tuning in a separate project experiment. A new public entry spends an attempt and may disclose source.

## Rebuild the comparison

1. Match the workload, rule revision, metric, time window, exact candidate and exact reference. Pin the exported source, build configuration and available object digests. An integrated build and a standalone entry get separate rows. Record which identities remain unknown.
2. Save each raw observation and its own baseline. Reproduce the ranking formula and aggregation order. Record displayed precision. If only rounded values are available, check whether rounding could change the conclusion.
3. Recheck output independently, including slow paths. Time the same scope in both directions. Keep invalid, missing and bypassed results visible. Unmatched results describe different experiments.

### Worked example

For **equal work**, let `R` be reference time and `C` candidate time. Define throughput advantage as `100 × (R/C − 1)` and time saved as `100 × (1 − C/R)`. Positive favours the candidate in both columns. Use the actual scoring formula when it differs.

| Synthetic run | R | C | Throughput advantage | Time saved |
|---|---:|---:|---:|---:|
| Local | 100 ms | 80 ms | +25% | +20% |
| Target | 100 ms | 125 ms | −20% | −25% |

The change in throughput advantage is `−20 − 25 = −45` **percentage points**. Independently count tasks per second. The reference does 10, the candidate does 12.5 locally and 8 on the target. Swapping the two time labels and also inverting the formula can preserve the final number. Check the individual rates, test a known tie and deliberately swap just one input pair.

If the score divides throughput by a common positive baseline, that baseline cancels in a head-to-head ratio. With separate baselines, check `(candidate rate / candidate baseline) / (reference rate / reference baseline)`. For example, 12.5/12.5 scores 1.0 while 10/8 scores 1.25. Preserve both rates and both denominators. Recheck weights and aggregation across workloads independently.

## Isolate the cause

Use the current published specification first. Date any historical implementation notes. Treat competitor comments and compiler targets as clues. Preserve an unknown processor model, compiler version or library build as unknown.

| Question | Controlled test | What would change the decision? |
|---|---|---|
| Did the execution environment change? | Record CPU family, enabled instructions, runtime dispatch, process affinity, sibling activity, power policy, operating system and virtualisation where known. Pin one worker when the rules require it. | A repeatable reversal for the same compatible binary on a second host supports a host effect. |
| Did the compiler change the work? | First change only tuning while holding the instruction set fixed. Separately build for the target. Inspect the generated hot loops for instruction order, register spills and hand-written sections. | If a loop is identical, inspect surrounding work and placement. Use a scheduling model only to propose tests. |
| Did placement favour one build? | Relink an unchanged copy, reverse link order and record addresses. Cross these layouts with identical aligned and shifted data. Keep address controls in the driver. | A candidate win that disappears under relinking needs more placements. Report the copy variation. |
| Is the workload comparable? | Match clock, dimensions, strides, seeds, initialization, repetitions, warmup and timed scope. Then compare reused buffers with rotating buffers and startup separately. | A gain limited to one reuse pattern applies only to that workload. |
| Did the normalization change? | Record the baseline library, version, selected implementation, thread count and raw rates on each host. Recompute both absolute and normalized results. | If only normalized ordering reverses, inspect denominators before rewriting the algorithm. |
| Does the result transfer? | Repeat the paired plan on independent target hardware, first with a common supported build and then rebuilt per host. Match output checks and toolchain. | Record which ordering changed. If hardware is unavailable, mark target speed unmeasured. |

Alternate method order within each input. Report distinct inputs, layouts, repetitions and clocks separately. Establish the noise threshold using unchanged copies before selecting a winner. Reserve fresh cases for confirmation. If several factors changed at once, label the cause unresolved and name the next separating test.

## Check whether builds can exchange results

For a reader and writer, keep one verified fixture from an earlier version. Run A → A, B → B, A → B and B → A. Compare with the original expected output. For a deterministic format, check the intermediate bytes and the earliest differing decision as well. Equal lengths and successful exits can hide broken interchange. When several encodings are valid, use the actual compatibility contract.

Challenge the verifier with both a successful exit plus a wrong byte and a failed exit plus correct bytes. Keep unverified output private. If a setting changes the result, restore one component's build settings, try the reciprocal swap and confirm with a clean rebuild. Optimisation across compilation units can cause interactions. Treat a successful swap as a way to isolate the issue until the mechanism is established.

Measure peak temporary disk usage per worker. Reserve space before launching the next worker and remove only that worker's disposable files after it exits, including failed runs. Retain the comparison evidence and test that another run can start safely.

## Decision record

Keep the completed record in the project. Label measured host results, simulated estimates and official observations separately.

~~~text
Case and workload | rule and date | candidate and reference digests | build flags
Host and evidence for target identity | library, dispatch and thread settings
Clock and timed scope | input and executable layout | order and independent seeds
Output check and deliberate failure | raw rates and paired changes | copy variation
Each denominator | official calculation and precision | sign and change in points
Remaining differences | held-out repeat | next test | hold or proceed and scope
~~~

Resume using local results to predict ranking only when the revised comparison explains the discrepancy and holds on independent cases within a declared tolerance. A successful local retest can still justify more private testing. Review the exact outgoing artifact and authority separately.

## Transfer a staged workflow to a different specimen

1. **Bind the identities and the scope.** Record the catalogue ID, dataset alias, release, coordinate frame and eligible deliverable. Use the official rules for eligibility and the original archive for what data is obtainable. A different specimen can supply a control or a training set. Record which role it serves for each run.
2. **Reserve an end-to-end positive control.** Use an input with an independently established result. Hide the reference geometry and answer until the normal pipeline saves its output. Declare the region and cues the pipeline may use. Score each stage independently, including source selection, continuous reconstruction, valid rendering and final reading. Returning the correct answer from a supplied crop verifies only the stages exercised.
3. **Keep alternatives through ambiguous observations.** Retain candidates consistent with the stated bounds, and log why each exclusion is valid. Preserve direction and ordering. Confirm the interior with observations withheld from fitting, and add a measurement with a different failure mode where possible. Looking at the same samples with two filters or tracing them in both directions is useful for sensitivity testing. Both share the same measurement errors. Use [Myco Identifiability](../myco-identifiability/README.md) for a finite pairwise check when the project can justify the ranges.
4. **Plant a plausible wrong path.** Keep endpoints fixed and change only the interior, such as a jump to a neighboring layer. Also exercise a case outside the assumed fault model. A unique output under one fault rule can be wrong when two faults occur together. If bounded subdivision cannot rule out an alternative, preserve the ambiguity. Treat unresolved observations and failed runs separately.
5. **Count independent specimens and tested settings separately.** Register previously inspected material as development. Use a project-local exposure ledger to record the specimen, region, candidate set, selection and previously seen references. A sweep with hundreds of settings on the same acquisition still uses one acquisition. Keep fresh confirmation for the frozen pipeline. For a compact handoff, return the source digest, checked denominator, pass and failure counts, and the remaining ambiguity. Preserve the detailed rows for later replay.

A useful pattern for large multidimensional data is to read only the chunks touched by the planned interpolation stencil. Verify coordinate order, unit conversion and boundary behavior against an independent fixture. Deliberately reorder the query points and remove a required neighbor. Count all planned samples in the denominator and report invalid or missing support separately.
