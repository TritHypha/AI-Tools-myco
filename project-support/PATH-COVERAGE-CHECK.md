# Can the workload exercise the feature?

Use this check before crediting an optimisation, removing a slow path or interpreting a profile with few calls. It works with a manual evidence table or the optional [local checker](check-path-coverage.mjs). Keep each project's data and thresholds in that project.

Use the [comparison workflow](MYCO-REVIEW-WORKFLOW.md#check-a-comparison) to check planned cases, output stability and worker receipts alongside this path check.

## Four questions for every conditional path

1. **Could this case enter the path?** Write down the independent rule, units and boundary conditions first. Include input shape, flags, availability, state and remaining budget. Record the values at the decision point. For a threshold, cover just below, exactly at and just above it. For a category or flag, include a match and a near miss. If no case qualifies, the workload cannot demonstrate the feature.
2. **Did the normal entry point select it?** Match the build, feature, input and repetition to a receipt. Trace the selector and record the first failed condition. A direct call can isolate an implementation. It cannot establish normal dispatch. Treat missing counters or an interrupted trace as unknown.
3. **Did the operation finish and matter?** Separate entry, completion, verified output and final use. An earlier checkpoint, cache miss, fallback, rejected proposal or later replacement can explain a valid answer. Check the producer or decision record for the final output. Equal values alone cannot identify its author.
4. **Did it help?** For any benefit claim, compare against the eligible incumbent on matching inputs and budgets with the feature disabled and enabled. Reverse the order and include an unchanged control for close timings. Verify the outcome independently. Passing this check establishes path coverage only.

| Example | Negative control | Positive control | What would fool a simple call count? |
|---|---|---|---|
| Batch processing | One item below the configured threshold | Exactly at threshold and one above | The wrapper ran but handed the work to the scalar implementation |
| Cache | Cold lookup, then same-size replacement data | Repeat unchanged data with the same version | The lookup ran while the value came from a rebuild |
| Optional accelerator | Feature disabled or unsupported format | Supported format with the accelerator available | A direct kernel test passed while normal execution fell back |
| Import or validation | Data outside the rule's scope | Eligible fixture with a known violation | A clean report appeared because the intended rule never ran |

**Record one row per feature, input and repetition.** Include the expected behaviour, measured gate values, mode, first missing step, outcome, evidence pointer, alternate explanation and smallest distinguishing check. Keep cases with interesting failures as local regression fixtures.

## Optional offline check

Use one file per feature and artifact. Freeze the plan independently of the observations. Every planned ID names one normal attempt, including its repetition and relevant conditions. Use input and artifact digests for real comparisons. Example labels below are deliberately short. This example checks the two sides of a gate that opens at eight items. Add the above-boundary case for a full boundary sweep.

```json
{
  "schema": 1, "artifact": "build-A", "path": "batch",
  "plan": [
    {"id":"below","input":"items-7","expect":"skip"},
    {"id":"edge","input":"items-8","expect":"use"}
  ],
  "observed": [
    {"id":"below","input":"items-7","artifact":"build-A","path":"batch",
     "mode":"normal","eligible":false,"entered":false,"completed":false,"used":false,"reason":"below size threshold",
     "clean":true,"valid":true,"receipt":"trace-1","traceComplete":true},
    {"id":"edge","input":"items-8","artifact":"build-A","path":"batch",
     "mode":"normal","eligible":true,"entered":true,"completed":true,"used":true,
     "clean":true,"valid":true,"receipt":"trace-2","traceComplete":true}
  ]
}
```

Run from `project-support` with Node.js 18 or later. Supply the path of your project's JSON receipt. The command reads that file, or standard input when no path is given. It writes a JSON decision to standard output and never opens paths inside the supplied data.

```powershell
node ./check-path-coverage.mjs "<PROJECT_ROOT>/notes/path-check.json"
node --test ./check-path-coverage.test.mjs
```

- `expect` is `skip` for an ineligible control, `complete` for an eligible operation expected to finish regardless of whether its output survives, or `use` when the result must contribute to the final outcome. Put discretionary cases with no independent expectation in separate exploratory notes.
- `mode` is `normal` or `direct`. A direct probe cannot satisfy a normal case. `eligible`, `entered`, `completed` and `used` describe the feature. `used` requires evidence of actual contribution. For an expected skip, all four are false and `reason` names the gate.
- `clean` records successful completion of the surrounding job and required workers. `valid` records independent output verification. `traceComplete` records whether observation covered the decision and required events. Use true or false only where observed. Missing or null flags mean unknown. `receipt` is a local reference for the reviewer.
- A plan with no positive case cannot pass. Each case retains its own decision. Exit **0** means verified for the stated expectations, **1** means contradicted or incomplete evidence, and **2** means malformed input, duplicate IDs or unplanned observations. Resolve invalid records before making a decision.
- The checker evaluates declarations. It cannot inspect a workload, authenticate a receipt, rerun the application or grant release permission. Preserve the original traces. No output should be used to infer the size or cause of a performance change.
