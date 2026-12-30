# Engineering records and replay

Run from the combined Myco checkout. Use a trusted project root and Node.js 20+. Start with the [Hub guide](README.md). Each CLI invocation and browser refresh loads a new snapshot. Restart a running server after changing the Hub implementation.

## Check identity and reopen decisions

~~~powershell
node myco-hub/cli.mjs identity $project reading
node myco-hub/cli.mjs pin $project reading approved-reading
~~~

New pins use schema 2. They seal the six separate fingerprints and historical result. Old schema 1 pins compare only output. Pin aliases cannot be overwritten. Neither format authenticates the author. Keep independent private backups.

- Definition covers record fields including labels. Object keys are sorted and array order matters. Renaming a record can require review. Use strings for exact decimals.
- Logic includes the selected module, registered helpers and shared engine files. Comments can cause conservative invalidation. Register new helper files in identity.mjs. External code is outside the automatic scope.
- Runtime includes Node version, OS and architecture. It omits environment variables, machine names and credentials.
- Inputs cover files read by the evaluator and extra project-relative paths in the optional `inputs` array. List external pipeline source and dependency locks here if they affect interpretation.
- Dependencies cover referenced records and their identities, including transitive changes. Output covers the returned result. Re-evaluation is deterministic only for stable inputs. Avoid concurrent edits during a capture.

Add the following to your records array after pinning an existing reading. The review state appears on the next inspection or refresh. Missing files and cycles produce errors. The Hub never promotes a decision automatically.

~~~json
[
  {"id":"check-reading","tool":"replay","title":"Reading identity","pin":"approved-reading"},
  {"id":"followup","tool":"research","title":"Review","watch":["check-reading"],
   "questions":[{"question":"Is the tolerance appropriate?","test":"Check the nearest boundary","impact":4,"uncertainty":3,"cost":2}]}
]
~~~

Memory accepts the same watch list alongside its required evidence IDs. Watch a pin replay to detect same-result drift. Watching an ordinary record checks its status only. Do not create a replay cycle by adding the decision's own pin to its watch list.

## Reproduce a failure and repair

For immutable JSON fixtures capture file SHA-256 values with `Get-FileHash` and convert the hex strings to lowercase. For example, before.json can contain `{"actual":"12"}` and after.json `{"actual":"10"}`. Keep the reference and tolerance shared.

~~~json
{"id":"repair","title":"Verify boundary repair","tool":"replay",
 "evaluator":"numerics","failure":"outside tolerance",
 "controls":{"expected":"10","tolerance":"0.01"},
 "before":{"file":"fixtures/before.json","sha256":"replace-with-before-digest"},
 "after":{"file":"fixtures/after.json","sha256":"replace-with-after-digest"}}
~~~

The same current evaluator runs twice. The state is reproduced only on the requested negative state followed by a pass. Reversed outcomes require review. A fixture cannot select executable code or override controls. Other supported evaluators are evidence with shared sha256 and anchor, compare with shared right file, and lab with saved paired measurements. Keep case definitions and units aligned. This is data replay. It does not launch old builds.

## Export a limited briefing

Use `node myco-hub/cli.mjs summary PROJECT CONTEXT_ID` or open the context record, preview the limited summary and download JSON. This export includes only tool names, states, observation counts and review counts. No labels, paths, free text, IDs, errors or raw receipts are exported. Review aggregate counts and tool names for sensitivity before sharing. Full local reports and the other CLI commands can contain private details. No upload is built in.

## Identify frequently changed dependencies

~~~powershell
node myco-hub/cli.mjs history $project review-window
~~~

Run explicitly in a trusted Git project. The command takes up to 100 non-merge commits reachable from HEAD, excluding dotted path components. It saves project-local paths, commit identifiers, timestamps, a cutoff and a default 30-day half-life in a new private history file. It excludes author and message text. No history is read by default. Worktree edits and rename continuity are outside this snapshot.

~~~json
{"id":"scope","tool":"impact","title":"Changed paths",
 "history":".myco-records/history/review-window.json",
 "changed":["lib/parser.js"],"edges":[["test/parser.js","lib/parser.js"]],"tests":["test/parser.js"]}
~~~

For non-Git adapters supply JSON with `asOf` in Unix seconds, `halfLifeDays` and `changes` containing unique commit labels, integer time and a files array. Each affected path gets one vote per commit weighted by 2 raised to the negative age in half-lives. Unseen paths retain graph coverage. The score estimates recent activity only. No tests are removed. Refresh by capturing a new alias.

[Research receipt and limitations](research/diagnostics-20261230/followup/README.md)

[Failure reduction and experiment review](docs/engineering-workflow.md) adds optional trusted reduction, generated boundary cases, selected runtime snapshots, observed-file drift checks, observed dependency validation and a combined decision view. Each capability keeps its evidence and unknowns in the selected project.
