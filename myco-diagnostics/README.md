# Myco Diagnostics · Engineering workbench 0.3

**New execution evidence and controlled experiments.** The [Experiments workflow](docs/experiments.md) records feature eligibility, completion, contribution and gaps. Its serial runner compares pinned baseline and candidate commands with an unchanged control and an independent result checker. The read-only viewer exposes per-case failures and exports receipts. Start with the self-contained sorting example. JavaScript and Python helpers instrument explicit feature boundaries.

Local monitoring for Windows and Linux. Watch an existing process, measure a trusted program, collect optional Python function timings, or import an isolated worker's measurements. Every completed run receives a local report and an automatic assessment. No package install, cloud account or network access is needed for capture.

## Start here

Use Node.js 20+ and Python 3.12+ on PATH. Windows uses `py -3` and Linux uses `python3`. Start in the combined Myco checkout. Each command writes only to the chosen project's `.myco-diagnostics/` cache apart from the workload's own actions. Keep this cache out of version control and competition archives.

```powershell
$cli = "$HOME\Documents\GitHub\subprojects\myco\myco-diagnostics\bin\myco-diagnostics.mjs"
$project = "D:\challenges\frontieror-callenge"
node $cli serve $project --port 4382
```

Open [the workbench](http://127.0.0.1:4382/) or the [live monitor](http://127.0.0.1:4382/monitor). The workbench shows up to 512 recent receipts. The live monitor lists 20 recent captures. Both use a read-only loopback server. It never launches a solver. Leave that terminal running. In another terminal, from the combined repository root, try a known wait in the example folder.

```powershell
node myco-diagnostics/bin/myco-diagnostics.mjs profile myco-diagnostics --label demo -- examples/demo.py
node myco-diagnostics/bin/myco-diagnostics.mjs status myco-diagnostics --sort wait
npm --prefix myco-diagnostics test
```

The example uses the Myco Diagnostics cache. To see it in the viewer, use the same project for both commands. Use the following forms with your target project.

| Command | Behaviour |
|---|---|
| `watch PROJECT --pid 1234 --seconds 30` | Observe a process and children for up to 30 seconds. Stopping the monitor leaves the observed process running. The receipt distinguishes the observation limit from an unavailable target and records the target exit as unobserved. |
| `run PROJECT -- node job.mjs` | Launch in the project and sample its process tree. The exit code follows the command. |
| `profile PROJECT [--python PATH] -- job.py` | Run a trusted Python file in the project with Python monitoring hooks. This affects elapsed time. Child interpreters require their own hooks. |
| `stream PROJECT --label NAME` | Read newline-delimited JSON from a worker on standard input. |
| `import PROJECT TRACES --archive ARCHIVE.zip` | Import one JSON or a directory for one problem, mode and archive. Verify SHA-256, inventory named Python definitions with AST, then join observed calls. No archive code executes on import. |
| `list PROJECT`, `status PROJECT RUN --json` | Read previous captures. The default selection is the newest. |
| `diff PROJECT EARLIER LATER` | Compare per-function means. Treat comparisons without identical input hashes and modes as exploratory. |
| `report PROJECT RUN` | Regenerate an offline report. |

Use trusted commands only. The launcher inherits your environment and does not sandbox the workload. Avoid sensitive labels or source names. Standard output from launched jobs passes through. Raw command lines, input payloads, solution bodies and exception messages are excluded from the telemetry. Allow local desktop alerts with `--notify` if OS settings permit. An unavailable desktop channel is recorded locally. There is no external messaging or background installation.

## Reading the evidence

For a short command, `run` prepares the sampler before starting the worker. Include `--cwd jobs/sample` before `--` to start the command in an existing project subdirectory. Relative paths must stay inside the project with no links. Receipts still belong to the project root. Launch directly in the worker's operating system to measure its process instead of a host launcher. A single sample can show memory but gives no CPU interval. A very short job can still escape sampling.

~~~powershell
node myco-diagnostics/bin/myco-diagnostics.mjs run PROJECT --cwd jobs/sample --interval 50 -- node task.mjs
~~~

Open `report.html` in the cache for the latest interactive report. Read `report.md` for ranked diagnoses, `functions.csv` for timings and `runs/RUN.json` for retained observations. The viewer shows local alerts and each issue also has a machine-readable `.alert.json` receipt. One alert summarises failures, captured errors, worker waits of at least two consecutive bins or 100 ms, and CPU quota throttling. Supervisory waits remain separate.

- The default sample interval is 200 ms. Set `--interval 100` for faster work. Sampling can miss short-lived tasks. Memory sums process working sets and may double-count shared pages. Container memory is cgroup usage. CPU is measured from the initial observation and can exceed 100% across cores. Histories compact after 2,048 samples.
- Each Python function has wall and thread CPU counters excluding measured descendants. Estimated waiting is the positive part of their difference. Wall time includes native calls, scheduling, blocking and profiler overhead. Negative differences from clock precision are clamped for waiting. No kernel attribution follows from a crossing.
- The two lines use identical units. Completion bins begin at 100 ms and widen for long runs. A single long call appears in its completion bin. Long blank spans do not establish that the function was idle. Set `--wait 65` to flag bins with at least 65% estimated waiting and at least 10 ms waiting. The default is 50%. Adjacent flagged bins form an episode. Very small calls are noisy, especially on Windows.
- Review triggers cover 0.9 ms own or inclusive mean, pooled or per case, 1% of own time, 100,000 calls, the five largest worker shares, unwinds and missing coverage. Live profile inventory is limited to observed source modules. Use an archive for full named function coverage. Unmeasured is distinct from a zero duration.
- Compare unprofiled results with matched seeds, resources and limits in both execution orders. Recompute objective and feasibility independently. Timing and objective are different quantities.

## Reviewing a build

- **Overview** shows task and sub-track coverage, the build timeline, recent observations and named regression checks when supplied by a project. Sub-tracks can share tasks. Check counts are independent of the number of tasks.
- **Findings** distinguishes handled events, observer failures and other exceptions. Check the suggested next action. Fewer than five memory observations is a sampling warning. Process-group samples and the largest single child high-water mark have different meanings. Sampling can miss a short spike.
- **Functions** ranks mean, own, inclusive or estimated waiting time and call count. Filter by threshold or missing coverage. Click through for location, fingerprint, worst case and review status. Notes stay in this browser under the current receipt. Exported CSV includes notes. Do not put secrets in the notes.
- **Compare** highlights matched and exploratory comparisons, case outcomes and per-function deltas. **Builds** opens individual cases and exposes inherited results. **Live monitor** retains the streaming charts. The viewer auto-refreshes the overview and history. A running viewer alone does not attach to arbitrary processes.

### Local verification

```powershell
node $cli problems $project --json
node $cli audit $project 316 --json
node $cli paired $project "$project\documentation\build315\repeat.json"
```

Each import checks for a prior different archive with matching task, ordered input hashes, mode, time budget, image and available observer signatures. Direct exercises also require a matching exercise hash. Coverage losses, function removal, new thresholds, time increases, checkpoint loss, changed objectives, memory growth and additional exceptions are review signals. Changes in a cost or reward have no universal direction. Missing evidence never establishes a pass.

The optional project adapter supplies `.myco-diagnostics/engineering.json`. The FrontierOR example in `app/build286/workbench.py` publishes the latest frozen build, reference, checks, profile IDs, coverage, tracks, experiments and scores. After new measurements run the adapter again. The audit recalculates comparisons from the referenced receipts, checks build and archive links, and checks the function counts. The adapter is responsible for producing true test evidence. Audit exit codes are 0 for clear, 1 for review, 2 for incomplete or unavailable evidence, 3 for a recorded failure. The server cannot run project tests or publish anything.

Paired receipts contain a `rows` array in A B B A or B A A B blocks. Each row includes a build, positive milliseconds, an iteration count and a result signature. Results must match and the order must be balanced. Report wins, losses, signed median time saved and direction-independent median spread. Use an identical-copy control and check every objective separately. A few samples cannot establish statistical significance.

### Problems and benchmark integrity

The [Problems view](http://127.0.0.1:4382/#problems) selects the highest mean exclusive worker time in each task. Click a task for two separate top-five rankings, per-case values, diagnostic signals, missing paths and the next controlled test. Click a function for its receipt. The project adapter may attach additional phase timings. Times under instrumentation are diagnostic. A single long call cannot establish a speed improvement. The CLI writes a local JSON log keyed by archive under the project cache.

With a project-provided benchmark manifest, the workbench checks recorded inputs, answers, archive lineage and evidence files against the adapter’s pinned manifest. A background worker checks when the dashboard is opened, when the project changes, when Verify again is pressed, and about once a minute while visible. Refresh the page after changing the viewer software. Missing files and changed bytes invalidate the result. The adapter verifies prior reuse and objective replay at registration. The dashboard checks the recorded hashes and outcomes without relaunching tests. Only files included in the manifest are covered.

A scoring gain that fails to repeat on an independent panel is flagged for review. This is a warning, not a statistical proof. Do not call an opened panel blind again. Keep the original manifests and hashes. For a new project supply its own expected tests, previously used fixture hashes, archive identities and a project-specific objective checker.

## Worker protocol

Send records like the following on separate lines. CPU fields are cumulative seconds. Optional fields include `user_s`, `kernel_s`, `throttles`, `throttled_s`, `processes` and `saved`. The final record can carry a profiles array. The FrontierOR adapter uses this protocol from its isolated diagnostic harness, outside the competition ZIP.

```json
{"event":"sample","elapsed":0,"cpu_s":0,"memory_mib":20}
{"event":"sample","elapsed":0.2,"cpu_s":0.13,"memory_mib":30}
{"event":"complete","elapsed":0.2}
```

Trace import expects `slug`, `archive`, `case`, `mode`, `elapsed`, `profiles` and optional `input_hash`, `cost` and `samples`. Each profile maps `file.py:line:qualified.name` to calls, resumes, inclusive ns, own ns, maximum ns, unwinds, optional own CPU ns and inclusive CPU ns. Optional curves store slot, own ns, thread CPU ns and completions with a period in ns. Missing thread counters remain unavailable. Unknown or interrupted traces require review.

## Follow-up coverage

Run `node bin/myco-diagnostics.mjs triage PROJECT FILE.json --json` on a local manifest. The project adapter supplies an archive digest, build number, baseline function inventory, expected probe count and probe receipts. Each function needs task, fn, hash, file, line, archive and coverage. Use solve, direct or missing for coverage. Each probe needs task, id, mode, receipt digest, archive, complete, replayed and an array of calls with fn and count.

The adapter must verify source bytes, actual input and answer hashes, observer completion, and replay feasibility before setting complete and replayed. The CLI checks consistency and groups observations. A caller-provided boolean alone cannot prove execution. Receipt checks reject another archive, a missing or duplicate probe or invalid call counts. A normal dispatch observation takes precedence over a direct call. Copies of identical source in another task stay unmeasured until that task runs them.

Keep the matched profile for regression comparisons. Optional project properties in engineering.json include triage for the separate coverage report, evolution for the series of local scores and evolutionProfiles for the last matched worker ranking. The dashboard exposes the gaps per task and an evidence CSV.

## Engineering review and cost simulation

Open [Simulator](http://127.0.0.1:4382/#simulator), choose a run and a function, then review suggested questions. The library contains twenty ideas with prerequisites, risks and tests. It offers no more than three prompts based on names and counters. No score or projected saving is assigned to a checklist entry. No background AI invocation, edit, solver run or upload occurs. The copy button puts a local prompt on the clipboard.

- `node bin/myco-diagnostics.mjs consider PROJECT` displays the library.
- `node bin/myco-diagnostics.mjs consider PROJECT RUN FUNCTION` prints an evidence-based review brief. Omit FUNCTION for the largest measured worker self time.
- `node bin/myco-diagnostics.mjs simulate PROJECT scenario.json` computes one scenario. Supply numeric baseMs, calls, sharePct, avoidPct, extraNs, setupMs and uncertaintyPct. Use wall time for baseMs and a measured share of non-overlapping work. A selected function starts with its own time as the complete scope, no assumed saving and no assumed overhead.

The model subtracts eliminated work and adds per-call and fixed costs. Vary costs and recovered work in opposite directions to see sensitivity. Zero or infeasible break-even values have explicit labels. Recheck the estimate on unseen inputs. A time prediction says nothing about a change in objective or feasibility. The profile links open the raw run and its timing and exception records.

### Measurement coverage and review prompts

For function profiles, select the interpreter that normally runs the workload with `--python PATH` before the separator. Use an absolute path or a path relative to the CLI's working directory. If omitted, the CLI uses `py -3` on Windows or `python3` on Linux. The chosen interpreter must support Python 3.12+ monitoring. An invalid explicit selection fails before launching the workload. New profile receipts record the Python version, whether it ran in a virtual environment and how it was selected. The interpreter path is excluded from those fields.

In Overview, expand **Evidence and next checks** for guidance on process captures, function inventories, build history and paired comparisons. The function fraction applies to the most recent finished receipt with a function list in the catalog. Only runs reporting coverage show a denominator. Project adapters declare matched comparisons. Use the audit command to verify them. The catalog covers at most 512 local receipts. The coverage panel and review draft show watches separately and describe the latest ended observation. Verify the watched process's exit and output from independent evidence.

**Create review prompt** prepares editable Markdown locally. Add the project objective and intended workload. **Insert project name and run labels** optionally appends the project name, description if available and up to five recent labels. The initial draft includes local receipt IDs and timings. Inspect the text before sharing. Copy uses the browser clipboard with manual selection as a fallback. Download saves the edited text as project-review.md. Closing the dialog discards edits. Nothing is submitted to an AI service.
