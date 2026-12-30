# Optional checkpoint and process-observation evidence

A Context diagnostic reference may include a `liveness` object alongside its required expected receipt identity. The values are supplied by the project adapter. Hub does not inspect the operating system, authenticate a receipt, start a process or read the current clock. Keep actual project identifiers and observations in project-owned records.

```json
{
  "id": "capture-a",
  "expected": {"archive": "binary-identity-from-plan"},
  "requireSuccessfulExit": true,
  "liveness": {
    "asOf": 10000,
    "staleAfter": 1000,
    "checkpoint": 9500,
    "expected": {"pid": 12, "start": "host-A:boot-1:start-token"},
    "observed": {"pid": 12, "start": "host-A:boot-1:start-token", "state": "present", "at": 9900}
  }
}
```

Replace the illustrative times and identities. Times are nonnegative integer milliseconds on the same time basis. `asOf` and positive `staleAfter` are mandatory when this optional object is supplied. The expected start token should identify the host, boot and process start sufficiently to detect PID reuse; a PID alone is inadequate. The observation may be omitted or may report `state: "missing"` with `at`. Missing checkpoint or identity fields stay unknown. Stale or future-dated observations, missing processes and identity mismatches trigger review. A checkpoint exactly at the freshness threshold is fresh. `checkpointAgeMs` reports its age relative to `asOf`, or null when unavailable or future-dated.

`matched-present-at-observation` describes only the supplied snapshot, not the process at the time a reader opens the Hub. A missing snapshot does not establish an exit. A recent checkpoint does not prove forward progress, correct output or a reliable clock. Check the separately reported exit evidence and independently validate output. The project must obtain and bind expected identities from its plan and choose the freshness interval. Supplied observations can be wrong or forged.

The explicit `asOf` makes this a deterministic historical assessment; refresh the record from a trusted project adapter to assess a newer observation. Updating a record affects its identity and may invalidate existing pins. The optional boolean `requireSuccessfulExit` also marks the briefing for review unless the receipt records a directly launched worker exit with code zero. A watch alone cannot satisfy this requirement. Even a recorded zero exit does not validate the output. Omit it when a completed observation is the intended scope. The Hub never changes the record or promotes a result automatically. Legacy string references and records without `liveness` retain their existing result shape. `npm run test:hub` includes the liveness fixture, including timestamp boundaries, PID reuse, missing observations and two isolated local projects.
