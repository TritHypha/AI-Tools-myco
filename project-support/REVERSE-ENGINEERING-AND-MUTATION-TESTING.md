# Reverse engineering and mutation testing fundamentals

**Subject tags:** `mathematics`, `research-methods`, `evaluation`

Reverse engineering starts from an existing artifact or observable behaviour and works towards a model of its components, transformations and assumptions. For a numerical or physical system, the goal is a model that predicts measurements the analyst did not use to build it, with unresolved alternatives recorded. A neat fit to the known outputs is one stage of the investigation. [Chikofsky and Cross, reverse engineering and design recovery](https://doi.org/10.1109/52.43044)

## Recover the rule from observations

Work with systems and artifacts you are authorized to inspect. Keep changes and fault injection in disposable copies or synthetic fixtures.

| Step | What to record or test |
| --- | --- |
| Freeze the baseline | Record revision, input fixtures, outputs, units, state, time order, operating conditions and repeat variation. Define which interface or layer the model describes. |
| Map observable stages | Trace a named input through transformations, intermediate values, final output and display. Mark inferred stages separately from directly observed ones. |
| Propose competing rules | Give each rule a domain, input, output and an explicit prediction. For positive \(x\), both \(y=2x+1\) and \(y=2|x|+1\) fit the same observations. At \(x=-2\), the predictions are −3 and 5. |
| Choose the next observation | Prefer an admissible input where the prediction intervals differ beyond measurement error. Include zero, direction reversal, scale, boundary and history controls as applicable. If all available observations agree, retain both rules. |
| Check outside the fitted data | Freeze the inferred rule, choose a holdout and compare it with the baseline and strongest alternative. Preserve the first inconsistent observation. |
| State the identification limit | Matching behaviour constrains the interface or outputs observed. Different internals may implement the same behaviour. Name any combinations that remain indistinguishable under the available measurements. |

[Myco measurement planning](../myco-identifiability/MEASUREMENT-PLAN.md) · [Reproduction and independent checking](REPRODUCTION-AND-INDEPENDENT-CHECKING.md)

## Simulated behavioural tests

Mutation testing changes one declared part of a working fixture and asks which check detects it. Use random changes **after** exercising fixed controls with known outcomes. Randomize within stated bounds and retain the seed, generated input, operator, targeted stage, original and altered values, expected effect, actual observation and first detector. A paired change is useful when two faults can cancel in the final total. [Jia and Harman, mutation testing survey](https://doi.org/10.1109/TSE.2010.62) · [NIST on randomized experimental designs](https://www.itl.nist.gov/div898/handbook/pri/section3/pri331.htm)

**Symbol-change control.** Freeze the bindings a=3, b=1 and c=5. Replace only the symbol b with c in the expression a−b. The signed stage changes from +2 to −2, yet squaring either result gives 4. A checker that looks only at the square accepts both. A checker that tests the signed stage rejects the altered expression. Record the original symbol, replacement, bindings, signed stage and final value.

| Change | What should distinguish it |
| --- | --- |
| Change one value or sign | Compare actual keyed values and the first affected calculation. |
| Swap labels or rows | Test identity and interpretation, not only the count or sum. A pure reorder is equivalent if the contract defines an unordered collection. |
| Add to one value and subtract from another | A sum can agree while two keyed rows are wrong. Check both memberships and signed differences. |
| Drop a case or duplicate an ID | Check uniqueness and expected coverage, even when total row count is preserved. |
| Cross a rounding or eligibility threshold | Test below, at and above it. Record exact pre-rounded values and which code path produced the result. |
| Repeat in varied order or with controlled sample timing | Keep the source and expected rule fixed. Change ordering, alignment or phase within predeclared bounds and record which evidence changes. |
| Seeded random mutation of a disposable fixture | Rerun the same generated trials from the seed and retain the actual changes when reporting a counterexample. Repeat with a new frozen seed or holdout for broader coverage. |

First require the unchanged baseline and a known equivalent change to pass. For each generated trial, label **detected**, **survived**, **equivalent**, **invalid/out of scope**, or **unresolved**. A survivor can expose a checker gap or an inadequate definition of equivalence. Reduce it to a minimal reproducible case, then add a focused control. If reporting a sampled detection rate, state the denominator, separate equivalent and invalid trials, and disclose how unresolved trials were treated. Finite runs give evidence about the chosen operators and inputs.

## Myco checks and runnable example

[Myco Mutation Stages](../myco-mutation/STAGES.md) checks exact arithmetic worksheets by altering operand occurrences, aliases, operators, bindings and selected matrix operations. It can expose a changed intermediate with an unchanged final value. The CLI selects a declared local project and reads its mutation-stage plan. The report distinguishes arithmetic changes, rejected expressions and unchanged outputs. Use [the independent-checker workflow](REPRODUCTION-AND-INDEPENDENT-CHECKING.md) for experiments involving an actual program or measurement model.

From the Myco repository root, run [the synthetic reverse-engineering and mutation fixture](evidence/reverse-engineering-mutations/check.py):

~~~powershell
python -I -B project-support/evidence/reverse-engineering-mutations/check.py
node --test myco-mutation/stages.test.mjs
~~~

The first command checks two plausible rules, a fixed control set and 64 seeded changes to an unordered labelled ledger. The sum-only checker accepts many same-total faults. The keyed checker rejects incorrect values, missing or duplicate IDs and swaps, and accepts equivalent reordering. The second command checks Myco’s worksheet mutation implementation.

The seed 20270102 produced 55 non-equivalent changes and nine equivalent reorders. The keyed checker detected all 55. The sum-only checker detected 19 and missed 36. All six Myco Mutation Stages tests passed. These are outcomes for the declared fixture and operators.
