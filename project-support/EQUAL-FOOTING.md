# Equal-footing verification

**The same mathematical system can appear dramatically different depending on how its measurements are amplified and recorded.**

Require equal footing before drawing a direct comparison. Decide what is being compared, which intervention is allowed, what would refute the claim and how undecidable cases count. Keep observations, configuration and reports in the project using this guide.

## Match the six conditions

| Key | Condition | What to check |
|---|---|---|
| I | Inputs | Case identities and order, digest of the actual samples, preprocessing, baseline, seed, test split and starting state |
| P | Precision | Gain before conversion, dynamic range, clipping, quantization, noise, internal arithmetic, rounding and final display |
| D | Dimensions | Same available features, channels, coordinate frame, reference, labels and access to future data |
| T | Time | Sampling, alignment, traversal direction, window and complete runtime budget when relevant |
| U | Units | Same units, normalization, polarity, coordinate and basis conventions |
| E | Error | Same reference, tolerance, cost metric, denominator and treatment of ties, missing values and ambiguity |

Use a concrete explanation for an inapplicable field. An omitted setting is unknown. Verify that the running methods consumed the declared samples. Use independent targets outside the candidate inputs. For cost claims match resources and include acquisition, conversion, preparation and recovery. If one condition changes, run a new paired round at that setting. Where that condition is the intended intervention, say what changed and limit the conclusion to its effect. Keep unmatched results descriptive.

## Check recorded conditions

The optional [comparison checker](check-equal-footing.mjs) accepts a JSON file or standard input. It compares two or more distinct methods against a frozen plan. It treats object key order as immaterial and array order as significant. Use strings for precise numbers and digests. Keep method-specific details outside the common conditions. This checks the records only. It cannot establish that a sensor was calibrated, that an input digest is honest or that a scoring program used the right rule.

~~~json
{
  "plan": {"I":"cases A and B in order","P":"0.01 before scoring","D":"X,Y","T":"first 10 s","U":"metres","E":"absolute error at most 0.1 m"},
  "runs": [
    {"method":"baseline","conditions":{"I":"cases A and B in order","P":"0.01 before scoring","D":"X,Y","T":"first 10 s","U":"metres","E":"absolute error at most 0.1 m"}},
    {"method":"candidate","conditions":{"I":"cases A and B in order","P":"0.01 before scoring","D":"X,Y","T":"first 10 s","U":"metres","E":"absolute error at most 0.1 m"}}
  ]
}
~~~

From the Myco repository run `node project-support/check-equal-footing.mjs path/to/comparison.json`. Exit 0 means the recorded conditions match. Exit 1 means a mismatch. Exit 2 means invalid or incomplete input. Only a match allows a direct comparison to proceed. [Tests](check-equal-footing.test.mjs) use deliberate mismatches and a working control.

## Test what the measurement loses

1. **Preserve the original signal.** Save unrounded values and record the order of gain, sampling, quantization and display. Multiplying a recorded zero cannot recover discarded digits. Gains can amplify noise, saturate a sensor or favour one case. Choose the gain rule on development data and test both extremes on new data.
2. **Separate zero, unresolved and invalid.** A recorded zero may be a real zero, a small signal, cancellation, an insensitive channel or a failed sensor. Keep an explicit validity indicator. Check a known zero, a small positive and negative input, clipped values and disconnected channels.
3. **Reverse one sign or direction.** Speed, energy and intensity can hide signs. The slope on a drawing alone does not tell which way a point travels. Preserve time order or acquire an independent signed reference. A reference can fail at zero. Compare identical traces in opposite order.
4. **Compare representations on the same observations.** A matrix can represent a second-order tensor. A third-order product can retain a sign that a square loses. A mixed second-order term may already preserve it. Inspect which entries change under reversal and include a simple raw-value baseline. No transformation can recover a sign after both inputs have become identical.
5. **Enumerate alternatives when feasible.** Group possible states by their recorded outputs. Report the size and outcome range of each ambiguous group. For independent error bounds ±ε, two scalar predictions can share a reading if their separation is at most 2ε, including equality. Apply this to every observed channel. Correlated errors need a joint model. Pick an extra measurement that separates materially different outcomes.
6. **Challenge the reconstruction.** Change two inputs so the total stays fixed. Test a correct equivalent basis, a wrong identifier and an invalid observation. Forward and backward replay can return an incorrect starting state perfectly. Compare against a withheld measurement.
7. **Use AI to propose counterexamples.** Have a deterministic checker reproduce them. Preserve the failed hypotheses and test the selected rule outside the examples used to invent it. A classical readout effect alone provides no evidence for a quantum cause.

For example, signed inputs +0.008 and −0.008 round to the same numerical zero at one decimal place. Applying a gain of ten before rounding gives +0.1 and −0.1. Amplifying after rounding leaves both at zero. Treat this as an illustration under ideal noise-free conditions.

## When two explanations fit

- **Shape and direction.** The same curve can be traversed in either direction. Name the clock or ordered parameter. A turning point has zero instantaneous horizontal velocity. Use the local dynamics or ordered observations on either side to determine what follows.
- **Symmetry and repetition.** A squared projection can repeat twice in one full turn. Track one labelled point through a complete cycle and check a diagonal measurement. Equal projected values alone do not establish that the full state has repeated.
- **Totals and averages.** Matching total energy can conceal different velocities. With nonlinear response, applying a formula to an average can give a different answer from averaging individual responses. For example, the mean of squared readings exceeds the square of their mean by the population variance. Test that difference before introducing a hidden cause.
- **Measurement and mechanism.** Analogue and digital describe ways to represent a reading. Classical and quantum describe models of the underlying system. First reproduce the effect with the same sampling and recording process. For a physical explanation specify an observable on which the candidate models disagree and an uncertainty small enough to tell them apart.
- **Thresholds and predictions.** Record which thresholds were chosen after seeing a plot. A good reconstruction can still miss future events. Freeze the rule and test it on unseen examples, including difficult cases close to a boundary.

[Comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md) · [Projections and limits](PROJECTIONS-AND-LIMITS.md) · [Numerical patterns](NUMERICAL-PATTERNS.md)
