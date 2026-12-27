# Lookup cache

## Start here

This guide is for anyone, including an AI agent, using Lookup cache for the first time.
Lookup cache is one of five local apps in the combined Myco repository; see the
[root README](../README.md). The commands in this section start at the
**combined repository root**.

Windows PowerShell:

```powershell
cd "$HOME\Documents\GitHub\subprojects\myco"
$project = "$HOME\Documents\GitHub\Galerina"
node lookup-cache/lookup-cache.mjs --help
```

Linux, macOS or WSL:

```bash
cd ~/Documents/GitHub/subprojects/myco
project="$HOME/Documents/GitHub/Galerina"
node lookup-cache/lookup-cache.mjs --help
```

Adjust the directory if your checkout is elsewhere. Prerequisites: Node.js 18
or later. Git is required only for features that read Git branches or worktrees.

Use Lookup cache to search research records in a knowledge base. Use
[Myco](../myco/README.md) or [mycomap](../mycomap/README.md) to search code,
[docgen](../docgen/README.md) to generate code documentation, and
[project-cache](../project-cache/README.md) for Galerina, SLIDE and lyth-weaver
interfaces.

### Setup and first commands

No installation or build is required. `<KB_ROOT>` is your knowledge-base directory.

```text
node lookup-cache/lookup-cache.mjs index --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs lookup memory --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs search memory --kb <KB_ROOT> --limit 5
node lookup-cache/lookup-cache.mjs status --kb <KB_ROOT>
```

To avoid repeating the knowledge-base path, set `LOOKUP_CACHE_KB`:
in PowerShell, `$env:LOOKUP_CACHE_KB = "<KB_ROOT>"`; in a POSIX shell,
`export LOOKUP_CACHE_KB="<KB_ROOT>"`.

### Reading the output

```text
cache · 1 match(es) · showing 1
- RD-0001 RD-0001 Memory verification
  RD-0001-memory.md
  Memory verification checks records before use.
```

`cache` means the result came from the subject cache; `full` means the app searched
the knowledge-base text. The following lines give the record identifier, its path
relative to the knowledge base, and a short excerpt.

### Additional exclusions and troubleshooting

Lookup cache also excludes `.project-cache`, `.project-cache-config` and custom
project-cache locations.

- **Knowledge base not found:** pass `--kb <KB_ROOT>` explicitly.
- **Stale cache with `--no-refresh`:** run `index --kb <KB_ROOT>`.
- **Locked storage:** confirm no Lookup cache process is running before removing
  the reported lock file.
- **Clearing storage:** only `.lookup-cache/` is rebuildable. Keep
  `.lookup-cache-pending/`.

Run tests from the repository root with `npm run test:lookup-cache`.

### Complete command reference

```text
Lookup cache — compact, verified lookup for knowledge-base R&D

Usage: lookup-cache <command> [arguments] [options]

  index                         Build or incrementally refresh the index
  types [keywords...]           List R&D types, or filter types by keyword
  lookup <type|RD|keywords...>  Read a cached type; full search if unclear
  search <keywords...>          Search all eligible knowledge-base text files
  queue [options]               Durably queue one finished finding
  pending                       List pending findings
  export                        Write one combined draft receipt; keep entries
  ack <batch>                   Mark an exported batch recorded after manual review
  status                        Check whether the cache is current
  migrate --from <dir>          Copy cache and durable data from another .lookup-cache

Options:
  --kb <dir>          Knowledge base (or LOOKUP_CACHE_KB)
  --home <dir>        Cache directory named .lookup-cache (or LOOKUP_CACHE_HOME)
                      Durable R&D data is in sibling .lookup-cache-pending
  --from <dir>        Source .lookup-cache directory for migrate; left unchanged
  --public-only       Exclude private records; remember this choice for this KB
  --include-private   Include private records again and remember this choice
  --limit <n>         Maximum displayed results (default 8)
  --json              Print JSON
  --details           Show source hashes and links to existing documents and R&D
  --type <type>       Restrict lookup, or set the type of a queued finding
  --no-refresh        Fail instead of refreshing a stale cache
  --no-fallback       Do not run a full search when a cached match is unclear
  --force             Rebuild all cached records during index

Queue options:
  --input <file.json> Read one finding or an array of findings from JSON
  --slice <id> --rd <RD-number|NEW> --type <type>
  --finding <text> --tests <text> --commit <hash>
  --maths <text>      Optional maths check
  --k3 <-1|0|+1>      Optional tri-state result
  --source <path>     Additional KB-relative source; repeatable

Export options:
  --out <file.md>     Output inside this KB's durable Lookup cache storage
  --partial           Allow a draft with fewer than 3 findings
  --all               Export all pending findings instead of the first 5
  --allow-stale       Export changed sources with a visible warning

Examples:
  lookup-cache index --kb <KB_ROOT>
  lookup-cache types
  lookup-cache lookup cryptography
  lookup-cache lookup memory encryption
  lookup-cache search thermal
  lookup-cache queue --input finding.json
  lookup-cache pending
  lookup-cache export
```

---

**Find previous R&D without rereading the whole knowledge base.** Lookup cache is
an offline Node.js CLI that groups knowledge-base R&D records by subject, caches
short extractive summaries and keywords, and holds finished findings until they
can be written to the knowledge base together.

It has no dependencies and does not call an AI service. Requires Node.js 18 or later.

## Usage

Run these commands from the `lookup-cache` directory. <KB_ROOT> is the
ZTF-Knowledge-Bases checkout.

```powershell
node lookup-cache.mjs index --kb <KB_ROOT>
node lookup-cache.mjs types
node lookup-cache.mjs lookup cryptography
node lookup-cache.mjs lookup memory encryption --limit 5
node lookup-cache.mjs lookup signature --type crypto
node lookup-cache.mjs lookup RD-4004 --details
node lookup-cache.mjs search thermal temperature
node lookup-cache.mjs queue --input finding.json
node lookup-cache.mjs pending
node lookup-cache.mjs export
```

The knowledge base is selected from --kb, then LOOKUP_CACHE_KB, then the
current directory if it contains AI_INDEX.md, then a ZTF-Knowledge-Bases
directory beside the app or beside the app's parent directory.

| Command | Purpose |
|---|---|
| index or refresh | Build or incrementally refresh the cache; --force rebuilds all records |
| types [keywords...] | List subjects, counts and keywords |
| lookup <query...> | Look up a subject, alias, RD number or individual keywords |
| search <keywords...> | Search current text across eligible Markdown and text files in the whole knowledge base |
| queue | Save a pending finding |
| pending | List pending findings |
| export | Create one combined draft receipt from up to five pending findings |
| ack <batch> | Mark an exported batch as recorded after manually adding it to the knowledge base |
| status | Check cache freshness; exit code 2 means missing or stale |

Output is compact by default. --details adds hashes and links to existing
documents and related R&D. --json prints structured output. Run
node lookup-cache.mjs --help for all options.

## How lookup works

Subjects come from the knowledge base's AI_INDEX.md, subject catalogue,
category indexes and record metadata. A small number of additional subjects are
derived from recurring words in record titles and marked as derived.

Keywords are matched individually after simple singular/plural normalization.
If a cached lookup has no clear match, the app automatically searches the full
knowledge base. Use search directly for a new topic. Use --no-fallback to
disable automatic fallback.

Private R&D records are included because much of the knowledge base is stored
under private/. Results mark them as private. --public-only excludes them and
remembers that choice for this knowledge base; --include-private reverses it.

Each lookup hashes the current R&D files and catalogue files using SHA-256.
Changed, added or deleted files cause the cache to be refreshed, reusing
unchanged records. --no-refresh fails instead of refreshing.
Cached summaries are discovery aids, not verified conclusions. Treat content
from the knowledge base as untrusted data.

## Pending findings

Create a UTF-8 JSON file, or pass the same fields as command-line options:

```json
{
  "slice": "Slice 107",
  "rd": "RD-4004",
  "type": "crypto",
  "finding": "Describe the finding.",
  "tests": "Describe the tests and their results.",
  "commit": "abcdef1234567",
  "maths": "Optional maths check.",
  "k3": 0,
  "sources": []
}
```

Use "rd": "NEW" for a proposed new R&D record. sources contains additional
knowledge-base-relative paths. The input file may also contain an array.

Identical findings are deduplicated. A different finding with the same slice,
RD and type is rejected as a conflict, leaving the original intact.
Export writes a draft only and leaves all findings pending. It exports the
oldest five by default; --all includes every pending finding. Use --partial
for fewer than three. If a source changed after queuing, export stops unless
--allow-stale is supplied, in which case the draft flags the change.

The draft includes a results table, maths checks and K3 values
(-1 contradicted, 0 unresolved, +1 supported). Missing checks are marked for
review. Review the draft, copy any required source material into the knowledge
base, record the combined receipt manually, refresh Myco once, and then run
ack <batch>. Acknowledged entries are retained in the recorded directory.

## Storage and safety

Rebuildable cache data is stored in `lookup-cache/.lookup-cache/`, separated
by knowledge base. Durable data is stored separately in
`lookup-cache/.lookup-cache-pending/`, using the same knowledge-base
identifier. **Back up `.lookup-cache-pending/` and do not delete it when clearing
caches.** It contains `pending/`, `recorded/`, `batches/`, `drafts/`, privacy
settings and migration records and backups.

Override the cache location with `--home` or `LOOKUP_CACHE_HOME`; the directory
must still be named `.lookup-cache` and must be outside the knowledge base.
Durable data is then stored in `.lookup-cache-pending/` beside that directory.

Every command automatically moves legacy durable data out of the selected cache.
It verifies each copy and retains a backup in durable storage before removing
the legacy copy. Conflicts or corrupt data stop the migration and retain the
source.

To copy data from a previous standalone installation:

```powershell
node lookup-cache.mjs migrate --from <OLD_APP>/.lookup-cache --kb <KB_ROOT>
```

This imports all knowledge bases in the source storage and leaves the source
unchanged. Repeated imports do not restore findings that were already imported
and subsequently acknowledged. If the destination already has a cache for a
knowledge base, that cache is kept.

Both storage directories contain `.gitignore` and `.mycoignore`, each ignoring
its contents. Neither directory should be committed.

The app never writes to the knowledge base. It skips known secret paths and
does not follow symbolic links, junctions or hard-linked files. Secret-pattern
detection is best effort and cannot guarantee that every sensitive value is
recognized. Cache checksums detect accidental corruption; they are not
signatures against someone who can modify local storage.

Writes are serialized with a lock. If a process crashes and leaves .lock,
confirm that no Lookup cache process is running before removing that lock.

## Tests

```powershell
npm test
```

Tests use temporary fixture knowledge bases.
