# Reproduction and independent checking in Myco

**Subject tags:** `mathematics`, `research-methods`, `evaluation`

Treat these as two deliverables. A **reproduction** reruns the pinned method on the original inputs and checks the stated result. An **independent checker** tests the result against a reference or invariant that would still catch the candidate’s likely error. A **replication with new observations** asks whether the finding carries over. Record the three outcomes separately. [National Academies on reproducibility and replicability](https://www.nationalacademies.org/read/25303/chapter/6)

## Freeze the result before rerunning it

1. **Write the claim and decision rule.** Name the observable, units, output or event identity, acceptable error and excluded cases. Distinguish byte identity, exact numeric equality, agreement within a tolerance, and a statistical result. Fix the comparison rule before seeing the new output.
2. **Pin the inputs and program.** Preserve actual input bytes, order, checksums, data selection and preprocessing. Record commit or build, entry command, configuration, imported helpers, dependencies, runtime, seed, initial state, and any external datasets. A branch name or a file's timestamp cannot substitute for content identity.
3. **Record conditions that change the outcome.** Include units, sign, coordinate convention, timing window, sampling, precision, rounding, hardware or accelerator, thread settings, warm/cold state and relevant environment settings. Preserve raw numeric and image evidence below the presentation layer when possible. [Equal-footing conditions](EQUAL-FOOTING.md)
4. **Replay the normal entry point.** Verify that the input, path and build that actually ran match the declared ones. Compare keyed rows and relevant intermediate quantities. Repeat from a fresh directory or clean process where state might carry over. An instrumented direct probe answers a different question from normal dispatch. [Path coverage](PATH-COVERAGE-CHECK.md)

## Design an independent checker

Use a reference chosen for the failure you need to find. A closed form, hand-enumerated small case, separate implementation, certified interval, independently calculated conservation law, or calibrated measurement may suit different claims. Record shared inputs, code, model assumptions and calibration explicitly. Two results that share an upstream error can agree. For numerical solvers, compare against a known solution and refine space, time and arithmetic separately where applicable. [Salari and Knupp on manufactured solutions](https://www.osti.gov/biblio/759450)

| Check | Evidence to retain |
| --- | --- |
| Known good case | Input, independently justified expected output, and checked margin. |
| Meaningful wrong case | A sign flip, missing term, wrong unit, stale input, or another planted defect. Verify the checker rejects it for the intended reason. |
| Equal aggregate, wrong result | Swap two labels or alter two values so the total stays fixed. Compare stable identities and exact memberships as well as totals. |
| Boundary and ambiguity | Evaluate just below, exactly at and just above a declared boundary. Keep multiple candidates or an unresolved verdict if the available observations cannot separate them. |
| Completion and contribution | Check termination, output completeness, that the intended path actually ran, and that its result reached the published value. A correct fallback can preserve the final answer. |
| Dependency and uncertainty | Inspect shared code and calibration. For approximate comparisons predeclare absolute or relative scaling, the near-zero rule, rounding stage and uncertainty propagation. Use a joint uncertainty model when measurements are correlated. |

The checker should read the original input and actual saved output. Use independent expected values, and derive the checked value and output signature from what the checker verified. A self-reported pass flag, digest, producer label or work count alone leaves the relevant claim unresolved. A verifier can check output correctness while feature attribution still needs a trustworthy selector and readout trace. [NIST combined standard uncertainty](https://www.nist.gov/pml/nist-technical-note-1297/nist-tn-1297-5-combined-standard-uncertainty)

## Workbench settings

The **Experiments** view reads project-local receipts and exports them. Prepare and run the comparison using the CLI and its pinned `plan.json`. The viewer does not execute the plan. [Myco execution evidence and experiments](../myco-diagnostics/docs/experiments.md)

| Setting | What to enter or verify |
| --- | --- |
| Project root and workload | Select the resolved project directory. Confirm it matches the intended checkout, inputs and cache. A familiar port or folder name alone does not identify a run. |
| `schema`, `label`, `family` | Use the documented schema, currently `1`. Describe the fixed workload and comparison question. |
| `basis` and `direction` | Choose `fixed-work` for the same verified work, value and output signature. Choose `fixed-input` when work and checked output signature agree while the objective may vary. Choose `fixed-budget` to compare verified quality under the same hard per-process timeout. Set `minimise` or `maximise` to match the objective. |
| `timeoutMs` and `repetitions` | Pin both. Timeout includes startup and output writing. A timed-out job is incomplete. Repeated timing on the same cases estimates run variation; unseen cases test generalization. |
| `variants.baseline` and `variants.candidate` | Use trusted command arrays with an absolute executable and project-relative source-file hashes. Include relevant helper and configuration files. The runner executes the plan with the current user’s access. |
| `verifier` | Pin the checker's command and files separately. It receives the actual input path and saved output path. Require zero exit status and `valid: true`, a finite `value`, an output `signature`, and positive integer `work` for fixed-work or fixed-input. Supply `usedFeatures` only where contribution is checked. |
| `cases` | Give each a unique `id`, input and SHA-256. Include an expected pass, a discriminating failure check for the verifier, and boundary cases. Run expected invalid-output mutations as checker controls outside a comparison that requires every job to be valid. |
| `feature.path` and `expect` | For a feature claim, predeclare `skip`, `complete` or `use` per case. Inspect eligibility, completion, contribution and the reason for a skip separately. |
| Environment and view settings | Record runtime versions, machine setup, seed, threads, caches and any instrumentation outside the plan. For display evidence add route, selected case or frame, viewport, device-pixel ratio, zoom and underlying numeric readout. CPU and peak memory require separate measurements. |

Prepare and inspect the schedule before opting into execution:

~~~powershell
node myco-diagnostics/bin/myco-diagnostics.mjs experiment "<PROJECT_ROOT>" "<PROJECT_ROOT>/plan.json"
node myco-diagnostics/bin/myco-diagnostics.mjs experiment "<PROJECT_ROOT>" "<PROJECT_ROOT>/plan.json" --execute
node myco-diagnostics/bin/myco-diagnostics.mjs serve "<PROJECT_ROOT>" --port 4382
~~~

Open `http://127.0.0.1:4382/#experiments` and select the relevant receipt. Retain the plan and its hash, inputs and executable or artifact identities, checker definition, each planned and completed job, observations and missing rows, raw outputs, and the exported receipt. Review checked value, signature, work, timings, timeouts, feature gaps and unchanged-baseline variation. Report an effect smaller than that control variation as unresolved. Treat failed output checks, missing jobs and unmatched identities as reasons to withhold the comparison.

## Replayed example

The included sorting example uses sizes 7, 8 and 9, a feature threshold of 8, `fixed-work`, a 3,000 ms timeout and two repetitions. The plan-only preparation listed **24 jobs**. Execution finished eligible with **six baseline/control comparisons** and no gaps. In this run the timing changes were within control variation. The checker tests order and multiplicity. On input `[3,1,2]`, it accepted `[1,2,3]` and rejected both the same-total sorted output `[1,1,4]` and the wrong order `[1,3,2]`. Its output check is independent of the sorting implementation; its demonstration feature marker still depends on the producer's report. The example shows how to use the workbench and how a checker can catch a plausible false agreement.

[Sorting example and replay steps](../myco-diagnostics/docs/experiments.md#start-with-a-complete-synthetic-example) · [Master test list](MASTER-TEST-LIST.md) · [Universal equation requirements](UNIVERSAL-EQUATION-RD.md)
