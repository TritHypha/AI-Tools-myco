# RD-4134 · Entropy fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `statistics`, `evaluation`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Thermodynamic entropy is a state function with SI unit J/K. For reversible heat transfer dS=δQ_rev/T, while an entropy balance uses transfer plus production. Boltzmann entropy k_B ln Ω applies to equal-weight microstates in its specified ensemble. Shannon entropy H₂=−∑p log₂p concerns a distribution of outcomes and is in bits. For a quantum density operator, von Neumann entropy is the Shannon entropy of its eigenvalues. A measurement distribution can have a different entropy from the state. Single-draw min-entropy −log₂(max p) measures a distinct feature and does not by itself characterize a time series.

## Worked checks

Transfer 60 J from a 600 K reservoir to a 300 K reservoir. Their entropy changes sum to −60/600+60/300=+0.10 J/K. Reversing that stand-alone transfer gives −0.10 J/K, rejecting it as an autonomous process under these assumptions. One fair bit gives 1 bit; two independent fair bits give 2, whereas a perfectly correlated fair pair has the joint distribution (1/2,0,0,1/2) and entropy 1. For p=(3/4,1/4), H₂≈0.81128 and H_min≈0.41504 bits. Changing only measurement basis can make a pure qubit yield one bit without adding von Neumann entropy to the state.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Entropy balance and sign | Analytic or recorded calorimetry | Compute every included entropy-transfer contribution and compare the process with its reverse. | The isolated total production is nonnegative under the model. A missing reservoir or work term changes the balance being tested. |
| Reversible reference path | Analytic | Compare two routes between the same equilibrium end states using reversible accounting. | State difference agrees. The irreversible heat divided by an arbitrary mean temperature may differ. |
| Microstates and units | Enumeration | Count equal-weight states before and after doubling multiplicity. | ΔS=k_B ln 2 for a twofold multiplicity increase. Preserve the macrostate constraints and ensemble. |
| Shannon entropy | Exact model or sample audit | Compare deterministic, biased, and fair distributions. | At a fixed two-symbol alphabet the fair distribution has the greatest H₂. Treat p=0 terms by continuity. |
| Dependence and joint entropy | Exact model | Compare two independent fair bits with two identical fair bits. | Both marginals are fair while the joint entropies differ. Shuffle and paired comparisons measure different dependence structures. |
| Cross-entropy and divergence | Exact or statistical model | Compare P=(3/4,1/4) with itself and with uniform Q. | D(P∥Q)=1−H₂(P)>0; self-comparison gives 0. Keep order, support and log base explicit. |
| Quantum state and measurement | Density-matrix example | Compare a coherent pure state with an equal classical mixture in two bases. | Pure-state eigenvalue entropy is zero. Individual basis frequencies alone can leave the models indistinguishable. |
| Estimated entropy and provenance | Statistical validation | Report sampling model, alphabet, confidence method, dependence checks and allowed use. | Low-count plug-in estimates can be biased. Uniform-looking marginals or compression alone do not certify an entropy source. Use the applicable SP 800-90B process for that purpose. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-3982 · RD-4086 · RD-4108 · RD-4112 · RD-4122

[OpenStax entropy](https://openstax.org/books/university-physics-volume-2/pages/4-6-entropy) · [MIT statistical physics](https://ocw.mit.edu/courses/8-044-statistical-physics-i-spring-2013/) · [Shannon’s original information theory paper](https://people.math.harvard.edu/~ctm/home/text/others/shannon/entropy/entropy.pdf) · [NIST SP 800-90B](https://csrc.nist.gov/pubs/sp/800/90/b/final)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Entropy fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
