# Myco Maths Compatibility

Can the same two unknowns explain every measurement? This offline tool tests a list of alternatives against closed linear constraints. It keeps all compatible alternatives, with exact ranges and a feasible point for each. Use [Identifiability](../myco-identifiability/README.md) to compare the distinguishability of predicted readings before observing data.

## Example

The [example input](example.json) describes a sensor with a fixed bias and a constant rate. At times 1 and 2 its readings are −4 and −2. Allow the bias to lie between −10 and 10. Either sign of the rate fits each reading separately. Together they require rate 2 and bias −6. The result is `single` for the rising alternative.

Save a private copy of the example as `maths-compatibility.json` inside the project's `.myco-records` folder. From this repository run the following commands.

~~~powershell
node myco-maths-compatibility/cli.mjs PROJECT
node myco-maths-compatibility/cli.mjs PROJECT --json
npm run test:compatibility
~~~

Installed projects can use `myco-maths-compatibility PROJECT` or import `assess` from `myco/maths-compatibility` for one record. The CLI records input SHA-256 and saves the latest successful run as `latest.json` in the `maths-compatibility` subfolder of the project's `.myco-hub` cache. If a run fails, an older receipt can remain. Check exit status and input identity before relying on it. Exit 0 means the computation succeeded, including when no alternative fits. Invalid inputs return 2. Keep the inputs private and the report disposable.

## Contract

- Use schema 1 with 1–128 records. Each has an id, two distinct variable names, 1–16 alternatives and 1–32 readings. IDs and names are lowercase identifiers accepted by Myco Hub. Keep IDs unique within each list.
- Give exact integers, ordinary decimals or fractions as **strings** up to 96 characters. Use a positive denominator. Intervals are inclusive and ordered. The CLI rejects duplicate JSON keys.
- Each alternative has one box of bounds on the two variables in the declared order. Each reading specifies weights [a,b] and range [l,h], meaning l ≤ a x + b y ≤ h. Declare identical units, scaling and conditions across alternatives. Include measurement error and rounding in the range. To fix a variable use a singleton interval.
- `single` means exactly one listed alternative survives. `ambiguous` keeps every survivor. `incompatible` means no listed alternative fits. Alternatives can overlap. A single alternative can admit many parameter values. Declare any zero or missing state that the application needs.

## Calculation and limits

For each box, clear rational denominators. Pair every lower limit on one variable with every upper limit on it. Intersect the resulting inequalities on the other variable, including constraints with a zero coefficient. Repeat with the axes exchanged. This is Fourier–Motzkin elimination in two variables. Closed bounds retain touching endpoints.

The two reported ranges are individual projections. Arbitrarily combining their endpoints can yield an invalid point. The witness fixes the first variable at its minimum, finds an admissible second value and rechecks every original inequality. Conflicts name a sufficient set of reading IDs and variable bounds (`@x` and `@y` in order). A smaller conflict can exist.

Results apply to the declared constraints. An enclosing box that drops a physical correlation can admit impossible states. The tool cannot establish that the model covers reality, assign probabilities, verify supplied units or infer a nonlinear transformation. Keep evidence for those steps with the calling project.
