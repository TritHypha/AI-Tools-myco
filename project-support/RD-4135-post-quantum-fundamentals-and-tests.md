# RD-4135 · Post-quantum fundamentals and tests

**Subject tags:** `crypto`, `security`, `evaluation`, `research-methods`
**Subject tag basis:** AUTHORED

2 January 2027 · [Foundation guides](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md) · [Replay scope and source identities](WAVE-PARTICLE-AND-QUANTUM-FOUNDATIONS.md#replay-and-provenance)

## Fundamentals

Post-quantum cryptography covers algorithms designed for deployment under a quantum-aware security model using conventional software or hardware. The published NIST starting points in this guide are ML-KEM for establishing a shared secret, ML-DSA for module-lattice signatures, and SLH-DSA for stateless hash-based signatures. A KEM establishes key material for a surrounding protocol. A digital signature checks origin and integrity relative to a trusted verification key. Selection depends on the application protocol, provider, approved profile and parameter set. Consult the exact edition and notices for deployed work.

## Worked checks

The in-memory provider fixture exercises ML-KEM-768, ML-DSA-65 and SLH-DSA-SHA2-128s on Node.js v24.22.2 with OpenSSL 3.5.9. The tested ML-KEM-768 ciphertext is 1,088 bytes and the shared key is 32 bytes. Provider-generated key pairs round-trip through supported DER SPKI and PKCS#8 wrappers. Separate signature operations verify the signed text and reject a changed message. These observations verify function and same-provider key interchange for the sample. Official vectors and an independently implemented peer remain separate validation steps.

[Runnable controls for the worked examples](evidence/wave-quantum-foundations-20270102/check-provider.mjs)

## Test checklist

| Fundamental | Evidence type | Standard check | Expected result or negative control |
| --- | --- | --- | --- |
| Inventory and profiles | Deployment review | Bind the protocol suite, standard edition, operation, parameter set, key encoding and peer capabilities. | Reject ambiguous algorithm identifiers in configuration and key-import paths. Test the exact deployed route. |
| KEM operation | Functional provider test | Generate a disposable test key, encapsulate and decapsulate through the supported API, and verify the two in-memory secrets agree. | Preserve ciphertext and shared-secret lengths in the receipt. Do not store secret bytes. |
| ML-DSA verification | Functional provider test | Sign fixed public test text, verify with its public key, then change the text. | Matching text verifies and the changed-text control fails. |
| SLH-DSA verification | Functional provider test | Check the exact named SHA2 or SHAKE parameter set, wrapper and message convention. | Verify expected cases and check algorithm and parameter metadata survive export and import. |
| Official vectors | Conformance plan | Select the current official ACVP record or published vector for the exact algorithm, operation, mode and parameter set. | Record full vector-set IDs and provider scope. Passing examples and formal module validation are separate evidence. |
| Independent interoperability | Conformance plan | Exchange public test keys, ciphertexts or signatures between two supported implementations under the same profile. | Test both directions and collect documented codec or mode mismatches. A round-trip within one provider alone leaves this unresolved. |
| Documented negative and lifecycle controls | Defensive QA plan | Check published negative vectors and documented API failure behavior, rotation, test-key handling and logging. | Follow the provider and standard semantics for malformed or rejected input. Keep generated keys in memory for the included fixture. |
| Release and performance scope | Deployment review | Record provider build, platform, configuration, policy decisions, and size and latency on the intended workload. | Performance and functional success answer separate questions from certification and protocol security. This guide contains no deployment approval. |

## Trit −1 and Kleene K3

Use one verdict for applicability and another for the checked result. Evidence within the stated scope can give +1, unresolved inputs give 0, and an explicit violated premise or failed check gives −1. The two gates have four binary or nine ternary assignments. Strong K3 conjunction takes the minimum and both conjunction folds are linear. Balanced modulo-three addition of (−1,−1) gives +1; Strong K3 XOR gives −1. These are verdict states, separate from physical encodings.

## Prior R&D and sources

RD-2422 · RD-2423 · RD-2425 · RD-2482 · RD-2487

[NIST FIPS 203 · ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) · [NIST FIPS 204 · ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) · [NIST FIPS 205 · SLH-DSA](https://csrc.nist.gov/pubs/fips/205/final) · [NIST ACVP specifications](https://pages.nist.gov/ACVP/) · [NIST post-quantum project](https://csrc.nist.gov/projects/post-quantum-cryptography) · [Node.js v24 crypto API](https://nodejs.org/docs/latest-v24.x/api/crypto.html)

The tests identify assumptions, expected outputs and controls. Laboratory, observational and conformance checklist rows describe procedures and evidence requirements; only the explicitly described executable checks were run for this intake.

| name | ZT score | worth using | paper or defensive paper? | checked maths | checked tri −1 | checked vs current R&D |
| --- | ---: | --- | --- | --- | --- | --- |
| Post-quantum fundamentals and tests | 8 | Use within the declared scope | Bounded corroboration or test planning | y, scoped example | y | Prior records above |
