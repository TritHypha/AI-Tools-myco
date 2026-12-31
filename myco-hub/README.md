# Myco Hub

[Failure reduction and experiment review](docs/engineering-workflow.md) adds optional CLI reduction, boundary fixtures and selected runtime snapshots, with observed-file drift checks and a combined browser review. Project adapters own the rules and expected outcomes. Trusted child-process reduction requires Node 24 or newer.

One local CLI and read-only browser workbench for independent projects. Requires Node.js 20+ and the sibling module folders. No install or AI account required. Use a trusted local project directory. All commands below run from the combined repository root.

See [engineering records and replay](ENGINEERING.md) for computational identities, stale decisions, paired fixtures, limited context export and Git history ranking.

See [Myco Review](../myco-review/README.md) for the reusable engineering checks, CLI and limited MCP access.

## Start in an empty sandbox

~~~powershell
$demo = Join-Path $env:TEMP ("myco-demo-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $demo
node myco-hub/cli.mjs example $demo
node myco-hub/cli.mjs serve $demo
~~~

Open the printed loopback address. Press Ctrl+C to stop. The example creates eleven synthetic records and requires an empty directory. Edit reference.txt and refresh to see a stale source, a decision requiring review and a changed replay. [Example records](example.mjs) show all fields.

## Use a real project

~~~powershell
$project = (Get-Location).Path
node myco-hub/cli.mjs init $project
# Populate .myco-records/project.json using your own evidence
node myco-hub/cli.mjs inspect $project
node myco-hub/cli.mjs refresh $project
node myco-hub/cli.mjs serve $project 4390
~~~

Replace the project path with the intended directory before initialising. Use one process and a distinct port per project, or omit the port for automatic assignment. Refresh in the browser recalculates results without writing. CLI refresh writes caches. Inspect and show read fresh inputs. Commands return JSON except help and server startup. Inspect and refresh exit 2 for record errors. Check individual states for experimental failures, even with exit 0.

- **Durable** — `.myco-records/project.json` and `.myco-records/pins/<alias>.json`. Keep a private backup. Pins are create-only. Edit records through your editor or a trusted project adapter. Coordinate concurrent edits.
- **Disposable** — `.myco-hub/<tool>/latest.json`. Delete only this cache when the viewer and writers are stopped. Refresh recreates it. Each file is replaced individually. Do not assume a transaction across modules.
- Both folders get a Git ignore file during setup. Exclude them from publishing, training and archives. Do not place secrets or sealed inputs in records. No global project registry. The server exposes selected results to local clients without authentication. Use on a trusted machine only. File reads are limited to 32 MiB per file. No links, absolute paths or parent traversal.
- Shared Myco and MycoMap discovery rules also exclude `.myco-diagnostics` data. Verify exclusions in every other publisher, archive and tool independently.

For a briefing tied to a particular build or workload, use [scoped Diagnostics references](docs/diagnostic-identity.md). Existing string receipt IDs remain supported. Optional expectations compare artifact, workload, mode or exact receipt bytes and flag missing or mismatched evidence for review.

## Record format

~~~json
{"schema":1,"name":"Example","records":[
  {"id":"limit","tool":"numerics","title":"Check boundary","actual":"0.101","expected":"0.1","tolerance":"0.001"}
]}
~~~

Use unique lowercase IDs starting with a letter. Digits, underscores and hyphens are allowed. Keep project-specific fields in your records. No commands or plugin filenames are evaluated from them.

Use [claim coverage](../myco-evidence/README.md) to report support, labels, decisions and conditional accuracy with pinned artifacts. Diagnostics displays it under Experiments. The same guide describes optional public sources in shareable context summaries.

| Module | What the initial implementation does |
|---|---|
| [Evidence](../myco-evidence/index.mjs) | Check a lowercase SHA-256 and first literal anchor line in a UTF-8 file. Set `unique: true` to reject duplicate matches and get a zero-based UTF-8 byte range `[startByte,endByte)` plus a one-based line. A located passage still needs review. |
| [Memory](../myco-memory/index.mjs) | Retain decisions with reasons and reopening conditions. Flag changed linked evidence. |
| [Lab](../myco-lab/index.mjs) | Summarise matched positive costs in both orders. Require explicit validity and output equality within each pair. [Trusted JS runner](../myco-lab/measure.mjs) also compares outputs across orders. Inspect the raw pairs. A median saving is descriptive. Use Diagnostics for external workloads. |
| [Mutation](../myco-mutation/index.mjs) | Replace fields in in-memory copies of evidence, math, numerics or lab inputs. Check the specified rejection reason. Evaluator errors mark the trial as undetected and keep later trials visible. Malformed trial definitions still reject the record. Does not edit source code. |
| [Replay](../myco-replay/index.mjs) | Check current computation fingerprints, output-only legacy pins or a historical failure and repair pair. Use `node myco-hub/cli.mjs pin PROJECT ID ALIAS` before referencing the alias. This detects result changes, without rebuilding an environment. |
| [Impact](../myco-impact/index.mjs) | Compute transitive dependants and affected tests from supplied consumer/dependency pairs. Graph completeness depends on your adapter. |
| [Compare](../myco-compare/README.md) | Compare files or check a table of measurements against one baseline or paired values. Request a summary, one row or an offline HTML report. |
| [Research](../myco-research/index.mjs) | Rank questions by impact times uncertainty divided by cost. All three are subjective integer ratings from 1 to 5. |
| [Math](../myco-math/README.md) | Check exact rational calculations step by step, inspect mismatches and retrieve compact local results. |
| [Numerics](../myco-numerics/index.mjs) | Compare plain decimal strings with exact integer scaling and inclusive absolute tolerance. Difference is differenceUnits times ten to the negative scale. No scientific notation. |
| [Context](../myco-context/index.mjs) | Assemble selected statuses, objective and next check. Optional `runs` contains explicit local Myco Diagnostics receipt IDs. Coverage applies only to those receipts. |

### Lab output consistency

The trusted JS runner checks that both implementations return equivalent values in each pair and that the baseline output is the same in both orders. Together these checks require the same output in all four executions of a case. Results are compared outside the timer. Raw output values stay out of the receipt. The runner adds `sameOutputAcrossOrders` to the BA pair. A false value invalidates the comparison and withholds its timing aggregate. A supplied value must be boolean and belong to the BA pair. External adapters can supply it after comparing saved outputs across both matched orders. `checkedAcrossOrders` counts complete cases with a positive check. Older receipts remain readable and describe equality within each pair.

Diagnostics observations include `exitEvidence` and `issueCount`. A watch records its end reason but cannot establish the target exit. A directly launched `run` can report a recorded exit code or signal. Other modes and incomplete or invalid exit fields remain unobserved. Profile exit values can also reflect a missing trace. These fields do not validate an output or prove that a job completed successfully. Older receipts remain readable, with missing issue counts reported as unknown.

Optional [checkpoint and process-observation evidence](docs/diagnostic-liveness.md) marks stale, missing, future or mismatched snapshots for review. It describes supplied observations only; it does not check current processes or infer exits.

### Lab case coverage

Use an optional [case plan](../myco-lab/CASE-PLAN.md) to detect dropped cases, substitutions and missing orders. Lab withholds incomplete scores and flags opposite directions across family medians. Legacy records keep their previous output.

## Extend and verify

Use `node myco-hub/cli.mjs show PROJECT ID` to inspect a record. A project adapter translates its own facts to schema 1. Add shared modules as reviewed sibling folders exporting title and analyze, register them in [registry](registry.mjs), and include test fixtures. Read files with the supplied read/json helpers. Use byId to evaluate dependencies. Preserve existing record formats and add migration tests for any schema change.

Run `npm run test:hub`. See [review prompt](../project-support/MYCO-HUB-REVIEW-PROMPT.md) and [development roadmap](ROADMAP.md).

[Optional component checks](../myco-numerics/README.md) flag changed inputs even when a reported total passes.

## Cross-project investigation

Run `node myco-hub/cli.mjs investigate PROJECT request.json` with a project-relative JSON file. Read the output or the replaceable project cache at `.myco-hub/investigate/latest.json`. Keep the request under project control as the history. Each top-level field is optional. This command works independently of the running viewer.

~~~json
{
  "research":{
    "query":"sample A.1",
    "features":["dual check","visual feedback"],
    "sources":[{"key":"paper-p4","family":"original","text":"Sample A.1","inspected":true,"primary":true,"assessment":"supports","priorFeatures":["dual check"]}],
    "history":[{"thread":"review-1","claim":"new method","reply":"See page four","verdict":"disagrees","source":"paper-p4"}]
  },
  "rounding":{"actual":"1.255","expected":"1.26","tolerance":"0","places":[1,2,3]},
  "product":{"left":"3","right":"4","total":"12"},
  "versions":[{"version":"first","file":"a.txt"},{"version":"second","file":"b.txt"}]
}
~~~

Add a replay record ID under "replay" to explain changed identity categories. The explanations are next checks, not root cause findings. Versions follow supplied order and compare byte lengths and hashes. Rounding uses half to even on the actual value only. Product assumes exact nonzero multiplication and tests a half/double pair.

Use supports, contradicts or unknown for each source and agrees, disagrees, partial or unresolved for history. Family labels and feature mappings are reviewer declarations. Only full token matches from inspected primary sources count toward support. Inspect conflicts manually. Coverage cannot prove truth, source independence or novelty. Keep private discussion details local.

## Storage and Git

Open **Storage & Git** for the [Myco Space](../myco-space/README.md) snapshot. Use the scanner CLI to refresh it. The Hub reads the most recently completed generation and exposes paths only in a separate local details view. Check the age, skipped paths, comparison scope and release check before using the numbers. The ordinary report and public export remain separate. An older Hub process must be relaunched to load the panel.

[Project numerical stress tests](../myco-numerics/PROJECT.md) cover discovery, replay, precision risks, checksum review and the private Hub dashboard.

## Document review

Run [Language](../myco-language/README.md), [Reference](../myco-reference/README.md) and [printed calculations](../myco-numerics/DOCUMENT.md) in the project. Each is optional. Expand Document review on a newly started Hub. The local /writing route summarizes saved results and shows at most 40 prompts per tool. Refresh checks recorded input digests and the shared library. It does not execute tools. Rerun after a software change. A missing or unreadable report remains separate from a clear result. The ordinary /report payload stays unchanged.

## Equation checks

Expand Equation checks to compare private results for worksheet drift, [inverse calculations](../myco-inverse/README.md), [identifiability](../myco-identifiability/README.md) and [stage mutations](../myco-mutation/STAGES.md). Run `myco-math-drift PROJECT` to refresh the comparison. Changes with an unchanged final value include edits that preserve all numerical results and edits that change an intermediate step. The panel shows up to four affected worksheet names. Open the private report to inspect each edit.

The local /equations route checks input digests and hides results when inputs change or become unreadable. Refresh only reads saved data. Run the affected command again after changing a tool or input. The ordinary report excludes these snapshots.
