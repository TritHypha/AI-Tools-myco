# mycomap

**Graph-like structural intent indexer, auto-documentation generator, and multi-plane (X/Y/Z) search tool** for software engineering projects, mathematical documents, and engineering documents.

Built to complement `myco`: while `myco` indexes exact text tokens for fast search, `mycomap` maps **what each file is, why it exists, how it is wired, whether it is working/planned/deprecated, and where it lives across your working tree (X), Git branches (Y), and Git worktrees (Z)** — without ever modifying your code or checking out branches.

## Core Capabilities

1. **Fixed 17-Category Intent Taxonomy** (with `unknown` fallback when evidence is insufficient):
   - Software: `entrypoint`, `component`, `service-auth`, `service-crypto`, `service-api`, `service-data`, `service-compute`, `service-infra`, `helper`, `self-correction`, `config`, `test`
   - Docs, Math & Engineering: `doc-architecture`, `doc-governance`, `doc-math`, `doc-engineering`
   - Fallback: `unknown`
2. **Evidence-Backed Classification**: Every classification records locator-only evidence (path signals, functions/flows/gates, imports, document headings, keywords), confidence (`high`/`medium`/`low`/`none`), and basis (`ASSERTED` vs `INFERRED`).
3. **Implementation Status & Wiring**: Distinguishes `working`, `test`, `planned`, and `deprecated`, and detects `connected`, `entrypoint`, `unwired`, `test-only`, and `document` wiring.
4. **Relationship Graph**: Maps dependencies, dependents, covering tests (`ASSERTED` imports and `INFERRED` naming), and doc-to-code links.
5. **X / Y / Z Multi-Plane Indexing, Visual Graph & Search**:
   - **X**: Working tree on disk
   - **Y**: All local Git branches, read directly from Git objects (`git ls-tree` + `git cat-file --batch`) without checking anything out
   - **Z**: All Git worktrees on disk, including uncommitted and untracked files
   - Visual Mermaid graph (`.mycomap/GRAPH.md`) and auto-generated index (`.mycomap/INDEX.md`) cover X, Y, and Z.
   - Search labels every hit with plane, branch, worktree, commit, `uncommitted`, and `onlyInTarget` (missing from `main`).
6. **Incremental Refresh & Stale-Entry Detection**: Reuses unchanged files by size/mtime/SHA-256 and detects modified/deleted files plus broken or outdated doc-to-code references.
7. **Synonym-Aware Search**: Searching `auth` also surfaces certificates, signing, login, tokens, revocation, and permissions; searching `lint` surfaces ESLint, drift checks, and CI workflows.

## Zero-Trust & Safety Guarantees

- **Offline & zero runtime dependencies** (pure Node.js >= 20 ESM).
- **Strictly read-only** outside `<project>/.mycomap/`. Never creates, switches, checks out, or deletes branches or worktrees.
- **Never executes indexed code** and **never follows symlinks outside the project root**.
- **Locator-only index**: stores identifiers, symbols, locators, edges, hashes, and coverage counts — never source bodies or secrets.
- **Hardcoded secret exclusions**: never reads `.env*`, `keys/`, `.cookie`, `bitcoin.conf`, wallet files, private keys, seed phrases, `receiving.local`, `gdpr-agent/`, or `.myco/index.json`.
- **No silent misses**: skipped files (secret, binary, oversize, ignored, symlink-outside-root, unreadable) are explicitly counted in `manifest.json` and `INDEX.md`.

## Usage

```bash
# Index X (working tree), Y (all local branches), and Z (all worktrees)
node bin/mycomap.mjs index /path/to/project

# Synonym-aware search across X, Y, and Z
node bin/mycomap.mjs search auth /path/to/project
node bin/mycomap.mjs search cert /path/to/project --branch feature-x
node bin/mycomap.mjs search cert /path/to/project --worktree wt-name
node bin/mycomap.mjs search "" /path/to/project --category service-auth --wiring unwired

# Compare two planes/branches/worktrees
node bin/mycomap.mjs compare main feature-x /path/to/project

# Check staleness and doc-vs-code drift
node bin/mycomap.mjs stale /path/to/project

# Print Mermaid visual graph for X, Y, and Z
node bin/mycomap.mjs graph /path/to/project

# List fixed categories
node bin/mycomap.mjs categories
```

## Tests

```bash
npm test
```
