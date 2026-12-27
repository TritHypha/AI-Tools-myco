# mycomap

## Start here

This guide is for anyone, including an AI agent, using mycomap for the first time.
mycomap is one of five local apps in the combined Myco repository; see the
[root README](../README.md). The commands in this section start at the
**combined repository root**.

Windows PowerShell:

```powershell
cd "$HOME\Documents\GitHub\subprojects\myco"
$project = "$HOME\Documents\GitHub\Galerina"
node mycomap/bin/mycomap.mjs --help
```

Linux, macOS or WSL:

```bash
cd ~/Documents/GitHub/subprojects/myco
project="$HOME/Documents/GitHub/Galerina"
node mycomap/bin/mycomap.mjs --help
```

Adjust the directory if your checkout is elsewhere. Prerequisites: Node.js 20
or later. Git is required only for features that read Git branches or worktrees.

Use mycomap to learn what files are for and how they connect. Use
[Myco](../myco/README.md) for exact full-text search,
[docgen](../docgen/README.md) for function-level documentation,
[Lookup cache](../lookup-cache/README.md) for research records, and
[project-cache](../project-cache/README.md) for shared Galerina, SLIDE and
lyth-weaver information.

### Setup and first commands

No installation or build is required.

```text
node mycomap/bin/mycomap.mjs index <PROJECT> --no-branches --no-worktrees
node mycomap/bin/mycomap.mjs search memory <PROJECT> --limit 5
node mycomap/bin/mycomap.mjs status <PROJECT>
node mycomap/bin/mycomap.mjs stale <PROJECT>
node mycomap/bin/mycomap.mjs index <PROJECT> --branches
node mycomap/bin/mycomap.mjs compare X:working Y:main <PROJECT>
```

Replace `<PROJECT>` with the directory to map. The last command compares the
working tree with the `main` branch. Use the `Y:` prefix to select a branch;
a bare branch name can resolve to the working tree instead.

### Reading the output

```text
1 file(s) for 'memory'
src/memory.mjs
  Verify a memory record before returning it.
  docs README.md
```

The first line gives the number of matching files. Each result names a file,
describes it, and may list related files, tests or documentation. Add
`--verbose` for scores and classification details, or `--json` for structured data.

### Configuration and cache

mycomap stores its index in `<PROJECT>/.mycomap/`. Indexing remembers whether
branches and worktrees are enabled. Use `index <PROJECT> --deep` to reparse every
file. Search refreshes the requested data automatically unless `--no-refresh` is
given. The cache contains its own `.gitignore`.

mycomap also excludes `.project-cache`, `.project-cache-config` and custom
project-cache locations, including previously registered locations.

### Limitations and troubleshooting

- Classification and inferred relationships are heuristic; verify them in the source.
- If a comparison says **Target not found**, use one of the target names listed
  in the error, such as `X:working`, or enable branches with `index <PROJECT> --branches`.
- If no index exists, run `index <PROJECT>`.
- If expected files are hidden as archived or deprecated, add `--include-archives`.
- mycomap writes its cache into the indexed project, so do not run it on a
  project that must remain read-only.

Run tests from the repository root with `npm run test:mycomap`.

### Complete command reference

```text
mycomap 0.1.0 — Graph-like project intent indexer & X/Y/Z (working tree, branches, worktrees) search.

USAGE
  mycomap index [dir] [options]          Create or update the index; remembers indexing settings
  mycomap search <query> [dir] [options] Refresh if needed and search the current working tree
  mycomap status [dir] [--json]          Show indexed planes, categories, and coverage
  mycomap stale [dir] [--json]           Check stale index entries and doc-vs-code drift
  mycomap compare <A> <B> [dir] [--json] Compare two planes/branches/worktrees
  mycomap graph [dir]                    Print visual Mermaid graph covering X, Y, and Z
  mycomap categories                     List the fixed 17-category taxonomy

SEARCH OPTIONS
  --limit <n>         Max search results (default: 10)
  --include-archives  Include archived and deprecated files (hidden by default)
  --branches          Include all local Git branches with the current working tree
  --worktrees         Include all other Git worktrees with the current working tree
  --all               Search working tree, branches, and worktrees
  --plane <X|Y|Z|all> Search only X (working tree), Y (branches), Z (worktrees), or all
  --category <id>     Filter search by category ID
  --status <status>   Filter search by unverified|test|planned|deprecated
  --wiring <wiring>   Filter search by connected|entrypoint|unwired|test-only|document
  --no-synonyms       Disable synonym expansion during search
  --no-refresh        Use the cached index without refreshing (may be stale)
  --verbose           Show scores, matching fields, and wiring details

INDEX OPTIONS
  --no-branches       Disable and remember skipping Y (branches)
  --no-worktrees      Disable and remember skipping Z (worktrees)
  --branches          Enable and remember Y (all branches)
  --worktrees         Enable and remember Z (all worktrees)
  --deep              Re-hash and re-parse all files during index

COMMON OPTIONS
  --root <dir>        Project root directory (default: cwd)
  --branch <name>     Search a specific branch, or restrict indexing to it
  --worktree <substr> Search a specific other worktree, or restrict indexing to it
  --json              Output structured JSON
  -h, --help          Show this help
```

---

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
node bin/mycomap.mjs compare Y:main Y:feature-x /path/to/project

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
mycomap also skips .project-cache, .project-cache-config and registered custom project-cache locations.
