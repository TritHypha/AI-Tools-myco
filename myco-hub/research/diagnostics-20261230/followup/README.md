# Diagnostics collection follow-up | 30 December 2026

[Prior six source studies](../README.md) · [40 remaining repositories](review.jsonl) · [Read-only review script](review.py) · [Tests](../../../test/research.test.mjs) · [Operating guide](../../../ENGINEERING.md)

## Coverage

Of the 40 remaining checkouts, 12 received manual source or test review, 21 received a narrower tree and file sample, and seven stayed at inventory level. The seven were outside the selected application scope. The JSON lines distinguish these levels and retain paths, revisions and raw SHA-256 values. For the 33 sampled projects, 93 selected files matched the prior Git revisions after CRLF normalisation. A test-like path is a discovery lead only. The selected files sometimes include setup files or generated documentation. No external repository code was executed or copied into the Hub.

Run `python -B review.py` here with the original local collection mounted. A digest mismatch halts the check. Retain prior inventories and compare fresh output separately.

## Findings

The paths below are relative to each named checkout under D:\temporay-gits\diagnostics. The manifest gives exact line ranges and revisions. Design recommendations are our interpretation.

| Source | Observation | Hub use, falsifier and risk |
|---|---|---|
| deep-searcher · evaluation/jev_stopping/replay_results.py | Checks data and source identity and matches trace IDs before replay. | Implemented separate identity components and digest-pinned inputs. A same-result rule change must still invalidate a pin. An omitted upstream input remains invisible. |
| axum · axum-extra/src/extract/cached.rs | Caches an extracted value in request extensions. | Keep evaluation memoisation scoped to a load. Reopen the project between checks. Carrying one instance across edits would mask stale inputs. |
| diagnostics · MemoryCache.cs | Flush resets the map and its accounting. | Keep pins outside disposable caches. Test removal with a subsequent reload. A cache hit count alone cannot establish freshness. |
| codemap-diagnostic · src/lib.rs | A span belongs to a particular source map. | Bind byte ranges to a document digest. Test repeated labels and edits before the cited line. |
| azure-functions-python-worker · workers/tests/unittests/test_dispatcher.py | Tests mock a runtime version and preserve environment state. | Record runtime identity. Test a version change with the same answer. Machine-wide environment capture could expose private data. |
| yellowbrick · tests/base.py | Visual checks have named baselines and platform tolerance settings. | Keep browser tests focused on actual exported content and layout. Defer image baselines until a stable renderer is available. |
| strategy-workbench-ml · tests/test_pine_optimizer.py | Two-stage ranking has an explicit budget and ordering test. | History ranking remains advisory. Validate future usefulness on a later time window before claiming predictive benefit. |
| workers-rs · benchmark/run.js | Records iteration time and handles failed iterations separately. | Keep failures visible. Compare complete paired trials and disable conclusions from incomplete batches. |
| MatrixMultiplication · MatrixMultiplication_Go/main.go | Single-thread measurement precedes multi-thread measurement. Timed return values are discarded at this site. | Run both orders and validate outputs. A single observed speed difference cannot establish causality. |
| diagnostic · scripts/import_smoke.py | Walks modules with explicit optional exclusions. | Verify registered tools with representative projects. Do not import arbitrary project code to discover modules. |
| rust-cpu-intensive-api · src/main.rs | Separates a small I/O pool from CPU work. | Measure event-loop delay during large reports before adding workers. Extra queues can multiply memory and contention. |
| core-affinity · src/lib.rs | Behaviour depends on platform. | Treat requested pinning separately from observed placement. No affinity change or throughput claim. |

## Experiments and receipt

- The [previous sources](../sources.jsonl) include xorq, BugsInPy, bugsnag-python and python-bugspots. They motivated distinct rule identities, paired fixtures, allowlisted export and change-history triage. The Hub uses an independently written half-life heuristic. No donor ranking score was transferred.
- Changed an ordered rule sequence without changing the numeric answer. The definition changed. Reordering object keys left the pin matched. A file edit added input drift. A child anchor change propagated through an otherwise unchanged decision to a watched research question.
- Replayed a saved BSD 17.a4 negative period control and the accepted period using the original absolute tolerance. Source files live under D:\challenges\maths-576003024878\exports\v2.1.1. See controls.json entry 2, report.json, candidate.json, inputs.json and check.py. The first value fell outside tolerance and the accepted value was inside. This checks one archived comparison, not the mathematical derivation. The original 34 frozen files passed manifest verification.
- The BSD profile still exposes only its saved integrity workload. The eight-record local project passed an Edge download check and a 380-pixel viewport check. Downloaded JSON equalled the CLI summary and excluded the private test labels. No sharing service was called.
- A synthetic Git repository verified history import and create-only writes. With a one-day half-life, a one-day-old change scored 0.5 and a current one scored 1. A future timestamp was rejected. No testing scope was dropped.
- [Tests](../../../test/research.test.mjs) cover the above generic logic, malformed pins, reversed pairs, changed fixture bytes, cycles, legacy pins and private sentinel fields. The real BSD example and interactive browser check are separate from the automated suite.

For rollback keep the prior output pins. The BSD record backup is in .myco-records/fixtures/period-control/previous-project.json. Compare later edits before restoring. Remove only the new references if later contributions must be retained.
