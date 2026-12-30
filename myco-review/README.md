# Myco Review

Shared review tools for local applications. Use Node 20+ from the combined repository. Import from `myco/review` inside the package or from `myco-review/index.mjs` by relative path in a sibling app. Existing Hub projects need no migration. Record data stays under the selected project.

~~~powershell
$cli = 'myco-hub/cli.mjs'
node $cli audit $project
node $cli serve $project
~~~

Open **Evidence and engineering review** and run local checks. The browser reads current data. Review notes may contain private text. Do not redistribute the full audit. The separate limited summary excludes those notes.

## Evidence and decisions

Audit checks evidence for unique literal byte matches and groups identical source bytes. Shared bytes do not prove independent publication. A matching passage requires reviewer judgement. To record a decision, load the current item and submit its identity and previous seal.

For a [claim coverage record](../myco-evidence/README.md), audit uses its evaluated evidence state. A measured claim can receive a judgement. An unresolved claim can be deferred. Claim records do not contribute literal anchor counts or shared-source groups.

~~~powershell
$report = node $cli audit $project | ConvertFrom-Json
$row = $report.reviews.rows | Where-Object key -eq 'unit'
@{identity=$row.identity;previous=$row.previous;decision='defer';reviewer='example';reason='Check edition'} | ConvertTo-Json | node $cli decide $project unit
~~~

Evidence accepts support, contradict or defer. Memory accepts retain, reopen or defer. Unresolved evidence can only be deferred. The private .myco-records/reviews directory contains sequential create-only entries. A changed identity makes a prior judgement stale. Concurrent writes to the same record fail rather than overwrite. Re-read before retrying. A crash may leave writer.lock or next.tmp. Check that no writer is running and preserve a backup before manual recovery. The linked digests detect accidental changes but cannot establish authorship or prevent deletion of the final entry. The filesystem must support hard links.

## Project adapters

Optional `.myco-records/checks.json` example. Replace values with the project's own inputs. Omit sections that do not apply.

~~~json
{
  "schema":1,
  "copies":[["draft.txt","reference.txt"]],
  "briefings":[{"record":"brief","expected":["unit","choice"]}],
  "impact":[{"target":"working__main","changed":["src/parser.js"],"observed":[["test/runtime.js","src/parser.js"]]}]
}
~~~

Copies group byte-identical files including renames. Briefings compare context IDs against independently labelled expected IDs. Recall and precision measure selection only. Impact uses the project's schema 6 MycoMap working index, its dependencies and testedBy relationships, plus observed [test, dependency] pairs supplied by an adapter. Check changed paths against current bytes. A stale, incomplete or missing graph cannot justify dropping tests. See [adapter tests](../myco-hub/test/review.test.mjs).

For timing checks add a `timings` array. Each entry names a Lab record, archive IDs a and b, optional absolute toleranceMs (default zero) and runs in the same order as the recorded pairs. Each runs row has case, order and references a and b with id and sha256. Use distinct Diagnostics run receipts. The run workload must equal the case ID. Only completed, matched runs with exit zero and times within tolerance qualify. Require a case plan, both orders, consistent output across orders and agreement on direction. Lab validity and case labels are supplied by the project. Receipt matching cannot prove that the stated chronology or output is correct.

### Declared and inferred coverage

Refresh [MycoMap](../mycomap/README.md) before an impact audit. Projects can provide `mycomap.links.json` for dependencies resolved at runtime. `staticObservedRecall` counts supplied observed tests reached by inferred relationships. `observedRecall` includes project declarations as well. Both are null when there are no relevant observed tests. `declaredOnly` lists tests added by declarations. Unresolved endpoints, mismatched indexed bytes and missing observed tests require review. A perfect score on supplied observations says nothing about unobserved paths.

## Explicit local mutation trial

Node 24+ only. Use a trusted standalone .mjs file exporting a default function with one JSON argument and result. Run `node myco-hub/cli.mjs trial PROJECT FILE` with a JSON request on stdin. Provide approve set to "run trusted fixture", source sha256, unique find, replace, input, expected and runtime containing node (process.version), platform and arch. See the [boundary fixture](../myco-hub/test/review.test.mjs).

The trusted CLI runs the original, edited copy and restored original in separate Node processes, with a three-second timeout per process. It uses the Node permission model and a temporary project cache folder. It does not recreate dependencies, guarantee isolation of hostile software or permit commands from the project profile. Syntax and execution errors are inconclusive. The browser and bridge cannot run trials.

## Optional read-only MCP bridge

With the Python MCP SDK available (tested with 1.23.3), configure a stdio client to run `python -I -B ABSOLUTE_PATH_TO_bridge.py PROJECT CONTEXT_ID`. The operator chooses one project and briefing at launch. The sole tool is `briefing` with no arguments. Only the limited summary is returned. No MCP client configuration is modified automatically.

[Cross-project research receipt](RESEARCH.md)

## Failure reduction and combined decisions

[Engineering workflow](../myco-hub/docs/engineering-workflow.md) documents the new `reduce`, `boundaries` and `environment` CLI commands, durable regression fixtures, observed-file drift checks, graph validation and six-axis experiment review. The browser audit now shows combined decisions. Optional project adapters provide rules and expected states. None of these checks authorises execution or publication from project metadata.

The package exports `minimize`, `reduceTrial`, `boundaryCases`, `environmentSnapshot` and `decision` from `myco/review`. Reduction through the trusted CLI requires Node 24+. Other helpers use the existing runtime. New records are create-only and project-owned.
