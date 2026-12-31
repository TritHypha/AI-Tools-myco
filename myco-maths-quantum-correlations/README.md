# Myco Maths Quantum Correlations

One offline checker for an explicit two-setting, two-outcome probability model. Run `myco-maths-quantum-correlations --example`. Save a plan under `.myco-records/maths-quantum-correlations.json`. Run `myco-maths-quantum-correlations PROJECT [--json]`. Results and input digest go to `.myco-hub/maths-quantum-correlations/latest.json`.

```json
{"schema":1,"cases":[
  {"id":"ideal","kind":"bell","angles":[0,90,45,-45],"visibility":1},
  {"id":"hypothetical","kind":"pr"},
  {"id":"local","kind":"table","rows":[[1,0,0,0],[1,0,0,0],[1,0,0,0],[1,0,0,0]]}
]}
```

Use 1 to 64 unique cases. Angles in degrees are the four Bloch directions A0, A1, B0, B1 in a common real plane. Each lies between −360 and 360. The defaults shown use a Bell state $(|00\rangle+|11\rangle)/\sqrt2$. The joint probabilities are squared amplitudes in rotated real bases. A PR box is a hypothetical comparison outside the quantum set. Both generated cases accept visibility 0 to 1 for a mixture with uniform noise.

Supply probability rows ordered by settings 00, 01, 10, 11. Columns are outcomes ++, +−, −+, −−. The command checks nonnegativity, normalisation, both parties' marginal invariance and $S=E_{00}+E_{01}+E_{10}-E_{11}$. A fixed absolute tolerance of 1e−12 applies to sums and comparisons. All 16 deterministic local assignments are enumerated. The checker tests a single CHSH orientation. Passing that inequality is insufficient to establish model membership. Exit 0 indicates valid rows with consistent marginals, 1 signals marginal dependence, 2 indicates invalid data. Values over the quantum bound can be intentional. A probability table is required. Experimental counts need a separate statistical analysis.

[Original inequality](https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.23.880) · [Quantum bound](https://www.ma.huji.ac.il/~ohadfeld/Tsirelson/download/qbell80.pdf) · [Hypothetical correlations](https://arxiv.org/abs/quant-ph/9508009)
