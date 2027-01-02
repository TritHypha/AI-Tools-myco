# RD-4133 · Particle fundamentals and tests

**Subject tags:** `mathematics`, `research-methods`, `evaluation`, `statistics`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Particle means a localized modeling object in classical mechanics, or a particle excitation with quantum properties in the appropriate theory. Introduce mass, charge, momentum, energy and spin. Elementary quarks and leptons differ from composite hadrons. The Standard Model describes strong, weak and electromagnetic interactions and includes the Higgs. For experimental claims record the measured proxy, calibration and reconstruction. Track, time of flight, deposited energy and missing momentum each constrain different things.

## Worked checks

In units c=1 the invariant mass of a system satisfies m²=(∑E)²−|∑p|². Two equal synthetic particles with (E,p)=(5,+3),(5,−3) have combined invariant mass 10. Turning the second momentum to +3 reduces it to 8 at the same total energy. Two photons of energy 3 each have pair mass 6 back-to-back and 0 when collinear in the same direction. Individual rest masses and system invariant mass are different quantities. Proton and neutron quark charge checks give +1 and 0 from uud and udd.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check.py)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Motion and classical momentum | Bench or toy calculation | Check velocity, impulse and momentum using a cart comparison. | An isolated equal-mass elastic collision exchanges velocities in one dimension. A sticking control changes kinetic energy. |
| Particle properties and families | Classification exercise | Classify electron, photon, proton, neutron and neutrino; name their observed or inferred properties. | Proton and neutron carry valence-quark combinations. The photon is an elementary gauge boson. Detector ionization is a proxy. |
| Relativistic energy and invariant mass | Numerical or public data | Sum calibrated four-momenta and compute m² from them. | Change the relative direction at fixed energies to separate total energy from invariant mass. Track units and measurement covariance. |
| Conservation laws | Worked event check | Audit charge and four-momentum before and after a specified process. | A charge mismatch rejects a fully specified channel. Incomplete visible balance can indicate unobserved particles or mismodelled measurements. |
| Matter waves and scattering | Model or published data | Compare momentum transfer and expected de Broglie scaling λ=h/|p|. | Doubling momentum halves wavelength. Change the model angle or detector alignment as a control. |
| Decay and uncertainty | Published or simulated event times | Fit N(t)=N₀exp(−λt) while accounting for background and counting variation. | Three half-lives from 800 give expected 100. Linear decrease fails across successive equal intervals. |
| Detection and reconstruction | Public detector data or labelled simulation | Cross-check charge sign, trajectory curvature and timing under a calibrated field. | Field or track-direction reversal changes the sign convention. Particle identification requires joint evidence. |
| Counting, background and calibration | Public data or computational | Compare a signal window with a background control and independently calibrated reference. | Distinguish observed count, expected background, uncertainty and look-elsewhere effects before assigning a peak. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-3711 · RD-3709 · RD-3739 · RD-4112 · RD-4113 · RD-4122

[CERN Standard Model](https://home.cern/science/physics/standard-model/) · [CERN detector measurements](https://home.web.cern.ch/science/experiments/how-detector-works/) · [Particle Data Group kinematics](https://pdg.lbl.gov/2021/reviews/rpp2021-rev-kinematics.pdf) · [OpenStax particle conservation](https://openstax.org/books/university-physics-volume-3/pages/11-2-particle-conservation-laws) · [OpenStax decay](https://openstax.org/books/university-physics-volume-3/pages/10-3-radioactive-decay)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Particle fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
