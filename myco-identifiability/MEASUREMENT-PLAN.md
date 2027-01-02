# Myco measurement planning

Use `myco-measurement-plan` to decide which readings can distinguish named alternatives, how a shared failure changes the answer and which alternatives still fit an observed report. The planner works offline. It uses the same exact decimal intervals as [Identifiability](README.md).

## Example

Create `measurement-plan.json` inside the project's `.myco-records` folder. The signed display and the absolute display both depend on the same encoder.

~~~json
{
  "schema": 1,
  "records": [{
    "id": "travel",
    "faults": 1,
    "channels": [
      {"id":"speed","source":"encoder","cost":1},
      {"id":"velocity","source":"encoder","cost":2},
      {"id":"camera","source":"video","cost":3},
      {"id":"gate","source":"timer","cost":4}
    ],
    "hypotheses": [
      {"id":"left","values":["2","-2",["-2.1","-1.9"],"-2"]},
      {"id":"right","values":["2","2",["1.9","2.1"],"2"]}
    ],
    "observed": ["2","2","-2",null]
  }]
}
~~~

From the Myco directory run `node myco-identifiability/measurement-cli.mjs PROJECT --json`. The installed command is `myco-measurement-plan PROJECT`. Replace PROJECT with the project directory. A successful run saves `latest.json` with the input digest in the `measurement-plan` subfolder of that project's `.myco-hub` cache. Myco Hub shows a summary and flags changes to the input file. The library export `planMeasurements` from `myco/measurement-plan` returns one result without file access. The planner does not run measurements.

The cheapest design guaranteed to separate this pair with one arbitrary source fault is velocity, camera and gate at total cost 9. The supplied report lacks the gate reading. It leaves both alternatives possible, because each conflicts with only one source. Rerun with a gate reading of −2 to resolve this report as left under the declared fault model.

## Contract and interpretation

- Use 1–12 channels with unique names and 2–256 named hypotheses. Cost is an integer from 1 through 1,000,000,000 in a common unit. It is charged per channel. Cost ties prefer fewer channels. All optimum ties are counted and up to eight are shown.
- Supply one reading per channel in order. Use exact ordinary decimal strings up to 192 characters, closed endpoint pairs of such strings or `null`. Touching intervals overlap. A missing prediction allows any reading and cannot distinguish that pair on that channel. A missing observation supplies no contradiction. Units, normalization, coordinate conventions and calibration are the caller's responsibility.
- Group channels by the failure they share. The default `faults` is zero. Under a budget of f arbitrary bad sources, a cross-hypothesis distinction survives if at least 2f+1 different sources have disjoint predictions. A common corrupted report can hide at most f disagreements on each side. Conversely, at most 2f disagreements can be split between two fault sets, filling all other coordinates from overlaps. This assumes independent coordinate choices within each box and any readings from each faulty source.
- `byDistance[d]` counts pairs separated at d distinct sources. `single` gives raw distinctions before faults. `minimum` preserves every pair guaranteed by the complete design. It can cover only part of the problem. Inspect `unresolved` and `separatesAll`. When no pair is guaranteed, the minimum is null. Up to eight unresolved pairs include the additional source count required.
- The optional `observed` array is assessed separately. The report retains **every** hypothesis with at most f conflicting sources. States are unmeasured, inconsistent, unique or ambiguous. A unique result only applies among the supplied alternatives. The design guarantee presumes actual point readings of all selected channels. Missing or coarsened observations may still leave an ambiguity.
- The tool does not establish independence, provenance, truth, prior probabilities or affordability of an acquisition. Never classify two formulas computed from the same input as independent evidence simply because they have different names. A channel list with shared setup costs or correlated errors beyond the declared groups needs an explicit model.

Run `node --test myco-identifiability/measurement-plan.test.mjs` from the shared root. The suite includes exhaustive binary reports and fault assignments, ties, missing observations, touching intervals, large integers and preservation of an existing project report on failure.
