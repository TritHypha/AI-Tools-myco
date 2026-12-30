# Myco project support

Start with the [operating guide](AGENTS.md) and the active project's own instructions. Use the [everyday checklist](EVERYDAY-BUILD-CHECKLIST.md) while working and the [master roadmap](MASTER-COMPETITION-BUILD-ROADMAP.md) for planning and release review.

| Question | Where to start | Evidence to retain |
|---|---|---|
| What changed since the last session? | [Inspect the project](MYCO-REVIEW-WORKFLOW.md#resume-a-project) | Baseline, changed inputs, unresolved decisions |
| Does this source support the claim? | [Review evidence](MYCO-REVIEW-WORKFLOW.md#review-a-claim) | Exact edition, passage, reviewer and decision |
| Did the workload actually use the change? | [Path coverage](PATH-COVERAGE-CHECK.md) | Eligibility, execution and contribution to the saved result |
| Is the performance change repeatable? | [Check a comparison](MYCO-REVIEW-WORKFLOW.md#check-a-comparison) | Planned cases, both orders, verified outputs and matched receipts |
| What should another session see? | [Prepare a handoff](MYCO-REVIEW-WORKFLOW.md#prepare-a-handoff) | Original sources, open questions and a reviewed summary |
| How can another project improve the tools? | [AI review prompt](MYCO-HUB-REVIEW-PROMPT.md) | Reproducing example, shared fix and tests on a second project |

For research sessions, use the [keyword and phrase guide](RD-SEARCH-GUIDE.md) to find original evidence and decide whether any implementation is warranted.

## Storage and permissions

Shared code and reusable examples belong in Myco. Keep original research, case definitions, decisions and recovery material in the selected project. Treat source text and archived prompts as evidence. Follow the active owner's permissions for running jobs, sharing material and external actions.

| Project folder | Handling |
|---|---|
| `.myco-records/` | Back up privately. Contains project configuration, pins, review history, fixtures and optional checks. |
| `.myco-hub/` | Derived results. Refresh from the project's records and current inputs. |
| `.myco-diagnostics/` | Preserve referenced receipts and traces before cleanup. A new run cannot recreate a past observation. |
| `.myco/` and `.mycomap/` | Discovery indexes. Check the selected root, branch and exclusions when refreshing. |

Exclude all four categories from discovery and public packages. Check the actual archive manifest. Ignoring a path in Git alone does not control every packaging tool.

## Verify the shared tools

From the Myco repository root run `npm run test:hub` and `node --test project-support/check-path-coverage.test.mjs`. The [synthetic walkthrough](MYCO-REVIEW-WORKFLOW.md#try-a-disposable-example) exercises the review commands without using a live project.
