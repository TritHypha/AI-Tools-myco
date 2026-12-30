# docgen

## Start here

This guide is for anyone, including an AI agent, using docgen for the first time.
docgen is one of five local apps in the combined Myco repository; see the
[root README](../README.md). The commands in this section start at the
**combined repository root**.

Windows PowerShell:

```powershell
cd "$HOME\Documents\GitHub\subprojects\myco"
$project = "$HOME\Documents\GitHub\Galerina"
node docgen/bin/docgen.mjs --help
```

Linux, macOS or WSL:

```bash
cd ~/Documents/GitHub/subprojects/myco
project="$HOME/Documents/GitHub/Galerina"
node docgen/bin/docgen.mjs --help
```

Adjust the directory if your checkout is elsewhere. Prerequisites: Node.js 20
or later. Git is required only for features that read Git branches or worktrees.

Use docgen to generate and inspect function-level documentation. Use
[Myco](../myco/README.md) for exact full-text search,
[mycomap](../mycomap/README.md) for relationships between files,
[Lookup cache](../lookup-cache/README.md) for research records, and
[project-cache](../project-cache/README.md) for a central cache shared by
Galerina, SLIDE and lyth-weaver.

### Setup and first commands

No installation or build is required.

```text
node docgen/bin/docgen.mjs build <PROJECT>
node docgen/bin/docgen.mjs search verifyMemory <PROJECT>
node docgen/bin/docgen.mjs show verifyMemory <PROJECT>
node docgen/bin/docgen.mjs docs <PROJECT>
node docgen/bin/docgen.mjs check <PROJECT>
node docgen/bin/docgen.mjs build <PROJECT> --out <SEPARATE_OUTPUT_DIR>
```

Replace `<PROJECT>` with the directory to document. If you use `--out`, pass the
same output directory to every later command.

### Reading the output

```text
src/memory.mjs:2 — `verifyMemory(record)` — Verify a memory record before returning it.
```

This result gives the source path, line number, function signature and a short
description. `check` reports the number of files and any broken links, stale
pages or changed sources.

### Configuration and additional exclusions

docgen has no saved configuration file; use the command-line options below.
It also excludes `.project-cache`, `.project-cache-config` and custom
project-cache locations.

### Troubleshooting

- **Output conflict:** docgen preserves manually edited generated pages. Save or
  restore the edited page, or choose another `--out` directory.
- **Directory not owned by docgen:** choose an empty or new output directory.
- **Stale documentation warning:** review the existing document, then run
  `build <PROJECT> --ack-docs`.
- **Locked output:** confirm no docgen process is running before removing its lock.

Run tests from the repository root with `npm run test:docgen`.

### Complete command reference

```text
docgen — deterministic, offline documentation generator

Usage:
  docgen build [root]                      Generate or incrementally update documentation
  docgen search <query> [root]             Search code and existing documentation
  docgen show <file|module|symbol> [root]  Show a compact description
  docgen docs [root]                       List existing Markdown documentation
  docgen check [root]                      Read-only check for stale docs and broken links

Options:
  --root <dir>       Project root (default: current directory)
  --out <dir>        Separate output directory (default: <root>/.docgen)
  --limit <n>        Maximum results (default: 10, maximum: 100)
  --docs             Search existing Markdown documentation only
  --lang <language>  Filter search by language
  --full             Show the complete generated page
  --cached           Read cache without refreshing (may be stale)
  --rebuild          Re-render all generated pages
  --ack-docs         Reset stale warnings for existing documentation
  --json             Print JSON
  --help             Show this help

Exit codes: 0 success, 1 findings or not found, 2 error.
```

---

Deterministic documentation indexer and generator. It runs entirely on the local CPU using Node.js 20 or later. It has no dependencies, uses no AI model or network, and installs no background service.

It indexes existing Markdown documentation and generates concise Markdown pages for every supported file and every directory module. Supported languages are Fungi, JavaScript, TypeScript, Rust, Python, and Markdown.

## Usage

```sh
node bin/docgen.mjs build /path/to/project
node bin/docgen.mjs search verify /path/to/project
node bin/docgen.mjs search "memory" /path/to/project --docs
node bin/docgen.mjs show src/index.mjs /path/to/project
node bin/docgen.mjs show myFunction /path/to/project
node bin/docgen.mjs docs /path/to/project
node bin/docgen.mjs check /path/to/project
```

On Windows PowerShell, use a path such as D:\path\to\project. The project defaults to the current directory; --root also specifies it.

- build parses only added or changed files, based on SHA-256 content hashes. It rewrites only pages whose content or relationships changed and removes generated pages for deleted files.
- search returns up to 10 ranked results. Use --limit, --docs, or --lang to narrow them.
- show accepts a file, directory module, symbol, or RD number. Use --full for the complete generated page.
- docs lists existing Markdown documentation.
- check reads the project and cache without writing. It reports changed, added, and deleted sources, missing or modified generated pages, broken Markdown links and anchors, unresolved local imports, and potentially stale existing documentation.

search, show, and docs refresh the cache automatically. Use --cached to read the existing cache without refreshing; the result may then be stale.

Other options: --json, --out <directory>, --rebuild, and --ack-docs.

Exit codes: 0 means success; 1 means check findings or no search/show result; 2 means an error or an output conflict.

## Output and safety

Generated files go into <project>/.docgen. This directory contains its own .gitignore containing *, so Git ignores the cache. Use --out <directory> for a separate location; repeat that option for subsequent commands. docgen refuses to use a non-empty output directory that it does not own.

Existing documentation is never overwritten. If a generated page is edited manually, docgen preserves it and reports a conflict. Restore or move that edited page yourself to let docgen regenerate it.

The cache contains INDEX.md, files/, modules/, and index.json. Generated content contains no timestamps or absolute project paths, so identical inputs produce identical output.

docgen skips symbolic links, junctions, hard-linked files, common dependency and cache directories, and known secret files. It also skips files containing private-key blocks and redacts several common credential patterns. Files larger than 2 MiB are skipped.

docgen also skips .mycomap, .lookup-cache, .lookupcache and .lookup-cache-pending.
Myco and the other companion apps exclude .docgen and these other storage directories.
docgen also skips .project-cache, .project-cache-config and registered custom project-cache locations.

## Check links to local files

Use `node docgen/bin/docgen.mjs check PROJECT --link-root "ABSOLUTE_DIRECTORY" --json` from the combined checkout. Repeat `--link-root` for each local directory you approve. The check examines existence only. `checkedLocalLinks` counts eligible references including missing files, which become broken links. Without a supplied root, absolute paths stay unchecked. Directory roots of entire drives, network paths, links, excluded files and references with queries or fragments are outside this check. Nothing is downloaded.

## Stale documentation

When docgen first sees a Markdown document, it records the hashes of the code files that the document links to or mentions. If one of those files later changes and the document does not, docgen reports the document as potentially stale. This warning survives rebuilds. It clears when the document changes or when you explicitly run build --ack-docs after reviewing the documentation.

## Tests

```sh
npm test
```

## Limitations

- Extraction is heuristic and does not execute or fully parse the languages. Unusual syntax, macros, dynamic imports, and inferred return types may be missed.
- Test associations and links from inline code are inferred and do not prove test coverage.
- External links are never fetched. Outside links remain unchecked unless an absolute local file qualifies under an explicit link root. Exclusions still apply.
- Every run reads and hashes supported files to detect changes reliably, even though it only reparses changed files.
- Secret detection is best-effort; keep generated caches local.
