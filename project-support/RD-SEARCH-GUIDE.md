# Research search guide

Start with the question that could change a decision. Search the local KB and repository map first, then follow promising results to original papers, code, tests or data. The phrases below are search leads. They do not establish findings.

| Question | Local keyword | Search phrase | Useful evidence |
|---|---|---|---|
| Has someone already done this? | `replication` | `"independent replication" "prior work" methodology` | Earliest relevant work, later revisions, shared datasets and exact differences |
| Does the source support the claim? | `entailment` | `"citation entailment" "citation completeness" evaluation` | Annotated claims and passages, contradictions, unsupported citations |
| Does a correction alter a downstream result? | `erratum` | `"proof dependency" theorem formalization dependency graph` | Corrected edition, changed assumption, downstream use and reviewer argument |
| Can a correct answer hide wrong reasoning? | `misconception` | `"erroneous worked examples" mathematics "self-explanation"` | Worked examples, grading rubrics and trials measuring explanation quality |
| Could two mistakes cancel? | `compensating` | `"compensating errors" numerical verification "metamorphic testing"` | Independent reference calculation and paired counterexamples |
| What retrieval evidence is missing? | `recall` | `"evidence retrieval" "citation recall" hard negatives` | Labelled expected documents, missed passages and near-miss examples |
| Did a result silently become stale? | `provenance` | `"workflow provenance" "cache invalidation" reproducible computation` | Identical outputs under changed logic, input lineage and invalidation tests |
| Does a static map miss actual tests? | `dependency` | `"regression test selection" dynamic dependencies missed tests` | Static predictions paired with runtime coverage and a known omitted test |
| Could a timing win be misleading? | `carryover` | `"benchmarking" "order effects" paired performance experiments` | Raw per-case timings in both orders, unchanged controls, failed runs and grouping rules |
| Which cases disappeared? | `attrition` | `"survivorship bias" performance benchmarks missing observations` | Predeclared inputs and a full accounting of missing and substituted cases |
| Can saved observations test this change? | `replay` | `"off-policy evaluation" "logged feedback" selection bias` | [Available outcomes](SAVED-TRACE-REVIEW.md), state changes, missing alternatives and information available at decision time |
| Why did two machines disagree? | `portability` | `"performance portability" "code layout" benchmarking variability` | [Paired host measurements](BENCHMARK-TRANSFER.md), generated instructions, workload, placement and each raw denominator |

## Collect the smallest useful evidence set

For a mathematical question combine the exact theorem or invariant name with the author, notation or edition. For engineering searches combine the method with a failure mode and one of `test`, `benchmark`, `dataset` or `reproduction`. If a query returns little, remove quotes and try one term at a time. Record the searched scope before interpreting a miss.

For each useful result keep the original title, author, URL or local path, revision or date, exact page, theorem, function or timestamp, relevant claim, limitation and next independent check. Keep mirrors in one source family. Label AI suggestions and secondary summaries as leads.

Stop collecting when the evidence resolves the decision or identifies a specific missing source, reviewer or observation. A research receipt can conclude that no code change is warranted. Use the [project review workflow](MYCO-REVIEW-WORKFLOW.md) for the handoff.
