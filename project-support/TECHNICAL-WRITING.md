# Writing technical material readers can check

[Writing standards and reference libraries](WRITING-AND-REFERENCE-LIBRARY.md) | Start with ISO 24495-3 for mixed-audience science explanations. Use ASD-STE100 as the procedural fallback.

Use this guide for instructions, application messages and mathematical explanations. It draws on the public descriptions of the standards below. It does not establish conformity to any standard.

## Decide what the reader needs to do

Name the reader and the decision. Put the action or conclusion first. Then give the reason, evidence and limits. Define unfamiliar terms at first use. Use the same name for the same thing in the article, control label, report and test. Keep a glossary when several disciplines share a word.

For example, a reader might understand “stable” to mean that an algorithm is reliable. In a printed calculation, write “Every input in this range gives the same answer after rounding to two decimal places.”

## Instructions

1. State the starting folder, required files and software.
2. Give one action per step. Put necessary conditions before the action.
3. Show what success looks like. State which output file changes.
4. Describe each failure separately. Tell the reader what to check next.

Prefer “Open the report. Compare the two values on line 4.” Avoid “Verify it.” Identify the object and the test.

## Mathematical explanations

- Ask one concrete question. Define each symbol, unit, convention and assumption before using it. Keep counts, measured values and assumptions distinct.
- Give a worked example using the digits the reader can see. Use = for equality and ≈ for approximation. State how many decimal places to retain and how to round an exact tie.
- Explain one changed input before combining changes. Show a case where the final answer agrees but a field fails. State what each test can establish.
- Separate a quoted source value, a recomputation from that value and an independent measurement. Cite the specific source and version. Describe uncertainty before drawing a conclusion.
- Preserve precise technical terms where substitution changes the meaning. Define them in everyday language before using abbreviations.

## Test understanding

Give the exact revision to a reader who did not write it. Ask the reader to find the inputs, reproduce the answer, explain a changed input and identify one conclusion the example cannot support. Record the first answer, the sentence that caused difficulty and the revision. Repeat with a fresh reader. Do not coach during a scored exercise. Follow any existing study protocol separately.

Automated checks can compare [selected printed numbers](../myco-numerics/DOCUMENT.md) to saved sources. They cannot establish clarity, authorship or mathematical validity. A correct calculation and a reader's correct explanation are separate outcomes.

## Standards and scope

- [ISO 24495-1:2023](https://www.iso.org/standard/78907.html) gives general plain-language principles. Use it to organize material around what readers need to find, understand and use.
- [ASD-STE100](https://www.asd-ste100.org/about_STE.html) defines controlled English for technical documentation. Its vocabulary and writing rules are useful references for repeatable instructions. A short-sentence check alone cannot demonstrate compliance.
- [ISO 80000-2:2019](https://www.iso.org/standard/64973.html) covers mathematical symbols, meanings and verbal equivalents. Use field-specific sources to define specialist conventions.
- [IEC/IEEE 82079-1:2019](https://standards.ieee.org/ieee/802.3/7219/) covers information for use of products. Consult it when preparing operating instructions.
