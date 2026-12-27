# docgen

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

## Stale documentation

When docgen first sees a Markdown document, it records the hashes of the code files that the document links to or mentions. If one of those files later changes and the document does not, docgen reports the document as potentially stale. This warning survives rebuilds. It clears when the document changes or when you explicitly run build --ack-docs after reviewing the documentation.

## Tests

```sh
npm test
```

## Limitations

- Extraction is heuristic and does not execute or fully parse the languages. Unusual syntax, macros, dynamic imports, and inferred return types may be missed.
- Test associations and links from inline code are inferred and do not prove test coverage.
- External links are not fetched. Links outside the project or into excluded locations are reported as unchecked.
- Every run reads and hashes supported files to detect changes reliably, even though it only reparses changed files.
- Secret detection is best-effort; keep generated caches local.
