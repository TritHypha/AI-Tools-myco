# Exact polynomial crossings with Myco Stability

Use the crossing check when a project has an exact polynomial for the difference of two readings, a signal relative to a threshold, or a derivative. A falling sampled trace can hide two crossings or a touch between its samples. The ordinary stability command continues to check recorded samples.

## Supply the polynomial

Save the plan as .myco-records/polynomial-crossings.json inside the project. Each record names a physical or logical interval \([a,b]\). Its coefficients use the normalized coordinate \(s=(x-a)/(b-a)\). A project with two comparable curves can supply their difference using the same coordinate and units. Coefficients and bounds are exact integer, decimal or fraction strings. With the power basis, order the coefficients from the constant term upward. For a Bernstein basis, use the full control coefficient list beginning with its value at the left endpoint.

~~~json
{
  "schema": 1,
  "records": [
    {
      "id": "hidden-crossings",
      "domain": ["0", "1"],
      "basis": "power",
      "coefficients": ["3/16", "-1", "1"],
      "maxWidth": "0.000001"
    }
  ]
}
~~~

The example has a positive value at both endpoints and two crossings, at \(1/4\) and \(3/4\). A zero with the same sign on both sides is a touch. A zero at the interval boundary has evidence from one side only. An identically zero polynomial is reported as coincident throughout the interval. Adjacent records are treated as separate intervals. Check continuity and deduplicate a shared boundary when interpreting a piecewise curve.

## Run the check

~~~powershell
myco-stability --crossings-example
myco-stability . --crossings
myco-stability . --crossings --json
~~~

With a Windows project-local installation, use the .cmd shim. The reader uses Node and writes the full receipt to the ignored .myco-hub/polynomial-crossings/latest.json. Standard output gives the totals and receipt location. The full receipt includes exact rational brackets and source hash. Positive and negative signs are encoded as \(1\) and \(-1\). Multiplicity is reported when the exact root itself was found. For a nondegenerate isolated bracket, the signs establish crossing or touch without a multiplicity claim.

The implementation uses an exact Sturm sequence with integer remainders scaled by positive factors. It checks the root count at subdivisions and isolates each root in a bracket no wider than maxWidth in the original interval units. The default width is 0.000001. The proof is about the supplied coefficients and interval. A fitted curve needs separately justified error bounds before its crossings can support a physical claim. This command accepts degree at most 16 and up to 64 records. A cluster that cannot be resolved within the depth limit retains its exact root count as unresolved and exits with status 1. Malformed input or an arithmetic size limit produces a diagnostic and status 2.

Use interval boundaries, a low-resolution control, and an even-multiplicity root to challenge the check. The suite includes these cases, plus a cluster with unresolved location. Keep coefficients and project inputs local. A viewer can display the compact summary alongside the original curve and mark the individual brackets for inspection.

~~~powershell
node --test myco-numerics/stability.test.mjs
~~~
