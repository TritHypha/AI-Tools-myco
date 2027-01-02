# Myco Identifiability

For a costed design with missing observations or faults shared by multiple channels, use [Myco Measurement Plan](MEASUREMENT-PLAN.md). Both tools compare closed decimal intervals exactly.

## Finite alternatives with measurement ranges

In the existing project records file, use the optional observations mode to compare named alternatives. The original product and ratio mode below remains available. A file can contain both kinds of record.

~~~json
{
  "schema": 1,
  "records": [{
    "id": "direction", "mode": "observations", "channels": ["position m","speed with sign m/s"],
    "hypotheses": [
      {"id":"out","values":[["0.9","1.1"],"2"]},
      {"id":"back","values":[["1.1","1.3"],"-2"]},
      {"id":"stopped","values":[["1.2","1.3"],"0"]}
    ]
  }]
}
~~~

Use the usual myco-identifiability PROJECT command or import compareObservations from observations.mjs. Give each alternative one reading per channel in order, in common units and with matching observation conditions. Use ordinary decimal strings with at most 192 characters or inclusive pairs of these strings. The comparison uses exact integer scaling. Touching ranges overlap. Label alternative rows with the same optional group to ignore differences within that group. Otherwise each ID defines a group. Supply 2–256 alternatives, at least two groups and 1–12 channels.

The example separates all three pairs using the signed speed alone. Position leaves two pairs unresolved. The report gives the number distinguished by each channel and the number distinguished only by that channel. It counts coincident points separately from overlaps involving a nonzero width and includes up to eight possible common readings. The field minimumForSeparable counts the smallest channel subsets that preserve **every distinction possible with all supplied channels**. Up to eight such subsets are shown. Check unresolved even if the minimum size is zero. Results compare pairs, not connected clusters.

Each row describes a box of allowed readings. The tool checks no units, probabilities, hidden correlations, measurements outside the declared ranges or omitted alternatives. With correlated measurements a shared point in the enclosing boxes might be impossible in the underlying model. The module ranks neither truth nor evidence. It counts finite distinctions for a stated design. When every reading agrees, test a changed direction, a different time or an independent calibration.

Set `orderedChannels` to true when the channel list represents readings in a declared sequence. The optional `ordered` result reports `separatedHere`, `newlySeparated`, `gainedSeparation`, `lostSeparation`, `separatedSoFar` and `unresolvedSoFar` for each channel. Gains and losses compare consecutive supplied readings. A pair can lose its current separation while remaining separated by the accumulated readings. At the first channel, gains equal first separations. Unresolved pairs use the same closed-range rule as the ordinary report. Supply separate records for exact readings, rounded displays or uncertainty ranges. The result leaves times between supplied readings unassessed.

## Positive products

Use this module to ask which positive factors can be recovered uniquely from exact product or ratio observations. It works on a model's structure and does not need the numerical measurements.

## Example

An online store knows total revenue and the price of each purchase. Can it recover the visitor count and conversion rate separately?

~~~js
import {identify} from './myco-identifiability/index.mjs';

const model = {
  id: 'revenue',
  equations: [{visitors: 1, conversion: 1, price: 1}],
  known: ['price']
};
console.log(identify(model));
console.log(identify({...model, equations: [...model.equations, {visitors: 1}]}));
~~~

The first result has one free direction. Divide the visitor count by two and double the conversion rate. The revenue stays the same. If the store measures the visitor count separately, the second model determines the conversion rate too. This example treats the factors as unrestricted positive real numbers. Real counts, probabilities, measurement errors and physical limits can impose extra constraints.

## Input and result

Each equation lists the integer powers of variables in one observed product. For example, {distance: 1, time: -1} describes a known speed. Known variables have independent fixed values. Use a zero exponent to declare a variable that contributes nothing to an observation.

- Supply a nonempty model ID, 1–64 equations and at most 32 distinct variable names. Names start with an ASCII letter and allow letters, digits and underscores up to 48 characters. The largest permitted absolute exponent is 1,000,000.
- equationRank counts independent product observations. rank includes fixed variable constraints. free counts the remaining independent directions.
- identifiable includes known variables. inferred lists those determined in addition to known variables. ambiguous lists the remaining variables.
- Each object in directions gives signed integer exponents as decimal strings. Choose any positive scale k. Multiply each variable by k raised to its listed exponent. This preserves every declared observation. The directions span all changes in logarithmic coordinates. A variable can vary if any direction gives it a nonzero exponent.

## Why it works

Take the logarithm of each product. The exponent table is now the coefficient matrix of a linear system in the logarithms of the factors. Comparing two solutions cancels every observed right-hand side. Add a unit row for each known variable. Exact integer row operations preserve the rational nullspace. Clearing denominators yields primitive integer directions. The module checks each direction against every original equation and known constraint.

This result assumes consistent observations and strictly positive variables. It does not check numerical values, consistency, uniqueness under discrete restrictions, signs, zero inputs, sums or measurement uncertainty. Check those separately with domain-specific evidence.

Run the tests from the shared Myco root using `node --test myco-identifiability/identifiability.test.mjs`. This module only returns data and writes no project files.

## Run as a project command

Save the following JSON in PROJECT/.myco-records/identifiability.json. Replace PROJECT with the project directory.

~~~json
{
  "schema": 1,
  "records": [
    {
      "id": "revenue",
      "equations": [
        {
          "visitors": 1,
          "conversion": 1,
          "price": 1
        }
      ],
      "known": [
        "price"
      ]
    }
  ]
}
~~~

From the shared Myco checkout run

~~~powershell
node myco-identifiability/cli.mjs PROJECT
~~~

An installed project can instead run `myco-identifiability PROJECT`. Add `--json` after the directory to print the same report that is saved in PROJECT/.myco-hub/identifiability/latest.json. The result reports one free direction. The visitor count and conversion rate are ambiguous. Add an independent observation of either to determine the other.

Each file accepts only schema and records. Supply 1 to 256 records with unique printable IDs. The private report stores results in input order, the generation time and a SHA-256 digest of the input file. Review the output locally. The public Hub report does not include this data.

Exit 0 means the analysis completed, even when it found ambiguity or rejected a deliberate mutation. Exit 2 means an invocation, input or cache check failed. An older report can remain visible after failure. The shared workspace guard refuses symbolic links in project-relative input and output paths. Run `npm run test:equations` from the shared checkout to check all three commands.
