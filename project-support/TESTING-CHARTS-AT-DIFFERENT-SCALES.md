# Test charts at different scales

Use these checks for timelines, trajectories, measurements and threshold plots. They implement the sampling, identity, projection and painted-geometry checks in the [master test list](MASTER-TEST-LIST.md). For a small coverage fixture, see [interactive comparisons](TESTING-INTERACTIVE-COMPARISONS.md#try-the-coverage-check-on-a-small-fixture). Save the actual data and timings in the project.

## Start with a prediction that can fail

Before opening the viewer, freeze the case IDs, expected order, physical units, frame, intervals, tolerances and viewports. Pick two filters with the same count but different items. Pick a second case in which the source quantity is zero or the two filters genuinely agree. Use an independent derivation, measured calibration or an archived bound for each prediction.

| Test | What to measure | Deliberate fault |
| --- | --- | --- |
| Event identity (T09, T24) | Capture selected value, ordered IDs, direction, first and last time. Switch A → B → A, resize and repeat by keyboard. Check reload and Back when the view has a URL. | Swap two IDs or leave the prior selection active. A total-only check should still pass. |
| Geometry (T07, T25) | Convert each source interval to a range of expected screen positions. Measure painted marks independently. | Offset the drawing alone. The readout should still agree while the position check fails. |
| Range (T20, T25) | Bound extrema across the exposed controls. Exercise the most extreme combination and a constant baseline. Check that the actual peaks remain visible. | Restore a narrow axis. A correct mean can coexist with a clipped peak. |
| Sampling (T12, T17–T19) | Freeze the underlying event. Change clock rate, offset and timestamp precision separately, then together. Compare the same case IDs. | Round an outside tick onto a time inside the event. Keep original timestamps so the difference can be explained. |
| Projection (T14–T16) | Match two timestamps in the same frame, measure the projected gap, then recover missing coordinates and velocity. Record how pairs were selected. | Hide a coordinate with a large difference. Use a known coincident state as the opposite control. |
| Coverage (T06) | Compare the multiset of environment and case IDs with a predeclared list. | Remove a case from every environment, then duplicate another. Comparing environments only with each other misses the shared omission. |

## Resolve a narrow event

On a linear axis with range \([a,b]\), plot width \(W\) and left edge \(L\), the expected horizontal coordinate is \(L+W(t-a)/(b-a)\). Apply the mapping to both ends of a bracket. For transformed axes, apply the declared transformation to the bounds and the reading first. Check the visible labels and axis limits separately.

Record the canvas rectangle, screenshot origin, CSS dimensions, browser zoom and device pixel ratio. A screenshot crop can round its edges outwards. Convert screenshot positions back to CSS pixels before applying a CSS tolerance. For example, if the event centres are 0.2 CSS pixels apart and the marks fill the same pixels, record the overview as **unresolved** for that pair. Keep both event IDs and measure them again in a narrower window. A zoomed pass applies to that view only. Store the baseline and fault screenshots under distinct names.

For a single open interval of length \(d\) and an uninterrupted regular clock with tick spacing \(h\), the fraction of uniformly distributed phases that hit the interval is \(\min(1,d/h)\). This follows by reducing the interval modulo \(h\). At equality a phase aligned with both endpoints can still miss. A strict interior hit for every phase follows from \(h<d\) when the clock covers the interval. A faster clock can miss at a particular phase if the grids are not nested. For multiple intervals take the union of covered phases. Adding the fractions can double-count phases.

## Keep the evidence reusable

- Pin the plan, app, styles, input, reference and runner. Save per-case observations, screenshots, browser version, units and the first disagreement. Report which faults failed at the intended layer.
- Derive event IDs from the complete source order or a stable key before filtering. Use the same keys to compare each intervention's additions and removals with the joint result.
- For a periodic axis of length \(P\), use the shortest signed displacement \(\Delta-P\,\mathrm{round}(\Delta/P)\) per coordinate. Report unwrapped travel separately. A close return in a projected view alone leaves recurrence unresolved.
- For an exact difference polynomial, [Myco Stability](../myco-numerics/POLYNOMIAL-CROSSINGS.md) can isolate changes between samples. Bound modelling and interpolation errors separately. [Interval checks](INTERVAL-RESIDUAL-CHECKS.md) · [Projection checks](PROJECTIONS-AND-LIMITS.md)

A compact receipt should make it possible to answer which event was selected, where it should appear, where it was painted, and which observation could distinguish the competing explanations.
