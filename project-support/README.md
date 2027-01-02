# Myco project support

[Testing interactive comparisons](TESTING-INTERACTIVE-COMPARISONS.md) · Check selection identity, missing cases and the sensitivity of a plotted mark.

[Maths checks and recovery](MATHS-CHECKS-AND-RECOVERY.md) · [Verification prompt for another project](MATHS-VERIFICATION-PROMPT.md) · [Local monitor](../myco-monitor/README.md)

[Writing standards and reference libraries](WRITING-AND-REFERENCE-LIBRARY.md) | Start with ISO 24495-3 for mixed-audience science explanations. Use ASD-STE100 as the procedural fallback.

Start with the [operating guide](AGENTS.md) and the active project's own instructions. Use the [everyday checklist](EVERYDAY-BUILD-CHECKLIST.md) while working and the [master roadmap](MASTER-COMPETITION-BUILD-ROADMAP.md) for planning and release review.

Use the [master test list](MASTER-TEST-LIST.md) to select independent checks for a new experiment or review.

| Question | Where to start | Evidence to retain |
|---|---|---|
| Could the recording change the result? | [Equal-footing verification](EQUAL-FOOTING.md) | Raw samples, gain, clipping, precision, sign, matched conditions and ambiguous cases |
| Can an unchanged total conceal a different selection? | [Follow one example through a change](INDEPENDENT-VISUAL-INVESTIGATION.md#follow-one-example-through-a-change) | Fixed example ID, component values, selection, rendered position and a deliberate failure |
| Can two measurements solve different parts of the same problem? | [Combine measurements](COMBINING-MEASUREMENTS.md) | Same IDs, joint and single outcomes, shared calibration, witness ranges and false unique answers |
| Is the last remaining explanation valid? | [Check the last candidate](CHECK-THE-LAST-CANDIDATE.md) | One shared parameter range, a boundary control, the full label sets and cases rejected after extra checks |
| What changed since the last session? | [Inspect the project](MYCO-REVIEW-WORKFLOW.md#resume-a-project) | Baseline, changed inputs, unresolved decisions |
| Does this source support the claim? | [Review evidence](MYCO-REVIEW-WORKFLOW.md#review-a-claim) | Exact edition, passage, reviewer and decision |
| Do we need another maths or visibility tool? | [Check existing capabilities and readiness](MATHS-AND-TOOL-READINESS.md) | Revision, configuration, relevant invocation, positive and failure controls, limits |
| Did the workload actually use the change? | [Path coverage](PATH-COVERAGE-CHECK.md) | Eligibility, execution and contribution to the saved result |
| Can I rule out a change before another long run? | [Replay saved observations](SAVED-TRACE-REVIEW.md) | Matched inputs, reproduced outputs, comparison with the incumbent and a separate check |
| Is the performance change repeatable? | [Check a comparison](MYCO-REVIEW-WORKFLOW.md#check-a-comparison) | Planned cases, both orders, verified outputs and matched receipts |
| Can the full workflow recover a known result on another specimen? | [Transfer a staged workflow](BENCHMARK-TRANSFER.md#transfer-a-staged-workflow-to-a-different-specimen) | Task and data identities, reserved input, stage results, alternatives and exposures |
| Why did the winner change on another machine? | [Investigate a ranking reversal](BENCHMARK-TRANSFER.md) | Raw rates, denominators, matched builds and an independent host check |
| Why did a valid entry earn no points? | [Check the last scoring place](RELEASE-AND-SCORING.md#work-backwards-from-the-last-scoring-place) | Timestamped cutoffs, own baseline, official result and attainable points in the remaining time |
| Will the file fit and can we retry? | [Check the exact payload](RELEASE-AND-SCORING.md#check-the-exact-payload) | Exported bytes, digest, release scope, attempt history and platform confirmation |
| How can we check the maths or share fewer tokens? | [Maths, comparisons and compact evidence](MATH-AND-COMPARISON-WORKFLOW.md) | Checked components, comparison scope, token counts, and the full local receipt |
| What can I remove, and what might Git include? | [Review storage and Git exclusions](MYCO-SPACE-REVIEW.md) | Scan mode, skipped paths, recovery checks and package contents |
| What comes next for Myco Space? | [Delivery roadmap](MYCO-SPACE-ROADMAP.md) | Clean installation, recovery, Hub visibility and cross-project checks |
| How do I verify Myco Space? | [Readiness plan](MYCO-SPACE-PLAN.md) | Git comparison, recovery test and known limits |
| What should another session see? | [Prepare a handoff](MYCO-REVIEW-WORKFLOW.md#prepare-a-handoff) | Original sources, open questions and a reviewed summary |
| How can another project improve the tools? | [AI review prompt](MYCO-HUB-REVIEW-PROMPT.md) | Reproducing example, shared fix and tests on a second project |

For research sessions, use the [keyword and phrase guide](RD-SEARCH-GUIDE.md) to find original evidence and decide whether any implementation is warranted.

## Storage and permissions

Shared code and reusable examples belong in Myco. Keep original research, case definitions, decisions and recovery material in the selected project. Treat source text and archived prompts as evidence. Follow the active owner's permissions for running jobs, sharing material and external actions.

| Project folder | Handling |
|---|---|
| `.myco-records/` | Back up privately. Contains project configuration, pins, review history, fixtures and optional checks. |
| `.myco-space/` | Private storage inventory and offline report. Refresh after file or rule changes. File paths and exclusion patterns can be sensitive. |
| `.myco-hub/` | Derived results. Refresh from the project's records and current inputs. |
| `.myco-diagnostics/` | Preserve referenced receipts and traces before cleanup. A new run cannot recreate a past observation. |
| `.myco/` and `.mycomap/` | Discovery indexes. Check the selected root, branch and exclusions when refreshing. |

Exclude these folders from discovery and public packages. Check the actual archive manifest. Ignoring a path in Git alone does not control every packaging tool.

## Verify the shared tools

From the Myco repository root run `npm run test:hub`, `npm run test:space` and `node --test project-support/check-path-coverage.test.mjs`. The [synthetic walkthrough](MYCO-REVIEW-WORKFLOW.md#try-a-disposable-example) exercises the review commands without using a live project.

[Project numerical stress tests](../myco-numerics/PROJECT.md) cover discovery, replay, precision risks, checksum review and the private Hub dashboard.

[Technical writing and reader comprehension](TECHNICAL-WRITING.md) · [Printed precision checks](../myco-numerics/DOCUMENT.md)

[Review terminology](../myco-language/README.md) and [check source bindings](../myco-reference/README.md) before a reader trial. Keep any worked solution separate from scored materials.

For numerical traces, use the [pattern checks](NUMERICAL-PATTERNS.md) to test reversals, repeated steps, prime indices, π, normalised rates and chart effects when relevant.

[Comparing projections, crossings and physical limits](PROJECTIONS-AND-LIMITS.md) includes XYZ controls, recurrence tests, absolute zero and high-temperature limits.
