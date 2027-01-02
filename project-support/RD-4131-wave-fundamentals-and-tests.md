# RD-4131 · Wave fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `evaluation`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Describe a wave by its field, medium or domain, source, initial and boundary conditions, and measured observable. For a harmonic traveling wave, f=1/T, λ=2π/|k| and phase speed magnitude fλ. The linear, uniform, lossless one-dimensional scalar equation is uₜₜ=c²uₓₓ. Both u(x,0) and uₜ(x,0) matter. Mechanical waves require a medium. Electromagnetic plane waves can propagate in vacuum. Superposition applies to linear field equations in their validity regime.

## Worked checks

Take c=6 m/s and f=3 Hz, so λ=2 m, k=π rad/m and ω=6π rad/s. Differentiating cos(kx−ωt+φ) twice gives uₜₜ=−ω²u and uₓₓ=−k²u, with equal residual terms. At a 0.1 s delay, the same phase is 0.6 m farther along +x. Unit coherent amplitudes give intensities 4 and 0 for phase differences 0 and π. For a fixed–fixed 3 m string with wave speed 6 m/s, the mode frequencies are 1, 2 and 3 Hz. A boundary change alters the allowed modes.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Field, frequency and wavelength | Bench or recorded traveling pulses | Measure repeated crest spacing and crest arrival at calibrated positions. | Check distance, time and phase convention against c=fλ. Keep source motion and medium motion separate. |
| Wave equation and initial data | Analytic and numerical | Use a sinusoidal exact solution and two initial velocities on the same displacement field. | The initial snapshots match and subsequent solutions differ. Verify full residual and boundary data. |
| Transverse and longitudinal motion | Bench or animation model | Compare the direction of local displacement with propagation direction. | String deflection and compression-wave particle displacement have different orientations. Track labelled particles. |
| Linear superposition and interference | Bench or analytic | Sweep relative phase with matched amplitudes, and repeat at unequal amplitudes. | Coherent field amplitudes add first. Incoherent average powers lack stable phase cross terms. |
| Standing modes | Bench or model | Map nodes and peaks under two stated endpoint conditions. | At fixed ends reflect the proper sign and identify mode spacing. A changed boundary defeats the old mode formula. |
| Reflection, refraction and loss | Bench or model | Compare pulse timing and reflected phase at a verified boundary, with a reference path. | A constrained fixed string end reverses displacement. Keep spreading, absorption, coupling loss and reflections distinct. |
| Damping and attenuation | Bench or model | Fit amplitude versus distance and compare squared amplitude under the same impedance. | Amplitude exp(−αx) gives intensity exp(−2αx) in the stated model. Excess loss from geometry requires its own estimate. |
| Dispersion and Fourier sampling | Analytic or dataset | Reconstruct known components and vary record duration and sample rate. | Aliased signals can fit identical samples. For real cosines at 100 Hz sampling, 90 Hz folds to 10 Hz. Add oversampled reference. |
| Energy transport and units | Bench or model | Measure an appropriate flux independently of the displacement display. | A nonzero standing-wave amplitude can coexist with zero mean net flux. Use the conjugate field pair for the medium. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-1028 · RD-4088 · RD-4107 · RD-4110 · RD-4122

[OpenStax traveling waves](https://openstax.org/books/university-physics-volume-1/pages/16-1-traveling-waves) · [OpenStax wave interference](https://openstax.org/books/university-physics-volume-1/pages/16-5-interference-of-waves) · [OpenStax standing waves](https://openstax.org/books/university-physics-volume-1/pages/16-6-standing-waves-and-resonance) · [MIT Vibrations and Waves](https://ocw.mit.edu/courses/8-03sc-physics-iii-vibrations-and-waves-fall-2016/) · [MIT Signals and Systems](https://ocw.mit.edu/courses/res-6-007-signals-and-systems-spring-2011/)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Wave fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
