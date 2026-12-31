# Find deviations in a long numerical trace

Use **myco-trace PROJECT** for a fixed numerical target and an absolute tolerance. Use **myco-stability** to check rounded values and supplied intervals. Both are retrospective. A clean sample list cannot prove a continuous invariant.

Write a local measurements.json file such as

~~~json
{"schema":1,"columns":["time","energy"],"rows":[["0","1"],["1","1.02"],["2","1.001"]]}
~~~

Put the check plan in .myco-records/trace.json inside that project.

~~~json
{"schema":1,"file":"measurements.json","checks":[{"column":"energy","target":"1","tolerance":"0.001"}]}
~~~

The example has one excursion at row 2 and returns at row 3. Equality on the boundary is within tolerance. Row numbers start at one. Earliest ties win. These are sample positions in file order. Verify the time order and units in the generating project.

The CLI prints one JSON summary and saves .myco-hub/trace/latest.json. Status 0 means all checks were within their thresholds, 1 requests review, and 2 means no valid new result. For at most five original rows around a reading run **myco-trace PROJECT --row 2**. This replaces the summary cache with a copy containing the window. No trace rows are embedded by default. Add a reviewed sha256 string for the data file to the plan to reject changed inputs. Check input hashes, especially after an error.

Use decimal strings without exponents, up to 128 characters. Arithmetic is exact for the saved strings. Precision lost by the producer cannot be recovered. Limits are 32 MiB per input, 250,000 rows, 128 columns, 2,000,000 cells and 64 unique checks. The entire file is loaded locally. Less text for a reviewer does not imply a faster simulation or smaller local memory requirement.

Use [the numerical guide](../project-support/NUMERICAL-PATTERNS.md) for suggested controls. Run **node --test myco-numerics/trace.test.mjs** at the repository root.
