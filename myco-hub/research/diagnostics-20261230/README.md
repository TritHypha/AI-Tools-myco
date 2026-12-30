# Myco Hub research receipt | Diagnostics collection | 30 December 2026

[Checkout comparison](inventory.csv) · [Selected primary source paths and digests](sources.jsonl) · [Regression tests](../../test/diagnostic-controls.test.mjs)

## Scope and independence

Compared immediate project directories in D:\temporay-gits against MYCOMAP-COVERAGE.csv and the earlier BSD frontieror-v2 inventory. All 289 prior paths had the same HEAD. The diagnostics group added 46 paths with revisions absent from those inventories. Each had one local branch and one worktree. All 335 working indexes matched the HEAD prefix stored by MycoMap. This does not establish clean working trees, complete indexes or independent upstream origins. No donor code was run or edited.

Six repositories received a focused source review. For eleven files, local bytes matched the recorded Git blobs after newline normalisation. The manifest records raw hashes. MycoMap returned six of these paths in the selected searches. Direct file inspection supplied the rest. This sample was selected for relevance and cannot estimate general search recall.

## Reproduced problems and adopted checks

1. **Text locations.** codespan/codespan-reporting/src/files.rs lines 251–275 and 356–361 use byte offsets and line starts. The previous Evidence lookup accepted the first of two identical labels. Optional `unique: true` now rejects even overlapping duplicates and returns a zero-based half-open UTF-8 byte range for a unique hit. A Greek letter followed by CRLF put the reference on line 2 at bytes [4,7). The source digest takes precedence. Legacy records keep their original shape so saved pins still work. A unique string can still be irrelevant. This implementation scans for each query. Consider a digest-keyed line index only if repeated lookup cost warrants it.
2. **Mutation accounting.** cargo-mutants/src/outcome.rs lines 91–101 and tests/main.rs lines 316–327 and 693–715 separate invalid execution from caught mutants. One bad decimal previously obscured the rest of a Hub batch. The new control records an evaluator error, a surviving change and an expected rejection in order. Only the last counts as detected. The CLI exposes trial errors through exit 2 on inspect and refresh. Invalid baseline or malformed trial definitions still block evaluation. This covers data changes only. No process timeout support is claimed.
3. **Timing stability.** A concurrently added Lab compatibility test sometimes reported inconclusive because two identical functions changed timing order. Fixed times isolate that schema assertion. Separate order-reversal tests remain. No production timing rule was relaxed.

The three [focused tests](../../test/diagnostic-controls.test.mjs) failed before the Evidence and Mutation changes. The existing BSD receipt still matched after them. No numerical speedup is claimed.

## Further experiments in priority order

| Donor source under diagnostics | Opportunity | Decisive test and risk |
|---|---|---|
| xorq/python/xorq/common/utils/fingerprint_utils.py 83–96 and tests/test_cache_key_identity.py 192–212 | Store rule identity separately from output identity in Replay. A result can stay constant across rule changes. | Reverse order-sensitive rules and reorder unordered metadata. Flag only the first as changed logic. Names alone can hide implementation changes. Retain old pins as output-only evidence. |
| BugsInPy/framework/bin/bugsinpy-checkout 116–134 and projects/black/bugs/1/bug.info | Pair a real failure and repair with interpreter and test identities. | Reproduce a synthetic failure under both versions with the same test. Reject missing runtimes and changed test bytes. Keep skipped runs distinct from a successful repair. |
| bugsnag-python/bugsnag/event.py 428–435 and tests/test_utils.py 22–49 | Limit the fields exported by Context and check nested data before sharing. | Plant harmless sentinel strings in nested records and error text. Verify they never enter exports. Avoid relying solely on field names. |
| python-bugspots/bugspots/__init__.py 108–124 | Compare recency-weighted file history against plain change frequency for Impact. | Use a chronological split and compare future failing files at equal review budgets. Renames, bulk edits and sparse history can distort rankings. Never skip a required test based on this score. |

## Reproduction

From this directory use `python -B inventory.py` and `python -B sources.py` to print fresh inventories. The latter uses the saved checkout revisions and local MycoMap CPU searches. Preserve historical receipts. From the Myco root use `npm run test:hub`. Restore the old Evidence behaviour by omitting the unique option. Keep the mutation regression fixtures if reverting code. The remaining repositories received collection-level screening only.
