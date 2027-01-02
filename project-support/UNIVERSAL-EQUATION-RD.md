# Universal equations in physics

**Subject tags:** `mathematics`, `research-methods`, `evaluation`

The useful question is **universal over which systems, for which observable, and under which assumptions?** In physics, “universal equation” has several meanings. The word alone sets no acceptance standard.

| Meaning | What must be established |
| --- | --- |
| **Exact law on a declared domain** | The same relation follows for every admissible case, including the stated initial and boundary conditions. Prove it from the model assumptions or derive it from a justified theory. One admissible counterexample defeats an exact universal claim. |
| **Shared scaling law or universality class** | Different systems share a specified rescaled observable, exponent, or limiting function under defined conditions. State the scaling variables, allowable system-dependent factors, approach to the limit and failure cases. Wilson’s work on critical phenomena is a physical example. |
| **General-purpose approximation** | A mathematical construction can represent or approximate every member of a stated function class. Rubel’s universal differential equation shows this sense of universality. Predicting an unseen physical outcome also requires a rule that selects the solution from information available before the outcome. |
| **Unification of fundamental physics** | A framework would need to account for quantum matter and interactions and dynamical gravity in a common description. It must recover the verified predictions of existing theories in their regimes, resolve their overlap consistently, and produce quantitative tests that could distinguish it from alternatives. CERN lists gravity outside the Standard Model. Low-energy quantum gravity can be studied as an effective theory within its own regime. |

[Buckingham’s dimensional similarity paper](https://doi.org/10.1103/PhysRev.4.345) · [Wilson’s Nobel lecture](https://www.nobelprize.org/uploads/2018/06/wilson-lecture-2.pdf) · [Rubel’s universal differential equation](https://doi.org/10.1090/S0273-0979-1981-14910-7) · [CERN Standard Model](https://home.cern/science/physics/standard-model/) · [Donoghue on gravity as an effective theory](https://arxiv.org/abs/gr-qc/9405057)

## A goal a project can test

> Derive a single equation for a **named family** of physical systems. Specify the state, inputs, initial and boundary conditions, dimensionless groups and measurable outputs. Freeze the equation and parameter-setting rules before evaluating independent cases. Recover established results where the models overlap, bound or measure the prediction error on the declared domain, and publish the smallest case that would refute the claim.

Pick the strength of the claim before testing:

- **Exact mathematical claim.** State “for all” with the domain and hypotheses. Supply a derivation covering the whole domain. Use computation to verify the derivation on known cases, test the implementation and search for counterexamples.
- **Approximation over a finite regime.** Define the observable, error measure, tolerance, range and uncertainty budget. Use a justified bound for a whole-domain guarantee, or a declared evaluation plan for a finite empirical claim. Record whether a case is outside the model or simply unmeasured.
- **Physical law or broader unification.** Provide a consistent state and solution-selection rule, explain the known limits with the right parameters and conventions, and make a new prediction with a feasible discriminating observation. The breadth of the claim determines the evidence required.

NASA’s verification and validation distinction is useful here. Verification checks whether the stated requirements were met. Validation checks whether the result serves the intended use under realistic conditions. Recovery of a known limit is one check, and success outside the calibration data is another. [NASA verification](https://www.nasa.gov/reference/5-3-product-verification/) · [NASA validation](https://www.nasa.gov/reference/5-4-product-validation/) · [Max Planck Institute on the Newtonian limit](https://www.einstein-online.info/en/spotlight/postnewton/)

## Worked example · One equation for ideal oscillators

Start with an unforced, undamped Hooke oscillator, \(m\ddot x+kx=0\), \(m,k>0\). Set \(x=LX\) for \(L>0\), and let \(\tau=\sqrt{k/m}\,t\). Both terms are forces. In the new variables, both have common factor \(kL\), leaving

\[
\frac{d^2X}{d\tau^2}+X=0.
\]

With \(X(0)=X_0\) and \(X'(0)=V_0\), the solution is \(X=X_0\cos\tau+V_0\sin\tau\). This scaling covers every positive \(m,k,L\) in the stated model. The physical predictions still need the measured scales and the two initial conditions. If a viscous term \(c\dot x\) is present, the scaled equation has the additional term \(\eta X'\), where \(\eta=c/\sqrt{mk}\). With \(X=0\), \(X'=1\), and \(\eta=1/2\), the undamped residual \(X''+X\) is \(-1/2\). This is a concrete boundary on the original claim. [MIT Vibrations and Waves](https://ocw.mit.edu/courses/8-03sc-physics-iii-vibrations-and-waves-fall-2016/)

| Check | Evidence to retain |
| --- | --- |
| Units and scale | Show each term’s units and every conversion. Test different mass, stiffness and reference length with the same normalized initial conditions. |
| Initial and boundary data | Identify the supplied state and the resulting trajectory. Hold initial position fixed while changing initial velocity as a control. |
| Known solution | Compare numerical integration with the analytic solution in both position and velocity. Refine the time step and separately check the model residual. |
| Independent cases | Freeze the parameter rule before checking unseen systems, extreme allowed parameters and any claimed transition. Log exclusions and failed cases. |
| Conservation or dissipation | For the ideal oscillator \(E=(X'^2+X^2)/2\) is constant. The viscous variant gives \(E'=-\eta X'^2\), a different physical prediction. |
| Alternatives and falsification | At sample times 0, 1 and 2, an added term \(\varepsilon\,\tau(\tau-1)(\tau-2)\) vanishes. At 3 it equals \(6\varepsilon\). Exact agreement at the fitted points leaves a held-out difference. |

Run [the oscillator and falsification checks](evidence/universal-equation/check.py) with standard-library Python. The executable case comparison checks analytical scaling and a separate numerical integration. It uses synthetic inputs. The derivation supplies the exact scope for the ideal model.

For a project claim, use the [reproduction and independent checker workflow](REPRODUCTION-AND-INDEPENDENT-CHECKING.md) to pin and review the actual evidence.
