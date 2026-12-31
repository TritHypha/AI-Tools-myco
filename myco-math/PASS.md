# Equation tracking and numerical receipts

A receipt ties a numerical result to its inputs, declared assumptions, evaluator and sources. It is a reproducible local check. A SHA-256 digest by itself grants no authority and supplies no proof of identity or universal correctness. Compare the hash with a separately trusted copy when integrity matters.

## Run in any project

From the Myco checkout, set the path of the project that owns the data. All paths inside a manifest are relative to that project. No writes occur without the stamp command.

~~~powershell
$project = "D:/example"
node myco-math/pass.mjs index $project
node myco-math/pass.mjs stamp $project
node myco-math/pass.mjs where $project "product"
node myco-math/pass.mjs find $project "cost"
node myco-math/pass.mjs verify $project "FULL_LEDGER_SHA256"
~~~

Use `npm run math:pass -- index PROJECT` as an alternative. Index previews status. Stamp writes an immutable-by-convention, content-addressed snapshot under `.myco-records/math-passes/`. Repeating the same run reuses the file. Verify compares stored bytes, recorded sources, dependencies and evaluator replay. A current snapshot can still contain failures. Numerical failures and stale results exit 1, invalid input or an edited receipt exits 2. Find and where are discovery commands. They work from the current manifest and do not grant a pass.

Create `.myco-records/math-pass.json` in the project, for example with these contents.

~~~json
{"records":[{"id":"totals","type":"rational","source":"cost.js","anchor":"qty * unit",
  "assumptions":"Integer item count and unit price in cents","evidence":"checks/cost.json"}],
 "scan":["cost.js","preview.js"]}
~~~

Use `return qty * unit` in cost.js, add a second source preview.js and supply a [Myco Math](README.md) record for checks/cost.json.

~~~json
{"id":"order","variables":{"qty":"3","unit":"10"},
 "steps":[{"name":"cost","op":"product","args":["$qty","$unit"],"expected":"30"}]}
~~~

For a [numerical stress suite](../myco-numerics/STRESS.md), use `"type":"stress"`. Observed outputs require a `pins` object with project-relative keys for the source, evidence and every optional `dependencies` path. Values are lowercase SHA-256 digests recorded by the measurement adapter. Re-run the measurement after any change. Never refresh the hashes alone. Each optional `bindings` member has a case ID `prefix` and a source `anchor`. If supplied, exactly one prefix must match every case. A declaration links evidence to a location, not a proof that source code implements the specified formula.

## Read the index

* The ledger hash covers all inputs, the manifest, checker code, outcomes and scanned files. A per-record stamp covers the declared source, evidence, dependencies, bindings as resolved, assumptions, results and tools. A shift in any source invalidates the recorded ledger. A changed test requires review even if its value happens to match.
* Equation hashes for exact records include operator, ordered arguments, literal spelling, variable names and referenced step hashes. Intermediate names are replaced by their step hashes. Different values can pass or fail the same expression, so each occurrence keeps its own verdict.
* Binary32 plans retain operation, rounding and ordered tree. Observations identify their reference calculation only. Family hashes group references of the same operation and length across plans. Find shows cases and locations. Where groups files with and without a match. Counts include repeated tests of a single line.
* Syntax patterns are discovery hints for single-line assignments and returns in listed Python and C-like files. They preserve constants, ordered operators, repeated identifiers and function names. They may miss macros, assembly strings or multiline expressions and can conflate types or meanings. A missing match means no recognised occurrence in scope. For full accounting add explicit named records and manually review other paths. A lexical match never transfers a check.
* Keep project data local. Receipt files can include source fragments. Pin the entire environment separately when native compiler, dependency or machine identity matters.

## Select checks after a change

The read-only planner follows recorded dependencies and shared equation or reference hashes. Start with an existing ledger digest. The following commands inspect current drift, model a proposed source replacement, or trace a single family.

~~~powershell
node myco-math/recheck.mjs $project $ledger
node myco-math/recheck.mjs $project $ledger --candidate totals experiments/cost.js --full
node myco-math/recheck.mjs $project $ledger --equation $equation
~~~

Use `--changed FILE` to simulate a change to an indexed path, `--all` to request all checks and `--full` for case IDs. Repeated selectors form a union. Exit 0 means unchanged, 1 means action is needed, and 2 means invalid input or an invalid ledger. Run `npm run test:math-pass` for the tests.

Changing a source selects all checks of that source and matching equations elsewhere. Changing a dependency selects its direct owners. A related case in another source does not pull in unrelated formulas there. Counts are checks, and a case can have several. Missing files, an altered manifest or a changed evaluator need review. Changes confined to a scan-only file need reindexing. Unknown or newly introduced formulas require fresh coverage.

Use a trusted project runner for `remeasure` jobs and compare the produced case IDs with the plan. Rerun the evaluator for `replay-model` jobs. Generate a separate pinned manifest and receipt for the candidate. A plan never executes project code, never certifies a new measurement and leaves the original receipt alone.
