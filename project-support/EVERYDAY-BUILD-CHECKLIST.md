# Everyday Build Checklist

**Version 2.4** · [Master Generic Competition Build Roadmap](MASTER-COMPETITION-BUILD-ROADMAP.md) · Use the project's Configurable Project Profile.

## Start here — every project

- [ ] **Folder:** Keep everything in `D:\challenges\<app>\`: root `README.md`, optional `index.html`, `documentation/<version>/`, `rules/`, `notes/`, `apps/<version>/`, `exports/<version>/`, `sources/`, and `work/` ([master 0.2](MASTER-COMPETITION-BUILD-ROADMAP.md#02-standard-project-folder-layout)). Never index or commit `.mycomap` or `.project-cache`.
- [ ] **First job:** Download and document the task before writing app code or exploring ideas: live rules → `rules/`; pages, attachments, datasets, and videos with full transcripts and timestamped screenshots → `sources/`, with `inventory.md` and verified `SHA256SUMS.txt`; verified `TASK.md` and `Task-and-Inventory.md` → `documentation/<version>/`.
- [ ] **Balance:** Default ~70% building/verification, ~30% R&D. After a bounded KB search and feasibility check, build the first app and independent checker; then alternate time-limited R&D sprints with versioned builds. Keep frozen versions intact for comparison and rollback ([master 0.3](MASTER-COMPETITION-BUILD-ROADMAP.md#03-balance-between-building-the-first-app-and-doing-rd)).

## Core — every experimental build

- [ ] **Pin:** Baseline, rules revision, verified fallback, relevant prior decisions and disproofs. Use matching `apps/<version>/`, `documentation/<version>/`, and `exports/<version>/`; start a new version instead of editing a frozen one.
- [ ] **Search KB (before changing code):** If enabled, use [master 1B](MASTER-COMPETITION-BUILD-ROADMAP.md#1b-myco-tooling--knowledge-base-search-how-to): `AI_INDEX.md` → `mycomap` → singular-keyword grep → explain zero hits; pick 2–4 [Appendix F](MASTER-COMPETITION-BUILD-ROADMAP.md#appendix-f--basic-engineering--kb-search-checklist) domains: cache, memory, timing, routing, numerics, parallel, I/O, recovery, boundary, testing.
- [ ] **Define:** One hypothesis and one lever per comparison; predeclare controls, threshold, falsifier and budget. A build may contain several isolated comparisons.
- [ ] **Compare:** Identical inputs and full end-to-end budgets; vary input, memory position and binary layout independently for timings.
- [ ] **Verify:** Test the falsifier and relevant regressions; changed critical checks must reject a known-wrong case for the expected reason. Keep the sealed holdout untouched.
- [ ] **Record:** Validity, benefit, the three outcomes below, reopen condition and next step.
- [ ] **Log in `notes/`:** Notes, issues occurred (with resolution/status) and changes made (files, configs, parameters, dependencies); save build records in `notes/runs/<build-id>/`.
- [ ] **Register new R&D:** New finding supporting current R&D: existing RD or new RD; sources, checks, maths; log in configured register/KB.

## Conditional — according to change and risk

| Run this check | When |
|---|---|
| Refresh indexes; review plugins/dependencies | Relevant sources or dependencies changed, or a new capability is needed |
| External independent review | An unresolved question could change the decision |
| Branch/worktree audit; recovery/endurance | Version-control state changed; workload, project profile or risk requires it |
| Full mutation suite and audit | Release candidate or major architectural shift |

## Record three independent outcomes

| Evidence state | Candidate action | Fixture / test retention |
|---|---|---|
| **verified** · **inconclusive** · **disproven** | **PROMOTE** · **HOLD** · **REVERT** · **SKIP** (documented N/A) | **KEEP TEST** · **NONE** |

A disproven candidate (**disproven** + **REVERT**) can still leave a permanent regression fixture (**KEEP TEST**). K3 (**+1 / 0 / -1**) is optional: only if required or instructed.

## Champion Quarantine

> If a check fails, investigate **both the checker and the current champion**. If either may be invalid:
> **1.** Suspend promotion and submission. → **2.** Identify affected builds through the R&D Dependency Register. → **3.** Revalidate affected results. → **4.** Restore the most recent independently verified valid build, or stop release if none exists. → **5.** Retain the failure as a permanent regression test.

## Short Build Report

```text
Build / experiment ID; baseline & rules; verified fallback:
Hypothesis, isolated change, controls & falsifier:
Validity; measured benefit; score & label:
Tests expected / actual / skipped (reasons):
Evidence state | candidate action | test retention:
Notes; issues occurred (resolution/status); changes made:
New R&D registered (existing/new RD, where logged):
Rollback target; restoration evidence; reopen condition; next experiment:
```

**Scores:** local measured (official formula), local measured, or projected. **Official** means only a score returned by the competition organiser or platform.

```yaml
evidence_state: null          # verified | inconclusive | disproven
k3_mode: "off"                # optional; on only if required or instructed
notes: []
issues_occurred: []           # issue, resolution, status
changes_made: []              # files, configs, parameters, dependencies
rd_registrations: []          # finding, existing_rd | new_rd | not_registered, rd_id, logged_in
candidate_action: null        # PROMOTE | HOLD | REVERT | SKIP
test_retention: null          # KEEP TEST | NONE
restored_clean: null
restoration_verified_by: null
restoration_evidence: null
```

Set `restored_clean` to `true` only after verifying restored file hashes and successfully rerunning the clean verification suite.
