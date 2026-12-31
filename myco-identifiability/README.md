# Myco Identifiability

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
