# Wave, particle, entropy, and quantum foundations

Use these guides to connect a claim to a standard experiment, an analytical check, a dataset or a provider test.

- [Wave fundamentals and tests](RD-4131-wave-fundamentals-and-tests.md)
- [Directional wave fundamentals and tests](RD-4132-directional-wave-fundamentals-and-tests.md)
- [Particle fundamentals and tests](RD-4133-particle-fundamentals-and-tests.md)
- [Entropy fundamentals and tests](RD-4134-entropy-fundamentals-and-tests.md)
- [Post-quantum fundamentals and tests](RD-4135-post-quantum-fundamentals-and-tests.md)
- [Quantum fundamentals and tests](RD-4136-quantum-fundamentals-and-tests.md)
- [Photonic fundamentals and tests](RD-4137-photonic-fundamentals-and-tests.md)

## Replay and provenance

From the Myco repository root:

~~~powershell
python -I -B project-support/evidence/wave-quantum-foundations-20270102/check.py
node project-support/evidence/wave-quantum-foundations-20270102/check-provider.mjs
~~~

The Python replay covers six mathematical and physical topic groups. The Node.js replay checks ML-KEM-768, ML-DSA-65 and SLH-DSA-SHA2-128s using the standard provider APIs and disposable, in-memory test keys. It ran on Node v24.22.2 with OpenSSL 3.5.9. Official vectors and a separate peer provider are different tests. Experimental rows are test designs with reference expectations.

Prior RD numbers in the text are provenance identifiers. All Markdown navigation and executable paths in this bundle are relative to Myco or use public sources. The digests below identify the original writing before link adaptation.

| Guide | Test entries | Source SHA-256 |
| --- | ---: | --- |
| [4131](RD-4131-wave-fundamentals-and-tests.md) | 9 | e3967e51c0b163be39a09962a5122a7139abd111e14b71c9975f11c0c0a6190a |
| [4132](RD-4132-directional-wave-fundamentals-and-tests.md) | 8 | 256f05c1e690cdb41a5655a1b52e43bc0b6f4457d9d054fc8af404ad5ecc49e0 |
| [4133](RD-4133-particle-fundamentals-and-tests.md) | 8 | 1526c40a1211150c08d20ddcd99a7df0479bdda871a94f609942cfae3bdce5d2 |
| [4134](RD-4134-entropy-fundamentals-and-tests.md) | 8 | 873c8302cb6f54b0d9aa8d2580220d793f689df24d8c108ffb1776172b1db8de |
| [4135](RD-4135-post-quantum-fundamentals-and-tests.md) | 8 | de5db34c992ff5f10c816875a5444e5af64e470f2a26069dde2061efb44eea28 |
| [4136](RD-4136-quantum-fundamentals-and-tests.md) | 8 | f05021125ddabe8279c98adef647b441adbb3de43f7abb01fed03955f2abfde0 |
| [4137](RD-4137-photonic-fundamentals-and-tests.md) | 8 | a892eca7af21f41de709e31f5b3868084919fd084a58f8cfeecebaa02ab1c855 |
