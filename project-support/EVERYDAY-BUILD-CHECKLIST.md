# Everyday Build Checklist

**Version 2.11** | [Shared operating guide](AGENTS.md) · [Master Generic Competition Build Roadmap](MASTER-COMPETITION-BUILD-ROADMAP.md) · Use the project's Configurable Project Profile.

For research-only work, start with the [search guide](RD-SEARCH-GUIDE.md). Save sources, counterevidence and the next decision. Apply the implementation checks only if the research leads to a change.

## Start here — every project

- [ ] **Resume safely.** Read local instructions, active holds and the last receipt. Confirm the project and track. Verify existing task records before repeating setup.
- [ ] **Check existing tools before adding one.** Use the [maths and readiness guide](MATHS-AND-TOOL-READINESS.md). Separate implementation, project configuration and tested integration. Check intermediates with independent expectations; keep skipped engines unknown and measure bytes, tokens and elapsed time separately.
- [ ] **Folder:** Keep everything in `D:\challenges\<app>\`: root `README.md`, optional `index.html`, `documentation/<version>/`, `rules/`, `notes/`, `apps/<version>/`, `exports/<version>/`, `sources/`, and `work/` ([master 0.2](MASTER-COMPETITION-BUILD-ROADMAP.md#02-standard-project-folder-layout)). Never index or commit `.mycomap` or `.project-cache`.
- [ ] **First job:** Download and document the task before writing app code or exploring ideas: live rules → `rules/`; pages, attachments, datasets, and videos with full transcripts and timestamped screenshots → `sources/`, with `inventory.md` and verified `SHA256SUMS.txt`; verified `TASK.md` and `Task-and-Inventory.md` → `documentation/<version>/`.
- [ ] **Balance:** Default ~70% building/verification, ~30% R&D. After a bounded KB search and feasibility check, build the first app and independent checker; then alternate time-limited R&D sprints with versioned builds. Keep frozen versions intact for comparison and rollback ([master 0.3](MASTER-COMPETITION-BUILD-ROADMAP.md#03-balance-between-building-the-first-app-and-doing-rd)).

## Core — every experimental build

- [ ] **Compare on equal footing.** [Match the six conditions](EQUAL-FOOTING.md) before scoring. Test a true zero, small opposite signs and a clipped signal. Retain the raw and recorded readings.
- [ ] **Pin:** Baseline, rules revision, verified fallback, relevant prior decisions and disproofs. Use matching `apps/<version>/`, `documentation/<version>/`, and `exports/<version>/`; start a new version instead of editing a frozen one.
- [ ] **Search KB (before changing code):** If enabled, use [master 1B](MASTER-COMPETITION-BUILD-ROADMAP.md#1b-myco-tooling--knowledge-base-search-how-to): `AI_INDEX.md` → `mycomap` → singular-keyword grep → explain zero hits; pick 2–4 [Appendix F](MASTER-COMPETITION-BUILD-ROADMAP.md#appendix-f--basic-engineering--kb-search-checklist) domains: cache, memory, timing, routing, numerics, parallel, I/O, recovery, boundary, testing.
- [ ] **Define:** One hypothesis and one lever per comparison; predeclare controls, threshold, falsifier and budget. A build may contain several isolated comparisons.
- [ ] **Compare:** Identical inputs and full end-to-end budgets; vary input, memory position and binary layout independently for timings.
- [ ] **Verify:** Test the falsifier and relevant regressions; changed critical checks must reject a known-wrong case for the expected reason. Keep the sealed holdout untouched.
- [ ] **Check maths and output size when relevant.** Verify components and expected cases independently. Measure the handoff formats, and check repeated and unique workloads separately before making a caching claim. [Maths and comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md)
- [ ] **Could the workload exercise the change?** Apply the [generic path coverage check](PATH-COVERAGE-CHECK.md) to conditional features. Record the rule, an eligible case, a negative control where applicable, the first missed step and which result survived. Hold claims that rely only on a direct probe or an ineligible workload.
- [ ] **Check the evidence.** Match the workload and digest to the target. Review worker exits, fallback use and missing coverage. Apply the relevant [diagnostic checks](MASTER-COMPETITION-BUILD-ROADMAP.md#diagnostic-checks-before-a-decision).
- [ ] **Record:** Validity, benefit, the three outcomes below, reopen condition and next step.
- [ ] **Completion evidence:** Record worker exit, supervisor exit, output verification and official result separately. A watch timeout or unavailable target leaves its exit unobserved.
- [ ] **Log in `notes/`:** Notes, issues occurred (with resolution/status) and changes made (files, configs, parameters, dependencies); save build records in `notes/runs/<build-id>/`.
- [ ] **Register new R&D:** New finding supporting current R&D: existing RD or new RD; sources, checks, maths; log in configured register/KB.

## When comparing builds or using a workbench

- [ ] Before a costly rerun, check [whether saved observations are reusable](SAVED-TRACE-REVIEW.md). Reproduce each original, match event order and state, and reject a deliberate fault. Label replay and live measurements separately.
- [ ] Compare with the original control and the strongest applicable incumbent. Freeze the rule, inputs available at decision time and acceptance limits before checking separate cases. Report the worst reversal even when the total improves.
- [ ] If the [winner changes on another host](BENCHMARK-TRANSFER.md), pause decisions based on local rank. Recalculate using each raw rate and baseline. Compare the exact exports on independent hardware where available.

- [ ] Use the [project review workflow](MYCO-REVIEW-WORKFLOW.md) where available. Inspect the plan for missing or substituted cases, verify equal output across execution orders and check a distinct receipt for each worker run. Keep unresolved differences visible.
- [ ] Back up `.myco-records/` privately. Exclude it and `.myco-hub/` from indexes and releases. Review the limited summary before sharing.

- [ ] Where useful, use the [execution and experiment workflow](../myco-diagnostics/docs/experiments.md). Preview the pinned plan, verify its scope, run the trusted commands locally and retain the receipt and outputs. Keep explicit feature observations separate from inferred coverage.

- [ ] Match the project, cache, workload and artifact to the intended run. Check which receipt supplied the profile. A green status or matching port is insufficient.
- [ ] Use the project's normal runtime for profiling and confirm it in the receipt. Confirm that the profiled output matches an independently verified result. Measure speed again with instrumentation off.
- [ ] Compare raw case identities and repetitions before grouping. Recompute which cases improved or regressed. Check worker exits and verified outputs separately.
- [ ] [Trace the intended path](MASTER-COMPETITION-BUILD-ROADMAP.md#trace-a-change-from-input-to-saved-output) through to a saved result. Mark direct probes separately. Record the first missing step and how to resolve it. For reused state, interrupt B in A → B → A and compare with a cold rebuild.
- [ ] Compare each affected family to its eligible incumbent. For close timing results use an unchanged copy, reverse order and inspect the worst case. Compare fixed work and fixed budget when the amount of completed work can change.
- [ ] Report the project aggregate and any external threshold separately. Hold changes that depend on a favourable layout or mask another family's regression. Verify the assembled artifact and preserve the counterexample.

See [workbench evidence and family decisions](MASTER-COMPETITION-BUILD-ROADMAP.md#workbench-evidence-and-family-decisions) and [diagnostic examples](AGENTS.md#diagnose-before-deciding). These checks also work from saved receipts without a viewer.

## Conditional — according to change and risk

| Run this check | When |
|---|---|
| [Review storage and Git exclusions](MYCO-SPACE-REVIEW.md). Check recovery, skipped paths, tracked matches and the actual package manifest. | Disk pressure, cleanup, repository setup, ignore changes or release preparation |
| Refresh indexes; review plugins/dependencies | Relevant sources or dependencies changed, or a new capability is needed |
| External independent review | An unresolved question could change the decision |
| Branch/worktree audit; recovery/endurance | Version-control state changed; workload, project profile or risk requires it |
| Full mutation suite and audit | Release candidate or major architectural shift |
| Workbench and recovery review | Long-running work, interrupted observation, or material risk. Check the project, port and an actual capture. Preserve checkpoints, logs and the original deadline before recovery. |

## Before a scored release

- [ ] Check the [last scoring place and remaining time](RELEASE-AND-SCORING.md#work-backwards-from-the-last-scoring-place). Separate points, awards and eligibility. Use the entrant's own baseline for estimates.
- [ ] Measure the final export in the required units, inspect disclosure scope and verify that the isolated package still works. Repeat verification after any size reduction.
- [ ] Match authority to the account, category, file and attempt. [Reconcile ambiguous replies](RELEASE-AND-SCORING.md#reconcile-each-attempt) against account history before considering a retry.
- [ ] Record acceptance, rank, credited points and publication separately. Keep unknown values distinct from confirmed zeroes.

## Record three independent outcomes

| Evidence state | Candidate action | Fixture / test retention |
|---|---|---|
| **verified** · **inconclusive** · **disproven** | **PROMOTE** · **HOLD** · **REVERT** · **SKIP** (documented N/A) | **KEEP TEST** · **NONE** |

A disproven candidate (**disproven** + **REVERT**) can still leave a permanent regression fixture (**KEEP TEST**). K3 (**+1 / 0 / -1**) is optional: only if required or instructed.

## Champion Quarantine

> If a check fails, investigate **both the checker and the current champion**. If either may be invalid:
> **1.** Suspend promotion and submission. → **2.** Identify affected builds through the R&D Dependency Register. → **3.** Revalidate affected results. → **4.** Restore the most recent independently verified valid build, or stop release if none exists. → **5.** Retain the failure as a permanent regression test.

## Short Build Report

```text
Build / experiment ID; baseline & rules; verified fallback:
Hypothesis, isolated change, controls & falsifier:
Project and cache identity / artifact digest / profile receipt:
Family and expected vs actual implementation / exit / verified result:
Distinct inputs / repetitions / paired control / worst regression:
If replayed, trace digest / state assumptions / separate check vs incumbent / live work still required:
If the ranking changed, paired hosts / pinned exports / rates and baselines / independent retest or gap:
Validity; measured benefit; score & label:
Original source and location, independent reproduction, remaining uncertainty:
Measured workload, missing coverage, worker exits and fallbacks:
Tests expected / actual / skipped (reasons):
Evidence state | candidate action | test retention:
Notes; issues occurred (resolution/status); changes made:
New R&D registered (existing/new RD, where logged):
Rollback target; restoration evidence; reopen condition; next experiment:
```

**Scores:** local measured (official formula), local measured, or projected. **Official** means only a score returned by the competition organiser or platform.

```yaml
evidence_state: null          # verified | inconclusive | disproven
k3_mode: "off"                # optional; on only if required or instructed
comparison:              # optional when the experiment compares variants
  family: null
  workload_digest: null
  artifact_digest: null
  receipt_id: null
  distinct_inputs: null
  repetitions: null
  intended_route: null
  observed_route: null
  eligibility_rule: null     # include units, limits and actual input values
  qualifying_case_ids: []
  negative_control_ids: []
  output_provenance: null     # what produced the verified result
  evidence_mode: null         # normal dispatch | direct probe | unknown
  replay:                    # optional review notes, separate from observed dispatch
    trace_digest: null
    state_assumptions: null
    original_reproduced: null
    rejected_fault: null
    rule_version: null
    incumbent: null
    discovery_result: null
    separate_check_result: null
    remaining_live_checks: []
  first_missing_step: null
  distinguishing_check: null
  affected_case_ids: []
  execution_complete: null
  output_verified: null
  comparison_eligible: null
  control_effect: null
  worst_regression: null
notes: []
issues_occurred: []           # issue, resolution, status
changes_made: []              # files, configs, parameters, dependencies
original_sources: []
reproduced_checks: []
coverage_gaps: []
worker_failures_and_fallbacks: []
rd_registrations: []          # finding, existing_rd | new_rd | not_registered, rd_id, logged_in
candidate_action: null        # PROMOTE | HOLD | REVERT | SKIP
test_retention: null          # KEEP TEST | NONE
restored_clean: null
restoration_verified_by: null
restoration_evidence: null
```

Set `restored_clean` to `true` only after verifying restored file hashes and successfully rerunning the clean verification suite.

For numerical traces, use the [pattern checks](NUMERICAL-PATTERNS.md) to test reversals, repeated steps, prime indices, π, normalised rates and chart effects when relevant.
