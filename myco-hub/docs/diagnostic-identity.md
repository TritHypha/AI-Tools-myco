# Match diagnostic evidence to a briefing

Context can reference a Diagnostics receipt by its existing string ID, or by an object declaring expected identity. Use a scoped reference when drawing conclusions about a particular artifact, input workload or execution mode.

```json
{
  "id": "brief",
  "tool": "context",
  "title": "Review current evidence",
  "objective": "Check the current implementation",
  "include": ["baseline"],
  "runs": [{
    "id": "profile-a",
    "expected": {
      "archive": "artifact-digest-from-project-manifest",
      "workload": "workload-digest-from-project-plan",
      "mode": "profile"
    },
    "requireInventory": true
  }],
  "next": "Resolve missing normal-path observations"
}
```

Keep the linked baseline record in the same project. Replace the example identities with values independently taken from its manifest and intended workload. A record copied from a different workload can be structurally valid while irrelevant to the current question.

The optional `expected` object accepts `archive`, `workload`, `mode` and `sha256`. Supply at least one field. `sha256` pins the exact receipt bytes, including whitespace. It must be lowercase hexadecimal with 64 characters. Other identity values use exact string comparison, matching the project adapter's conventions. Unknown expectation fields are rejected to catch misspellings.

Each observation retains the original function counts and reports `identity.actual`, an array of per-field `identity.checks`, and `identity.state`.

| Identity state | Meaning |
|---|---|
| `matched` | Every supplied expectation matched |
| `mismatch` | At least one supplied value disagreed |
| `unknown` | A requested field was unavailable, with no known mismatch |
| `unscoped` | The legacy string ID supplied no expectations |

`matched` covers the requested fields only. If only mode was supplied, artifact and workload remain unconstrained. A legacy string remains readable and carries an explicit warning that its counts apply to that receipt. The result never converts a direct exercise into normal-path coverage.

Context moves to `review` when an identity mismatches or remains unknown, capture completion is unverified or failed, or a requested inventory is missing. A `finished` state describes the capture receipt. Worker exits, output correctness, sampling quality and meaningful source coverage need their separate evidence. An inventory flag is reported metadata, not an independent proof of completeness.

Use `node myco-hub/cli.mjs show "<PROJECT_ROOT>" brief` to inspect the JSON. The existing CLI and browser display the added fields without a new endpoint. Review is a decision state; `inspect` still uses exit 2 for malformed records. A valid record requiring review can return exit 0, so read its state.

## Optional resource coverage

Set `"requireResources": true` alongside `expected` in a run reference to flag insufficient samples. Require two or more observations at strictly increasing elapsed times with nondecreasing cumulative CPU seconds and at least one memory reading. Values must be finite and nonnegative. `cpuSeconds` covers the sampled interval and `peakMiB` is the highest observed reading. The first and last portions of a process may be missed. Request `"requireSuccessfulExit": true` separately if a successful worker exit is also required. Neither check verifies output correctness.

## Why this check exists

A solver project can accidentally quote a profile from a smaller case or an earlier build. A sensor or document-conversion project can quote a valid capture from the wrong input batch. Both need an expected identity independent of the selected receipt. Expected values belong in project records.

The existing Diagnostics implementation already keeps mode and workload boundaries in its regression checks. Hub now lets Context declare those expectations explicitly. This follows the observability practice of carrying producer identity alongside observations, as described in [OpenTelemetry resources](https://opentelemetry.io/docs/concepts/resources/). The implementation uses no OpenTelemetry dependency or remote service.

## Storage and verification

The referenced Diagnostics receipt stays in the project's `.myco-diagnostics/runs`. Context expectations stay in durable `.myco-records/project.json`. Derived Hub results stay in disposable `.myco-hub/context`. Deleting the latter preserves the expected identities and original receipt. Preserve private backups and existing pin files. Both Hub storage folders remain excluded by the sibling discovery tools.

`npm run test:hub` includes solver-like and calibration-like synthetic cases, source-byte pins, missing fields, malformed references, duplicate IDs and cache rebuild checks. Neither an identity match nor a digest proves that the measurement itself is true. Authentication, provenance of imported receipts and comprehensive runtime isolation remain outside this check.
