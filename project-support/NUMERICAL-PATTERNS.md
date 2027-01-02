# Checking repeated values, prime indices and π

Use this when a recorded calculation levels off, appears periodic, crosses a boundary or gives the same answer for several inputs. Pick tests that follow from the project model. The shared installation supplies the commands. Keep inputs and generated reports in each project's own folder.

## Establish the question first

- Save ordered, unrounded observations as decimal strings along with their units, precision, reference origin and rounding rule. Distinguish a term, sample or iteration from physical time. Retain the data that existed before a suspected pattern was selected.
- Separate the first match, first loss, return, start of the final matching run and first enclosure with one rounding. Treat a last-sample comparison as retrospective. A finite run cannot establish convergence.
- If the display counts all lower precisions, show each requested precision separately too. Directly round each endpoint at each precision. Avoid rounding an already rounded string again. Move a test interval across a midpoint without changing its width.
- For a predicted geometric width W, set q from the model before looking at observations. Plot W(n) / (q × W(n−1)) against 1. Test the absolute level and the centre separately. Doubling all widths can fool the ratio. Translating an interval can fool both width tests. Reject ratios with zero denominators. Keep endpoint resolution and a justified tolerance visible.
- Test alleged repetition on increments, including zero steps. Specify start, stop, lag range, and the minimum number of cycles. Exclude deliberate clipping. Compare all overlapping positions. Check a truly periodic control and a single corrupted step. Reserve unseen data before claiming predictive power. A repeated block alone is exploratory.
- Distinguish prime indices, prime coordinates and computations modulo a prime. For sample phases, coprimality can suffice. State why π belongs in the formula, check radians versus degrees and distinguish a full turn from a half turn. Avoid searching unrelated digits for coincidences. Check a matched comparison group if suggesting an effect.
- Vary axes, aspect, angle, zoom and plotting resolution without changing the underlying data. A missing segment may be clipping, an invalid domain or a skipped root. Verify each side of a boundary analytically. Change two factors together to find compensating errors.

## Test what an equal total represents

- Carry stable case IDs and record the overlap, entries and exits. Two groups can keep the same totals after a change while both lose and gain cases. Use an input change that preserves the total while moving members, then check that the report detects it.
- For a claimed symmetry, write down the transformation, the inverse and the part of the sample it preserves. Compare paired cases alongside the totals. A change of names can preserve the model, while reversing an index can change which observations receive an index label. Keep all explanations compatible with the observations until a separate check distinguishes them.
- For a prime pattern, distinguish a factor, an index and the modulus of a recurrence. Compare nearby prime and composite cases with the same definition and units. When a modular step has period \(n/\gcd(n,s)\), prime \(n\) is sufficient for every nonzero step \(s\) to give a full cycle. A composite size with a coprime step is a positive control. A non-coprime step supplies a shorter-cycle control.
- When an explanation assumes a single fault or a fixed population, test a plausible violation of that assumption. Report unique wrong answers separately from unresolved cases. An enforced classification can conceal an invalid model.

## Use the shared commands

Run the configured Myco launchers from the project. On Windows use the .cmd shims if PowerShell blocks .ps1 files. A project-local installation may put these in work/myco-tools/node_modules/.bin. The examples print sample inputs for review. Never redirect an example over an existing plan.

~~~text
myco-stability --example
myco-visual --example stability
myco-visual --example trend
myco-visual --example bars
myco-primes --list 1 100
myco-pi --places 50
~~~

Store the chosen JSON plans in .myco-records. Only run checks relevant to that project.

| Plan | Command | Meaning |
|---|---|---|
| stability.json | myco-stability . --strict | Checks exact decimal displays, flags returns and conflicts. Bounds are supplied by the project. |
| visual.json | myco-visual . | Renders private, offline HTML at .myco-hub/visual/index.html. Stability reads the current trace input. Bars and trend accept independent series. |
| primes.json | myco-primes . | Lists primes and classifies selected indices within a bounded inclusive range from 0 through 1,000,000. Zero and one are neither prime nor composite. |
| evidence-patterns.json | myco-evidence . patterns | When the installed command offers this mode, compare membership, overlap and turnover for the same case IDs across two snapshots. |
| pi.json | myco-pi . | Bounds positive rational multiples of π using Machin's formula. Tests the requested rounded display at 0–100 places. |

~~~json
{"schema":1,"records":[{"id":"reading","places":2,"reference":"1.25","values":["1.23","1.25","1.26","1.25","1.25"],"intervals":[null,["1.23","1.27"],null,null,["1.249","1.251"]]}]}
~~~

Use this as stability.json. Expect a match at 2, loss at 3, return at 4 and supported match at 5. The deliberate loss makes strict review return 1. Use "compare":"last" in place of the reference for a retrospective check. A missing interval leaves the bound unknown.

~~~json
{"schema":1,"template":"stability","title":"Calibration","unit":"Run","theme":"teal"}
~~~

~~~json
{"schema":1,"start":0,"end":100,"track":[0,1,2,4,17,49,97]}
~~~

~~~json
{"schema":1,"records":[{"id":"turn","numerator":2,"denominator":1,"places":6,"observed":"6.283185"}]}
~~~

These are three separate plans in visual.json, primes.json and pi.json. Reports are under .myco-hub/<tool>/latest.json. Recheck input digests and inspect the HTML at a narrow width. A chart embeds data, so review it for sensitive information before sharing. Save a project-specific evidence note with source, failed control, measured result, limitations and any required independent review. Keep research and experiment data out of the shared tool repository.

## Implementation and tests

[Decimal trace](../myco-numerics/stability.mjs) · [Prime list](../myco-numerics/primes.mjs) · [π enclosure](../myco-numerics/pi.mjs) · [HTML templates](../myco-visual/index.mjs). Run **npm run test:visual** in the shared repository. Project-specific rate predictions, recurrence tests and error proofs belong in the consuming project.

For long numerical traces use [myco-trace](../myco-numerics/TRACE.md) to inspect the first excursion, return, worst error and a small window of source rows.

For ordinary differential equations, [myco-maths-simulation](../myco-maths-simulation/README.md) compares three step sizes, energy drift and sampled bond crossings. Use [myco-trace](../myco-numerics/TRACE.md) for compact error summaries. Keep equations and acceptance tolerances in project plans.

## Large inputs and model checks

Use [myco-token-watcher](../myco-token-watcher/README.md) for text over 100,000 tokens or a task total from supplied event deltas. Keep file size separate from observed usage. Decide on a question before summarising. Check any reduction against the raw evidence. Use [myco-trace](../myco-numerics/TRACE.md) for decimal tolerances, peak rows and returns to tolerance.

Use [myco-maths-simulation](../myco-maths-simulation/README.md) for step refinement and [myco-maths-theories](../myco-maths-theories/README.md) for arithmetic identities over sampled states. Include an intentionally false control. Check physical constraints separately from conservation. [myco-maths-quantum-correlations](../myco-maths-quantum-correlations/README.md) compares two-setting probability tables, including a hypothetical post-quantum model. It has no dependency on the classical simulator.

For projection degeneracy, measurement choice, crossings and thermal limits, see [Comparing projections, crossings and physical limits](PROJECTIONS-AND-LIMITS.md).
