# Changelog

All notable changes to myco are recorded here. Format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning is
[semantic](https://semver.org/), with the pre-1.0 caveat that minor versions may
still change behaviour.

A theme runs through this file and is worth stating once: **most myco releases
have fixed a case where the tool returned a narrower answer than the truth
without saying so.** Each one is listed as a fix, but the recurring lesson is
that the silence was the defect, not the narrowing.

## [Unreleased]

### Memory and GPU

- Added `--memory-budget`: large indexes keep term links on disk instead of running out of memory.
- Added `--block-size`: indexing, loading, saving, search and GPU dispatch run in bounded blocks.
- Added `--gpu auto|on|off` (default `auto`) and `--verbose`; `myco status` reports the backend.
- Search loads the index once, caps stored matches, streams branch results and batches regex worker messages.

### Fixed

- The active sharded graph now has an owner-requested 100 GB decimal roof,
  shared by writer and reader. Callers can lower it, oversized writes leave
  the previous cache intact, and equality at the read-byte boundary is admitted.

- Sharded caches larger than 128 MiB in total now save and reload. The 128 MiB
  limit applies to each encoded shard, manifest or legacy index, rather than
  their sum. Digest, count, containment and binary-marker checks remain in force.

- Image-heavy indexes can reload without spending the entire binary-validation
  byte budget on files already proven binary. Validation reads a 256-byte prefix
  first and stops on an observed zero byte within the original 8,000-byte window.
  Path and metadata checks, the marker ceiling and the 64 MiB read budget remain.

### Added

- **Content drift in `myco check` (MYCO-HARD-1c, 2026-10-31).** New check
  `index.content-digest` compares each file's recorded sha256 in
  `.myco/index-files.json` with the content there now. Quick mode re-hashes only
  files whose byte length or mtime moved; `myco check --deep` re-hashes every file
  and catches an edit that kept length + mtime, or a rewritten digest (rule
  `silentEdit`, default FAIL). Edited or deleted files since the refresh mean
  search answers may come from older content (rule `contentDrift`, default WARN
  above 0). Pinned (`--at`) indexes are fixed by their commit; `--deep` re-verifies
  each digest against the commit's blobs. Manifest paths that are absolute, UNC,
  drive-prefixed or contain empty / `.` / `..` segments (on `/` or `\`) now make
  the manifest malformed (UNUSABLE), so a re-hash can never leave the repo.
- **Fixed:** `myco links` no longer reports every absolute or `file:` URL link as
  `TEMP_REFERENCE` when the scanned root itself lives under `/tmp` or `%TEMP%`; a
  reference inside the root is judged on its root-relative part.
- **Passive review (MYCO-REVIEW-1, 2026-10-29).** `myco check` (alias `review`)
  reviews the index and `.myco/results` with fixed rules, no AI: indexed vs
  `git ls-files` with every gap explained, gap growth, unreadable / over-size,
  shard sha256, secret-guard counts, symlinks, stale or old index, results
  summaries, counts, result-limit caps, empty results, skipped branches/worktrees,
  errored or refused targets, well-formed compare output, and regressions against a
  stable baseline. PASS/WARN/FAIL per check, `review.md` / `review.json` /
  `baseline.json`, exit 0/1/2, rules from `--rules`, `.myco/review-rules.json` or
  `myco.config.json`. `myco index` now persists `.myco/index-coverage.json`.
  `myco run-all --config` indexes and reviews many repos with a combined status and
  append-only history. `scripts/scheduled-review/` registers a visible Windows task
  every 3 h (optional toast on FAIL) and has a cron example. Tests: RV-01..RV-20;
  `scripts/mutate-review.mjs` (11 mutants).

- **Hardening (MYCO-HARD-1, 2026-10-28).** `myco index --at REV` builds the index
  from one commit's tree in git objects (full-SHA pin, fail closed on a bad or
  option-like revision, repository top only, no incremental reuse, `--at` refused
  on search/compare instead of ignored). Symlinks are never followed in either
  mode and are now **listed** (walk uses `lstat`; committed 120000 entries are
  reported); submodules and unknown tree modes are listed as not indexed. A
  default-on secret guard withholds credential-shaped and long high-entropy terms
  from `.myco` while search still finds them by direct re-read; `index` reports
  counts and paths, never values. `--no-secret-guard` turns it off. Tests:
  `test/secret-guard.test.ts`, `test/pinned-index.test.ts` (synthetic data only).

- **Index everything.** No default size cap (`--max-size` stays optional and every
  skip is listed); search `--limit` defaults to 1000; sharded, no-loss index store
  (sha256 manifest; a tampered or missing shard fails closed; legacy `index.json`
  still read). Git-tracked files are indexed even when `.gitignore` matches them and
  are listed (`--no-tracked-ignored` restores the old walk; `.mycoignore` still wins).
- **Results tree.** A directory search in a git app also searches every local branch
  (from git objects, no checkout) and every worktree into
  `.myco/results/<query-token>/<target>/` (hits.txt as `repo@commit:path:line`,
  hits.json, target.json). Folder tokens are reversible percent-encodings, case-distinct.
- **Compare.** `myco compare <path>` writes git's own unified diff per branch/worktree
  vs main HEAD and `thread.md`: every version ordered by commit time, naming the
  branch that changed which lines.
- **Coverage summaries.** Every index/search/compare run prints branches, worktrees,
  files, shards and skipped/unreadable/refused, and writes `summary.md`.
- **`--branch` / `--worktree`** (repeatable) limit a run; the summary says so and an
  unmatched filter is an error. `index --branch` is refused (branches are never
  indexed on disk).
- **Long lines.** Lines over the 200k regex cap are matched in full by vendored
  TriRegex 0.5.0 (`src/vendor/triregex`, commit e93569f, zero deps). A TriRegex
  refusal is reported and makes the result incomplete (exit 2), never a no-hit.
- Odd filenames (spaces, unicode, newlines, quotes, backslashes, leading `-`,
  case-only clashes, very long paths): NUL-separated git output and `:(literal)`
  pathspecs throughout.
- Opt-in foreground `links watch`: bounded local-document path detection,
  event acceleration, periodic full reconciliation, and independent
  `myco.links.v1` snapshots for advisory consumers such as Hypha.
  Unknown coverage is explicit; no search-index integration or auto-start.
- Over-size files are persisted as typed INDEXED_UNKNOWN marker nodes (`u` on
  `k:"l"`). Search JSON carries `unknown[]` and `complete`; `--json` no longer
  hides the skip. Optional `--hash-oversize` stream-hashes skipped files
  (never tokenized). Legacy `k:"l"` rows load as UNKNOWN `NOT_RECORDED`.

### Fixed

- **An index produced by Myco no longer becomes unreadable when source contains
  a term above the reader's 4,096-code-unit limit.** Exact-limit terms remain
  indexed; longer terms are omitted without truncation, with a persisted bounded
  count on each affected file. Word and substring searches directly verify
  marked files, so omission cannot create a false negative. `index` names the
  affected root-relative paths and `status` reports aggregate counts without
  disclosing term bodies.
- Validate the complete generated payload with the reader's closed contract
  before writing. A programmatic overlong term now returns an explicit
  `invalid-payload` refusal and cannot create a poisoned cache.

## [0.2.2]

### Fixed

- **Binary and over-size files are no longer invisible to `-f`.** They were
  dropped from the graph entirely, so a filename search could not find them —
  the same "miss reads as absent" class DESIGN §10 called out on the content
  side. They are now name-indexed nodes with empty term sets and a
  `contentSkip` tag; content search (including regex full-scan) never opens
  them. Over-size paths remain listed by `myco index`.
- Persisted optional `k: "b"|"l"` on file records round-trips the skip reason;
  a name-only row that carries term postings still refuses the whole index.
- **The writer now refuses what the reader refuses.** The term-edge ceiling was
  enforced only on load, so an index above it was rejected, rebuilt identically,
  and rejected again — a cache that could never hit. `saveGraph()` now declines
  to write an over-ceiling index and reports why, instead of leaving a file on
  disk that no reader will accept.
- **A refusal no longer reports itself as an absence.** `loadGraph()` collapsed
  "no index yet" and "index refused" into `null`, so a rejected cache announced
  `(first run)` on every invocation and gave the user nothing to act on. The new
  `loadGraphOutcome()` returns `ok` / `absent` / `rejected`, and the CLI and
  `myco status` state which applies and which remedy fits.
- **Only a missing path is absence.** Filesystem errors other than `ENOENT`
  (including invalid paths, permission failures and I/O faults) are rejected
  evidence rather than being relabelled as a first run.
- **Indexing a tree past the ceiling refuses instead of exhausting the heap.**
  Building continued to a graph that could not be serialised; at the sizes this
  triggers on, the process aborted (exit 134) with no diagnosis. It now stops at
  the ceiling with `MYCO-INDEX-TOO-LARGE`, naming the limit, the file count
  reached, and the remedy (index a narrower root).

  Found by running `myco` at a directory holding several repositories: 11,110
  files, 3,063,529 term edges against a 2,000,000 ceiling. The ceiling itself is
  correct and unchanged — it was arriving too late and too quietly.

### Security

- Refuse a persisted file record unless its path is a canonical non-empty
  POSIX-relative path. Parent, dot, empty, backslash, POSIX-absolute,
  Windows-drive and UNC forms invalidate the complete index.
- Close the demonstrated `--no-refresh` path escape in which a crafted
  `.myco/index.json` could make search read and return matching content outside
  the indexed root.
- Treat the decoded cache as hostile: exact record keys, bounded bytes/files/
  term edges, unique file and term identities, finite metadata and positive
  counts are required before graph construction.
- Refuse a direct index symlink or a symlinked `.myco` directory whose resolved
  index escapes the search root.
- Repeat the canonical-path invariant in `SearchGraph.setFile()` so
  programmatic construction cannot bypass the persisted loader.

### Changed

- Walk emits over-size files as `contentSkip: "large"` metas (still reported in
  the skip list) so the indexer can name-index without reading bytes.
- Persist file and term records in canonical lexical order.
- Replace the “always fresh” claim with the precise contract: the default fast
  refresh is metadata-fresh, not content-identity proof. Security-sensitive
  absence claims require the planned content-verified evidence tier.

## [0.2.1]

### Security

- Moved every accepted JavaScript regex operation into a killable worker with a
  hard per-operation deadline. The previous wall-clock check ran only between
  files and could not pre-empt one catastrophic `RegExp.exec()`.
- Added a regression using the overlapping-alternation pattern `(a|aa)+$`; the
  worker is terminated and the result is marked incomplete instead of blocking
  Myco's main process.

### Fixed

- Regex line-prefix caps are now counted and reported. A match beyond the
  200,000-character cap can no longer be presented as an ordinary zero.
- Split result-limit, whole-search timeout, regex-operation timeout and
  line-prefix truncation evidence in both the library result and JSON summary.
- Incomplete coverage now exits `2` even when partial matches exist; it can no
  longer masquerade as a complete grep-compatible success or absence.
- Exported `searchFile` from the public library surface.
- Corrected the package lock's stale `0.1.0` and MIT root metadata.

### Design

- Added `TRIREGEX-INTEGRATION.md`. TriRegex is not yet a drop-in Myco backend:
  certified find-all, smart-case, span units and compatibility gates remain.

## [0.2.0]

The first release that adds a narrowing on purpose — and therefore the clearest
test of this file's standing theme. Every previous entry removed a silence around a
narrowing myco chose for you. `--in` lets you choose one yourself, which does not
make the silence any less dangerous: a mistyped glob excludes the entire index and
returns `0 hits`, exit 1 — byte-identical to a genuine absence, and now with the
user's own confidence behind it. So the reporting shipped with the feature, not
after it.

### Added

- **`--in <glob>` scopes a search to part of the tree**, repeatable (patterns OR
  together). Previously the only way to scope was to point myco at a subtree as its
  ROOT, which built a second index there (`<subtree>/.myco`) that then drifted from
  the first. Field report 2026-07-25: a session wanted "does this token appear
  anywhere under `packages-galerina/**/src`" and had no way to ask.
  - A metacharacter-free pattern is a **segment-aware prefix**, not a string prefix:
    `--in src` matches `src/cli.ts` and never `srcfoo/cli.ts`. The boundary is the `/`,
    because `packages-galerina` and `packages-galerina-enterprise` are different
    projects and a raw prefix would silently merge them.
  - Globs: `*` within a segment · `**` across segments (matching **zero** segments
    too, so `packages/**/src` finds `packages/src/x.ts`) · `?` one non-separator.
  - Deliberately NOT the ignore-file glob compiler in `walk.ts`: extending that
    would change ignore semantics for every rule in every `.gitignore` in the tree,
    a far larger blast radius than this feature earns.
- **The scope reports itself, both ways.** `pathFilterExcluded` counts the
  candidates removed and appears in the summary; `pathFilterMatchedNothing` fires
  when the glob matches **no indexed path at all** and says outright that the zero
  "says nothing about the tree". The two are separate on purpose — *"your query
  found nothing in a valid scope"* and *"your scope contains nothing"* are opposite
  conclusions from identical output, and only the second is a broken query.

### Fixed

- **`prunedToZero` no longer blames the index for the filter's work.** It is now
  measured before scoping, so an empty candidate set caused by `--in` is not
  reported as "no file contains all the query's words" — which would have sent the
  reader to fix a query that was already correct.

### Changed

- An unusable `--in` (empty, or an invalid pattern) is now an **error, exit 2**,
  never a silently-absent filter. Falling back to searching everything is the worst
  option available: the user believes they scoped, and the extra hits arrive looking
  like evidence.
- `--in` combined with a single-FILE target is refused rather than ignored — the
  flag scopes a tree, so against one named file it can only be a mistake.

## [0.1.4]

Two more silent-narrowing fixes, found the same day by two independent sessions —
this file's standing theme, again: the narrowing was defensible, the silence was not.

### Added

- **`node_modules` is pruned by default — loudly — with `--vendored` to include it.**
  At an un-gitted root (a hub directory of many repos) nothing ignores vendored
  trees, so a hub-level index drowned in them. They are now skipped like build
  infrastructure, but unlike `.git`/`.myco` the skip is REPORTED: `myco index`
  names each pruned dir, a search prints a one-line note, and `--vendored`
  restores full coverage. A vendored miss can no longer read as absence.
- **Regex-intent warning.** A pattern carrying strong regex signals (`a|b`, `\(`,
  `\d`, `.*`, `^`/`$` anchors) outside `-e` runs as a LITERAL — correct, but it
  misled two verification probes in one day (a literal `codePoint\(\)` missed a
  file that contains `codePoint()`). myco now says so up front:
  `pattern looks like a regex but ran as a LITERAL word match; pass -e for regex`.
  Deliberately narrow — `foo(`, `.fungi`, `c++` stay quiet.
- **`(0 searched)` now explains itself.** Phase-1 candidate pruning AND-intersects
  the query's word terms; when no file contains them all, zero files are opened.
  The summary now appends `index pruned all candidates: no file contains ALL the
  query's words — miss ≠ absent (regex? use -e)`, and the JSON summary carries
  `prunedToZero`.

### Fixed

- **A leading `**/` in an ignore rule now matches at any depth.** myco's glob turned
  each `*` into `[^/]*`, so `**` collapsed to a single path segment and git's very
  common `**/build/`, `**/.fungi-cache/`, `**/node_modules/` idiom was silently
  unmatched — a nested build cache that a *correct* `.gitignore` already excluded was
  still indexed (git honoured it; myco did not). A leading `**/` is now stripped so the
  remainder matches by basename at any depth. Deeper mid-path `**` remains unsupported
  (documented). Companion to the nested-`.gitignore` fix below.

- **Nested `.gitignore` / `.mycoignore` files are now honoured, scoped to their own
  subtree.** Previously only the root-level ignore file was read, so a subproject
  that ignored its own build output in *its own* `.gitignore` was silently
  overridden. On a real tree a Rust subproject's `dss-host/.gitignore` `/target`
  was ignored and its cargo `target/` incremental-compilation cache — tens of
  thousands of `.bin` artefacts — was indexed, bloating both the on-disk index and
  the pre-search incremental refresh until a whole-tree search timed out. Each
  directory's own ignore file is now loaded as the walk descends and applied only
  to paths beneath it (a rule from `sub/.gitignore` cannot affect a sibling of
  `sub/`). Measured on that tree: **28k files → 4,059**, **index 361 MB → 10.7 MB**,
  **index/refresh 23.6s → 3.8s**. The recurring lesson holds — the silent scope
  violation (indexing what the project said not to) was the defect, not the size.

- **Whole-word matching no longer discards every call site of a pattern ending in
  punctuation.** The word-boundary lookaround was applied at *both* edges
  unconditionally, including where the pattern's own edge character was already a
  non-word character. For `foo(` the trailing test landed on the character *after*
  the paren, so `foo(bar)` was rejected while `foo("x")`, `foo()` and the
  declaration survived — a total failure that read as a small under-count.
  Boundary tests are now applied **per edge**, only where the pattern's own edge
  character is a word constituent. `foo(` keeps whole-word protection on its left
  (still no match inside `refoo(`) and stops filtering on its right.

  Measured on a real tree: `assembleWAT(` went from **5 files to 99**;
  `renderWAT(` from **2 to 106**.

  This is a deliberate divergence from `grep -w`, which applies both edges
  unconditionally — but grep's *default* is not `-w`, while myco's is, so the same
  semantics become a trap rather than an opt-in.

### Added

- **Word mode now reports what the boundary rule discarded.** When whole-word
  matching rejects files that contain the pattern verbatim, the summary says so
  and names the escape hatch:

  ```
  0 hits · 0 files · (44 searched) · 4 files contain the pattern but were
  excluded by whole-word matching — try -s
  ```

  A legitimately narrow result stays narrow — this is not a semantics change — but
  it can no longer be mistaken for absence. Exposed as `wordBoundaryExcluded` in
  `--json`. A genuinely absent pattern reports zero exclusions.

## [0.1.3] — 2026-07-18

### Added

- **ReDoS guard on user regexes** (`-e`). Patterns that are exponential by
  construction — nested unbounded quantifiers such as `(a+)+`, absurd bounded
  repetition counts — are **refused before compilation**, and matching is bounded
  by an input-length cap and a wall-clock budget. A search can no longer be turned
  into a hang.

  Honest scope: a mitigation, not immunity. Full immunity needs a non-backtracking
  engine; the static refusal plus the bounds close the practical hole.

### Fixed

- `--version` reported `0.1.0` after a release. The version-drift test now pins
  the `VERSION` constant to `package.json` and caught the incomplete bump itself.

## [0.1.2] — 2026-07-16

### Fixed

- **Over-size file skips are no longer silent.** Files above `--max-size` were
  omitted from the index with no indication. They are now counted, listed by
  `myco index`, and noted on the search path. A coverage cap is never a silent one.
- Version drift between `package.json` and the `VERSION` constant, plus a
  regression test that fails if they diverge again.
- Encoding repair in `README.md`, `DESIGN.md` and `package.json`.

## [0.1.1] — 2026-07-16

### Fixed

- **Leading-dot filename queries are extension matches.** `-f .fungi` matched only
  283 of 447 files, because the word-mode lookbehind at the dot demands a non-word
  character while every ordinary stem ends in one — so `stem.fungi` could never
  match. A slash-free filename query beginning with `.` is now an `endsWith` match.
  Smart-case preserved; content search untouched; decoys covered (a directory
  named like the extension, and a `.fungi.bak` suffix).

## [0.1.0] — 2026-07-11

Initial release. *grep, but it grows a graph.*

- Graph index: `file --contains--> term`, with a persisted forward index and
  inverted/filename indexes rebuilt in memory on load.
- Two-phase search — prune via the graph without I/O, then verify by reading only
  candidate files.
- Whole-word matching by default, `-s` substring, `-e` regex.
- Smart-case, Unicode-correct folding (accents preserved, case folded).
- Filename and content search through the same graph.
- Incremental refresh on every search; `--no-refresh` to skip.
- Ranked output, `.gitignore`/`.mycoignore` support, binary and size skips.
- Zero runtime dependencies.

[Unreleased]: https://github.com/TritHypha/myco/compare/v0.1.3...HEAD
[0.1.3]: https://github.com/TritHypha/myco/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/TritHypha/myco/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/TritHypha/myco/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/TritHypha/myco/releases/tag/v0.1.0
