# Test every arithmetic stage

Use `mutateStages(record)` to see whether one change affects the final value, only an intermediate result, or neither. The function uses [Myco Math](../myco-math/README.md) exact rational arithmetic. It works in memory and leaves the original record unchanged.

## Try an invoice example

Run the following in an ES module at the Myco repository root.

~~~js
import {mutateStages} from './myco-mutation/stages.mjs';

const report = mutateStages({
  id: 'invoice', tool: 'math',
  variables: {units:'3', rate:'2.50', alternate:'5/2', discount:'0.50'},
  steps: [
    {name:'cost', op:'product', args:['$units','$rate'], expected:'7.50'},
    {name:'total', op:'difference', args:['$cost','$discount'], expected:'7'}
  ]
});
console.table(report.summary);
console.table(report.results.filter(x => x.stage === 'cost' && x.kind === 'number'));
~~~

Increasing units from three to four changes cost from 7.50 to 10 and total from 7 to 9.50. Changing the rate reference to alternate preserves the value. Only a separate source review can tell you whether the alternative is valid.

## Read the results

The return value is a JSON-compatible object. It contains the record ID, stage count, test count, summary by outcome and an ordered results array. The ID defaults to unnamed when omitted.

| Outcome | Interpretation |
|---|---|
| final changed | The last step's exact value changed. This can include a change that repairs an incorrect original value. |
| hidden at final | At least one intermediate value changed but the last value stayed the same. Check whether the altered step actually feeds the last step. |
| same arithmetic | Every stage produced its original numerical value on this input. Other inputs may behave differently. |
| rejected | The evaluator rejected the expression. Inspect the reason. This result gives no numerical verdict. |

Each trial records its stage, kind, original and replacement in `from` and `to`, and zero-based operand coordinates when applicable. A matrix coordinate is [row, column]. A new alias carries its extra binding in `extra`. The fields `originalValue`, `actual`, `originalFinal` and `final` compare rational values. The list `diffs` identifies stages that changed by position. Compare `originalFailed` with `failed` to see which stored expectations failed before and after the edit. A rejected expression has null values for actual, final and failed.

Unlike the pass/fail controls in [index.mjs](index.mjs), this comparison can start with a deliberate negative control. An invalid baseline still throws an error. Do not interpret the number of changed or rejected trials as a test quality score.

## Scope and limits

- At each operand occurrence, substitute its resolved value plus one, a fresh alias with the same value, and an unbound reference. When available, try the first different-valued and first equal-valued identifiers already in scope. Only that occurrence is changed, even when two operands share a name.
- At each step, replace one operator and rename the step without updating downstream references. A determinant also exchanges its first two rows when possible. A matrix passed directly to a scalar sum is an intentional shape rejection. A squared determinant can hide a row exchange.
- Mutations run separately with original expectations. They sample alternatives. They do not enumerate every identifier permutation or prove symbolic equivalence.
- Use at most 64 steps and 127 variables. For c operand cells and s steps, the conservative trial estimate 5c + 3s must be at most 1,024. Multiply this estimate by the sum of scalar argument counts and cubed determinant orders. The product must be at most 500,000. Split larger worksheets into independently checked sections. Each resolved operand and its increment must fit the Myco Math limit of 500 characters for an input literal.
- Keep reports private when the input values are sensitive. The function returns the values and changed expressions to the caller.

Run `node --test myco-mutation/stages.test.mjs` to check arithmetic, alias collisions, hidden changes, rejected inputs and workload limits.

## Run as a project command

Save the following JSON in PROJECT/.myco-records/mutation-stages.json. Replace PROJECT with the project directory.

~~~json
{
  "schema": 1,
  "records": [
    {
      "id": "orientation",
      "tool": "math",
      "steps": [
        {
          "name": "signed",
          "op": "det",
          "args": [
            [
              "0",
              "-2"
            ],
            [
              "1",
              "-1"
            ]
          ],
          "expected": "2"
        },
        {
          "name": "squared",
          "op": "power",
          "args": [
            "$signed",
            "2"
          ],
          "expected": "4"
        }
      ]
    }
  ]
}
~~~

From the shared Myco checkout run

~~~powershell
node myco-mutation/stages-cli.mjs PROJECT
~~~

An installed project can instead run `myco-mutation-stages PROJECT`. Add `--json` after the directory to print the same report that is saved in PROJECT/.myco-hub/mutation-stages/latest.json. In this example exchanging the rows changes the sign of the determinant. Squaring it hides that change. Inspect results for every trial, including deliberate negative controls.

Each file accepts only schema and records. Supply 1 to 256 records with unique printable IDs. The private report stores results in input order, the generation time and a SHA-256 digest of the input file. Review the output locally. The public Hub report does not include this data.

Exit 0 means the analysis completed, even when it found ambiguity or rejected a deliberate mutation. Exit 2 means an invocation, input or cache check failed. An older report can remain visible after failure. The shared workspace guard refuses symbolic links in project-relative input and output paths. Run `npm run test:equations` from the shared checkout to check all three commands.
