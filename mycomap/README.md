# mycomap

**Graph-like structural intent indexer, auto-documentation generator, and multi-plane (X/Y/Z) search tool** for software engineering projects, mathematical documents, and engineering documents.

Built to complement `myco`: while `myco` indexes exact text tokens for fast search, `mycomap` maps **what each file is, why it exists, how it is wired, whether it is unverified/planned/deprecated/test, and where it lives across your working tree (X), Git branches (Y), and Git worktrees (Z)** — without ever modifying your code or checking out branches.

## Core Capabilities

1. **Fixed 17-Category Intent Taxonomy** (with `unknown` fallback when evidence is insufficient):
   - Software: `entrypoint`, `component`, `service-auth`, `service-crypto`, `service-api`, `service-data`, `service-compute`, `service-infra`, `helper`, `self-correction`, `config`, `test`
   - Docs, Math & Engineering: `doc-architecture`, `doc-governance`, `doc-math`, `doc-engineering`
   - Fallback: `unknown`
2. **Evidence-Backed Classification**: Every classification records locator-only evidence (path signals, functions/flows/gates, imports, document headings, keywords), confidence (`high`/`medium`/`low`/`none`), and basis (`ASSERTED` vs `INFERRED`).
3. **Implementation Status & Wiring**: Distinguishes `unverified`, `test`, `planned`, and `deprecated`, and detects `connected`, `entrypoint`, `unwired`, `test-only`, and `document` wiring.
   - `unverified` is the default. mycomap only reads structure; it never builds, runs, or tests code, so it does not claim a file is "working". The earlier `working` label meant only "not test, planned, or deprecated".
   - `deprecated` includes files inside archive directories, including prefixed or suffixed names such as `archive-ts-packages/`, `pkgs-archive/`, and `old_archived/`. Matching is by whole name token, so `architecture/`, `research/`, `archiver`, and product names such as `data-archive/` or `galerina-data-archive/` are not treated as archives. A file name containing "archive" does not count; only directory names do.
   - **Host `.wasm` tracing**: `.wasm` artifacts are recorded by path and size only (their bytes are never read). When a host `.mjs`/`.js`/`.ts` loads a `.wasm` (literal path, `new URL(...)`, or `loadWasm("name")`), mycomap links the host to the `.fungi` source the artifact was compiled from. The mapping comes from a build manifest or build script that names both files (`ASSERTED`), otherwise from a unique matching stem with `-`/`_`/case ignored, preferring the same package (`INFERRED`). Multi-line `import { ... } from` statements are resolved too. Links are recorded in `relations.loadedByHosts` (on the `.fungi`), `relations.loadedWasm` (on the host), and `relations.compiledFrom` (on the `.wasm`).
   - **.fungi and host wiring**: .fungi named imports, re-exports, and plugin imports are linked. Hosts that read .fungi files directly, through hash-pinned maps or manifests, or through constructed .wasm paths (defaults, literal arguments, and imported loaders) are linked statically. Ambiguous basenames are not guessed. Tests, audits, and archives do not count as production wiring for .fungi, .gate, or .wasm files.
   - **Structural artifacts**: clearly identifiable non-source files get fixed categories: fixtures/golden/snapshots -> `test`; receipts and files under `evidence/` -> `doc-governance`; `LICENSE` -> `doc-governance`; `*.log` and `logs/` -> `service-infra`; CSV/TSV/JSONL data, `data/` datasets, and `results/` outputs -> `service-data`; generated build metadata (`sbom.json`, `*.lmanifest`, `build-manifest.json`, `.graph/`, lockfiles, `*.tsbuildinfo`, `generated/`) -> `config`; compiled `.wat`/`.wasm` -> `service-compute` unless a confident domain category applies. Each record carries `artifactKind`. Genuinely unclear files stay `unknown`.
   - Content marks a whole file as deprecated only when it explicitly declares that file deprecated, obsolete, or retired (for example a header banner, file-level status, or "This module is deprecated"). Domain values and deprecation of individual functions do not.
   - **Known-answer tests**: source files named `kat-*.ts`, `kat_*.py`, or `known-answer-*.mjs` (and equivalent code extensions) are classified as tests and linked to the source they cover.
4. **Relationship Graph**: Maps dependencies, dependents, covering tests (`ASSERTED` imports and `INFERRED` naming), and doc-to-code links. The index retains all unique documentation references and all documentation drift findings; generated Markdown and CLI summaries may display only a subset.
5. **X / Y / Z Multi-Plane Indexing, Visual Graph & Search**:
   - **X**: Working tree on disk
   - **Y**: All local Git branches, read directly from Git objects (`git ls-tree` + `git cat-file --batch`) without checking anything out
   - **Z**: All Git worktrees on disk, including uncommitted and untracked files
   - Visual Mermaid graph (`.mycomap/GRAPH.md`) and auto-generated index (`.mycomap/INDEX.md`) cover X, Y, and Z.
   - Search shows each relative file path once, with a short description and related files. Uncommitted files are marked `uncommitted`; branch and other-worktree results identify their location. Use `--verbose` for scores, matching fields, wiring, and commit.
6. **Automatic Incremental Refresh & Stale-Entry Detection**: Every search checks the requested planes and refreshes changed files before returning results. Reuses unchanged files by size/mtime/SHA-256 and detects modified/deleted files plus broken or outdated doc-to-code references.
7. **Synonym-Aware Search**: Searching `auth` also surfaces certificates, signing, login, tokens, revocation, and permissions; searching `lint` surfaces ESLint, drift checks, and CI workflows.

## Zero-Trust & Safety Guarantees

- **Offline & zero runtime dependencies** (pure Node.js >= 20 ESM).
- **Strictly read-only** outside `<project>/.mycomap/`. Never creates, switches, checks out, or deletes branches or worktrees.
- **Never executes indexed code** and **never follows symlinks outside the project root**.
- **Locator-only index**: stores identifiers, symbols, locators, edges, hashes, and coverage counts — never source bodies or secrets.
- **Hardcoded secret exclusions**: never reads `.env*`, `keys/`, `.cookie`, `bitcoin.conf`, wallet files, private keys, seed phrases, `receiving.local`, `gdpr-agent/`, or `.myco/index.json`.
- **Ignored files and self-ignoring cache**: Indexing respects root and nested `.gitignore` files, with deeper rules taking precedence. `.mycomap/` contains its own `.gitignore` (`*`) and is never indexed itself.
- **No silent misses**: skipped files (secret, binary, oversize, ignored, symlink-outside-root, unreadable) are explicitly counted in `manifest.json` and `INDEX.md`.

## Usage

```bash
# Index X (working tree), Y (all local branches), and Z (all worktrees)
node bin/mycomap.mjs index /path/to/project

# Search the current working tree; refreshes automatically
node bin/mycomap.mjs search auth /path/to/project
node bin/mycomap.mjs search cert /path/to/project --branch feature-x
node bin/mycomap.mjs search cert /path/to/project --worktree wt-name
node bin/mycomap.mjs search "" /path/to/project --category service-auth --wiring unwired

# Compare two planes/branches/worktrees
node bin/mycomap.mjs compare main feature-x /path/to/project

# Comparison reports inferred moved folders and files separately. Folders match
# by shared relative paths even when contents changed, including splits across
# several destinations. Ambiguous matches remain unmatched; --json lists all files.

# Check staleness and doc-vs-code drift
node bin/mycomap.mjs stale /path/to/project

# Print Mermaid visual graph for X, Y, and Z
node bin/mycomap.mjs graph /path/to/project

# List fixed categories
node bin/mycomap.mjs categories
```

## Search and refresh

By default, `search` returns the 10 most relevant files in the current working tree (X). Each path appears once. Active source files and primary documents rank above tests, evidence, and generated files. Archived and deprecated files are hidden unless you add `--include-archives` or `--status deprecated`.

| Search option | Effect |
| --- | --- |
| `--limit <n>` | Show up to `n` files (default: 10) |
| `--include-archives` | Include archived and deprecated files |
| `--branches`, `--worktrees` | Include all local branches or other worktrees alongside the current working tree |
| `--branch <name>`, `--worktree <text>` | Search only the named branch or matching other worktrees |
| `--plane <X\|Y\|Z\|all>` | Search only the selected plane |
| `--all` | Search all enabled planes |
| `--no-refresh` | Search the cached index without checking for changes; results may be stale |
| `--verbose`, `--json` | Show extra details or structured output |

Only the planes requested by a search are refreshed. The first search after upgrading migrates an older index automatically. If refreshing fails, mycomap prints a warning to stderr and returns cached results marked stale.

Indexing remembers whether branches and worktrees are enabled. Use `index <dir> --no-branches` or `--no-worktrees` to disable them, and `--branches` or `--worktrees` to enable them. Older indexes infer these settings from the planes they contain. If an older index has no worktrees, an explicit worktree search stops and tells you to enable them:

```bash
node bin/mycomap.mjs index /path/to/project --worktrees
node bin/mycomap.mjs search cert /path/to/project --worktrees
```

With `--all`, disabled planes are omitted and a warning is printed. Run `node bin/mycomap.mjs --help` for all options.

## Tests

```bash
npm test
```

## Excluded storage

mycomap always skips .mycomap, .docgen, .lookup-cache, .lookupcache and .lookup-cache-pending directories.
