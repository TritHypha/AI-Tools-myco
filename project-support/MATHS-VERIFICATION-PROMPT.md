# Copy this prompt into a different project

Replace the bracketed fields. Omit unknown fields and ask the session to discover them locally.

~~~text
Audit the mathematics of [PROJECT PATH] for [QUESTION OR OUTPUT]. Use the generic Myco checkout at [MYCO PATH]. Work inside this project's own documentation and cache directories. Preserve inputs and prior baselines. Keep private material local. Do not submit, publish or change shared tools without authorization.

Start with the project instructions, available commands and test fixtures. Read Myco project-support/MATHS-CHECKS-AND-RECOVERY.md and myco-monitor/README.md. Identify the actual entry point and follow one consequential output back to its source data. Give me a short plan and then run the checks you can carry out locally.

1. Write the mathematical claim, units, domain, expected symmetries and exceptions in plain language. Define the failure criterion before testing. Identify any sign, scaling, derivative, indexing or rounding convention.
2. Derive an independent reference from first principles, a special case, an exact identity or a second implementation. State what it shares with the existing calculation. Compare like inputs, units, times and precision. Preserve raw values before formatting.
3. Make a ledger for meaningful intermediate variables and arrays. Include producer, expression, inputs, consumer, branch, source location, numeric type, expected value or invariant, observation, tolerance, first discrepancy and coverage counts. Verify that tracing leaves the output unchanged. Say exactly what you did not trace.
4. Run the normal project route and independently check both directions or signs, extreme and near-zero inputs, boundary cases, repeated endpoints, reversals and any cases that become incorrect and then correct again. Separate model assumptions from solver error, storage and chart effects.
5. Deliberately break a sign, index, coefficient, unit and representation one at a time in disposable fixtures where relevant. Require each control to fail at the intended check. Restore and replay. Reduce a failure to a valid small example if possible.
6. Locate Myco with the project launcher or the shared checkout. Run myco-maths-watch PROJECT --json. Check optional engines only if configured and trusted. Use Math, Numerics, Trace, MycoMap and any available Evidence adapters that fit the task. Record present, configured, exercised, controlled and actually integrated separately. Never report a skipped engine as passed.
7. Where the project has aligned unsigned integer outputs, create a project-local Myco Monitor plan and derive the expected differences independently. Run python -I -B MYCO/myco-monitor/monitor.py PROJECT --plan checks/pairs.json --json and a short --watch --interval 2 --cycles 3 test. If a trusted q32-pairs GPU adapter is available, verify its SHA-256 and compare with the CPU using --gpu-file and --gpu-sha256. Keep continuous operation opt-in. For real-valued data use precision-aware comparisons instead of integer casts.
8. For forecasts, freeze predictions and hashes before viewing fresh labels. Compare with a simple baseline. Show minority-case recall, false alarms, unknowns, data leakage risks and any outcome-dependent decisions. Do not infer a general law from a finite sample.
9. Refresh local indexes after changes. Re-run affected tests. Save a Markdown manifest with commands, paths, hashes, runtime and hardware, tables, rejected hypotheses, failure and recovery history, and remaining questions. Return a concise answer identifying what changed, what still holds, where the limits are and one useful next experiment.

If a tool is missing, report the specific gap and continue with independent checks. Do not invent files, test results, resource savings or proof claims.
~~~
