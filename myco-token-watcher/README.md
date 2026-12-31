# Myco Token Watcher

[Automatic large-file maps, search, tracking, refresh and integrity checks](CACHE.md)

Find repeated expensive inputs and tasks worth turning into a bounded local query. No telemetry, prompt capture, background process, deletion or network requests. Run on demand or after producing a large result.

```powershell
myco-token-watcher .
myco-token-watcher . --threshold 100000 --fresh --json
myco-token-watcher . --file results/trace.json --file notes.md
myco-token-watcher . --usage counts.json
```

## File survey

Default threshold is **strictly greater than 100,000 tokens per text file**. The console shows ten groups. `.myco-hub/token-watcher/latest.json` retains all measured groups, every relative path, SHA-256, bytes, token count and coverage. A selected scan writes selected.json separately. Reuse is by digest and encoding. Use `--fresh` to bypass it. Treat the cache as local working data and preserve release evidence separately.

Use an interpreter with tiktoken (tested with 0.14.0) via `MYCO_MATH_PYTHON`, default `python`, and point `TIKTOKEN_CACHE_DIR` at an existing cache with the official o200k_base vocabulary. The worker verifies its SHA-256 before use and fails closed if unavailable. Counts use ordinary text, UTF-8 with an optional BOM removed and original line breaks. They exclude wrappers, tool protocol overhead and chat context. The tokenizer can differ from the one used in a session.

The [extension list and exclusions](index.mjs) cover common text formats. Every ordinary token consumes at least one byte, so shorter files can be skipped safely. Work, dependency, virtual environment, Myco cache and symlink entries are excluded by default. Pass a specific project-relative regular file for an unusual extension. Unreadable, changing, nontext and over-32-MiB eligible inputs are reported separately. Exit 2 means incomplete coverage or an error. A threshold hit is informational. Keep reports private because names can be sensitive.

## Tasks across calls

`--usage` accepts an explicit project-local JSON array of nonnegative integer **deltas** in time order. Supply a unique event ID for each call. Use lowercase identifiers starting with a letter, up to 64 letters, digits, underscores or hyphens. Reuse a task ID to accumulate totals. Supply the complete event list each run. This mode needs no tokenizer.

```json
[
  {"event":"call-1","task":"review","input":80000,"output":3000},
  {"event":"call-2","task":"review","input":17000,"output":1}
]
```

This synthetic example first crosses on call-2 with 100,001 tokens. `.myco-hub/token-watcher/usage.json` records sums and first crossings separately from file sizes. Do not include per-session cumulative counters or add cached and reasoning subtotals twice. Keep supplied metrics on a common basis. Missing events cannot be inferred. No connection to provider billing is implied.

For each candidate, write down a specific question, source locations, evidence needed and acceptable loss. Benchmark a smaller representation against the original. A summary that preserves extrema can still erase the sequence.
