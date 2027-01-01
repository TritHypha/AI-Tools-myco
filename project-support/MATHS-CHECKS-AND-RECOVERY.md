# Mathematical checks and recovery

[Reusable audit prompt](MATHS-VERIFICATION-PROMPT.md) · [Myco Monitor](../myco-monitor/README.md) · [Readiness](MATHS-AND-TOOL-READINESS.md) · [Equal footing](EQUAL-FOOTING.md)

A result that changes in only one direction can come from the model, the calculation or the observation. Test each explanation separately. A result that later returns to tolerance may conceal an earlier failure. Keep the first fault and recovery.

## How to make an independent check

1. Specify inputs, domains, units, representation, seed, initial state, stopping rule and acceptable error. Freeze what would reject the claim. Compare the same quantity at the same physical or logical time.
2. Derive a second route from a definition, identity or limiting case. Two wrappers over a single numerical library share failure modes. Record each common input and engine.
3. Record named values between stages. Include exact file and function or line, row ID, type, formula, producer, dependencies, consumers, branch, observed and expected values, bound, verdict and hashes. Explain the coverage denominator. Compare traced and untraced outputs before trusting the trace.
4. Introduce one controlled error at a time in memory or a private fixture. Change one sign, coefficient, index, unit, rounding rule, denominator or identifier. A successful negative control fails for the predicted reason at the predicted stage. Restore and replay.
5. Separate exact arguments, bounded computations, numerical comparisons and hypotheses. Freeze exploratory choices before a fresh test. Keep failures, excluded cases, unknowns and copies of source identities.

## Mathematics behind the diagnostics

| Question | Calculation | Common trap |
|---|---|---|
| Is the discrepancy directional? | For right reference y and left candidate x, set d = y − x. Report signed sum S = Σd, absolute sum A = Σ abs(d), peak M = max abs(d), number of nonzero rows and first nonzero row. Positive total P = (A + S)/2 and negative magnitude Q = (A − S)/2. | S = 0 may conceal equal errors of opposite signs. Verify A ≥ abs(S), M ≤ A and A and S have the same parity for integer rows. |
| Does a weak contribution matter? | For sampled rate f, approximate its accumulated effect by Σ fᵢ Δtᵢ. Compare positive and negative integrals separately against the change of the state. For a periodic velocity v, ∫a dt = v(T) − v(0) = 0. | A peak alone omits duration. Force direction and velocity direction are independent. Energy uses work ∫F dx, while impulse uses ∫F dt. |
| Did sampling add a bias? | For n unique equally spaced periodic samples of mean μ, counting the first once more changes the mean by (f₀ − μ)/(n+1). Shift the start, drop the repeat or use endpoint half weights. | A duplicated extremum gives a preferred sign. For nonuniform data weight by the actual intervals. |
| Did a projection hide a difference? | For an orthogonal change of axes, trace(RΣRᵀ) = trace(Σ). At 45°, variance is (Vₓ + Vᵧ)/2 + covariance. Check the sum and the diagonal independently. | Two equal marginal variances can conceal different covariances. A conserved scalar can coexist with different trajectories. |
| Is a discrepancy numerically important? | With preselected tolerances accept abs(x − y) ≤ a + b abs(y). For certified enclosure [l,h] require both ends to support the decision, including ties. For a tail with first bound B and ratio at most q < 1 use B/(1 − q). | Rounded matches can come and go. A displayed match alone does not bound an unseen tail. Near zero choose a meaningful absolute tolerance. |
| Did the checker miss an intermediate fault? | Flag the first and last failing rows and each pass → fail → pass sequence. Check each local identity as well as the final sum. A signed total can be restored by a second bug. | A sample count measures observations. It does not count distinct variables or establish continuous coverage. |
| Does the rule predict a new case? | Compare exact hits, mean absolute error Σ abs(d)/n, target recall TP/(TP+FN), and precision TP/(TP+FP). Report undefined ratios explicitly. Use a frozen baseline and unseen groups. | A frequent class can dominate accuracy. A rule fixing parity leaves alternatives differing by two. Repeated samples of one object do not create independent observations. |

## Use Myco within its limits

Check the current checkout and CLI help. Availability can differ across machines. Start with Maths Watch for the checkers, Math for exact steps, Numerics and Trace for error bounds, and Monitor for ordered integer pairs. If the Evidence CLI is available, readiness, fields, domains, theorem, artifacts, transfer, reduce, decision and backend each have different contracts. Verify the selected plan, executable, source hashes and controls. An optional engine that was skipped remains untested. A disassembly marks potential spills. A transfer receipt compares supplied observations. Neither establishes performance on a second machine.

Use CPU integer or rational references when suitable. For integer device reductions with n ≤ 100000 and each input at most 2³²−1, the total absolute difference is at most n(2³²−1) < 2⁴⁹. A 64-bit signed accumulator suffices. Compare every reported reduction and inject a known fault. Preserve full row comparisons where correctness matters, since different arrays can have identical aggregates. Keep exact decimal text, proof execution and floating-point error analysis separate from that device test. Use a second physical machine before making a portability claim.

Review any cache at the time of use. A timestamp cannot establish mathematical correctness. Compare source, plan, data, tool and engine identities and retain the last failure even when the next sample passes.
