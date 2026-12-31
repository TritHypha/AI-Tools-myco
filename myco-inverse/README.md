# Myco Inverse

Recover a single missing positive factor from a multiplication or division formula. The library runs offline. It reads an object, returns JSON-compatible data and leaves the input unchanged.

## Run a calculation

From the shared Myco checkout, use Node.js in PowerShell.

~~~powershell
node --input-type=module -e "import {solve} from './myco-inverse/index.mjs'; console.log(solve({id:'area',value:'81',powers:{side:2},known:{}}))"
~~~

The positive side length is exactly 9. A square also has a negative algebraic root. Here the side represents a positive physical length.

For an engineering example, take dynamic pressure in pascals, density in kilograms per cubic metre and speed in metres per second. Assume the model q = (1/2) ρ v². With q = 60 and ρ = 1.20, the speed is 10 metres per second.

~~~js
import {solve} from './myco-inverse/index.mjs';

const result = solve({
  id: 'duct',
  value: '60',
  powers: {constant: 1, density: 1, speed: 2},
  known: {constant: '1/2', density: '1.20'}
});
console.log(result.unknown, result.exact); // speed 10
~~~

## Read the result

Specify the equation as value = product of each factor raised to its signed power. Omit the unknown factor from known. Give constants their own names. The library divides by all known contributions. If the missing exponent is negative it inverts the resulting ratio. The reduced ratio is the radicand, and the absolute exponent is the degree. Positive inputs make the solution unique under the stated assumptions.

- id and unknown identify the equation and the missing factor. power is its signed exponent.
- For a rational solution, exact and expression contain the same reduced fraction or integer string. bounds is null.
- For an irrational solution, exact is null. For a square of area 2 the expression is root(2, 2). This denotes the positive square root of 2.
- In that case, bounds.lower and bounds.upper are strict decimal bounds. bounds.places gives the number of digits after the point. The endpoints differ by one unit of the last place, with at least 36 decimal places. Keep the strings intact.

The calculation uses integers throughout. A reduced positive fraction has a rational k-th root exactly when its numerator and denominator are both perfect k-th powers. For a non-rational root of n/d the code checks d a^k < n 10^(pk) < d (a+1)^k, where p is places. The bounds are a/10^p and (a+1)/10^p. No floating-point estimate decides the result.

## Limits and assumptions

Use only id, value, powers and known. The ID starts with a letter or digit and accepts dots, underscores and hyphens up to 128 characters. Use 1 to 16 distinct factor names. Each starts with a letter and has at most 48 ASCII letters, digits or underscores. The names constructor and prototype are reserved.

Use nonzero integer powers from −16 through 16. Use positive values supplied as integer, decimal or fraction strings, for example "7", "1.20" or "3/8". One input string can contain up to 256 characters. The value length plus the sum of each known input length multiplied by its absolute exponent must be at most 8192. Invalid records throw an error.

Each decimal represents the exact digits supplied. If the value came from a rounded measurement, the bound covers the root of that particular number. Measurement error, units, conventions and model validity need separate checks. With two missing factors the output alone generally cannot identify them. Obtain an independent constraint before using this solver.

## Repeat the tests

~~~powershell
node --test myco-inverse/inverse.test.mjs
~~~

The tests cover both signs of every supported exponent, large integers, tiny roots, strict endpoints, invalid records and repeated evaluation with reordered inputs.

## Run as a project command

Save the following JSON in PROJECT/.myco-records/inverse.json. Replace PROJECT with the project directory.

~~~json
{
  "schema": 1,
  "records": [
    {
      "id": "duct",
      "value": "60",
      "powers": {
        "constant": 1,
        "density": 1,
        "speed": 2
      },
      "known": {
        "constant": "1/2",
        "density": "1.20"
      }
    }
  ]
}
~~~

From the shared Myco checkout run

~~~powershell
node myco-inverse/cli.mjs PROJECT
~~~

An installed project can instead run `myco-inverse PROJECT`. Add `--json` after the directory to print the same report that is saved in PROJECT/.myco-hub/inverse/latest.json. The positive speed is 10. A non-rational root has its exact expression and strict decimal bounds in the saved report.

Each file accepts only schema and records. Supply 1 to 256 records with unique printable IDs. The private report stores results in input order, the generation time and a SHA-256 digest of the input file. Review the output locally. The public Hub report does not include this data.

Exit 0 means the analysis completed, even when it found ambiguity or rejected a deliberate mutation. Exit 2 means an invocation, input or cache check failed. An older report can remain visible after failure. The shared workspace guard refuses symbolic links in project-relative input and output paths. Run `npm run test:equations` from the shared checkout to check all three commands.
