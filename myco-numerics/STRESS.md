# Numerical stress testing

Run locally from the Myco checkout with a current Node.js installation. No installation, network, shell execution of input data or external maths library is required. The command reads the specified JSON and writes only an optional new file. Keep the suite, output and program under test in your own project.

~~~powershell
node myco-numerics/stress.mjs "D:/example/checks/suite.json" --inputs --out "D:/example/results/run-01.json"
~~~

Exit 0 means all specified checks passed. Exit 1 reports a numerical failure and preserves the report. Exit 2 means the input, invocation or output path was invalid. Existing files are never overwritten. The npm shorthand is `npm run math:stress -- SUITE.json`.

## A small example with a deliberate failure

~~~json
{
  "cases": [
    {"id":"cancellation","a":[16777216,1,-16777216],"tolerance":"0",
     "plans":[{"id":"left","tree":3},{"id":"right","tree":[1,2]}]},
    {"id":"readings","a":[0.5,1,4],"b":[1,2,4],"tolerance":"0",
     "observed":[{"id":"native","value":18.5}]},
    {"id":"search","search":{"tree":[7,9],"cap":1.1,"window":128},
     "tolerance":"0.0001","plans":[{"id":"blocked","tree":[7,9]}]}
  ],
  "checks":[{"id":"ledger","actual":"0.30","expected":"0.3","tolerance":"0"}]
}
~~~

The first sum loses a unit when rounded left to right. The two expressions share the same real result. Use the exact decimal checks for monetary totals and [named components](README.md).

## Input and arithmetic

* Use `a` for a sum or add `b` for a dot product. JSON numbers are parsed as binary64 and converted to binary32 once. Use round-trip values when exporting observations, for instance nine significant digits decoded as binary32 before serialising to JSON. `observed` compares the supplied binary32 outputs to the exact real result on the rounded inputs. A project adapter must run the actual implementation. The generic runner does not execute arbitrary source.
* Each plan uses all terms in their given order. A positive integer denotes that many terms accumulated starting at zero. A pair of subtrees denotes one rounded addition of their results. `rounding` can be `fused` (default, one rounding of a product plus the accumulator) or `separate` (round the product first).
* Instead of vectors use `"generate":{"length":31,"pattern":"random","seed":42,"amplitude":1}`. Alternatives are constant, cancellation, alternating, spike and random. Generated data are sums. To test a dot product, supply the two actual vectors.
* `search` samples adjacent positive binary32 values below a cap, greedily selects a prefix and varies its final term. Equal rounded states retain the smallest exact sum when searching for upward error. The search can miss a worse input. Use `--inputs` to replay any discovered vector explicitly.
* The oracle represents finite binary32 inputs as integers in units of 2⁻¹⁴⁹. Products and reference sums are exact integers in units of 2⁻²⁹⁸. The runner simulates round-to-nearest, ties-to-even, with gradual underflow. It compares exact absolute error to the inclusive product of the decimal strings `tolerance` and `scale` (default 1). Display estimates may round. Check `errorUnits` and `exactUnits` for exact values. A null normalized display means the approximation is out of range.
* Input sizes are limited to 16 MiB, up to 1,024 cases plus checks in total, up to 65,536 terms, 128 evaluations per case, depth 64, search lengths up to 512 and search windows 2–256. Split large runs into separate suites.
* Signed zeros compare numerically equal. NaN and infinity are invalid observations. Simulated overflow fails that plan. Flush-to-zero, reassociation, custom hardware, integer arithmetic, complex types and application-specific error budgets need explicit tests. The oracle cannot infer the implementation or verify that a supplied result actually ran.

Use [Math Pass](../myco-math/PASS.md) for content hashes, repeat checks and source locations. Include deliberate failures separately so an expected rejection never counts as positive release evidence.
