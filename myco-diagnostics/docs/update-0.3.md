# Workbench 0.3 implementation receipt

30 December 2026 · Local software engineering tooling · [Workflow](experiments.md)

The update implements execution evidence and serial controlled comparisons as shared workbench capabilities. The code has no FrontierOR schemas, scores or solver thresholds. Each project supplies its plan, source digests, independent checker, eligible inputs and observed feature state.

## Changes and decisions

- The original standalone path check now delegates to one shared evaluator in `src/path-coverage.mjs`. Its CLI format and exit codes are preserved. The first refactoring test exposed a missing local argument-check function in the wrapper. Replacing that call restored the original contract and all 25 regression cases.
- `coverage` retains the submitted observation manifest, evaluation and local alert. Ineligible cases and direct probes remain distinct from normal positive evidence.
- `experiment` first prepares a schedule, then runs it with an explicit execution flag. It hashes executable and supplied source files, verifies each input, launches one job at a time, invokes an independent output checker, and compares baseline, candidate and an unchanged control. It retains raw output in the project cache. A failure stops the remaining schedule.
- `src/features.mjs` and `src/feature_probe.py` provide explicit JavaScript and Python observations. Exceptions cannot mark the operation completed. The project verifier is responsible for checking producer claims and lists the features whose results survived.
- The read-only Experiments page lists project and artifact identity, comparison eligibility, raw jobs, per-feature gaps, family summaries and receipt export. Raw jobs are collapsed initially. The page works without an engineering adapter or a function profile.
- Feature evidence can be missing while output is valid. The receipt keeps both facts. A timing observation within measured baseline-copy variation remains inconclusive. No software deployment or score prediction is inferred.

## Verification performed

`npm --prefix myco-diagnostics test` passed **39 tests**. `node --test project-support/check-path-coverage.test.mjs` passed **25 tests**. Tests cover independent result rejection, raw identity checks, unequal work, stale source and input hashes, positive and negative feature cases, direct-only evidence, unfinished work, fixed-budget direction, JavaScript and Python context behaviour, failed workers and descendant timeout cleanup. HTTP checks reject writes to the experiment endpoint. Source syntax and modified-file whitespace checks passed. Documentation links resolved.

The runnable sorting demonstration ran 24 jobs across sizes seven, eight and nine, with two repetitions. Six candidate observations matched expected skip or use. Process startup dominates these small jobs. This demonstrates correct workflow execution and provides no sorting performance recommendation.

The saved FrontierOR 364 inventory coverage manifest was imported as a separate project observation. It retained one verified negative control and five inconclusive attribution claims. The frozen solver SHA-256 remained `0aa487bda9eea393e5d2f37971cd342b5f6f243a6090fb933b25dedea6bdf4fb`. No public examples, competition submissions or solver benchmarks were executed.

The browser displayed the new Experiments page on the FrontierOR loopback viewer, with the demonstration and the imported coverage claims. Existing process/profile/alert and comparison tests passed alongside the new tests.

## Boundaries and remaining work

The helpers require project instrumentation. The checker evaluates declared observations and the verifier remains part of the trusted project adapter. Source pins cover listed files and executables, not the full transitive operating-system environment. The runner enforces process timeouts, not CPU or memory quotas. It measures elapsed process time and independent checking time; detailed CPU and memory work belongs in a separate diagnostic capture. Deliberately detached processes can escape ordinary process-group cleanup.

There is no general statistical significance or novelty claim. Feature-level observations do not by themselves prove causal improvement. Use matched and unseen inputs for subsequent decisions. Change-impact analysis, automatic counterexample shrinking and learned experiment selection remain future features.

Shared support links now point to this implementation from its operating guide, checklist and roadmap version 2.9. Existing unrelated working-tree changes were preserved. No commit, push, external installation or external AI request was made.
