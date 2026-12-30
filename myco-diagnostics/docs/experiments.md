# Execution evidence and controlled experiments

[Claim coverage](../../myco-evidence/README.md) appears on the Experiments page when the project declares Myco Hub claim evidence. It shows counts and conditional accuracy after checking the pinned artifacts and controls.

The workbench can retain feature observations and run a pinned local comparison serially. The **Experiments** page works without a project adapter or Python function profile. Each receipt carries the project identity, artifact identity, case identities, expected behaviour, observed outcomes and comparison gaps.

## Start with a complete synthetic example

Run these commands from the combined Myco repository in PowerShell. Choose a new local project folder for the example.

```powershell
node myco-diagnostics/examples/experiment/create.mjs "<NEW_PROJECT_ROOT>"
node myco-diagnostics/bin/myco-diagnostics.mjs experiment "<NEW_PROJECT_ROOT>" "<NEW_PROJECT_ROOT>/plan.json"
node myco-diagnostics/bin/myco-diagnostics.mjs experiment "<NEW_PROJECT_ROOT>" "<NEW_PROJECT_ROOT>/plan.json" --execute
node myco-diagnostics/bin/myco-diagnostics.mjs serve "<NEW_PROJECT_ROOT>" --port 4382
```

Open `http://127.0.0.1:4382/#experiments`. The example checks sorting at seven, eight and nine items. Its batch implementation is eligible at eight or more. All 24 jobs have an independent output check, with six candidate feature observations. The short jobs measure startup as well as sorting. They demonstrate the workflow and support no useful sorting speed claim.

Without `--execute`, experiment checks the plan and prints the schedule. Executing a plan runs its trusted commands with the current user's access and environment. Commands are argument arrays with an absolute executable, and no shell. The viewer has no execution or write endpoint. Local work does not authorise external services or competition testing.

## Plan and worker contract

The generated `plan.json` is a complete example. It contains schema 1, a label, family, objective direction (`minimise` or `maximise`), comparison basis (`fixed-work`, `fixed-input` or `fixed-budget`), timeout in milliseconds, repetitions, two variants, a verifier and cases. Each case needs an ID, input path and input byte SHA-256. Feature comparisons also need `feature.path` and a per-case expectation of `skip`, `complete` or `use`.

Each variant and verifier supplies a `command` array and a `files` map from project-relative source paths to SHA-256 digests. Pin imported helpers and relevant configuration too. Inputs and listed source bytes are checked before and after each job. Runtime executables are hashed before and after the experiment. Unlisted transitive dependencies are outside this check. Runtime and hardware isolation remain the caller's responsibility.

The runner appends the input file's absolute path to each variant command. A worker writes **one JSON object** to stdout. It may include any answer fields required by the checker, plus a `features` array. Progress and application logs belong on stderr. The output limit is 2 MB per process. Exact stdout is saved in the run's local artifact folder, including failed jobs. Avoid confidential inputs and outputs in demonstrations or shared receipts.

The independent verifier command receives the input path and saved output path as its last two arguments. It must exit zero and print one JSON object containing `valid: true`, a finite numeric `value`, an output `signature`, and a positive integer `work` for a fixed-work or fixed-input comparison. For feature contribution, provide `usedFeatures`, an array of verified producer identities. The checker is responsible for replaying the answer and verifying those producer claims against trustworthy evidence. Equality of answers alone cannot prove the producer.

The runner passes `MYCO_CASE`, `MYCO_ARTIFACT`, `MYCO_INPUT` and `MYCO_BUDGET_MS` to each variant. These identify the actual case, selected source bundle, input and hard timeout. The control is an identical invocation of the baseline. No variant label distinguishes it from baseline inside the workload.

## Collect feature observations

For JavaScript, import the optional [feature helper](../src/features.mjs). It observes an explicitly instrumented operation and records whether it finished. The application supplies eligibility and whether its output survived.

```javascript
const probe = feature('batch', input.length >= threshold, 'below batch threshold');
const answer = probe.row.eligible
  ? await probe.run(() => batch(input))
  : scalar(input);
const observations = [probe.finish(probe.row.completed)];
```

For Python, use the [Feature context](../src/feature_probe.py) from a project-local helper and include it in source pins.

```python
probe = Feature('batch', len(data) >= threshold, 'below batch threshold')
if probe.row['eligible']:
    with probe.run():
        answer = batch(data)
else:
    answer = scalar(data)
observations = [probe.finish(probe.row['completed'])]
```

Copying or referencing these helpers does not instrument all code automatically. Put the observation at the actual selector and execution boundary. A thrown exception leaves completion false. If later work replaces the result, set contribution accordingly. The independent verifier's `usedFeatures` controls the recorded contribution in experiment receipts. Missing contribution evidence stays unknown. A failed feature check and a valid whole-program answer remain separate observations.

Existing project observations can also be retained directly.

```powershell
node myco-diagnostics/bin/myco-diagnostics.mjs coverage "<PROJECT_ROOT>" "<PROJECT_ROOT>/notes/path-check.json"
```

The JSON format and manual checks are in the [generic path coverage guide](../../project-support/PATH-COVERAGE-CHECK.md). This command stores the original manifest and evaluation in the project cache. It does not open evidence paths supplied inside that manifest. A direct probe cannot replace normal dispatch. A suite of ineligible inputs cannot establish a positive path. A known contradiction is distinct from a missing observation.

## Read a comparison

The runner alternates baseline, candidate, unchanged control and baseline, followed by control, candidate, baseline and control. Cases run sequentially. Each block compares its candidate with the median baseline in that block and measures baseline/control variation. Per-input statistics group repeated observations together. The family summary is a median across inputs, with the worst objective difference shown separately. Positive objective differences mean an improvement in the declared direction.

Fixed-work trials require equal independently checked work, value and signature. Fixed-input trials require equal verified work and output signature, but allow the independently checked objective value to differ. For example, a compression verifier can check the original against the decoded output, report its signature and processed bytes, and use the archive byte count as the objective. The signature must identify the verified output rather than the compressed representation. A supplied signature or work count alone does not prove correctness; the verifier must independently check the output and the reported value. Fixed-budget trials compare quality under equal per-process hard timeouts. The timeout includes worker startup and output writing. The verifier has its own timeout, is timed separately and contributes to total experiment elapsed time. Workers should leave time to return an answer. A hard-killed worker is incomplete even if it printed an earlier valid answer. These limits do not enforce two CPUs, memory quotas or exclusive machine access. No new CPU or peak-memory measurement is supplied by this runner; use separate diagnostic captures for those questions.

The retained receipt includes every planned job and each completed observation. Duplicate IDs, stale hashes, failed output checks, unequal fixed work and missing jobs withhold comparison eligibility. A qualifying feature gap also withholds eligibility. A failure stops the schedule. Windows uses `taskkill /T /F` on timeout; POSIX uses a process group. A child that deliberately detaches into another session is outside group cleanup. The runner cannot sandbox untrusted commands.

An eligible comparison is a measurement on its specified inputs. The viewer labels gains within measured control variation and asks for confirmation on unseen inputs. It does not establish statistical significance, predict an official score or promote an implementation. Export a receipt from the Experiments page to retain the decision, source pins, rows and gaps. Keep the experiment folder too when preserving exact worker outputs.

## Verification

Run `npm --prefix myco-diagnostics test` and `node --test project-support/check-path-coverage.test.mjs`. The tests cover normal and skipped paths, rejected proposals, failures after saving, missing observations, duplicate jobs, stale inputs, timeouts, descendant cleanup, independent output checks and read-only HTTP access. Existing monitor, profile, alert and benchmark checks remain in the suite.
