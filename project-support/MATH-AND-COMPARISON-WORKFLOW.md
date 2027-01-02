# Maths, comparisons and compact evidence

Use this workflow when a build needs repeatable arithmetic, a numerical comparison, or a smaller handoff for an AI reviewer. Keep project inputs, original receipts, and the full results in the selected project.

Use [equal-footing verification](EQUAL-FOOTING.md) before ranking methods. Check input identity, precision, available information, time, units and scoring. The [comparison checker](check-equal-footing.mjs) flags differences in recorded conditions. Test the actual calculation separately.

## Choose the local tool

Run [Myco Maths Watch](../myco-maths-watch/README.md) in each runtime before relying on a maths checker. Its daily check runs on invocation. The [photonics examples](../myco-maths-domain-photonics/README.md) distinguish analogue sign, digital precision and number statistics. For oversized JSON inputs, start with [a verified field preview](../myco-token-watcher/CACHE.md) and keep the original for exact arithmetic.

| Need | Tool | Evidence to retain |
|---|---|---|
| Verify a formula, unit conversion, denominator, or dependency chain | [Myco Math](../myco-math/README.md) | Named steps with independently set expectations, declared units, source identity, and an adverse case |
| Compare rounded measurements against a fixed tolerance | [Myco Numerics](../myco-numerics/README.md) | Exact decimal inputs, the agreed tolerance, and the component checks behind the total |
| Compare results across planned cases | [Myco Table](../myco-compare/README.md) | Pinned rows, expected IDs, units, direction, and per-case results, including losses |
| Decide whether evidence supports a result | [Myco Evidence](../myco-evidence/README.md) | Planned, observed, labelled and decided counts, with an independent reference where available |
| Attribute a performance difference | [Myco Lab and Diagnostics](../myco-lab/MATCHED-TRIALS.md) | Both execution orders, an unchanged control, output checks and the scope of the measurement |

Use an independent calculation or reference to set expected values. Check components as well as totals. A useful control changes two component counts in opposite directions so their sum stays fixed. The component check should fail even when the total agrees. A successful arithmetic check verifies the supplied inputs and operations. Assess the model, reference coverage and claim scope separately.

## Measure the handoff before choosing its format

Myco Math gives a compact result by default. Make the decision-relevant value the final step, or request it with `--step`. Myco Table can show a single case with `--row`. Keep the full trail available through `--full` or the local HTML view. Use the [optional tokenizer](../myco-math/README.md#optional-engines) to measure both representations on the same inputs.

Measured examples from a local rollout used `o200k_base` and count JSON payloads. Prompts, tool wrappers and replies were outside the count. The Table source count includes the pinned source JSON with outside whitespace removed. The Math full count uses the full worksheet result.

| Workload | Full result or source | Compact output | Decision |
|---|---:|---:|---|
| Six-step worksheet | 195 tokens | 30 tokens | Use the compact worksheet. |
| 24-row comparison | 523 tokens | 195 tokens | Use the summary for triage and open rows as needed. |
| Three-row comparison | 111 tokens | 230 tokens | Use the short source rows when they preserve the decision context. |

Every handoff should preserve units, the baseline and candidate, threshold or acceptance rule, denominator or expected cases, failed checks, missing observations, and a source revision or pinned local reference. Include the scope of any claimed gain. If the tokenizer is unavailable, record the output size in bytes as a proxy. Review any output before sharing it.

Validate a compact count against the full input for the intended query. For example, check each confusion matrix and the population identity before reusing a smaller answer to a decision-count question. Keep the ordered input accessible for later questions about transitions, calibration or individual records. A count-preserving summary can lose that information.

A useful shared feature would be an optional token budget that measures the eligible representations and chooses the smaller one. Evaluate eligibility first so the choice cannot hide a failed check, changed source, or unknown result. Keep the exact sources and the per-step or per-row view accessible. This is a proposed improvement. For now, compare the counts and choose the representation when preparing the handoff.

## Check whether caching pays

Myco Math can reuse resolved determinants, powers and factorials within one invocation. In a synthetic test of 80 repeated 8×8 determinants, the median went from 11.77 ms without the cache to 8.24 ms with it. With 80 unique determinants, it went from 7.90 ms to 11.53 ms. These are in-process measurements. Treat startup, reads, validation and output costs as separate measurements when assessing end-to-end performance.

Test repeated and unique inputs against exact output parity. Include a same-size input change to verify cache identity. If a project adds persistent reuse, bind it to the input bytes, relevant code, configuration and runtime. Re-evaluate expectations and measure timings afresh. Keep the raw observations alongside the final benefit claim.

Measure setup, checks on prepared inputs and the combined workload separately when each influences the decision. Include an early-exit case and one that reaches the final step. A sum of separate medians is an estimate of a combined run. Alternate provider order, retain the groups and repeat the run before attributing a change to one factor. Check printed values against the saved precision and round directly to the display precision.

## Keep the result visible and traceable

Show the few fields that determine the decision, then link the affected rows, worksheet steps and original receipt. Include a visual or spatial view when the location of the effect matters. Keep verified, failed and unmeasured states distinct. A summary can report that a calculation passed while the overall evidence remains incomplete.

If a register fingerprint differs from the live file, preserve both fingerprints and identify the reviewed revision before reusing the claim. Rerun the relevant comparison using pinned inputs. Record arithmetic agreement and byte identity separately. Apply the same check when evaluator logic changes even if the output value stays identical. Keep any private source paths, raw values and historical evidence in the project's own records.

See [project review](MYCO-REVIEW-WORKFLOW.md) for replay and review decisions, and the [everyday checklist](EVERYDAY-BUILD-CHECKLIST.md) for build checkpoints.

For numerical traces, use the [pattern checks](NUMERICAL-PATTERNS.md) to test reversals, repeated steps, prime indices, π, normalised rates and chart effects when relevant.
