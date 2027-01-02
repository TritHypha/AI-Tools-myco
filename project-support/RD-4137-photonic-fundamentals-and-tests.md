# RD-4137 · Photonic fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `evaluation`, `photonic`, `analogue-photonics`, `photonic-computing`, `quantum-photonics`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Photonic systems use light fields and optical components. Classical analogue photonics manipulates field amplitude, phase, polarization or spectrum. Photonic computing adds an explicit information encoding, physical operation and decoded output matched to a task. Quantum photonics involves quantum optical states, quantum transformations or measurements with the corresponding evidence. These categories can overlap when separate requirements are demonstrated. A photonic waveguide or classical interference result does not by itself identify a computation or establish quantum statistics.

## Worked checks

For a balanced lossless splitter use B=(1/√2)[[1,i],[i,1]]. Check B†B=I and launch one port into B diag(1,e^{iφ}) B. At phases 0 and π the bright port switches, and total normalized power stays one. Power transmission 1/2 gives insertion loss −10 log₁₀(1/2)=3.0103 dB. Two indistinguishable single photons at separate inputs have coincidence amplitude B₀₀B₁₁+B₀₁B₁₀=0. Distinguishable photons instead add the two outcome probabilities, giving 1/2. These are ideal device calculations with separate classical and quantum observables.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Classical optical fields and polarization | Bench or model | Test free-space propagation, analyzer transmission and power normalization. | Calibrated analyzer response follows the chosen field model. Unit conventions and detector linearity enter the result. |
| Guides, modes and resonance | Bench or simulated transfer | Sweep frequency or wavelength, characterize supported modes and compare a control geometry. | Separate effective phase index, group delay and loss. Mode or resonance labels require a measured transfer response or solver evidence. |
| Loss, extinction and crosstalk | Bench | Measure through and leakage ports against input and reference traces. | Use power dB with a stated reference plane. Separate coupling, propagation and detector floors. Lost power cannot be inferred from only a normalized output. |
| Interference and coherent transfer | Bench or unitary model | Sweep Mach–Zehnder phase and check both outputs at 0 and π. | Ideal complementary ports swap. Unequal arm loss or detector gain can reduce visibility and must be measured. |
| Encoding and computation | Task-level numerical or hardware | Define input map, physical operator and decoded result, then verify held-out vectors and cross-port transfer. | An image or fringe alone leaves the computed map unresolved. Report full transfer, gain, readout normalization, dynamic range and error budget. |
| Signed values and trit readout | Classical-photonic model | Treat a signed value as a calibrated differential reading I₊−I₋ and exchange the two ports. | The synthetic 0.6−0.2 gives +0.4; exchange gives −0.4. Noise near threshold gives unresolved rather than a forced logical value. |
| Quantum source and detector | Calibrated quantum-optics measurement | Record timing, background, heralding and second-order correlation at zero delay. | Sub-Poissonian or antibunching claims depend on calibration, coincidences and detector model. Brightness is a different observable. |
| Two-photon interference | Quantum model or published experiment | Compare overlap and distinguishable or delayed controls at a balanced splitter. | The ideal Hong–Ou–Mandel coincidence changes from 1/2 to 0. Record raw coincidence and control rates, loss, accidentals and uncertainty with measured visibility. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-1027 · RD-1031 · RD-3841 · RD-4090 · RD-4109 · RD-4110 · RD-4112

[MIT Optics](https://ocw.mit.edu/courses/2-71-optics-spring-2009/) · [MIT Fundamentals of Photonics](https://ocw.mit.edu/courses/6-974-fundamentals-of-photonics-quantum-electronics-spring-2006/) · [OpenStax Maxwell equations](https://openstax.org/books/university-physics-volume-2/pages/16-1-maxwells-equations-and-electromagnetic-waves) · [Clements et al. optical interferometer design](https://arxiv.org/abs/1603.08788) · [Hong, Ou and Mandel original experiment](https://pubmed.ncbi.nlm.nih.gov/10035403/)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Photonic fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
