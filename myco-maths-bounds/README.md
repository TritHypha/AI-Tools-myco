# Bounds, concentration and scaling

Three local commands share the rational arithmetic in Myco Numerics. Each takes a project directory and optional `--json`. The program reads a private plan in the project's `.myco-records` directory. Use the command name without the initial `myco-` and add `.json` for the plan name. The receipt is `latest.json` in the corresponding subfolder under `.myco-hub`. Rejected plans return exit 2 and can leave an older receipt. Always check exit status and input identity. Exit 0 means a valid computation, including inconclusive results.

Use a JSON object with `schema` equal to 1 and `records` containing 1 to 128 entries of the corresponding type below. Use distinct lowercase Myco IDs. Quantities are exact signed decimal, fraction or integer strings up to 64 characters. Use positive denominators. The one exception is the integer power. The CLI rejects duplicate keys. Rational sizes, input sizes and report sizes are bounded. Every report includes hashes for the plan, command and helpers.

## myco-maths-robustness

~~~json
{"id":"gap","margin":"1","terms":[{"id":"clock","gain":"2","radius":"1/4"},{"id":"offset","gain":"1","radius":"0.4"}]}
~~~

The margin is the distance to a decision boundary. Each of 1 to 64 terms supplies nonnegative gain and radius. For a valid additive upper bound the remaining margin is the original margin minus the sum of the products. A strictly positive remainder gives `protected`. Equality gives `boundary`. A negative remainder gives `unresolved`. The example has 1/10 left. Sorted costs show sensitivity to the current allowances. Each strict limit holds other terms fixed. A zero gain or no remaining room has no finite positive limit. A negative remainder cannot establish a wrong decision. Supply a justified simultaneous bound that covers interactions, units and the full parameter range.

## myco-maths-concentration

~~~json
{"id":"profile","samples":[{"id":"a","value":"-3","weight":"1"},{"id":"b","value":"0","weight":"3"}]}
~~~

Use 1 to 4096 samples of a signed amplitude with positive measures. The tool reports weighted sum and mean of squares, largest square, all tied IDs, peak square divided by mean square, and effective fraction (weighted mean square)² divided by weighted fourth moment. For this example the ratio is 4 and the effective fraction is 1/4. Both ratios are undefined for the zero field. Weights describe the represented area, duration or count. A sampled maximum can miss a peak between samples. A concentration change alone says nothing about singularities.

## myco-maths-scaling

~~~json
{"id":"period","power":-1,"rows":[{"id":"a","factor":"2","range":["2.9","3.1"]},{"id":"b","factor":"3","range":["2","2"]}]}
~~~

Test whether value = constant × factor^power is consistent with 2 to 256 closed intervals. Supply positive factors and an integer exponent from −8 to 8. The calculator divides by the powered factor and intersects the normalized intervals. The example allows the single constant 6. Touching endpoints count. On disagreement the two limiting row IDs locate the conflict. A compatible intersection validates neither the selection of the exponent nor any prediction outside the supplied cases.

## Use and verification

Use `node myco-maths-bounds/robustness.mjs PROJECT` from this repository, or use the installed command. The other entry points follow the same pattern. Import `robustness`, `concentration` or `scaling` from `myco/maths-bounds` for a single record. Run `npm run test:bounds` and `npm run test:maths-watch`. The watcher includes deliberately wrong arithmetic, a lost weight and an incorrect power. Keep the model, evidence and independent comparisons with the calling project.
