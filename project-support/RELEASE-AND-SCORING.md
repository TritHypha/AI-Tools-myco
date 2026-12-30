# From a local win to a scored entry

[Everyday checklist](EVERYDAY-BUILD-CHECKLIST.md) · [Release rehearsal](MASTER-COMPETITION-BUILD-ROADMAP.md#phase-v--revival-clean-room-audit--submission) · [Path coverage](PATH-COVERAGE-CHECK.md)

Use this guide when a competition ranks results against other entrants, limits the size of an entry or makes accepted work public. Keep all real scores, identities and files in the active project. The examples below are synthetic.

## Work backwards from the last scoring place

Write down **what earns points** before choosing the next build. A platform can accept a correct result, give it a badge and award zero points. Check the minimum performance, eligible rank, tie rules, best-entry policy and deadline for each track. Keep separate totals for tracks that cannot be combined.

1. Save the time, rules revision, board, first place and **last scoring place**, including the reference IDs. Check that those identities still match any local copies. A table ending at rank 50 only establishes that an absent entrant was outside the displayed results, assuming the same eligibility and snapshot.
2. Count the remaining opportunities. Under a best-per-category rule, the maximum extra points in a category are its ceiling minus points already credited there. Sum over categories still available. If even that optimistic total misses the target, identify a blocked category or a previously entered category that must improve.
3. For a higher-is-better ratio, use the entrant's own measured baseline. Compare ratios across runs only where the rules allow it. A rival's raw speed can imply a different cutoff if its baseline differs.

| Worked example with fixed work | Calculation | Result |
|---|---|---:|
| Current speed divided by own baseline | 120 / 100 | 1.20× |
| Target speed at a 1.50× cutoff | 1.50 × 100 | 150 units/s |
| Extra throughput to tie | 150 / 120 − 1 | 25% |
| Elapsed time reduction to tie | 1 − 120 / 150 | 20% |

Use unrounded inputs when available. Label a target from displayed figures as approximate. Matching a rounded cutoff can still lose a tie. For a lower-is-better score, a nonlinear penalty or an aggregate, replay the official scoring function. Keep the official rank unknown until it is reported.

### Plan a short window

Set the working stop to the earlier of the owner's limit and the event deadline, in the same time zone. Reserve time for verification, response delays and a final account check. Compute separate ceilings for the entries authorised now, those technically ready and those still requiring development. Label each ceiling with its assumptions. A badge, a first-solver bonus and a prize may belong to different tracks.

Choose one near-term goal with a measurable stop condition. For example, test a single promising category on an independent host before extending its optimisation to five others. Recheck a time-sensitive opportunity just before any authorised action. Recalculate the attainable total when a cutoff changes or a test fails.

## When the ranking reverses

Use the [worked example and controlled tests](BENCHMARK-TRANSFER.md) to distinguish a change in raw performance from a change in scoring or baseline.

Before using another machine to forecast rank, check whether it orders **two public controls** correctly. Choose the leader and the last scoring entry. Verify that rounding cannot explain their separation. Measure each alongside the candidate and an identical copy in the same run. Count layouts with reversed ordering and compare the gap with the largest effect seen between copies. A consistent reversal makes that test unsuitable for predicting rank, even when it can still check accuracy or an absolute threshold.

Keep three columns separate in the project receipt. Label them **local measured**, **projected with assumptions** and **official**. A local head-to-head win can coexist with a lower judge result. Stop using that comparison to predict points until the discrepancy is understood.

| Question | Smallest useful check |
|---|---|
| Did the reference change? | Match the rule, category, time, entry ID and source hash. Repeat against both first and the last scoring entry when their sources are available. |
| Did the package change? | Time the final standalone entry and the integrated build on the same cases. Include dispatch, preparation, checks, retries and fallback. Verify the output independently. |
| Did the run favour one layout? | Reverse call order on each input. Vary data offsets independently of executable placement. Report aligned and shifted cases separately. Repeat with an unchanged copy. |
| Did the host change the ordering? | On a second suitable host if available, run the same sources, compiler settings, baseline and test plan. Record CPU, instruction set, libraries, thread settings, warmup and working set. Leave the cause open if it cannot be isolated. |

Use public reference code only where permitted. Isolate it from private project data and credentials. Retain its provenance separately. Count distinct paired inputs, placements and repetitions separately. Two clocks on one execution and reused seeds across studies do not add independent trials.

### Check the cost and coverage of safeguards

Trace which measurements a decision actually consumes. A legitimate early exit can leave a statistic uncomputed. Record that state explicitly. Fail the check if a path uses a missing value. Test both cases, including an early exit that must still produce complete output.

If a check samples fixed locations, move an outlier by one position or one sampling interval. Try cancellation and independently varied input scales. Compare a separate full scan with collecting the same statistics during an existing pass. Check both against an independent reference. Include early rejection, late rejection and the entire fallback computation in end-to-end timing. Retain a cheaper check only if the applicable rules and error requirements hold.

## Check the exact payload

Establish which object the organiser limits. It may be the source in bytes, the encoded request, an archive, an expanded tree or several of these. Record units, inclusivity and the evidence for each limit. An unknown limit stays unknown. An empty editor limit field gives no assurance about the server.

For a documented **inclusive file byte limit**, the following PowerShell example reads the final file once. Supply `$artifact` and `$limitBytes` from the project. It writes no files and performs no upload.

~~~powershell
if ($limitBytes -isnot [int] -and $limitBytes -isnot [long]) { throw 'Supply an integer byte limit' }
if ($limitBytes -le 0) { throw 'Check the byte limit and units' }
$file = Get-Item -LiteralPath $artifact -ErrorAction Stop
if ($file.PSIsContainer) { throw 'Expected a single file' }
$payload = [IO.File]::ReadAllBytes($file.FullName)
$remaining = $limitBytes - $payload.LongLength
[pscustomobject]@{
    Bytes = $payload.LongLength
    Remaining = $remaining
    SHA256 = [Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($payload))
}
if ($remaining -lt 0) { throw 'Payload exceeds the file byte limit' }
~~~

Use this in-memory check for small files with PowerShell 7.1+ on .NET 5 or later. Stream larger archives. Test one byte below, exactly at and one byte above the limit. Include non-ASCII text, a byte-order mark and changed line endings. For a paste field, compare the final text with the intended source after the editor's conversions. Read it back in bounded chunks if a large read might truncate it. A local digest identifies the local bytes. It cannot attest to bytes received by a remote judge.

**Minimise disclosure first.** If several categories share one file, extract only the authorised entry and its required helpers. Keep required licence notices and attribution. Check the actual export for private comments, paths, unrelated routes, caches and credentials. Compare the isolated version to its parent on the same cases.

Verify the file list independently of the [storage inventory](MYCO-SPACE-PLAN.md). Use a disposable copy to test an extra private file, an omitted required file and an equal-length substitution. Require each to fail for its own reason. For a single-file entry, check it in its own empty directory. Preserve the original and use the final byte count and digest in the release record.

When the recorder and verifier use different operating systems, test the saved manifest in each environment. Prefer project-relative paths with forward slashes. A native separator on one system can be a literal filename character on another. Resolve paths against the intended root, reject escapes and verify the digest before reusing a file.

**When repeated code consumes the budget**, try shared functions or named source macros where the rules permit them. Check the transformed source under the same toolchain and flags. For compiled code, compare preprocessed tokens and relocatable objects including relocation information where meaningful. A match on one compiler has limited scope. Investigate differences, rerun the independent checker and time the final file. Bind the revised artifact to a fresh digest and a new rehearsal receipt. Keep the original intact.

## Reconcile each attempt

Check the owner's actual authorisation, destination, account, category, disclosure terms, remaining quota and frozen digest before sending. This guide grants no permission. An approval for a single attempt can be exhausted by a rejection.

| Observation | Record and action |
|---|---|
| Timeout, HTML error or unreadable reply | Mark the outcome unknown. Check account history or an official status endpoint for a pending or completed entry. Avoid a blind retry. |
| Explicit rejection | Preserve the stated reason, time, payload digest and quota impact if known. Turn a discovered limit into a local boundary test. |
| Accepted | Save the official result and its precision, then check rank, credited points and publication separately. Record zero points explicitly. |

Before any retry, resolve the previous state and check that the owner's scope and platform rules cover another attempt and the proposed file. A changed digest needs fresh verification. If the prior state remains ambiguous, hold the retry. Keep one row per attempt, even when the entry name is unchanged.

## Spend less time reviewing calculations

Use the [maths and comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md) to check the cutoff calculation, the inputs to each ratio and the validity of all planned rows. Inspect a specific loss before relying on a compact summary. Verify the baseline, fallback and placement for that case.

Measure review cost separately from application speed. Recomputing two steps of a short worksheet can take longer than starting fresh once invalidation and copying are included. Compare timings in both orders. Count tokens with the same tokenizer on equivalent decisions and keep the full evidence locally.

## Add to a project receipt

~~~text
Board and time | rule revision | first and last scoring IDs | minimum and tie rule
Own baseline | local comparison and host | projected target and assumptions
Final file and digest | byte basis and limit | measured bytes | disclosure scope
Rehearsal and verifier | reference identities | unresolved differences
Attempt time | authority and quota | response | account reconciliation
Official speed or score | rank | points | publication | remaining uncertainty
Next test that could change the decision
~~~
