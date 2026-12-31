# Maths, tool readiness and evidence scope

Use this check before proposing another plugin, maths engine, cache or viewer. Read the active project's instructions and permissions first. Keep its formulas, inputs, measurements and receipts in that project. Shared guidance contains reusable methods and illustrative examples only.

## Inspect what is already available

Read the current repository, registry, CLI help, exports and tool documentation. Check standalone tools as well as registered modules. Compare with the project's actual launcher and configuration. A folder, README or previous test result does not establish that a capability is usable in the current session. Do not hard-code a tool count into a project integration check.

Record these dimensions separately for each relevant capability.

| Dimension | Evidence needed |
|---|---|
| Present | Implementation and entry point exist at the recorded revision. |
| Configured | The selected project has the required interpreter, packages, vocabulary, executable paths and source records. |
| Exercised | The intended CLI or API completed on a bounded, relevant input. |
| Controlled | A known-correct case passes and a nearby known-wrong case fails for the expected reason. |
| Integrated | Normal project selection reaches the capability and the result is checked and used as intended. |

Mark missing dimensions unknown. A skipped optional-engine test is not an engine pass. An isolated direct call is not proof of normal integration. Restart a long-running viewer after changing its code and review changed computation identities before replacing pins.

Use a bounded fixture before scanning a large history or installing another dependency. Configure only the capability needed for the decision. Check for existing implementations before creating a duplicate application.

## Choose the appropriate existing capability

| Question | Tool or evidence | Limit |
|---|---|---|
| Are these supplied arithmetic steps correct? | [Myco Math](../myco-math/README.md), with independent literal expectations | Exact arithmetic does not establish the model's assumptions. |
| Is a rounded measurement within tolerance? | [Myco Numerics](../myco-numerics/README.md) | Choose units and absolute tolerance independently. |
| Which expressions change with this input? | Math graph, revision plan and scenario explorer | Fewer recalculated nodes do not prove lower elapsed time. |
| What changed in a result table? | [Exact table comparison](../myco-compare/README.md) with planned IDs and source digest | Keep objective direction, units and experimental scope explicit. |
| Can I retrieve a short formula definition? | Math formula lookup and a project-owned formula library | Lexical matches and source anchors do not validate an interpretation. |
| Do two implementations agree? | Optional Python Fraction/SymPy audit | Confirm interpreter and package selection. Agreement can retain a shared modelling error. |
| What follows from supplied uncertainty bounds? | Interval arithmetic | Enclosures are conditional on the supplied ranges and expression. They are not automatically statistical confidence intervals. |
| Can a closed arithmetic claim be checked formally? | Optional Lean translation and executable | Inspect translation scope. A generated source file is not an executed proof, and a closed arithmetic check is not a general algorithm proof. |
| How much model context does a summary save? | Compact output and the optional tokenizer | State the encoding and payload boundaries. Bytes, words and tokens are different quantities. |
| Where is storage being used? | Myco Space, when present and verified | Logical disk bytes, ignore rules and retention hints do not measure RAM, CPU stalls or permission to delete. |
| Which files depend on runtime-selected inputs? | [MycoMap](../mycomap/README.md), including declared links where appropriate | Declared, inferred and observed relationships remain distinct. |
| Do approved local source links exist? | [Docgen](../docgen/README.md) with a bounded source scope and explicit link roots | Existence does not establish source relevance or claim correctness. |

Use the linked tool documentation for current commands, schemas, limits and optional dependencies. An optional mode may work with the standard interpreter while another mode in the same tool requires extra packages. Verify the specific mode instead of treating the whole tool as enabled or unavailable.

## Keep maths review independent

1. Declare the quantity, units, objective direction, assumptions and permitted domain before calculating.
2. Derive expected values from a specification, independent calculation or tiny reference oracle. Do not copy a result into its own expectation.
3. Check meaningful intermediates and constraints as well as the final value. Include a control where two errors cancel in the total.
4. Retain strict and inclusive boundary cases. Check empty inputs, zero denominators, sign changes and maximum supported sizes where relevant.
5. Keep the source identity and the interpretation separate. A matching digest proves the bytes match; it does not prove the equation models the task.
6. Report source verification, arithmetic, model validity, execution and authority separately. A mathematical pass grants no permission for an external action.

For example, two optional activities each consume four capacity units when enabled, and capacity is five. Under those assumptions at most one can run. The all-off selection remains feasible. An inequality requiring at least one activity would remove that feasible selection. A calculator can verify the numbers; an independent feasibility oracle must check whether the inequality is valid for the actual model.

Use the existing project formula-library mechanism before adding another calculator. Pin definitions to a local source, revision, digest and literal anchor. Store an independently checked worked example and a failing mutation. Keep domain constraint residuals and tiny oracles in project adapters. Cover balances, capacities, ordering, timing, side constraints and nonanticipativity where applicable. Generic arithmetic alone cannot certify them.

## Reduce context without hiding failures

Start with compact results and expand a failed step, row or dependency when needed. Keep the source and full calculation trail available locally. A selected row may pass while another row makes the record fail; retain the record's overall status.

When reporting savings, say whether the measurement covers raw bytes, a tokenizer's payload count or the complete model interaction. Payload-only token counts exclude surrounding prompts, tool wrappers and replies. A summary may be larger when many checks fail. Measure the actual case rather than claiming a universal saving.

Set expected case IDs from an independent plan before loading observations. Reject raw duplicates before building keyed maps. Preserve missing and unexpected IDs. Sum only disjoint quantities in compatible units. Do not add overlapping categories, alternatives or unrelated objectives merely because their values are numeric.

## Measure speed, cache behaviour and resource use

Use the [experiment workflow](../myco-diagnostics/docs/experiments.md) for controlled measurements. Compare equivalent work under matched inputs, resources and end-to-end budgets, in both execution orders, with an unchanged control where useful. For an equal-output speed claim, check output identity. For optimisation experiments that permit different valid objectives, record quality and time separately under an explicit comparison contract.

Test repeated and unique inputs before enabling a cache. Include resolved inputs, relevant state, precision and implementation identity in the key where they affect the answer. Bound storage and lifetime, preserve project isolation, and recheck expectations when reusing a mathematical result. Measure startup, conversion, native work, validation and output costs separately before attributing the total. Keep a verified incumbent when optional work is interrupted or unproductive.

Scope a scan before running it. Choose time, output and memory budgets and a bounded fixture. A managed-runtime heap option is not a total process-RSS limit. A process working set is not logical disk use. Preserve partial receipts on interruption and distinguish a deliberate budget stop from successful completion. An ignored path or a retention hint is never a deletion instruction.

## Reconcile R&D before adopting it

Compare a new receipt with prior source digests and experiments. The same bytes or repeated account of one experiment are corroboration, not independent evidence. Distinguish a recorded result from a fresh reproduction. Importing historical telemetry changes its availability, not its measurement date or execution coverage.

Transfer the mechanism and its conditions, not a headline multiplier. A specialised kernel gain does not establish a whole-application gain. Preserve problem size, data distribution, hardware, resource budget, numerical contract and validation method. Repeated reversals or effects that cross zero do not support a universal optimisation rule. Retain negative results.

Keep a warm start, verified incumbent, solver bound, solver status, timeout and worker exit separate. A feasible seed is not an optimality certificate. A captured reply, URL count or located excerpt is not a count of verified fixes.

## Leave a decision-ready project receipt

Record the capability and revision, selected environment, input and source identities, intended invocation, positive and failure controls, actual results, skipped checks, limits and next falsifying test. State independently whether to retain the implementation, accept the claim and keep the regression test. Link from the project's evidence entry point.

Readiness can remain partial after useful checks pass. Prefer a project formula, constraint adapter or configuration change when that closes the gap. Propose another shared tool only after showing which required behaviour the existing capabilities cannot provide.

For numerical traces, use the [pattern checks](NUMERICAL-PATTERNS.md) to test reversals, repeated steps, prime indices, π, normalised rates and chart effects when relevant.

For ordinary differential equations, [myco-maths-simulation](../myco-maths-simulation/README.md) compares three step sizes, energy drift and sampled bond crossings. Use [myco-trace](../myco-numerics/TRACE.md) for compact error summaries. Keep equations and acceptance tolerances in project plans.

## Large inputs and model checks

Use [myco-token-watcher](../myco-token-watcher/README.md) for text over 100,000 tokens or a task total from supplied event deltas. Keep file size separate from observed usage. Decide on a question before summarising. Check any reduction against the raw evidence. Use [myco-trace](../myco-numerics/TRACE.md) for decimal tolerances, peak rows and returns to tolerance.

Use [myco-maths-simulation](../myco-maths-simulation/README.md) for step refinement and [myco-maths-theories](../myco-maths-theories/README.md) for arithmetic identities over sampled states. Include an intentionally false control. Check physical constraints separately from conservation. [myco-maths-quantum-correlations](../myco-maths-quantum-correlations/README.md) compares two-setting probability tables, including a hypothetical post-quantum model. It has no dependency on the classical simulator.
