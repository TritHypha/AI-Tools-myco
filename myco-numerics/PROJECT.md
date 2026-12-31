# Project numerical stress tests

From the shared Myco checkout, replace PROJECT with the project root.

~~~powershell
node myco-numerics/project-cli.mjs PROJECT --discover
node myco-numerics/project-cli.mjs PROJECT
npm run numerics:project -- PROJECT
npm run test:numerics
~~~

Discovery only lists inputs. The next two commands are equivalent. An installed launcher also accepts `myco-numerics PROJECT`. The last command tests the tool itself.

## Coverage

The scanner finds [stress suites](STRESS.md) named `*.stress.json`, SHA256SUMS or SHA256SUMS.txt, and numerical records in root and nested `.myco-records/project.json` files. Supported mutations replace actual or componentValues and expect outside tolerance or component mismatch. Inspect skipped paths before claiming coverage. Discovery skips links, nested Git repositories, work, node_modules, virtual environments and selected caches. It never executes discovered scripts. Capture fresh application outputs with your own trusted adapter before replaying them.

Register other paths or override discovered entries in `.myco-records/numerics.json`. Use project-relative paths with forward slashes. Replace the placeholder with the SHA-256 of the reviewed result file.

~~~json
{
  "suites": [{"file":"checks/suite.json","baseline":"checks/results.json","sha256":"<64 hex digits>"}],
  "manifests": [{"file":"archive/SHA256SUMS.txt","base":"."}]
}
~~~

Omit both baseline and sha256 for ordinary pass checks. Generate reference results using the single-suite command with `--inputs`. Review before pinning. Replay checks the suite digest, schema, counts, ordered IDs and serialized results. A match reproduces saved behavior, including failures. It cannot establish that the reference mathematics is correct.

Manifest paths default to the project root or manifest directory when unambiguous. Set base explicitly when both exist. The scanner reports missing, duplicate, conflicting, changed and ambiguous entries. It leaves all originals and reference digests intact.

## Reading the report

- Exact decimal checks include component readings. Probes exercise both tolerance edges and adjacent decimal values one place finer than the reference and tolerance. Zero tolerance uses three probes. Repeated readings share calculations.
- Binary32 and binary64 projections round the actual decimal directly to nearest with ties to even. Loss counts compare conversion error to tolerance. Verdict changes compare the rounded value to the original reference. Neither count predicts all intermediate operations of a real program.
- Passing totals with failed components warrant inspection. Sum and product matches require exact reconstruction on both sides for supported groups up to 64 components. Other aggregation rules require manual review.
- Exit 0 means matched. Exit 1 means unexpected numerical results or integrity review. Exit 2 means incomplete coverage or invalid invocation. Check the timestamp after errors because an older report may remain.

Open **Numerical stress tests** in the project Hub. Its local /numerics route reads `.myco-hub/numerical-stress/latest.json` separately from the ordinary report. Refresh only reads the cache. Rerun after changes to inputs or tools. Keep sensitive values private and archive receipts outside the disposable cache.
