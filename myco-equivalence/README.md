# Exact comparisons and input recovery

Use **myco-equivalence** to compare two labelled integer vectors under supplied transformations. Use **myco-preimage** to list every member of a declared finite candidate set that could have produced an observation. Both are available from the `myco/equivalence` export. They operate locally. They do not choose transformations from data, infer laws, or prove agreement on unseen inputs.

## Compare a measurement

Save the following object as the only element in the `records` array of a schema 1 plan named `equivalence.json` under the project's .myco-records directory.

~~~json
{"id":"probe","left":["4","-7"],"right":["4","7"],"keep":[0],
 "actions":[{"id":"mirror","map":[1,-2]}],"step":"1"}
~~~

Run `myco-equivalence PROJECT --json`. The signed second component differs. The mirror maps the entire left vector to the right. Observing just the first component conceals the difference.

- An action lists signed **one-based** source positions in output order. A minus sign negates a component. Each position must occur exactly once by magnitude. Every supplied action is tested separately against the raw pair. No group closure or physical admissibility is assumed.
- The optional `keep` lists **zero-based** indices into both raw vectors. The default uses all coordinates. Reported differences use zero-based indices in their respective vectors.
- The final step compares floor bins of positive integer width, anchored at zero. This is an explicit instrument model. The default width is one. Projection and binning operate on the original pair independently of the symmetry check.

## Recover compatible labels

Use the same format for `preimage.json`. Run `myco-preimage PROJECT --json`.

~~~json
{"schema":1,"records":[{"id":"two-readings","expectedIds":["east","west"],
 "observed":["4",null],"candidates":[{"id":"east","values":["4","7"]},
 {"id":"west","values":["4","-7"]}]}]}
~~~

Both labels survive. Reveal the second component as `"-7"` to isolate west. A null component is unobserved. All nulls produce `unmeasured`, even with one declared candidate. An empty compatible set after measurement is inconsistent with this model. Declare the expected IDs independently of the returned rows to catch missing alternatives. Supply readings in acquisition order for counts after each observed component.

## Scope and safeguards

Both commands use the project's private review store and record input digests. Check command success and the input hash before reusing a report. A failed run leaves the previous successful report intact. Use canonical decimal integer strings with up to 1,024 characters, including a possible minus sign. Express fractional readings in declared common fixed units before using these commands. Magnitudes cannot recover signs without additional information. Use Myco Measurement Plan for intervals, costs and source faults. Use Myco Observations for population comparisons.

Limits per plan are 4,096 records and 32 MiB on input and report files. A vector can have up to 128 components, a comparison up to 128 transformations and a recovery record up to 20,000 candidates. Each record ID must be unique in its plan. Duplicate candidate IDs, partial coverage and invalid permutations fail the run. Run `npm run test:equivalence` for the synthetic examples and negative controls.
