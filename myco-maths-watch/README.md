# Who checks the maths checkers?

Run `myco-maths-watch PROJECT` for a live check. Use `myco-maths-watch PROJECT --if-due` in a routine project review. Add `--json` for evidence. The first invocation in each environment runs the probes. Later invocations repeat them after 24 hours or a change to the recorded sources or runtime. A failed, invalid or future-dated result triggers a fresh check. No resident process runs while the project is idle.

[Probe code](index.mjs) exercises the registered maths libraries in memory. [Mutation tests](index.test.mjs) deliberately substitute wrong answers for each tool. Run `npm run test:maths-watch` after changing the checker itself. Run the underlying packages' own tests as well. Keep an independently derived expectation for every new probe.

| Library | Reference | Fault that must be visible |
|---|---|---|
| Simulation | Free flight and cosine at time one, Verlet and RK4 | Zero mass or wrong position |
| Theories | Harmonic acceleration is opposite to displacement | Wrong sign fails at every sample, unknown identifier rejected |
| Quantum correlations | Deterministic, mixed and ideal two-setting probability tables | Wrong CHSH result or invalid row |
| [Photonics](../myco-maths-domain-photonics/README.md) | Signed fields, quantization, saturation, number moments | Lost sign presented as known, undefined vacuum moment presented as zero |

A new registered `myco-maths-*` binary without a probe is reported for review. The watcher itself is checked by the mutation suite. Exit 0 means the covered examples passed or a valid receipt was reused. Exit 1 requires review. Exit 2 indicates an invocation or environment failure. Check the exit code as well as the receipt.

Each project keeps a separate latest JSON receipt in `.myco-hub/maths-watch` for each fingerprint of platform, OS release, architecture, CPU model, Node binary and V8. The receipt includes the source digests, runtime, generation time and per-tool outcomes. Keep a copy for release evidence if needed. Hashes help find stale or corrupted records. They do not authenticate a hostile filesystem.

This checks a bounded set of library behaviours on the runtime that invoked the command. The probes cannot certify every input, package installation, CLI wrapper, external solver, GPU, physical sensor or model. Run in every intended environment. Cross-check findings with independent software or physical evidence before promoting a scientific claim.

[Equal-footing verification](../project-support/EQUAL-FOOTING.md) · [Maths workflow](../project-support/MATH-AND-COMPARISON-WORKFLOW.md)
