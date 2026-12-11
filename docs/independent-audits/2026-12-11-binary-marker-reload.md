# Independent receipt — binary-marker cache reload

**Date:** 2026-12-11. **State:** PASS for the exact bounded candidate; non-authorizing.

The writer admitted image-rich caches that the reader rejected at its separate 16,384-marker ceiling. The fix uses the existing total-file admission bound while retaining every source-byte, path, metadata, shard and validation-budget check.

The real-filesystem regression creates 16,385 one-byte NUL files and then supplies matching metadata for an ordinary-text marker at the final sorted path. Zero-padded names make that record the first one beyond the former boundary. The original reader fails the valid case; a skip-tail mutant fails the forged-marker case. The full suite passed 252 tests with four platform skips and no failures, and the TypeScript build passed. An independent Astra reviewer also loaded an owner-controlled saved corpus through the compiled public API.

Both initial review findings were retained and fixed before the second review: the first control's numeric suffix was not the last sorted path, and the related RD metadata producer used a different provenance scope from its consumer. This public receipt covers Myco only. Complete joint reviews and private integration outputs remain in owner custody, identified by the SHA-256 values in the [structured receipt](2026-12-11-binary-marker-reload.json).

The [source](../../src/graph/store.ts), [regression](../../test/store-binary-marker-count.test.ts) and README match the reviewed hashes. The 100 GB aggregate roof, 128 MiB encoded-file allocation guard, 250,000 total files and binary-validation admission budget remain explicit. This receipt does not establish unlimited resource capacity or authorize a release.
