# Myco Space roadmap

**Next outcome** — A second project can install the reviewed scanner, see a trustworthy scan summary in Myco Hub and recover its last completed report after an interruption. Keep the standalone CLI usable without Hub.

[Current capabilities and controls](MYCO-SPACE-PLAN.md) · [Operator instructions](MYCO-SPACE-REVIEW.md) · [Tool reference](../myco-space/README.md)

## Starting point

The local implementation covers Git status and ignore previews, storage groups, named snapshots, scoped incremental hashing, manifest comparison and direct ZIP inspection. The standalone checks passed on the development machine. At planning time the new scanner was still untracked. A clean checkout of the current commit cannot reproduce it.

## Delivery order

| Priority | Deliverable | Acceptance test | If the check fails |
|---|---|---|---|
| P0 · First | Reproducible package | Isolate the scanner, CLI and export registrations, shared dependencies, documentation and tests from concurrent changes. Install the candidate in a clean directory. Run the linked command on a Git fixture and a plain folder. Run the storage and path coverage suites with Python present, then verify the missing-Python message for ZIP use. Inspect the exact proposed change list. | Keep the working checkout intact. Resolve packaging gaps before distribution. |
| P0 · Second | Reliable report refresh | Give HTML and JSON the same scan ID. Stage both before publishing a completed scan. Simulate interruption, disk failure, two writers and a stale report. Confirm the last complete pair remains readable and a failed refresh is visible. | Open the previous completed report with its original timestamp. Never show a partial pair as current. |
| P1 · Third | Read-only Hub summary | Display last completed scan time, preview or Git mode, candidate and review bytes, skipped paths, snapshot change and release scope. Link to local details. Test missing, stale, malformed and partial data. Opening the Hub must trigger no scan. Public exports must omit paths, rules and archive identities. | Keep the standalone report available. Disable summary fields whose scope cannot be verified. |
| P1 · Fourth | Snapshot retention and recovery | Show history size and age. Preview a proposed retention policy while protecting pinned baselines. Demonstrate restore on disposable data, including an unavailable dependency and a referenced diagnostic receipt. | Preserve the originals. Report what prevents recovery. No automatic deletion. |
| P2 · Fifth | Cross-project performance decision | Compare fresh and incremental runs in both orders on a source-heavy Git tree and a data-heavy preview. Record wall time, Node and child memory separately, file coverage, bytes read and report size. Include same-size edits, changed ignores, missing subtrees and a second environment. | Keep fresh scans as the default. Investigate any mismatch before considering a speed claim. |

## What to measure

- Use [tool readiness](MATHS-AND-TOOL-READINESS.md) to distinguish a direct CLI pass from successful project launch and Hub integration.
- Record the scanner revision, options, snapshot identity and exact row differences in each project's private receipt. Require identical file, classification, coverage and release results for equivalent inputs.
- Use [benchmark transfer](BENCHMARK-TRANSFER.md) when the advantage reverses. Keep results separate by workload. Fingerprint reuse can reduce reads without reducing memory.
- Treat an offline package match, authorisation to share and an external submission as separate decisions. Follow the [release review](RELEASE-AND-SCORING.md) for the actual deliverable.

## Local implementation status

The isolated candidate, recoverable report generation, Hub panel and preview-only retention policy are implemented. The [operator reference](../myco-space/README.md) covers staging, recovery and retention. The standalone tests cover a simulated disk error, stale writer detection, a competing writer, restored output and protected history. The Hub integration test checks missing inventories, read-only behaviour, local details and separation from the normal report. The age warning uses 24 hours as a display heuristic.

A bounded comparison ran on source and data fixtures under Windows and WSL on the same machine. The coverage and classifications agreed across modes within each workload. Keep fresh checks as the default. A second physical host, full power-loss testing and an independent deployment remain open. Retention pins apply per preview. There is no deletion command.

## Repeatable handoff

For a new revision, repeat P0 packaging. Capture the candidate file list and dependency versions, then reproduce the CLI from the isolated candidate. Save the test counts, skips and first failure. An isolated install that accidentally resolves the developer's linked checkout fails this check. Publication, changing project ignore rules and cleanup are separate actions.
