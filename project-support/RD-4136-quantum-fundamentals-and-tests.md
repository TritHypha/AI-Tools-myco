# RD-4136 · Quantum fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `quantum-computing`, `evaluation`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Use state vectors for pure states and density operators for mixtures and subsystems. Amplitudes can be complex. Born probabilities depend on the chosen measurement, and unitary evolution preserves inner products and norm for a closed system. Entangled joint states can show correlations unavailable from a mixture in the measured settings. General evolution and measurements may require channels and measurement operators. Keep the circuit model, preparation, measurement basis and noise model explicit.

## Worked checks

The state (3/5,4/5) gives probabilities (9/25,16/25) in the computational basis. Hadamard sends |0⟩ to |+⟩ and a second Hadamard restores |0⟩. The minus-state has the same computational populations as the plus-state but a second basis distinguishes it. For (|00⟩+|11⟩)/√2, computational probabilities equal those of the diagonal mixture of 00 and 11, while ⟨X⊗X⟩ is 1 versus 0. Each single-qubit reduced density operator has purity 1/2. This is a basis-sensitive coherence calculation rather than a laboratory certification.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Preparation and normalization | Analytic or calibrated circuit | Normalize the input and test probabilities in the declared basis. | The total probability is one; global phase leaves probabilities invariant. |
| Relative phase and superposition | Gate model or experiment | Compare plus and minus states in the Z basis, then in the X basis. | Equal Z populations coexist with distinguishable X results. The second basis is a control for relative phase. |
| Unitary evolution and reversibility | Numerical or circuit model | Apply a unitary and its inverse to several reference states and check norm and overlap. | Hadamard squared is identity. One reference vector can miss a wrong operator. |
| Bound states and quantization | Analytic or spectroscopy data | Use a simple infinite well or known line spectrum and test boundary conditions. | The ideal well energies scale as n². A nonzero endpoint violates the stated eigenproblem. |
| Observables and uncertainty | Analytic or sampled model | Measure an eigenstate with a matching and a noncommuting observable. | Variance can vanish for one observable and remain nonzero for another. State and preparation order matter. |
| Mixtures, coherence and tomography | Synthetic or calibrated counts | Compare a pure superposition to its dephased mixture and hold out a complementary basis. | Check positivity and trace one of the reconstructed density matrix, and estimate uncertainty in held-out predictions. |
| Entanglement and Bell tests | Circuit and published experiment | Use joint setting-resolved counts and the stated CHSH sign convention. | A Z-only correlation can be classical. Bell claims require the actual settings, trial definition and statistical analysis. Ideal quantum CHSH can reach 2√2. |
| Open systems and readout | Model or device record | Check relaxation, dephasing, and readout errors with suitable repeated reference circuits. | Compare raw and corrected counts, shot uncertainty, calibration variation and sensitivity to the noise assumption. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-2536 · RD-2544 · RD-2480 · RD-3841 · RD-4112 · RD-4122

[MIT Quantum Physics I](https://ocw.mit.edu/courses/8-04-quantum-physics-i-spring-2016/) · [IBM quantum information course](https://docs.quantum.ibm.com/learning/courses/basics-of-quantum-information) · [Hensen et al. original Bell experiment](https://arxiv.org/abs/1508.05949) · [Particle Data Group kinematics](https://pdg.lbl.gov/2021/reviews/rpp2021-rev-kinematics.pdf)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Quantum fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
