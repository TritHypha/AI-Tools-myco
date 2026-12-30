# Myco Space

Scan a project for possible storage savings and check how Git treats each file. The tool reads file metadata and Git ignore rules locally. It never deletes project data, runs a cleanup command, stages files or modifies the project's existing ignore rules.

## Run

Use Node 18 or later and Git on PATH. From the shared Myco checkout run

~~~powershell
node myco-space/cli.mjs "D:\path\to\project"
Start-Process "D:\path\to\project\.myco-space\index.html"
~~~

With the package linked, run `myco-space PROJECT`. From JavaScript, import `scan` from `myco/space` and call `scan(folder)`. Run `npm run test:space` in this checkout for the regression tests.

The command refreshes two private snapshots in the project. Open **.myco-space/index.html** offline in a recent browser with gzip stream support. Use the summary buttons, expand **Storage by reason**, or combine the search box with both filters. Results are sorted largest first. The JSON equivalent in **.myco-space/inventory.json** contains project, generated, preview, totals, skipped and files. Every file has a relative path, logical bytes, action, reason, Git status and matching exclusion rule where applicable.

The cache has its own wildcard .gitignore. Only use a previously unused .myco-space directory or one created by this tool. The scanner refuses tracked cache files. Reports contain private file names and ignore patterns. Keep them out of archives and never force-add them. Refresh after project or Git changes. The report excludes its own cache and Git metadata. Links, nested repositories, special files and inaccessible paths are listed separately.

## Read the two classifications separately

| Cleanup | Meaning |
|---|---|
| Cache candidates | Recognised bytecode, tool caches and OS metadata. Close programs and confirm regeneration before removal. |
| Review first | Logs, backups, downloads in progress, dependency folders, indexes, generated Hub reports and package caches can be important for recovery or offline use. |
| Keep | Tracked files, detected hard links, protected data and anything without a cleanup recommendation. |

A name is only a hint. For example, the scanner protects .myco-records, sources, .env files and key files. It leaves general archives and installed toolchains alone. Never use this inventory as a deletion list. Byte totals include logical lengths, which may differ from physical space because of compression, sparse files and shared storage.

| Git | Meaning |
|---|---|
| Tracked | Present in the Git index. A push sends committed history. |
| Tracked despite rule | Already indexed, even though a rule would exclude this path as a new file. |
| Ignored | Outside the index and excluded from ordinary addition. Force-add and previous commits can still expose it. |
| Untracked | Outside the index and available to add. |
| Would ignore / Eligible | Preview only for a folder without a Git working tree. |

In a working tree, Git supplies indexed paths and verbose ignore matches, including nested rules, local excludes and global rules. Outside a working tree, a temporary bare Git directory inside the cache evaluates project ignore files with global excludes disabled. The scanner removes that temporary metadata after use. It does not initialize the project. Preview results can change when a repository is created. The scanner does not inspect remote history or predict which branch will be pushed. Git totals and cleanup totals overlap. Do not add them together.

## Save and compare local snapshots

~~~powershell
myco-space PROJECT --save before
myco-space PROJECT --history
myco-space PROJECT --compare before --save after
~~~

Choose unique names of up to 64 lowercase letters, digits, underscores and hyphens starting with a letter. Named snapshots use exclusive creation in `.myco-space/history/` and contain compressed inventory metadata. They remain local until removed by the owner. The latest HTML and JSON update on each successful scan. The history list shows time saved and compressed size. The comparison uses a snapshot from this project, tied to its resolved root path. Keep history private and use trusted snapshots. Each snapshot is limited to 128 MiB of uncompressed JSON.

Changes are grouped by relative path. A rename appears as removal and addition. Changed rule, tracking or cleanup status is reported even at zero byte change. A skipped subtree can make paths newly visible or no longer visible. Net bytes reflect observed files only. For partial coverage, check both sets of skipped paths before drawing conclusions. Inventory-only scans do not read ordinary contents or detect same-size edits.

## Compare content and reduce repeat reads

~~~powershell
myco-space PROJECT --hash-dir assets --save content-base
myco-space PROJECT --hash-dir assets --compare content-base --incremental
myco-space PROJECT --hash-dir assets --compare content-base
~~~

Select an authorised project-relative directory with forward slashes. These commands read file contents there and store SHA-256 digests locally. Equal-length replacements are visible when both versions have digests. The last command rereads the files as a control.

Incremental mode reuses fingerprints from the named snapshot for the same directory when device, nonzero file ID, size, modification, change and birth timestamps agree. It refreshes the directory walk, Git rules and index every time. Metadata may be coarse or preserved across changes. Use a fresh content check for a release or uncertain storage. If another process edits files during a scan, repeat with stable inputs. Default scans do not opt into hashing. Reported peak RSS is for Node only and excludes Git and Python subprocesses.

## Check a release

~~~powershell
myco-space PROJECT --release intended.json observed.json
myco-space PROJECT --release release/SHA256SUMS package.zip
~~~

Use project-relative paths. Provide the intended regular files independently of the observed list. Both lists support SHA256SUMS lines or a JSON array such as the following.

~~~json
["main.js",{"file":"data/input.txt","sha256":"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}]
~~~

A string checks only the path. A declared digest must match the observed digest. Include the checksum file explicitly if it is shipped. Path comparisons are case sensitive. Duplicate entries, case collisions, absolute paths, backslashes and traversal are rejected. A manifest comparison checks the supplied declarations. For direct ZIP inspection, use Python 3.9+ on PATH or set MYCO_SPACE_PYTHON to a trusted interpreter. The isolated helper streams regular members without extraction and reports the archive SHA-256 and compressed file size. Limits are 512 MiB archive, 1 GiB declared expanded data, 100,000 entries, 60 seconds and 32 MiB helper output. Encrypted members, symlinks and special files are unsupported. Check trusted local packages only.

Exit 0 means the requested scan completed and any requested list comparison matched. Exit 2 writes a review report with missing files, unexpected files, missing or different digests, or potentially private paths. Exit 1 indicates an error. Check timestamps before reading an older report. Classification uses filename patterns for private stores, credentials and key files. It cannot determine rights, detect every secret or authorise publishing. No command uploads data. Full comparison rows are in inventory.json. The offline viewer shows up to 200 rows per detail filter.

The JS equivalent is `scan(folder,{save,compare,hashDir,incremental,release:[expected,actual]})`. Omit unused options. Use `snapshots(folder)` for the history list.

## Completed reports and recovery

Each refresh uses an exclusive writer lock and stages the HTML, JSON and compressed report before publishing. The atomic replacement of .myco-space/completed.json.gz commits a generation. Hub reads that record independently of the convenience files. After a forced interruption those two files can briefly disagree. Use the scan ID and timestamp to identify a generation. Keep enough space for old and staged reports. Uncompressed report and snapshot JSON are limited to 128 MiB each.

Run `myco-space PROJECT --recover` to restore the last committed HTML and JSON without scanning. It refuses a live local writer. Only recover a trusted cache on a single host after confirming no other machine is writing it. A damaged checkpoint or malformed lock requires manual inspection. Preserve the folder and review the source inputs before starting a new scan. This is report recovery only. It cannot restore missing project data or historical diagnostics.

Run `myco-space PROJECT --retain 3 baseline` to preview keeping the three most recently saved snapshots plus baseline. Supply all protected names on each invocation. Pins in this preview are temporary. Unknown names stop the preview. No files are removed. Before retiring history, check that dependencies can be restored and preserve every referenced receipt separately. Modified timestamps determine ordering.

## Hub and isolated testing

Hub shows Storage & Git from the last completed scan. Its Refresh button reads saved results only. A warning appears after 24 hours or for a future clock. This is an age hint, not change detection. A dedicated loopback route provides details rendered from the private data. Public summaries do not include the inventory.

From the shared source checkout, stage a candidate into a new directory using `node scripts/stage-space.mjs NEW_DIRECTORY`. This private, reduced test package has the same name as the parent. Never install it over the main project. Pack it offline with npm and install the tarball in a separate empty directory containing its own package.json. Always supply an explicit npm --prefix pointing to that directory. Verify require.resolve('myco/space') resolves inside its node_modules. From that directory run `node ./node_modules/myco/myco-hub/test/space.test.mjs`. Run the separate Hub integration test in the full checkout.
