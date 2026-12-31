# Photonics measurement examples

Run `myco-maths-domain-photonics --example`. Put a schema 1 JSON plan with 1 to 64 cases under `.myco-records/maths-domain-photonics.json` in a project. Run `myco-maths-domain-photonics PROJECT`. A successful calculation records the plan digest and results under `.myco-hub/maths-domain-photonics/latest.json`. Exit 2 indicates invalid data or failure.

Use a distinct lowercase ID for each case. Use compatible units throughout one case. The examples use dimensionless values.

- **analogue** takes a real amplitude A and a real reference R. Intensity A² loses polarity. Differencing the two ideal outputs (R + A)² and (R − A)² gives 4RA. The implementation uses the algebraic product. A zero reference gives no sign information. This is one real component. See [MIT on homodyne detection](https://ocw.mit.edu/courses/8-422-atomic-and-optical-physics-ii-spring-2013/8ca7d6c02df88b389e856ddb16800e38_MIT8_422S13_homodyne_notes.pdf).
- **digital** takes a signed value, positive gain, positive step and positive limit. Gain comes first. Clip to the symmetric limit, then round the magnitude to the nearest step with exact halves away from zero. A code of zero has unresolved sign. The limit must cover an integral number of steps. The arithmetic is binary64. Test ties near actual conversion boundaries.
- **photon-number** takes a finite normalized probability vector starting at zero photons. It returns the mean, the factorial moment E[n(n−1)] and its ratio to the squared mean. The ratio is undefined for vacuum. A single photon and an equal mixture of vacuum and two photons have the same mean but different ratios. This second moment does not uniquely identify a state. See [Grünwald on interpreting the second-order correlation](https://arxiv.org/abs/1711.05897).

Analogue and digital describe the readout. Photon statistics describe another aspect of the system. These examples exercise distinct calculations. They do not rank technologies, process detector events or establish that a real source has quantum behaviour.

[Periodic controls and mutation tests](../myco-maths-watch/README.md)
