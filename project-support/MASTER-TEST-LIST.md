# Master test list for independent review

Use this list to turn a project claim into a reproducible test. It covers mathematical calculations, numerical experiments, simulation, visualisation, software behaviour and explanations. Select the relevant checks and state their scope in the project’s review plan. Keep project-specific fixtures, expected numbers and reports with the project.

[Independent visual investigation](INDEPENDENT-VISUAL-INVESTIGATION.md) · [Equal-footing verification](EQUAL-FOOTING.md) · [Evidence and handoff workflow](MYCO-REVIEW-WORKFLOW.md)

[Wave, particle, entropy, and quantum foundations](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) provides domain-specific test checklists and runnable controls.

[Odds and evens fundamentals and tests](ODDS-AND-EVENS-FUNDAMENTALS-AND-TESTS.md) covers parity rules, invariants, graph checks and symmetry.

[Distribution fundamentals in physics](PHYSICS-DISTRIBUTIONS-FUNDAMENTALS-AND-TESTS.md) covers spatial densities, statistical ensembles, detection counts and model controls.

[Universal equations in physics](UNIVERSAL-EQUATION-RD.md) turns a broad equation claim into a testable goal.

[Reproduction and independent checking](REPRODUCTION-AND-INDEPENDENT-CHECKING.md) covers Workbench settings, checker controls and replay evidence.

[Reverse engineering and mutation testing](REVERSE-ENGINEERING-AND-MUTATION-TESTING.md) covers controlled probes and repeatable negative tests.

## Start with these checks

| ID | Check | How to run it | What to retain |
|---|---|---|---|
| T01 | Identify the exact case | Pin the build, input data, relevant source, runtime and selected controls. Declare units, frame, time convention, precision, rounding and domain. For browser tests record the route, engine, viewport, pixel ratio and zoom. | Case ID, input and source digests, build and runtime. |
| T02 | Derive an independent expectation | Before revealing the saved answer, use a direct derivation, exact small case, certified bound, separate implementation or authoritative specification. State any shared code, data and assumptions. | Expected value or allowed set, derivation, source and scope. |
| T03 | Match the comparison settings | Reuse the same observable, units, input cohort, timing and tolerance on both runs. Name any deliberate difference. | Baseline, paired observation and comparison rule. |
| T04 | Capture every evidence layer that matters | Record selected input, intermediate result, reported value, displayed mark or action and written claim. Record the first discrepancy. | Per-layer verdict and references to the raw evidence. |
| T05 | Exercise a working and failing case | Keep the correct baseline. Change one term, sign, field, label or coordinate in a disposable case. Require the responsible check to detect the specific difference. | Fault, predicted symptom, detected symptom and any surviving check. |
| T06 | Check coverage against a declared plan | Compare intended and observed case IDs, environments and orderings. Report duplicates, missing cases and extra cases. Include a case omitted from every environment as a control. | Planned and observed counts, exact case IDs and unresolved runs. |
| T07 | Separate tolerances and verdicts | Compare native arithmetic error, observation or rounding error and screen-space error using their own rules. Use **reproduced**, **contradicted** or **unresolved** per layer. Record **out of scope** with its reason. | Units, limits, uncertainty, verdict and the smallest useful witness. |
| T08 | Challenge the written scope | Identify which part follows for the specific case, a finite set, a whole interval or the stated general class. Ask what evidence would change the verdict. | Matched statement and proof, data or external source for each part. |

## Select by the claim you are testing

| ID | Use when | Question and discriminating test |
|---|---|---|
| T09 | Totals, counts or flags | **Can the total stay the same when the members change?** Compare stable case IDs and report retained, added and removed members. Swap two IDs while preserving the total. |
| T10 | Summaries of vectors, products or records | **Do equal summaries conceal different components?** Compare all relevant coefficients, signs, factors, fields or constraints. Construct a wrong component or pair that preserves the cheap summary. Count the disagreements by regime. |
| T11 | Stage pipelines and checkers | **Can two errors compensate or can a faulty stage be skipped?** Change stages separately, then together. Compare intermediates and the final result. Include a fixture where the disputed term is zero and one where it is detectable. |
| T12 | Combined interventions | **Can the combination admit cases that every single intervention misses?** On the same case IDs, compare the union of the single interventions with the joint intervention. Report both, single-only, joint-only and neither. If counting new passes, apply the baseline failure filter first. |
| T13 | Several compatible answers | **Can the first compatible solution still be wrong?** Score all compatible candidates against all declared inputs and validate the last candidate as well. Compare the answer before and after adding a calibrated independent observation. |
| T14 | Coordinates, camera or drawing layout | **Does the same state look different after redraw?** Hold the underlying state fixed and change projection, scaling, layout or camera. Undo the map where possible and compare the recovered state with the original. Include a real input change as a control. |
| T15 | Overlap, recurrence or wave cancellation | **Do two matching observations hide different states?** Compare the full relevant state, such as position and velocity, complex amplitude and magnitude, or identities and memberships. For recurrence check the state, frame, time and numerical tolerance. |
| T16 | Frame changes and relabelling | **Does the specified transformation preserve the intended structure?** Apply the transformation and its inverse. Compare the predicted frame offset, mapped IDs or invariant. Recomputing a label-based relation can change the object, so test that case separately. |
| T17 | Display rounding | **Can a difference disappear and return?** Retain exact or bounded values and apply each rounding rule directly to them. Test a rounding boundary, a tie, a second rounding of printed text and any loss-and-return sequence. |
| T18 | Sampling, clocks and ordered steps | **Could a faster clock miss what a slower clock sees?** Hold the event fixed. Vary offset and rate independently, then change timestamp precision. Match against the event boundary and compare planned time with observed time. |
| T19 | Continuous boundaries and short events | **Could endpoints miss a crossing?** Test below, at and above the threshold. Look between samples for short intervals, tangent contacts or multiple crossings. Record isolation brackets, direction and coverage. Use a certificate when claiming a continuous count or uniqueness. |
| T20 | Finite truncation and numerical models | **Could the omitted part change the verdict?** Compare retained and omitted contributions. Refine the mesh, step, precision or band independently. For continuum claims, record the bound between samples and beyond the retained range. |
| T21 | Conserved or dissipated quantities | **Does the full equation agree even when a scalar balance passes?** Check residuals and component transfers with consistent units and signs. Try a zero-rate case and an interior case where an erroneous term is visible. |
| T22 | Candidate patterns and predictor claims | **Does the effect survive a new case and a matched control?** Freeze membership, thresholds, labels, score and test range before looking at reserved cases. Compare alternative labels or windows with the same population and report every failure. |
| T23 | Expensive or fast paths | **Is the speed change caused by different work?** Compare matched prepared inputs, execution path, early stops, outputs and both measurement orders. Record setup and end-to-end timing separately. |
| T24 | Interactive state and selection | **Can the display show the correct total with a stale selection?** Switch between equal-total cases in both orders. Change mode, reset and repeat after resizing. Check the actual identity, value, highlight and accessible state. |
| T25 | Painted chart geometry | **Can the readout stay correct while the plotted mark is wrong?** Derive the expected pixel or SVG position from raw values and axis bounds. Separately change the draw equation, label, event ID or transform. Probe both a sensitive case and a case below the available resolution. |
| T26 | Navigation, interaction and export | **Can a reviewer reach and replay the same case?** Exercise the normal entry, deep links, Back, reload, controls and export where offered. Check the exported values, legend, units and selected case against the active view. |
| T27 | Accessibility, layouts and environments | **Can the task be completed with the supported interaction modes?** Test keyboard focus, control names and announcements, small viewports, high zoom and a screen reader where relevant. Record each browser, platform or input mode actually exercised. |
| T28 | Reader understanding | **Can a fresh reader explain the claim and its limits?** Ask them to predict a result, explain their reasoning before feedback and state one inference the example supports. Score their response separately from the replay. |

Use layered verdicts for partial cases. A DOM reading confirms the captured DOM field. A geometry probe confirms the measured position at its recorded resolution. A reference calculation confirms the stated assumptions and quantity. An independent reader trial records what the participant understood.

For a short route through the list, see [testing interactive comparisons](TESTING-INTERACTIVE-COMPARISONS.md). It includes a worked sensitivity example and a control for missing cases across all environments.

## Existing Myco tools

| Task | Current tool | Evidence supplied by the project |
|---|---|---|
| Compare an exact procedure and its changed steps | [Myco Math](../myco-math/README.md) and [stage mutations](../myco-mutation/STAGES.md) | Inputs, units, expected intermediate values and the fault to exercise |
| Count paired change and compare case membership | [Myco Patterns](../myco-compare/PATTERNS.md) and [Lab case plan](../myco-lab/CASE-PLAN.md) | Stable IDs, group definitions, flags, baseline and expected population |
| Check observation ambiguity | [Myco Identifiability](../myco-identifiability/README.md) | Candidate readings, observed values and declared measurement rules |
| Isolate polynomial boundaries | [Myco Numerics polynomial crossings](../myco-numerics/POLYNOMIAL-CROSSINGS.md) | Polynomial or a justified representation, domain, tolerance and endpoint convention |
| Capture and verify browser outputs | [Myco Visual Capture](../myco-visual-verify/CAPTURE.md) and [Visual Verify](../myco-visual-verify/README.md) | Supported UI actions, case IDs, expected fields and a geometry observation when needed |
| Check the relationship between a claim and its evidence | [Myco Maths Claim Check](../myco-maths-claim-check/README.md) and [Myco Review](../myco-review/README.md) | Claim, checked range, source identities, evidence scope and independent verdict |

[Worked check for T09, T12 and T13](COMBINING-MEASUREMENTS.md) · Separate two sensors, try a copied channel and compare an existing record with a possible shared record.

[Sampling, rounding and live resizing](SAMPLING-AND-ROUNDING.md) · Test a difference that needs two changes to reveal it, then verify the selected item stays visible as the layout changes. Covers T12, T17, T18 and T24–T27.

## Candidate additions for shared tooling

1. **Review plan and Markdown handoff in Myco Review.** Use a project-owned plan to link case IDs, questions, trusted runners, assumptions, controls and required evidence. Export a short brief with optional hidden answers. Test a missing case across all environments and a stale result after an input change.
2. **Geometry observations for Visual Verify.** Accept project-supplied screen or SVG coordinates with units, device pixel ratio, explicit tolerance and a capture identity. Include an unchanged DOM value with a drawn offset, and an intentionally subpixel difference reported as unresolved.
3. **Mutation coverage and grouped disagreements.** For a set of declared cases, attach which checks rejected each altered fixture, why, and whether it ran. Summarise by group with witness IDs. Use the same cases with ordinary reports and withheld outcomes before sharing a generic acceptance claim.

The review plan and the evidence remain in the selected project. Shared tools define formats and comparisons. They can link to a project’s existing runner without executing commands supplied as review metadata.

## Paste into another session

> Pick the applicable test IDs. First record the claim, exact case, assumptions and independent expected outcome. Then run the normal path, check the observed result at each relevant layer and try one deliberate failure or counterexample. Keep failed attempts. Return one row per case with settings, expected result, observed result, control, verdict and local evidence. Mark missing cases and results below resolution explicitly. Read the project’s instructions before making changes.

## Basis for the list

Synthesised from independent reviews of an elliptic-curve mechanics demonstration, local factor and plotting checks, two graph-exposition worktrees, and a fluid-model atlas. The mathematical fixtures and their verification receipts belong to those projects. The master list preserves the transferable methods and their conditions.
