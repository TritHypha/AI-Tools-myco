# myco

Four local indexing and documentation apps in one repository.

## Combined apps

This repository contains four apps in sibling folders:

| Folder | App |
|---|---|
| myco/ | [Myco](myco/README.md): full-text and filename search with a graph index |
| mycomap/ | [mycomap](mycomap/README.md): structural code and documentation map |
| lookup-cache/ | [Lookup cache](lookup-cache/README.md): knowledge-base R&D lookup cache and pending findings |
| docgen/ | [docgen](docgen/README.md): deterministic documentation generator |

Run the following commands from the repository root. `<PROJECT>` is the project to index and `<KB_ROOT>` is the
ZTF-Knowledge-Bases checkout.

### Setup

Requires Node.js 18+ (Node 20+ for mycomap and docgen; Node 22.6+ to run Myco
from source).

```powershell
npm --prefix myco ci
npm run build
```

### Unified entry point

```powershell
npm run build
node myco/dist/cli.js search memory <PROJECT>
node myco/dist/cli.js --app mycomap search memory <PROJECT>
node myco/dist/cli.js --app lookup-cache lookup cryptography --kb <KB_ROOT>
node myco/dist/cli.js --app docgen build <PROJECT>
```

`--app` must be the first argument. Remaining arguments go to the selected app.
The root compatibility entry point `node dist/cli.js` accepts the same arguments,
so existing Myco commands continue to work. `npm run build` creates it.

### Myco

```powershell
node myco/dist/cli.js index <PROJECT>
node myco/dist/cli.js search <pattern> <PROJECT>
node myco/dist/cli.js status <PROJECT>
node myco/dist/cli.js compare <file> <PROJECT>
node myco/dist/cli.js check <PROJECT>
node myco/dist/cli.js links --help
node myco/dist/cli.js run-all --config <CONFIG_FILE>
node myco/dist/cli.js --help
```

### mycomap

```powershell
node mycomap/bin/mycomap.mjs index <PROJECT>
node mycomap/bin/mycomap.mjs search auth <PROJECT>
node mycomap/bin/mycomap.mjs compare main <BRANCH> <PROJECT>
node mycomap/bin/mycomap.mjs stale <PROJECT>
node mycomap/bin/mycomap.mjs graph <PROJECT>
node mycomap/bin/mycomap.mjs categories
node mycomap/bin/mycomap.mjs --help
```

### Lookup cache

```powershell
node lookup-cache/lookup-cache.mjs index --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs types --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs lookup cryptography --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs search thermal temperature --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs queue --input finding.json --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs pending --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs export --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs ack <BATCH> --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs status --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs migrate --from <OLD_APP>/.lookup-cache --kb <KB_ROOT>
node lookup-cache/lookup-cache.mjs --help
```

### docgen

```powershell
node docgen/bin/docgen.mjs build <PROJECT>
node docgen/bin/docgen.mjs search verify <PROJECT>
node docgen/bin/docgen.mjs show <FILE> <PROJECT>
node docgen/bin/docgen.mjs docs <PROJECT>
node docgen/bin/docgen.mjs check <PROJECT>
node docgen/bin/docgen.mjs --help
```

### Local storage

| Location | Contents |
|---|---|
| `<PROJECT>/.myco/` | Myco index |
| `<PROJECT>/.mycomap/` | mycomap cache |
| `<PROJECT>/.docgen/` | Generated documentation cache |
| `lookup-cache/.lookup-cache/` | Rebuildable Lookup cache |
| `lookup-cache/.lookup-cache-pending/` | Durable pending findings, recorded findings, batches, drafts and privacy settings |

**Do not delete `.lookup-cache-pending/` when clearing caches.** It contains
private R&D data that cannot be rebuilt. Back it up separately. If Lookup cache
uses `--home <DIR>/.lookup-cache` or `LOOKUP_CACHE_HOME`, its durable data is in
`<DIR>/.lookup-cache-pending/`.

The `migrate` command copies an existing Lookup cache and its durable data for
all knowledge bases stored there, leaving the source unchanged. Legacy durable
data already inside the selected cache directory is moved automatically.

Myco, mycomap, Lookup cache and docgen exclude these storage directories,
including `.lookupcache/`, from indexing. None of these local data directories
should be committed to Git.

### Run tests

`npm test` runs the Myco tests; `npm run test:all` runs all four suites.

```powershell
npm test
npm run test:mycomap
npm run test:lookup-cache
npm run test:docgen
npm run test:all
```

## Licence

Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
