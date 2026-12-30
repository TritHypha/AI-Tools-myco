# Failure reduction and experiment review

The shared tools now provide bounded JSON failure reduction, declared boundary cases, selected runtime fingerprints, observed-file drift checks, dependency-graph validation and a combined decision view. Domain validation remains in a project's adapter. No new third-party package is required.

## Reduce and retain a failure

Use Node 24 or newer. Prepare a trusted, standalone `.mjs` adapter in the selected project. Its default export accepts JSON and returns `{valid: boolean, failure: string | null}`. `valid` means that the input still satisfies the independent project contract. `failure` identifies the particular defect being investigated, rather than any exception. An optional `repair` export has the same contract and evaluates the repaired implementation against the independent reference.

```js
export default input => ({
  valid: Array.isArray(input) && input.every(Number.isInteger),
  failure: Array.isArray(input) && input.includes(7) ? 'wrong-total' : null
});
export const repair = input => ({valid: Array.isArray(input), failure: null});
```

This is a synthetic interface example. Real adapters must execute the affected logic and compare it with an independent oracle. A declared success without those checks proves nothing about the implementation.

Run `node myco-hub/cli.mjs reduce PROJECT ADAPTER.mjs` with this JSON on standard input, replacing all placeholders.

```json
{
  "approve": "run trusted reduction",
  "alias": "failure-001",
  "sha256": "ADAPTER_SHA256",
  "input": {"file": "input.json", "sha256": "INPUT_SHA256"},
  "failure": "wrong-total",
  "maxCalls": 100,
  "timeoutMs": 1000,
  "totalMs": 10000
}
```

The reducer tries array chunk deletion, field deletion and scalar simplification. It accepts only a smaller serialised input with the same failure and a valid contract. It checks the original twice and the final witness twice. A different defect, timeout, invalid input or failed evaluation cannot become a successful witness. The optional repair is checked twice separately. A budget limit or flaky result can leave the outcome inconclusive. This is a bounded search over generated candidates, with no guarantee of a global minimum or complete flakiness detection.

The create-only receipt in `.myco-records/reductions/ALIAS.json` retains the original, reduced input, evaluation history, source and input digests, runtime, repair status and replay request template. Choose a fresh alias to repeat it. Deleting `.myco-hub` cannot erase that fixture. Add the receipt to an Evidence record, include it in a record's `inputs`, or use its reduced input in the project's regression tests. A saved fixture does not automatically execute against future versions.

Each evaluation runs in a separate Node process with a deadline and permission restrictions. The adapter is explicitly trusted code. This facility does not provide a sandbox for hostile software, reproduce arbitrary native dependencies or run from browser metadata. The pure `minimize` API relies on its caller to bound evaluator execution. Child startup counts against the CLI's total budget.

## Generate boundary cases

Save a rule in the project, then run `node myco-hub/cli.mjs boundaries PROJECT rule.json ALIAS`.

```json
{"id":"batch","field":["count"],"operator":">=","value":8,"step":1,"template":{"count":0}}
```

The receipt in `.myco-records/boundaries/ALIAS.json` contains below, at and above inputs, with expected acceptance for the declared strict or inclusive comparison. Operators are `<`, `<=`, `>`, `>=` and `==`. The generator rejects steps that cannot produce three distinct finite numbers. It does not infer a specification from code, execute tests or validate other domain constraints. Feed these inputs to a trusted independent checker and the project's existing Lab or Diagnostics runner. Keep coupled constraints and mutations in that adapter.

## Capture selected runtime dependencies

Run `node myco-hub/cli.mjs environment PROJECT environment.json ALIAS`. An empty `{}` captures Node version, platform, architecture, executable digest and five numeric thread environment variables. Optional `files` selects up to 64 project-relative lockfiles, native libraries or configuration files to hash. Optional `python` selects an absolute, trusted Python executable and up to 64 installed distribution names.

```json
{"files":["package-lock.json"],"python":{"executable":"ABSOLUTE_PYTHON_PATH","packages":["highspy","numpy"]}}
```

The Python probe uses isolated standard-library metadata lookup, with a five-second timeout. It does not import those packages. Missing distributions are recorded as null. The create-only result goes to `.myco-records/environment/ALIAS.json`. Add it to relevant record `inputs` to make an updated snapshot part of pin identity. Capture it again after changing environments. This is selected evidence, not an automatic inventory of every loaded binary, CPU affinity, container quota or transitive dependency. Arbitrary environment variables and credentials are not collected.

## Reject observed input drift

Hub `load`, `byId` and `report` track file bytes observed through their workspace. A changed observed file causes an error before the cached result can be reused. Reports verify observations before writing derived caches and again before returning. This detects a file changing between separate reads, including a file that is read only once during record evaluation. It does not freeze the filesystem, track files no evaluator read, detect a change that is reverted between observations or make several cache replacements transactional. The separate audit helpers retain their own validation scopes. Restart a server after changing its source so that loaded code and on-disk source agree.

## Validate graph predictions

The existing optional `checks.json` Impact adapter now reports `validation.observedTests`, `predictedObserved` and `observedRecall`. It compares static predictions against supplied observed test edges relevant to the changed paths. A dynamic test absent from the static graph remains in `observedOnly` and makes the result require review. No observed tests gives null recall. These observations cannot establish that all dependencies or tests were captured, and cannot justify dropping the full suite.

## Review an experiment as a whole

Add `decisions` to `.myco-records/checks.json`. Each axis references existing Hub records with the states the independent project verifier expects.

```json
{
  "schema":1,
  "decisions":[{
    "required":["validity","execution","quality","timing","memory","environment"],
    "axes":{
      "validity":[{"record":"validity-check","expected":["detected"]}],
      "execution":[{"record":"completion-check","expected":["matched"]}]
    }
  }]
}
```

The example requires review until its missing axes have evidence. Use states actually returned by the referenced tools. `audit` and the browser's **Evidence and engineering review** display six axes, each expected and observed state, all referenced results and missing evidence. A mismatch produces `review`. A required axis without evidence produces `incomplete`. Only agreement on all supplied requirements produces `ready for judgement`. This state does not approve deployment, demonstrate causality, prove the verifier correct or calculate an optimisation score. Timing and solution quality remain separate. Supply independent completion and validity checks rather than inferring them from a fast run.

## Verification and rollback

The reduction and reliability tests cover same-failure preservation, invalid and error outcomes, lossy JSON rejection, strict boundaries, retained fixtures, duplicate aliases, source drift, stale cached results, selected dependency changes, optional Python metadata, unknown axes, contradictory evidence and omitted observed tests. Existing examples and pins remain readable. New commands create records only under the selected project. Keep both `.myco-records` and `.myco-hub` excluded from indexes and publication.

To stop using the new optional workflow, remove its adapter entries and retain the receipts for audit. Do not delete durable records as a cache reset. Reverting the shared implementation should preserve existing pins and project data, and must account for other sessions' changes.
