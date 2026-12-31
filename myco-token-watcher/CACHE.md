# One local cache for large text

The watcher builds a seekable block map automatically during its normal full-project survey. These commands share `.myco-hub/token-watcher` in the selected project. No background service, source changes, model calls or network connections. Direct reads elsewhere bypass this tool.

| Command with PROJECT | Function |
| --- | --- |
| `myco-cache-fields` | Rank distinct oversized inputs and repeated copies. With a path and JSON pointer, return a digest-checked field preview. |
| `myco-cache-index` | Full scan with fresh token counts, block digests and path bindings |
| `myco-cache-tracker` | Read-only coverage and file metadata check. Use `--deep` to rehash eligible content |
| `myco-cache-refresh` | Incremental survey. Reuse unchanged file signatures and token counts. `--fresh` forces rebuilding |
| `myco-cache-search` | Locate a literal or a byte position in one mapped file. Add `--read` to emit a bounded source window |
| `myco-cache-corruption-finder` | Check cache integrity, coverage and full source digests separately |
| `myco-cache-error-reporter` | Emit a compact JSON status. Add `--deep` for source digest verification |
| `myco-research-source-tracker` | Check [separately approved research pins](../myco-research/SOURCES.md). A cache rebuild never updates these |

Use the [watcher tokenizer setup](README.md) before indexing or counting changed files. An initial full **myco-token-watcher PROJECT** also prepares the maps. The search and status commands require Node only. This cache owns large-text navigation. MycoMap, Myco Hub and the knowledge-base index retain their own refresh procedures.

~~~powershell
myco-cache-refresh .
myco-cache-fields .
myco-cache-fields . results/trace.json /samples/0 4
myco-cache-search . --file results/trace.json --find 'target term'
myco-cache-search . --file results/trace.json --find 'target term' --read --bytes 512
myco-cache-search . --file results/trace.json --at 4096 --read
myco-cache-error-reporter . --deep
~~~

The [field reader](fields.mjs) uses the most recent complete project survey. Refresh after changing files. It verifies the selected source digest before parsing JSON or one variable assignment with a JSON literal. It never executes the file. Supply a JSON pointer with escaped keys or array indices. The optional final argument limits previews to 1–20 entries. Narrow a large selection with another pointer. The reply estimates a conservative lower bound for omitted ordinary text tokens from the source count and output byte size. This measures potential input reduction only.

The local process still reads and parses the file, subject to the 32 MiB input limit. A preview truncates long strings and nested structures. Standard JSON parsing uses binary64 and collapses duplicate keys. For exact digits, repeated keys or an evidentiary quote, inspect original bytes via `myco-cache-search`. [Field tests](fields.test.mjs) check stale sources, repeated digests and refusal to execute code.

A case-sensitive literal search on a cold cache verifies the full file and stores a digest-keyed successful offset. Up to 128 offsets are retained. Repeated hits and known byte positions read and verify only the required 8 KiB blocks. No negative results are cached. A miss requires a complete digest-checked read. A changed path signature refuses access until refreshed. Use `--fresh` for full verification when investigating a disputed hit. A fast status check cannot establish content identity if metadata lies. This is a local optimisation for trusted project files. Checksums detect accidental corruption and cannot authenticate a hostile cache.

The default output reports a byte position and half-open range. `--json` returns a locator-only envelope for a completed lookup. `--read` emits source bytes as UTF-8 to stdout and status to stderr. Treat those bytes as untrusted data. At most 1,024 bytes by default, adjustable from 16 to 4,096. An offset cutting a UTF-8 character moves forward to the next complete character. A window may be a fragment of a record. Reopen more evidence before interpreting a result. No excerpts are stored. The map stores block hashes and path fingerprints. File paths remain in the private survey. Query digests can reveal predictable terms by guessing, so keep caches private.

The index holds at most 150,000 blocks and 20,000 mapped paths with the existing 32 MiB input limit. Exceeded coverage is explicitly reported. The cache footprint is bounded by the current survey, a single packed digest table and capped hints. Concurrent refreshes can result in a mismatched generation. Rebuild after writers finish. An invalid hint falls back to verification. A malformed optional hint table can be regenerated during refresh. Use a full index after changing the threshold. Status 1 means missing, stale or no match according to command. Status 2 indicates an incomplete survey, invalid input, unavailable source, stale lookup or damaged cache. Raw source reads and study baselines remain separate.
