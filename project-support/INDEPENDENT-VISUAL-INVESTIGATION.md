# Investigate a visual finding independently

[Equal-footing verification](EQUAL-FOOTING.md) · [Numerical patterns](NUMERICAL-PATTERNS.md) · [Offline browser capture](../myco-visual-verify/CAPTURE.md) · [Myco Patterns](../myco-compare/PATTERNS.md)

Use this workflow when a graph, table or interactive view suggests a mathematical or engineering effect. Keep formulas, thresholds, data and verdicts in the selected project. A reviewer should be able to test the exact observation before reading the original explanation.

## Record a question that can fail

Record a version or source digest, the case ID, the route to the view, control values, units, time and coordinate definitions, precision and relevant input identities. Write down which observation would contradict the claim. Include a pointer to raw observations. In a review handoff put the expected numerical answer after the question so the reviewer can calculate it independently.

Compare these layers at the same identified cases.

| Layer | Question | Example control |
| --- | --- | --- |
| Model | Does an independent calculation produce the effect? | Derive a sign, exact count, invariant or bound. Change one term where the effect should disappear. |
| Measurement | Do sampling, rounding, scaling or projection change the verdict? | Keep the state fixed and shift sampling phase, zoom, change precision or add a calibrated observable. |
| Display | Did the normal interaction show the correct result and identity? | Change two selections whose totals are equal. Require the selected item, status, label and highlighted identity to follow the new input. |
| Generality | Does the finding survive a new case? | Choose a boundary case before inspecting it. Test the branch, ordering or input family named in the claim. Keep a discovery run separate from confirmation. |

Use the same case IDs on both sides. A count can stay constant while cases enter and exit. For a continuous boundary inspect both sides of a bracket and search between samples. Record the bracket, tolerances and interval coverage when only finite samples are available. If the result is reversible, test the reverse mapping and identify which inputs it needs to recover the original state.

See [choose cases that can expose the error](TESTING-INTERACTIVE-COMPARISONS.md#choose-cases-that-can-expose-the-error) for an exact example of how the axis scale changes the power of a visual check.

## Compare individual and combined changes

Freeze a baseline and test each planned change alone before combining changes. For Boolean outcomes compare the union of cases passing any individual trial with the set passing under the combined change. Count cases that pass in both, under individual changes only, under the combined change only or in neither. Keep the first case ID from each exclusive category. Report baseline gains and losses too. If counting newly passing cases, apply the baseline failure condition before counting both sets.

Myco Patterns already compares these two flags on paired case rows. Give both flags the baseline result in the first snapshot, or use false for both when counting only new passes. In the second snapshot provide the union and combined outcome as separate Boolean flags. Keep the flag definitions and input pins in the project. For measured outcomes use a declared scale and a matched contrast, such as the existing [two-factor timing comparison](../myco-lab/FACTORIAL.md). A Boolean count and a runtime contrast answer different questions.

## Challenge the checker as well as the result

1. Capture the default through the normal interface. Exercise a change and a return to the default. Record which state, field and control actually ran.
2. Plant a fault on a disposable copy. Examples include a stale highlight with a correct total, a flipped sign at an interior sample, a clipped series, or two altered terms that compensate in the aggregate. Require the relevant check to identify the affected field or case.
3. Pin the app, styling, input data and capture plan. Save the browser version, viewport and observed state, plus the independent expectation. Capture identifiers with a named attribute when appropriate. Use geometry or a separate layout inspection when appearance itself matters.
4. Record the verdict as **reproduced**, **contradicted** or **unresolved** at each applicable layer. State the tested range, skipped or unsupported cases, the smallest failing example and the next test that could change the conclusion.

Keep the full trace in the project and share a compact receipt with the question, pinned sources, verdicts, counts and one witness. For independent review, ask the reviewer to derive the expected value, attempt one counterexample and state which layer each observation actually checks.
