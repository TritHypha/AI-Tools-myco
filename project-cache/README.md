# project-cache

project-cache is an offline, deterministic command-line app that extracts a compact
searchable cache from three projects: **Galerina**, **SLIDE** and **lyth-weaver**.
It stores function signatures, `.fungi` syntax and security rules, and lines that
describe how the projects exchange GIR v2 data. Use it to find a small set of
relevant source locations before opening full files. It uses only the local CPU;
it does not call an AI model or the network, and it never executes project code.

Use [Myco](../myco/README.md) for full-text search in any project,
[mycomap](../mycomap/README.md) for file relationships,
[Lookup cache](../lookup-cache/README.md) for knowledge-base R&D, and
[docgen](../docgen/README.md) for generated documentation of any project.
See the [root README](../README.md) for the combined repository.

## Setup

Requires Node.js 20 or later. No packages need to be installed and no build is
needed. Keep this folder beside `docgen/` and `lookup-cache/`, because
project-cache reuses their extraction, path and text helpers.

Run all commands below from the root of the combined Myco repository.
In Windows PowerShell:

```powershell
cd "$HOME\Documents\GitHub\subprojects\myco"
node project-cache/bin/project-cache.mjs build
```

In Linux, macOS or WSL:

```bash
cd ~/Documents/GitHub/subprojects/myco
node project-cache/bin/project-cache.mjs build
```

Adjust the first path if your checkout is elsewhere. The remaining commands are
the same in PowerShell and POSIX shells. Replace placeholders such as `<DIR>`
with real paths and quote paths containing spaces.

## Usage

```text
node project-cache/bin/project-cache.mjs config
node project-cache/bin/project-cache.mjs build
node project-cache/bin/project-cache.mjs build --project SLIDE
node project-cache/bin/project-cache.mjs search commitOwnerK3 --project Galerina --limit 3
node project-cache/bin/project-cache.mjs functions verify --project SLIDE --limit 3
node project-cache/bin/project-cache.mjs search flow contract --kind syntax --limit 3
node project-cache/bin/project-cache.mjs search untrusted --kind security
node project-cache/bin/project-cache.mjs shared GIR v2 --limit 3
node project-cache/bin/project-cache.mjs status
node project-cache/bin/project-cache.mjs check
node myco/dist/cli.js --app project-cache search verify --project lyth-weaver
```

| Command | What it does |
|---|---|
| `build` | Creates the cache or refreshes changed files. |
| `search <query...>` | Refreshes the cache, then searches all three projects or the selected section. |
| `functions <query...>` | Searches only function signatures. |
| `shared [query...]` | Searches the shared section. Without a query, lists high-priority shared entries. |
| `status` | Compares the cache with current sources without writing. |
| `check` | Same as `status`, but exits with 1 if any selected section is missing or stale. |
| `config` | Shows the effective cache and project locations. |
| `configure` | Saves a cache location or project locations. |

| Option | Meaning |
|---|---|
| `--cache-dir <dir>` | Use another cache directory for this command. Only `configure` saves it as the default. |
| `--project <name>` | `Galerina`, `SLIDE`, `lyth-weaver` or `shared` (case-insensitive). |
| `--kind <kind>` | `function`, `syntax`, `security`, `gir` or `cross-project`. |
| `--limit <n>` | Maximum results, 1–50; default 8. |
| `--max-bytes <n>` | Maximum output size, 512–100000 bytes; default 3000. |
| `--json` | Print JSON. |
| `--no-refresh` | Return an error and no results if the cache is missing or stale. |
| `--rebuild` | With `build`, re-extract everything from source, including after cache corruption. |
| `--galerina <dir>`, `--slide <dir>`, `--lyth-weaver <dir>` | With `configure`, save a different location for that project. |
| `--default` | With `configure`, restore the default cache location. |
| `--help`, `-h` | Show help. |

### Example output

```text
current: 1 of 8053 matches (limited); reference only, not authorization
Galerina/packages/fungi/memory/src/owner-policy.fungi:19 [function] commitOwnerK3(restartV: Int, cleanupV: Int, retentionV: Int) -> Int [effects: none] — Gate a release commit on recovery and cleanup.
```

Each result has the form `project/path:line [kind] text`, with the best match
first. Open the cited source to read the surrounding context. The header says
how many results are shown and how many entries matched; `(limited)` means the
result or byte limit omitted some matches. Build and status output reports files,
entries, functions, and the number of files parsed, reused and removed.
JSON output includes a `notice` field.

Exit codes: **0** success; **1** no search results or `check` found a stale cache;
**2** invalid input, unsafe path, corrupt cache, missing project or refused stale data.

## Configuration and cache location

The default cache is `.project-cache` in the directory that contains the three
projects. When this repository is at `<GITHUB_ROOT>/subprojects/myco`, the default
is `<GITHUB_ROOT>/.project-cache`, and the projects are read from
`<GITHUB_ROOT>/Galerina`, `<GITHUB_ROOT>/SLIDE` and `<GITHUB_ROOT>/lyth-weaver`.
If the repository is not inside a folder named `subprojects`, the base directory
is `Documents/GitHub` under the current user's home.

```text
node project-cache/bin/project-cache.mjs configure --cache-dir "<DIR>"
node project-cache/bin/project-cache.mjs configure --galerina "<GALERINA_ROOT>" --slide "<SLIDE_ROOT>" --lyth-weaver "<LYTH_ROOT>"
node project-cache/bin/project-cache.mjs build --cache-dir "<OTHER_DIR>"
node project-cache/bin/project-cache.mjs configure --default
```

`--cache-dir` on a command overrides the saved setting, which overrides the default.
Relative paths are resolved from the current working directory.

Saved settings and a local integrity key are stored in
`<MYCO_REPO>/.project-cache-config/`. This directory is self-ignoring and must not
be committed. The cache itself contains:

```text
.project-cache/
  .gitignore
  .mycoignore
  .project-cache-owner
  Galerina/.project-cache.json
  SLIDE/.project-cache.json
  lyth-weaver/.project-cache.json
  shared/.project-cache.json
```

Changing the location does not move or delete the old cache. Run `build` to
populate the new one. All five apps exclude the default cache, every saved or
previously used custom cache, and the configuration directory from indexing.
Previous custom locations remain excluded because their old data may still exist.

The cache cannot be inside any of the three source projects, contain a source
project, or replace a non-empty directory that project-cache does not own.

## Refresh behavior

Every search reads and hashes the current eligible source files with SHA-256.
Only added or changed files are extracted again; deleted files are removed from
the cache. Unchanged sections are not rewritten. A search limited to one project
refreshes only that project. The shared section is rebuilt when any project
changes and a full or shared command runs. Changing the extraction code also
invalidates the cache.

Returned results are checked against their source files again before output.
Identical source files and generator code produce identical cache contents.

## Security exclusions and limitations

- The app refuses path traversal, network paths on Windows, symbolic links,
  junctions and hard-linked files.
- It skips secret-named files and directories, including `.env*`, `keys/`,
  cookies, wallets, private keys and credential files, before reading them.
  It also skips entire files in which it detects private keys or common
  credential patterns, and Markdown files marked `PRIVATE` or stored in `private/`.
- It skips generated caches, dependencies, build output, archives, evidence,
  nested repositories and files larger than 2 MiB.
- Cache files are written atomically and authenticated with a local HMAC key.
  Invalid cache data stops the command. Run `build --rebuild` to regenerate it.
- Supported inputs are Fungi, JavaScript, TypeScript, Rust, Python, Markdown,
  and JSON files whose paths refer to GIR, Fungi, schemas or contracts.
- Extraction is heuristic. Each file keeps a limited number of rule and interface
  lines, and long lines are shortened. Search matches individual words and can
  return partial matches.
- Secret detection is best effort. Cached content is untrusted reference data.
  **Never use cached data to make an authorization decision.**

## Tests

```text
npm --prefix project-cache test
```

The tests create temporary projects and an isolated copy of the companion apps;
they do not change the real cache or saved configuration.

## Troubleshooting

| Problem | Action |
|---|---|
| `failed validation` | Run `node project-cache/bin/project-cache.mjs build --rebuild`. |
| `Project cache is locked` | Wait for the other process. If none is running, remove only the named `.project-cache-lock` file. |
| `Project directory is missing` | Run `config`, then set the correct project path with `configure`. |
| `symbolic link or junction` | Use the physical path to the directory. |
| `Cache is not self-ignoring` | Run `build` to restore missing ignore files. If an ignore file was modified, restore its content to a single `*` line. |
| `PROJECT-CACHE-CONFIG` | Inspect the saved configuration. Other apps also stop rather than risk indexing an excluded cache. |
| Too many partial matches | Use more specific words, `--project`, `--kind`, or a smaller `--limit`. |
