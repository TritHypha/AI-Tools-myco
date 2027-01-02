# Residuals, timing and numerical patterns

[Mathematical checks](MATHS-CHECKS-AND-RECOVERY.md) · [Pattern checks](NUMERICAL-PATTERNS.md) · [Saved trace review](SAVED-TRACE-REVIEW.md) · [Equal footing](EQUAL-FOOTING.md)

## Establish what the observations can support

| Observation | Check |
|---|---|
| The total agrees and individual results may differ | Name the full equation or contract. Check retained and omitted components and record the first discrepancy, the norm and the units. |
| Samples agree at boundaries and midpoints | Plant a fault that is zero at those samples, such as \(t(h-t)(t-h/2)\) on \([0,h]\). Check interior samples as a diagnostic. A continuous claim needs a bound between them. |
| Successive upper bounds go down | Prove a dip by placing an independently evaluated lower bound on an earlier maximum above the later certified upper bound. A drop between two upper bounds cannot establish a drop in the underlying peaks. |
| Two peaks appear equal | Inspect full precision, source intervals, peak locations and the shared endpoint. Leave distinct explanations open until a discriminating observation or bound rules them out. |
| A surprising value sits at an integer or a prime | Define whether the label is an index, a coordinate, a squared norm or a modulus. Derive support and symmetry first. Compare adjacent prime and composite cases with the same observable and assumptions. |

## Compare on matched intervals

For a plotted result, [test the same chart at several scales](TESTING-CHARTS-AT-DIFFERENT-SCALES.md). Compare event identities and the painted positions against the source intervals. Check the phase of a regular sampling clock separately from its rate. A change in the number of visible peaks can come from overlapping pixels, a clipped axis or a different set of sampled times.

[Check the last candidate](CHECK-THE-LAST-CANDIDATE.md) even if an early test leaves only one. The worked example shows how two readings can each fit a calibration range while requiring incompatible values.

Use fixed physical or logical windows when refining a step size. Change time resolution, spatial support, input precision and output rounding separately. If the apparent dip vanishes, record which change affected it. When the experiment allows an uncertain clock or a faulty channel, retain every compatible explanation until an independent observation or common-parameter constraint supports elimination. Include a second-fault control whenever uniqueness depends on a one-fault assumption.

For a polynomial reconstruction, provide continuous coverage. For example, each Bernstein basis function is nonnegative and the basis sums to one, so the minimum and maximum control coefficients enclose the polynomial on an interval in exact arithmetic. Use exact coefficients or validated rounding. Subdivision can tighten the enclosure. In a differential-equation calculation, also verify the initial discrepancy, the norm convention, the stability or comparison argument and the hypotheses for its use. Preserve the exact witness independently of the approximate computation that selected it.

## Keep the relevant evidence small

Use Myco's trace and stability tools for ordered comparisons, exact field retrieval for stored values, and the project's own reference for the equation-level check. When an exact difference polynomial is available, [Myco Stability's crossing check](../myco-numerics/POLYNOMIAL-CROSSINGS.md) counts and isolates roots between samples. Return the time window, first mismatch, bound, verdict and source digest. Keep the original observations for any question that needs ordering, calibration or another grouping. Reproduce a compact view from the pinned source and cross-check it through an independent route before using it as evidence.

For a Git handoff, check the saved artefact digests in a fresh checkout. Line-ending conversions can change a byte-pinned document or caption. Preserve exact bytes where the evidence requires them, and keep rebuildable caches out of version control.
