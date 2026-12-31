# Myco Maths Theories

Use `myco-maths-theories --example` for a plan and `myco-maths-theories .` to check hypotheses against [Myco Maths Simulation](../myco-maths-simulation/README.md). Store the following pattern in `.myco-records/maths-theories.json`. Reference each case from `maths-simulation.json` at most once.

```json
{"schema":1,"tests":[{"case":"unit-spring","checks":[
  {"id":"energy","lhs":"energy","rhs":"initialEnergy","tolerance":0.000002},
  {"id":"split","lhs":"energy","rhs":["add","kinetic",["add","potential","bond"]],"tolerance":1e-10}
]}]}
```

Each expression is a finite number, variable or [operator, left, right] tree. Operators are `add sub mul div`. Variables are `time meanX meanV meanA varianceX varianceV thirdX totalMass kinetic bond potential energy initialEnergy`. Means and central moments are mass weighted. Energy variables are totals. Potential is the negative integral of the acceleration polynomial from zero, weighted by mass. No arbitrary code execution. The limit is 32 cases, 16 checks and 512 expression nodes per case, with maximum depth 16 from root depth zero.

The finest time grid includes both endpoints. Each check records peak absolute discrepancy, earliest peak, number of tolerance exceedances, first failure and first return to tolerance. Steps begin at zero. Exit 0 means within the supplied tolerances, 1 indicates review including simulation findings, 2 indicates invalid data or failure. `--json` gives the report saved to `.myco-hub/maths-theories/latest.json`. Use at least one intentionally false control. A numerical pass has finite scope. Compare independent methods and derive identities separately.
