# Review a project with Myco

[Project support](README.md) · [Hub](../myco-hub/README.md) · [Review API](../myco-review/README.md) · [Engineering records](../myco-hub/ENGINEERING.md)

## Resume a project

Run from the selected project root. These PowerShell commands read existing records. If a project has no Hub setup, use its own evidence or initialise it separately when appropriate.

~~~powershell
$project = (Get-Location).Path
$myco = Join-Path $HOME 'Documents\GitHub\subprojects\myco'
$hub = Join-Path $myco 'myco-hub\cli.mjs'
node $hub inspect $project
node $hub audit $project
~~~

**Inspect** recalculates module states. **Audit** checks review history, source ambiguity and optional comparisons in `.myco-records/checks.json`. A successful command can still report pending decisions, missed cases or inconclusive results. Read the individual states. A record error warrants investigation before relying on that result.

For the viewer, run `node $hub serve $project` and open the printed local address. Expand **Evidence and engineering review** and select **Run local checks**. Confirm the project before interpreting a receipt. Restart the viewer after a code update.

### Refresh only what changed

Before recommending a new tool or engine, complete the [capability and maths readiness check](MATHS-AND-TOOL-READINESS.md). Review current source, optional dependencies and the project's actual entry point. A direct arithmetic pass, a smaller report or an imported trace establishes only its own scope. Keep domain constraint checks and independent worked examples in project-owned adapters.

| Change | Action | Check afterward |
|---|---|---|
| Source text or file names | `node "$myco\dist\cli.js" index $project` | `node "$myco\dist\cli.js" status $project` |
| Dependencies, branches or worktrees | `node "$myco\mycomap\bin\mycomap.mjs" index $project --branches --worktrees` | `node "$myco\mycomap\bin\mycomap.mjs" status $project` |
| Hub inputs or configuration | `node $hub refresh $project` | Inspect changed pins and rerun the audit. |
| Historical measurement missing | Locate the original Diagnostics receipt or mark it unavailable. | A fresh measurement needs its own identity. |

Index commands write project caches. Check permissions and exclusions first. Myco's `--max-size` uses MiB. Myco can list binary names while MycoMap skips binary content. Compare skipped, unreadable and omitted paths before interpreting different totals.

## Review a claim

1. Locate the primary source and identify the exact passage. Use `unique: true` on an Evidence record when a single literal match is required. Repeated anchors need more context. Group identical files before counting independent sources.
2. Check the claim against the passage and its surrounding argument. A located passage can support, contradict or leave the claim open. For mathematical exposition, check the convention, derivation and a plausible counterexample separately.
3. Use the [review decision procedure](../myco-review/README.md#evidence-and-decisions) to record the reviewer, reason, current identity and previous seal. A conflicting writer needs a fresh read. Preserve prior decisions.
4. On a changed pin, compare definition, logic, runtime, inputs, dependencies and output. Legacy pins compare output only. Reproduce the relevant control before accepting a new baseline. Preserve both aliases and explain any unresolved change.

A review journal records judgements. Memory and Research watch configured record states. Read both because a recorded reviewer decision does not automatically change a calculation or authorise release.

## Check a comparison

If prior runs recorded the inputs to the changed step, first [check whether a replay is valid](SAVED-TRACE-REVIEW.md#decide-what-can-be-reused). Keep the discovery and separate check results side by side. Use the [worked comparison](SAVED-TRACE-REVIEW.md#worked-example) to check the sign and baseline of a reported improvement.

Use the [case plan](../myco-lab/CASE-PLAN.md) before collecting observations. The [Diagnostics workflow](../myco-diagnostics/docs/experiments.md) covers measurement. The [Review adapter](../myco-review/README.md#project-adapters) checks the resulting evidence.

| Deliberate test | Expected outcome |
|---|---|
| Drop a planned case in both orders or substitute another at the same count | Withhold the aggregate. Identify the missing or unexpected case. |
| Make both methods agree within each order but change the result after reversing order | Reject the comparison. Keep the case as a regression test. |
| Attach a completed receipt for another artifact, substitute a reused receipt or force a worker failure | Investigate the mismatch or exit. Withhold the timing claim. |
| Improve one workload family while another regresses | Show both families and the worst case. Hold broad performance claims. |
| Change only the denominator or compare identical code at different addresses | [Rebuild the ranking](BENCHMARK-TRANSFER.md#worked-example) from raw measurements and each baseline. Withhold a claim about hardware until a matched test supports it. |
| Beat the original control but lose to the current incumbent | Show both changes. Keep the incumbent when the trial misses the agreed threshold. |
| Replace the signal used to discover a rule with the one actually available at runtime | Recompute group membership and eligibility. Test the frozen rule on separate cases before attributing a benefit. |
| Omit a dynamic dependency from the static map | Include the independently observed test and flag the gap. Retain existing required tests. |

For a receipt comparison, use millisecond pairs, explicit cross-order output checks and distinct run receipts for each side in each order. Verify actual timing order and correctness independently. An attached watch alone cannot establish the worker exit. For conditional features, complete the [path check](PATH-COVERAGE-CHECK.md) before attributing an improvement.

For calculations and pinned tables, use the [maths and comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md). Check an independent reference and keep component failures visible even when totals match.

## Prepare a handoff

When the handoff includes files, [check storage and Git exclusions](MYCO-SPACE-REVIEW.md). Compare the intended file list with the staged paths or archive manifest. Keep the inventory private and record unresolved exclusions in the project receipt.

Use `node $hub summary $project CONTEXT_ID` with the project's actual Context ID. Review the tool names, states and counts before sharing. The full audit can include private reviewer notes, file paths and case IDs. Keep it local. A limited summary omits the reasoning behind the decision, so keep a separate project receipt with original sources, tests, gaps and the next experiment.

When handing off numerical results, [measure the candidate formats](MATH-AND-COMPARISON-WORKFLOW.md#measure-the-handoff-before-choosing-its-format). A short source table can take fewer tokens than the summary. Carry the decision, scope and source reference in the chosen view.

The optional [MCP bridge](../myco-review/README.md#optional-read-only-mcp-bridge) exposes one operator-selected briefing. A trusted [mutation trial](../myco-review/README.md#explicit-local-mutation-trial) is a separate CLI operation. Never execute a workload supplied in research records.

## Try a disposable example

For a reproducible defect, use the [failure reduction and experiment workflow](../myco-hub/docs/engineering-workflow.md). Supply an independent validity check and a stable failure identity, reduce a trusted synthetic input, check the repair and keep the reduced case as a regression fixture. Generate boundary cases from an independently specified rule. Capture selected runtime dependencies and validate graph predictions against observed tests. Use combined decision axes to keep missing validity, completion, quality, timing, memory and environment evidence visible. A matching receipt or ready-for-judgement state does not approve a release.

Run from the combined Myco checkout. This creates a fresh synthetic project in the system temporary folder. The sample does not write to any existing project.

~~~powershell
$demo = Join-Path ([IO.Path]::GetTempPath()) ('myco-check-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $demo | Out-Null
$hub = Join-Path (Get-Location) 'myco-hub\cli.mjs'
node $hub example $demo | Out-Null
node $hub audit $demo
node $hub summary $demo brief
~~~

Expect one Evidence and one Memory record awaiting review. The limited summary lists four record states. The sample deliberately contains a differing draft. No human decision is prefilled.
