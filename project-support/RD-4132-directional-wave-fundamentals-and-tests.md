# RD-4132 · Directional wave fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `evaluation`, `geometry`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Fix a right-handed coordinate frame and state the phasor convention. With Re{A exp[i(k·r−ωt)]} and ω>0, k points in the phase-normal direction. Phase advance, packet or group velocity ∇ₖω, and measured flux answer different questions. They coincide in simple nondispersive isotropic media when a single outgoing propagating mode is present. In multimode, dispersive, anisotropic or near-field regimes validate each observable separately. Polarization describes orientation of the field and is a separate measurement from propagation direction.

## Worked checks

For λ=1 and calibrated samples at x=0, λ/4 and λ/2, the complex fields exp(±i2πx/λ) give (1,i,−1) and (1,−i,−1). Every amplitude agrees, and a half-wavelength baseline aliases the two phases. The quarter-wave baseline separates them. For counterpropagating waves on the same ideal one-dimensional port, calibrated equal-impedance flux is proportional to |A₊|²−|A₋|². At (1,1/4) that is 15/16 and at equal amplitudes it is zero. For the illustrative anisotropic law ω=√(4kₓ²+kᵧ²), k=(1,1) gives group velocity (4,1)/√5, which is oblique to the phase normal.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Sign convention and reference frame | Exact paired-model control | Reconstruct exp[i(kx−ωt)] and exp[i(−kx−ωt)] on the same positive-frequency branch. | Reversing baseline orientation reverses the signed phase gradient. Preserve physical direction when relabelling the axes consistently. |
| Signed baseline phase | Bench or model | Measure calibrated complex cross-phase at known sub-half-wavelength baselines. | Positive and negative model phases separate. A λ/2 baseline and intensity-only measurement fail the synthetic directional test. |
| Spatial aliasing and wrapping | Model and calibration | Use a short baseline or multiple baselines with phase unwrapping and a spatially oversampled check. | Two directions or wavenumbers can share wrapped measurements. Keep multiple candidates until a baseline resolves them. |
| Phase versus group motion | Packet recording or model | Track phase fronts and envelope peaks independently for a narrowband packet. | Phase velocity uses ω/|k|. Group velocity uses the derivative or gradient. Broad packets can reshape, so a peak is a conditional indicator. |
| Net flux versus standing field | Bench or calculation | Compare pressure and particle velocity in acoustics or electric and magnetic fields in electromagnetism. | Opposing components can cancel net average flux while the local field is large. Reverse the observation normal as a sign control. |
| Boundary direction and reflection | Bench or model | Compare incident and reflected phase and port flux with the boundary normal stated. | Reflection reverses the relevant normal component. Treat a reflected component separately from a reversed source. |
| Array direction and ambiguity | Synthetic or calibrated dataset | Fit known source direction, then test an opposite or mirror direction and an off-axis holdout. | A planar or linear aperture can leave a directional ambiguity under symmetry. Report the feasible directions or uncertainty. |
| Polarization and helicity convention | Bench or model | Hold k fixed and rotate or reverse field orientation; rotate the detector frame consistently. | The polarization reading changes under the stated convention. A polarization label alone leaves wave direction unresolved. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-1029 · RD-4107 · RD-4109 · RD-4110 · RD-4122

[OpenStax traveling waves](https://openstax.org/books/university-physics-volume-1/pages/16-1-traveling-waves) · [MIT Vibrations and Waves](https://ocw.mit.edu/courses/8-03sc-physics-iii-vibrations-and-waves-fall-2016/) · [OpenStax electromagnetic energy transport](https://openstax.org/books/university-physics-volume-2/pages/16-3-energy-carried-by-electromagnetic-waves) · [MIT wave motion and dispersion](https://ocw.mit.edu/courses/12-802-wave-motion-in-the-ocean-and-the-atmosphere-spring-2008/) · [MIT Signals and Systems](https://ocw.mit.edu/courses/res-6-007-signals-and-systems-spring-2011/)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Directional wave fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
