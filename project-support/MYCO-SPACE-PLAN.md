# Myco Space readiness plan

[Next delivery roadmap](MYCO-SPACE-ROADMAP.md)

**Goal** — Give a project owner a repeatable way to identify recoverable storage and review files that might travel with a commit or archive. Keep all inventories local. The [operator guide](MYCO-SPACE-REVIEW.md) covers day-to-day use.

## Acceptance checks

Apply the [tool readiness checks](MATHS-AND-TOOL-READINESS.md) separately to the CLI, the project launcher and any viewer integration. Record the scanner revision and the scope of the run. Allow for file metadata in memory and space for both reports. A stopped scan leaves coverage unknown. Check timestamps before trusting previous outputs.

Use a [saved observation](SAVED-TRACE-REVIEW.md) to test grouping logic on identical inputs. Refresh from disk to detect changed Git rules or files. For a release, [measure the exact payload](RELEASE-AND-SCORING.md#check-the-exact-payload) separately. The [comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md) applies when comparing scan costs.

| Stage | Run | Pass condition |
|---|---|---|
| 1. Establish scope | Identify the project root, Git mode, baseline verifier and skipped paths. | A preview leaves the project outside Git. A working tree remains unchanged apart from private reports. |
| 2. Challenge Git classification | Preview a fixture with nested rules and exceptions. Initialise Git only in the fixture. Compare the same paths against Git’s ignored and untracked lists. Force-add a synthetic ignored file. | Exact path sets agree. The indexed exception is protected. Ordinary staging excludes the report. |
| 3. Demonstrate recoverability | Derive a small test cache from a retained source. Remove only that fixture output, refresh, regenerate and compare bytes. | Counts and logical byte changes reconcile. Source and recovered output match their originals. |
| 4. Check real projects | Refresh a working tree and a separate preview. Inspect Git lists, confirm private reports stay excluded, replay the project verifier and record coverage gaps locally. | No unexplained mismatches, baseline changes or staged report files. |
| 5. Handoff | Run the tests below and record the decision. | Document any limits on claims about cleanup, Git history and publication. |

Run from the shared checkout.

~~~powershell
npm run test:space
node --test project-support/check-path-coverage.test.mjs
~~~

If a check fails, preserve inputs and the last known good evidence. Reproduce the failure in a disposable fixture before changing classification rules. Recheck after changes to Git configuration, ignore patterns or the scanner.

## Readiness decision

The local standalone workflow passed the fixture checks. The disposable test recovered a 10-byte derived file exactly, verified the retained source, matched Git path sets before and after indexing an ignored file, and kept report files out of ordinary staging. The regression suite also covers nested repositories, junctions, hard links and refusal to overwrite an unrelated cache.

Keep real project results in private receipts. This decision covers inventory and review. It makes no claim about automatic cleanup, live Hub integration, peak RAM, physical space reclaimed or archive compliance.

## Implemented follow-ups and regression controls

| Capability | Control | Interpretation |
|---|---|---|
| Release review | Remove a required dependency, substitute a digest, plant a private entry and try a traversal path. Compare a ZIP directly with the independently prepared list. | A list match covers the named entries and supplied digests. Publication rights and semantic correctness require review. |
| Snapshot history | Save a named baseline, add and remove files, substitute equal-length content in the hashed scope and make a subtree inaccessible. | A visibility change can explain a reported decrease. Check coverage and distinguish content checks from metadata checks. |
| Incremental hashing | Repeat fresh and incremental scans in both orders. Change nested ignore rules, contents and index state. Compare file rows, coverage, byte totals and release outcomes. | Reuse only unchanged fingerprints in the selected scope. Record elapsed time, Node peak RSS and report bytes separately. Verify important results with fresh reads. |

The standalone [CLI and offline report](../myco-space/README.md) support these three workflows. Run the ZIP tests with Python installed and inspect skipped counts. Keep timings and release identities in the active project. Run these checks again when the scanner, storage system or Git configuration changes.
