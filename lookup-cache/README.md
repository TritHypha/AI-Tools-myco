# Lookup cache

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
