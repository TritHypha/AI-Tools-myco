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

## Follow one example through a change

Use this exercise when a total stays the same but the user can change a selection. Pick a concrete example before switching. Keep that example fixed and vary one setting at a time. A viewer that silently chooses another passing example on each change can hide the effect. Record the example ID, active setting, remaining failures, highlighted item, announced status and overall total. Check both orders and the return to the first setting.

When the view has a symmetric matrix, count unique pairs for the mathematical claim. Exercise the mirrored cells separately for the interface. A click in either half should recover the same unordered pair, while row-specific actions must still target the selected row. A diagonal may represent a repeated intervention rather than a second observation.

For a bounded set of items with failed constraints, an independent cross-check is available. Suppose changing a constraint only removes it, and every distinct pair can be removed. Each item with exactly two original failures belongs to exactly one pair’s combined-only set. The sum of the combined-only counts over unordered pairs must equal the number of items with two failures. If the change also alters eligibility, inputs or later calculations, replay the new conditions directly before using that identity.

## Check position as well as identity

1. **Capture the selection.** A visible item's stable ID can be read with a [named attribute](../myco-visual-verify/CAPTURE.md). Verify it against the selected input and the accessible description. Use a fresh case for reload and a sequence of actions for stale state.
2. **Measure the drawing.** Compare a line's endpoints with the centres of the independently identified marks. For SVG, project each endpoint through its own screen transform. A common translation of the entire diagram can preserve the relationship. Shifting one line alone should break it.
3. **Inspect the paint.** Check a representative interior pixel or patch of the rendered mark. Convert CSS coordinates to screenshot pixels using the actual image and viewport dimensions. Avoid antialiased boundaries. Record the scale and colour tolerance. A correct element attribute can survive a displaced or hidden mark.
4. **Test resolution.** Use one displacement above the predeclared limit and one below. Record the smaller case as unresolved at that resolution. Distinguish browser zoom, CSS zoom, device pixel ratio and resizing. An accessibility-tree inspection leaves actual speech and comprehension for separate review.

Before comparing results, derive the expected case list independently of all captures. Remove one case from **every** viewport and require one missing-state diagnosis per viewport. Compare component values too. Opposite changes can preserve their sum. Keep the original fields, altered fields, and the check that detected each change.

See the [master test list](MASTER-TEST-LIST.md) for T06, T09–T12 and T24–T28. Keep the exact data and screenshots in the active project.

## Challenge the checker as well as the result

1. Capture the default through the normal interface. Exercise a change and a return to the default. Record which state, field and control actually ran.
2. Plant a fault on a disposable copy. Examples include a stale highlight with a correct total, a flipped sign at an interior sample, a clipped series, or two altered terms that compensate in the aggregate. Require the relevant check to identify the affected field or case.
3. Pin the app, styling, input data and capture plan. Save the browser version, viewport and observed state, plus the independent expectation. Capture identifiers with a named attribute when appropriate. Use geometry or a separate layout inspection when appearance itself matters.
4. Record the verdict as **reproduced**, **contradicted** or **unresolved** at each applicable layer. State the tested range, skipped or unsupported cases, the smallest failing example and the next test that could change the conclusion.

Keep the full trace in the project and share a compact receipt with the question, pinned sources, verdicts, counts and one witness. For independent review, ask the reviewer to derive the expected value, attempt one counterexample and state which layer each observation actually checks.
