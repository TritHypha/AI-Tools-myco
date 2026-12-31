# Compare saved and current mathematical worksheets

Use a drift check to ask whether a worksheet has changed, even if the final answer still agrees. The comparison runs both records through the current Myco Math exact rational evaluator. It checks authored inputs and formulas separately from computed values.

## Set up a comparison

1. Save the reviewed worksheet in a durable project file. Keep the current worksheet in a different file. Both files must be inside the project and outside the disposable Hub cache.
2. Review the baseline and obtain its digest. In PowerShell at the project root, run `(Get-FileHash .\approved.json -Algorithm SHA256).Hash.ToLowerInvariant()`.
3. Save the following plan as `.myco-records/math-drift.json`. Replace DIGEST with the reviewed lowercase digest and adjust the paths.

~~~json
{
  "schema": 1,
  "baseline": "approved.json",
  "sha256": "DIGEST",
  "current": ".myco-records/project.json"
}
~~~

4. Run `myco-math-drift PROJECT` after installation. From a Myco checkout, use `node myco-math/drift-cli.mjs PROJECT`. Replace PROJECT with the project folder.
5. Inspect `.myco-hub/math-drift/latest.json` for the source hashes, changes and per-record verdicts. The private report is replaced on each completed run. Check the timestamp after errors. A bad path, unreadable input or changed baseline digest can leave a previous report in place.

Keep the original baseline and plan for audit. A changed digest requires explicit review. The tool never accepts a new baseline on its own. The plan pins raw bytes, including whitespace and line endings. Protect the plan along with the baseline.

## Input and API

Use the [Myco Math record format](README.md). Either file may contain a single worksheet, an array or an object with a records array. A collection may mix math records and other Hub tools. Records explicitly marked as other tools are excluded. Bare worksheets can omit the tool field. Give every worksheet a unique ID. A single anonymous worksheet receives the ID worksheet. The baseline requires at least one math record. Use up to 2,048 records and 4,096 math steps per file, subject to the evaluator's per-record limits.

The [module](drift.mjs) provides `compareMath(baseline, current)` for JSON objects in memory and `mathDrift(folder)` for the project flow with a pinned baseline and private report. The in-memory comparison does no I/O and does not authenticate either object.

~~~js
import {compareMath} from './myco-math/drift.mjs';
const before = {
  id: 'bill',
  variables: {units:'2', price:'4'},
  steps: [{name:'cost', op:'product', args:['$units','$price'], expected:'8'}]
};
const after = {...before, variables:{units:'4',price:'2'}};
console.log(compareMath(before,after).records[0].outcome);
~~~

This example reports value-preserving drift. Two inputs changed while the bill stayed at eight.

## Read the result

| CLI exit | State | Interpretation |
|---|---|---|
| 0 | matched | The configured mathematics is unchanged. An already failing control can remain unchanged. |
| 1 | drift | At least one compared record changed, appeared or disappeared. |
| 2 | invalid or incomplete | An evaluator rejected a worksheet, a pin or input could not be checked, or the command was invalid. |

Each record carries its current and original final values, unmet expectations and a list of changes. Review input values, variable names, literals, references, operators, operand order, matrix or argument shape, expected values, computed values and step coverage. A renamed step appears as a removal and an addition. Same-position replacements also receive an identifier flag. A worksheet title or JSON object key order can change without altering these comparisons.

A changed numerical answer appears as **final changed**. If an intermediate result changes but the last result agrees, the outcome is **hidden at final**. For example, exchanging two rows reverses a signed determinant and squaring removes that sign. **Value-preserving** means the aligned numerical values agree but the authored worksheet changed. This includes spelling changes such as 1/2 to 0.5. The hidden summary counts both kinds of drift with unchanged totals. Check missing and added steps separately before drawing a conclusion. Neither category proves algebraic equivalence for other inputs.

The comparison re-evaluates both worksheets with one engine. Test the engine and preserve independent historical results when checking for implementation drift. Use [stage mutations](../myco-mutation/STAGES.md) for deliberate perturbations and [the pass ledger](PASS.md) for historical evidence.

Run `node --test myco-math/drift.test.mjs` for regression checks.
