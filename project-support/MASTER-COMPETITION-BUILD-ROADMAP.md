# Master Generic Competition Build Roadmap

Before adding a maths engine, plugin, cache or viewer, use the [existing capability and readiness check](MATHS-AND-TOOL-READINESS.md). It separates implementation from project activation and controlled use, checks intermediate arithmetic and domain constraints, and records measured speed or context savings within their evidence scope.

**Version 2.11 · 2026-12-30**

**One hypothesis per comparison. Keep an independently verified champion ready at every step.**

This is a unified, project-agnostic engineering roadmap and checklist for any future software, data, machine-learning, systems, or mathematical competition. It synthesises cross-project build lessons into one clean, intuitively ordered lifecycle with explicit repeat loops, diagnostic loop-back triggers, separate evidence states and engineering decisions (K3 tri-state notation optional — only if required by the project or instructed), and copy-pasteable companion templates.

Read the [shared operating guide](AGENTS.md) alongside the project instructions. Use this document as the master reference and the [Everyday Build Checklist](EVERYDAY-BUILD-CHECKLIST.md) for day-to-day builds. The stages below are a menu: select those relevant to the project and its risks. Tool, provider, and version-control preferences belong in the **Configurable Project Profile** (Section 1A).

---

## 0. Direct Plan / Quick Start

Document **everything** for a competition or challenge project in **`D:\challenges\<app>\`**, where `<app>` is the project's folder name. On another machine, use the equivalent challenges root and record the convention in the Project Profile. In this roadmap, `<PROJECT_ROOT>` means that project folder, and all project paths below are relative to it.

### 0.1 Order of work

| Step | Job | Builds | Gate before moving on |
|---|---|---|---|
| **1 — First job** | **Download and correctly document the task.** Create the empty folder layout and cache exclusions, then capture the live rules, official pages, attachments, datasets, papers, and videos. Write and verify the task documentation. | **B00–B01** | Verified `documentation/<version>/TASK.md` and `documentation/<version>/Task-and-Inventory.md`, frozen rules in `rules/`, and complete inventories and verified checksums in `sources/`. No app implementation or idea exploration before this gate. |
| **2 — Second job** | **Build the first runnable app, balanced with bounded R&D.** Complete the mandatory knowledge-base search and a short feasibility check, build the simplest end-to-end app, then build its independent checker. | **B02–B04** | Runnable first app in `apps/<version>/`, independently checked output, and calibrated data and measurement gates. |
| **3 — Repeat** | **Alternate bounded R&D sprints with versioned builds.** Measure, research one decision, build and verify one change. | **B05–B16a** | Each cycle ends with a documented decision and a verified champion or an explicit blocker. |
| **4 — Finish** | **Harden, rehearse, package, and submit with owner approval.** | **B13–B15, B17–B18** | Matching `apps/<version>/`, `documentation/<version>/`, and `exports/<version>/`, with verified checksums. |

### 0.2 Standard project folder layout

The example below starts at `v1.0.0`. A project may instead start at `v0.1.0`; record that choice in the Project Profile and use the same initial version for documentation and apps. Create optional folders only when needed.

```text
D:\challenges\<app>\
├── README.md                       # project overview, current versions, champion, links to every area
├── index.html                      # optional local index/dashboard
├── .gitignore                      # default exclusions for untracked paths
├── .myco-space/                    # optional private storage and Git inventory
├── .mycoignore                     # excludes caches and restricted data from discovery indexes
├── documentation/
│   └── v1.0.0/
│       ├── README.md               # contents and status of this documentation version
│       ├── TASK.md                 # verified task definition, inputs, outputs, constraints, acceptance criteria
│       ├── Task-and-Inventory.md   # task summary and inventory of all captured sources and gaps
│       ├── brief.md                # pinned competition contract and scoring rules
│       └── project-profile.md      # Configurable Project Profile
├── rules/                          # official rules, eligibility, AI/submission policy, frozen snapshots
│   ├── inventory.md
│   ├── SHA256SUMS.txt
│   └── <capture-date>/             # dated, unchanged snapshots
├── notes/                          # shared project history across versions
│   ├── build-log.md                # per-build notes, issues, and changes
│   ├── decisions.md                # resume card, decisions, release history
│   ├── research.md                 # R&D dependencies and research verification
│   ├── issues.md
│   ├── changes.md
│   ├── dismissed-ideas.md
│   ├── rd-registration.md
│   ├── quarantine.md
│   ├── handover.md
│   └── runs/
│       └── <build-id>/             # build record, run outputs, and verification evidence
├── apps/
│   └── v1.0.0/                     # versioned apps and sub-tools; keep earlier versions intact
│       ├── baseline/               # main application
│       ├── checker/                # independent scorer/checker
│       ├── capture/                # optional download, transcript, and screenshot helper
│       ├── scripts/                # maintained helpers; or tools/
│       └── tests/
│           └── regressions/
├── exports/
│   └── v1.0.0/                     # packaged bundles, zips, and deliverables
├── sources/
│   ├── pages/                      # official task pages and attachments
│   ├── papers/
│   ├── datasets/
│   └── videos/
│       ├── inventory.md
│       ├── SHA256SUMS.txt
│       └── V01/ ... Vnn/           # original video, full transcript, timestamped screenshots
├── work/                           # scratch and intermediate working files (non-canonical)
└── .mycomap/                       # Myco / lookup cache; excluded from Myco indexing and Git
```

**Artifact locations.** Every existing roadmap artifact has one canonical location:

| Artifact | Canonical location |
|---|---|
| Task definition and source inventory summary | `documentation/<version>/TASK.md`, `documentation/<version>/Task-and-Inventory.md` |
| Competition contract (`brief.md`) | `documentation/<version>/brief.md` |
| Project profile (`project-profile.md`) | `documentation/<version>/project-profile.md` (or a clearly marked section inside `documentation/<version>/brief.md`) |
| Build documentation, scoring examples, data contracts, split records, release documentation | `documentation/<version>/` |
| Official rules and policy snapshots | `rules/` |
| Decisions, resume card, release history | `notes/decisions.md` (Appendix E1, E2, E5) |
| Per-build notes, issues, and changes | `notes/build-log.md`, with detailed issues in `notes/issues.md` and changes in `notes/changes.md` (Appendix E2a) |
| Research verification and R&D dependencies | `notes/research.md` (Appendix E4, E6) |
| Dismissed ideas | `notes/dismissed-ideas.md` (Appendix E3) |
| Local R&D registration log | `notes/rd-registration.md` (Appendix E6a); the actual R&D record also goes into the configured `rd_register` |
| Champion quarantine | `notes/quarantine.md` (Appendix E7) |
| Handover (`handover.md`) | `notes/handover.md` |
| Build records and run evidence (`runs/<build-id>/`) | `notes/runs/<build-id>/`, each naming its app version; keep these outside frozen app folders so later verification can append evidence |
| Application, independent checker, capture tools | `apps/<version>/baseline/`, `apps/<version>/checker/`, `apps/<version>/capture/` |
| Regression tests (`tests/regressions/`) | `apps/<version>/tests/regressions/` |
| Maintained helper scripts (`scripts/`, `tools/`) | `apps/<version>/scripts/` or `apps/<version>/tools/` |
| Packaged deliverables and fallback archives | `exports/<version>/` |
| Original sources, transcripts, screenshots, derived data splits, and sealed holdout | `sources/<category>/`; restrict access to sealed holdout data and exclude it from indexing, Git, and exports |
| Temporary downloads, isolated mutation copies, and scratch | `work/`; move anything durable into its canonical folder before cleanup |
| Derived caches | `.mycomap/` and other tool-created cache directories |

**Cache rule:** Myco must **never index `.mycomap` or `.project-cache` directories**, at the project root or nested anywhere below it. Exclude both, and all other derived caches listed in Section 1B.2, from Myco indexing and Git. Keep durable documentation and research receipts out of caches. Exclude `work/` from Git and discovery indexes as well, and never delete the durable `.lookup-cache-pending/` store when clearing caches.

**Versioning:** Use the same `<version>` name for `apps/<version>/`, `documentation/<version>/`, and `exports/<version>/`. Build IDs (`B08-03`) and experiment IDs remain separate from version numbers. Keep shared notes and original sources across versions rather than duplicating them. The root `README.md` names the current working version and the independently verified champion version.

**Existing projects:** When adopting this layout, copy existing artifacts into the mapped locations, verify their checksums, update links, and record the migration in `notes/changes.md`. Do not delete the originals until the migrated copy is verified and the owner approves removal.

### 0.3 Balance between building the first app and doing R&D

Neither building nor R&D may stall the other. **Do not remain in endless R&D without a working first app and an independent checker, and do not code blindly without the mandatory knowledge-base search and targeted feasibility R&D.** Start this balance only after the first-job gate in Section 0.1 passes.

As a default, split the working time of each cycle into about **70% building and verification** and **30% R&D**. Record any different split and the reason in `notes/decisions.md`. The time limits below are defaults; a project may set different limits in its Project Profile before starting, but every sprint must have a limit.

| Cycle step | Start when | Work and default limit | Exit gate |
|---|---|---|---|
| **Initial feasibility R&D** | Task documentation is verified | Up to **60 minutes**: complete the mandatory four-step knowledge-base search (Section 1B.6, Appendix F), then do targeted external R&D only for questions needed to choose a simple, permitted first implementation. | Record in `notes/research.md` the chosen approach, evidence, known failures, and open questions. Proceed to the first app. |
| **First app build** | Initial feasibility R&D closes | Build the simplest legal end-to-end app in `apps/v1.0.0/baseline/` (or `apps/v0.1.0/baseline/`). Aim for a runnable result within **one working day**, sooner if the deadline requires it. | The app runs from permitted input to output through its normal entry point (B02). |
| **Independent checker** | First app runs | Build `apps/<version>/checker/` (B03), then complete the data and measurement gates (B04). Keep any R&D here limited to what is needed to verify correctness. | The checker accepts known-right output and rejects known-wrong output. Freeze the verified initial version and record its checksums. |
| **Later R&D sprint** | A verified app exists and profiling, a failed check, a changed rule, or a useful new finding raises a question | One question that could change the next build; up to **60 minutes**. Search the knowledge base first, then targeted external sources (B05–B07). | Record **adopt**, **reject**, or **defer** in `notes/research.md`, register relevant findings (Section 4.3), and name the next build or verification step. |
| **Later versioned build** | The R&D sprint closes, or the next build is a known fix or verification task | Copy the latest verified champion to a new `apps/<version>/` and create matching `documentation/<version>/`. Test one hypothesis per comparison; default up to **half a working day**. | Independently verify, record the decision, freeze the version, and update the root `README.md`. Then measure again to choose the next cycle. |

**Switching rules:**
- **R&D → build:** Stop the R&D sprint as soon as its question is answered or its time limit is reached, whichever comes first. If the mandatory knowledge-base search is incomplete when time runs out, record exactly what remains and finish that search before coding; do not skip it or expand into unrelated research. If the answer is inconclusive, use the simplest permitted approach supported by the available evidence, or keep the verified champion, and park the question with a reopen condition.
- **Build → R&D:** Open a bounded R&D sprint when a build is blocked by an unknown technical question, the same approach fails twice, a measured bottleneck needs explanation, or a rule or source change affects the implementation. Before the first app and independent checker exist, limit such a sprint to **30 minutes** and only to the blocking question; park unrelated ideas in `notes/research.md`.
- **No consecutive open-ended research:** Never start a second R&D sprint until the previous one has led to a build, a checker run, or a recorded verification decision. If two R&D sprints fail to resolve a blocker that prevents any runnable app, stop and report the blocker and options to the owner.
- **Rules and safety take priority:** If a rule change, security problem, or contradictory evidence puts the champion or checker in doubt, suspend promotion and follow Section 3.4 before continuing.
- **Deadline:** When the reserved release window begins, stop exploratory R&D and move to release preparation.

**Keep every frozen version intact.** A version may be edited while its current build-and-verification cycle is open. For the initial version, B02, B03, and B04 may complete the same version before it is frozen. Once a cycle closes, record the version's file checksums in `documentation/<version>/README.md` and freeze both the app and its documentation. Start the next change by copying the latest independently verified champion into a new version (patch for fixes, minor for added features, major for incompatible changes), carrying forward its regression tests and excluding caches. Retain rejected and failed versions too, clearly marked in `notes/decisions.md`. Compare versions on identical inputs. To roll back, point the root `README.md` and `notes/decisions.md` to the last independently verified valid version, verify its checksums, and rerun its checks. If a frozen version needs a correction, create a new version. Put packaged deliverables in `exports/<version>/` with their own checksums.

---

## 1. Ordering Logic — Why the Phases Sit in This Sequence

The 19 main builds (Builds **00–18**), plus the pre-freeze transfer check **B16a**, are grouped into **five phases** ordered by dependency and risk reduction:

1. **Phase I — Foundation & Truth (Builds 00–04, One-Time Gates):** First download and correctly document the task in `D:\challenges\<app>\` (Section 0), then balance the first app build with bounded R&D. You cannot optimise what you cannot legally submit, and you cannot trust any score until you have pinned the exact rules, built a clean indexed workspace, produced a runnable baseline with a feasibility fallback, verified an independent scorer, and calibrated a noise-floor benchmark with a sealed holdout. *Never optimise before Build 04 passes.*
2. **Phase II — Discovery, Profiling & Tooling (Builds 05–07, Repeatable Discovery):** Before writing custom code, measure where time, memory, and errors actually live (Amdahl's Law), audit existing plugins/libraries and lock down hidden defaults, and sweep internal R&D plus independent external reviewers and primary sources so you do not reinvent solved work or repeat documented failures.
3. **Phase III — Controlled Improvement Loops (Builds 08–12, Core Repeatable Engine):** Test **one hypothesis per comparison**, isolating one critical lever, using unique experiment IDs (e.g., `B08-01`, `B08-02`). A single build may run several **isolated** comparisons against a frozen comparator. Attack high-leverage algorithmic/representation shifts first, build bespoke plugins/kernels *only* for proven remaining gaps, then tighten memory/caches/numerical stability, tune batching/parallelism/routing, and finally test component interactions (`A`, `B`, `A+B`), calibration, and public competitor baselines.
4. **Phase IV — Adversarial Hardening & Reliability (Builds 13–15, Verification Gates):** Try ruthlessly to break the champion — first logically (Zero-Trust hardening, plus K3 hardening only if required by the project or instructed, source mutation testing, falsifying fixtures, bypass grid) and then operationally (real crash recovery, independent failure domains, and endurance on target hardware, scaled to workload and risk). *(Targeted mini-mutations also run on every build that changes critical logic.)*
5. **Phase V — Revival, Clean-Room Audit & Submission (Builds 16–18, Final Gates):** Before freezing, sweep parked/rejected ideas against new evidence and check for transferable developments from other projects and research; run an independent clean-environment release rehearsal; then hash-lock, run the sealed holdout **once**, obtain owner approval, submit, and archive reusable lessons.

> **When time is short (Fast Path):** Work backwards from the deadline and reserve a non-negotiable release buffer first. Complete **00 (Rules and task capture)**, the minimum **01 (Workspace)** setup and intake verification, **02 (Baseline)**, **03 (Independent Checker)**, **04 (Sealed Split)**, **05 (Profile)**, **one measured improvement (08–11)**, **targeted mutation of changed critical logic (14)**, a brief **16/16a** check of known reopen triggers and relevant new developments, and **clean release rehearsal + submission (17–18)**. Drop speculative work first. If a candidate result is uncertain, ship the champion only if it remains independently verified; if the champion or checker is suspect, start **Champion Quarantine** (Section 3).

---

## 1A. Configurable Project Profile

Fill in this profile at B00/B01 and save a project-specific copy as `documentation/<version>/project-profile.md` (or inside `documentation/<version>/brief.md`). The core roadmap refers to these roles without requiring any particular tool or provider. Any optional setting may be left unused; equivalent tools are acceptable. Competition rules and the zero-trust requirements of this roadmap take precedence over profile preferences. Never store secrets or private absolute paths in a shared profile.

```yaml
project_profile:
  name: ""
  project_root: 'D:\challenges\<app>\'  # standard project root; replace <app> with the project folder name
  initial_version: "v1.0.0"          # or v0.1.0; shared by apps/, documentation/, and exports/
  build_rd_time_split: "70% building and verification / 30% R&D"
  rd_sprint_minutes: 60
  knowledge_base: null              # project's knowledge base; none if unavailable
  knowledge_index: null             # entry index for that knowledge base
  search_and_index_tools: []        # search, code mapping, documentation generation, caches
  index_exclusions: [".mycomap", ".project-cache", ".myco-diagnostics", ".myco-hub", ".myco-records", ".myco-space", "other derived caches", "work", "sealed holdout"]
  index_refresh_policy: "when relevant sources changed or may be stale"
  workbench:                      # optional, local only
    cache_root: null
    project_id: null
    adapter: null
    family_key: null
    objective_unit: null
    metric_direction: null        # minimise or maximise
    comparison_basis: null        # fixed work, fixed budget, or both
    aggregation_rule: null
    qualification_reference: null
  workflow_skills: []               # applicable working instructions, including drift checks
  version_control_policy: "project-defined"
  max_worktrees: null               # optional project preference
  max_non_main_branches: null       # optional project preference
  independent_reviewers: []         # permitted AI or human reviewers
  library_documentation_source: null
  maths_verification_tool: null
  unresolved_review_attempt_limit: null   # set a bounded limit for the project
  preferred_implementation_languages: []
  ecosystem_watchlist: []           # other projects, compilers, plugins, research sources
  endurance_policy: "match workload, competition contract, and risk"
  full_audit_triggers: ["release candidate", "major architectural shift"]
  k3_evidence_mode: "off"           # optional — apply only when required by the project or explicitly instructed; off uses verified / inconclusive / disproven
  rd_register: null                 # project's R&D register or central knowledge base where new R&D is logged
```

**Optional example — preferences from the previous edition of this roadmap.** Copy only what the current project needs; these are not universal requirements.

| Profile setting | Example preference |
|---|---|
| Search, mapping, documentation & caches | `myco`, `mycomap`, `docgen`, `lookup-cache`, `project-cache`; exclude `.mycomap`, `.project-cache`, and bulky caches from indexing |
| Knowledge base & entry index | `ZTF-Knowledge-Bases` and `AI_INDEX.md`; search singular primary keywords, exact phrases, synonyms, symbols, and negative results |
| Workflow skills | `AGENTS` skills collection, including its anti-drift checker |
| Version control | At most 1 worktree and at most 1 non-main branch |
| Independent reviewers | Grok and Gemini, or approved human reviewers, consulted separately |
| Documentation and maths | Context7 for library documentation. Use [Myco's local maths and comparison workflow](MATH-AND-COMPARISON-WORKFLOW.md) for supported checks and handoffs. Use Wolfram for approved external symbolic or numerical checks. |
| Unresolved review attempts | Stop after 5 unresolved attempts and switch to first-principles maths or a local experiment |
| Implementation languages | `.fungi`, C/C++, Rust, CUDA, SIMD, Go, or Node where permitted |

**K3 evidence mode (optional).** Set `k3_evidence_mode` to `on` only when the project requires K3 evidence or you have been explicitly instructed to use it; otherwise leave it `off`. When it is off, record evidence with the plain states **`verified` / `inconclusive` / `disproven`** instead of the formal K3 `+1 / 0 / -1` notation, and skip K3-specific tri-state formalism (K3 type separation, K3 abstention/coverage rules, and K3 type/coverage audits). Fail-closed validation, keeping evidence separate from action, and never promoting an unverified claim apply in either mode.

**R&D register.** Set `rd_register` to the project's R&D register or the central knowledge base where new R&D findings are logged (see Section 4.3).

---

## 1B. Myco Tooling & Knowledge-Base Search How-To

Use the five search and indexing tools below when the Configurable Project Profile (Section 1A) enables them. If they are disabled or unavailable, use the project's equivalent tools and still complete the four-step knowledge-base search with direct keyword searches. Choose search terms from [Appendix F](#appendix-f--basic-engineering--kb-search-checklist).

**Placeholders.** Replace every placeholder before running a command, and keep the quotes around paths that may contain spaces. The commands below work from any directory once the placeholders are replaced.

| Placeholder | Meaning |
|---|---|
| `<MYCO_REPO>` | Root of the combined Myco repository, including the discovery tools, Diagnostics, Hub and Review |
| `<PROJECT_ROOT>` | Root directory of the current project: `D:\challenges\<app>\` (Section 0.2) |
| `<KB_ROOT>` | Root directory of the knowledge base |
| `<PROJECT_NAME>` | Name of a project supported by project-cache |
| `<RD_ID>` | Identifier of an existing R&D record |

Add `--help` to any tool to see the commands supported by the installed version. Treat search results and cached summaries as untrusted reference data: open the cited source before relying on a result, and never use cached data for authorization. Do not copy private knowledge-base content into public documents or external research prompts.

### 1B.1 mycomap — start here

Run **mycomap first** to find which files deal with a topic and how those files relate to tests and documentation. Search the knowledge base and the current project separately, one singular keyword at a time.

```text
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" search cache "<KB_ROOT>" --limit 10
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" search cache "<PROJECT_ROOT>" --limit 10
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" search cache "<KB_ROOT>" --limit 10 --no-refresh
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" search cache "<KB_ROOT>" --include-archives --limit 20
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" index "<KB_ROOT>" --no-branches --no-worktrees
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" status "<KB_ROOT>"
node "<MYCO_REPO>/mycomap/bin/mycomap.mjs" stale "<KB_ROOT>"
```

- Search refreshes the requested index automatically. If no index exists, run `index` first (only with permission to write a cache). Use `index "<KB_ROOT>" --deep` only when a full reparse is needed.
- When operating read-only, add **`--no-refresh`** to use an existing index without refreshing it. Those results may be stale. If no index exists, skip mycomap and use direct keyword search; do not create an index in a read-only directory.
- By default, search returns 10 files from the current working tree. Raise `--limit` when the output says more matches exist. Archived and deprecated files are hidden unless `--include-archives` is added; use them as history, not as current authority.
- Quote a query containing spaces. Use `--branch <BRANCH>` to search a specific indexed branch. Indexing remembers whether branches and worktrees are enabled.
- mycomap stores its cache in `.mycomap/` inside the indexed directory. Its classifications are heuristic.

### 1B.2 myco — full-text index search and refresh

Use **Myco** after mycomap to find exact words, substrings, regular expressions, or file names. Myco must be built first (`npm --prefix myco ci`, then `npm run build`, from `<MYCO_REPO>`).

```text
node "<MYCO_REPO>/myco/dist/cli.js" index "<KB_ROOT>"
node "<MYCO_REPO>/myco/dist/cli.js" search cache "<KB_ROOT>" --ignore-case --no-branches --no-color
node "<MYCO_REPO>/myco/dist/cli.js" search idempot "<KB_ROOT>" --substring --ignore-case --no-branches --no-color
node "<MYCO_REPO>/myco/dist/cli.js" search cache "<KB_ROOT>" --files --no-branches --no-color
node "<MYCO_REPO>/myco/dist/cli.js" search cache "<KB_ROOT>" --no-refresh --no-branches --no-color
node "<MYCO_REPO>/myco/dist/cli.js" status "<KB_ROOT>"
node "<MYCO_REPO>/myco/dist/cli.js" check "<KB_ROOT>"
```

- Myco matches whole words by default, so use `--substring` for word stems such as `idempot` or `falsif`. Lowercase patterns are case-insensitive by default; `--ignore-case` forces case-insensitive matching.
- Refresh with `index` at setup and after relevant sources or knowledge-base records change. Search also refreshes automatically unless `--no-refresh` is given.
- In a Git repository, Myco also searches local branches and worktrees by default. `--no-branches` limits the search to the working tree. Read the coverage summary for skipped or unreadable files.
- Myco writes its index and search results into `<PROJECT_ROOT>/.myco/` (or the corresponding directory under `<KB_ROOT>`). For a strictly read-only directory, use direct `git grep` or `rg`.
- Use the [Myco Space review](MYCO-SPACE-REVIEW.md) before reclaiming space or preparing a package. Verify the recovery path for ignored tools and the sharing scope for eligible source files. Record any difference between the preview and the actual Git index.
- **Never index `.mycomap` or `.project-cache` directories**, or any other derived cache (`.myco`, `.docgen`, `.lookup-cache`, `.lookupcache`, `.project-cache-config`, `.myco-diagnostics`), and never commit them. Exclude `.myco-hub/`, `.myco-space/` and the private durable stores `.myco-records/` and `.lookup-cache-pending/`. Verify exclusions in actual index manifests and preserve original records and diagnostic receipts before cleanup.

### 1B.3 project-cache — compact shared project information

**project-cache** stores compact function, syntax, security, and cross-project information in a central cache. The current version supports only three named projects: `Galerina`, `SLIDE`, and `lyth-weaver`, plus `shared`. For any other project, use mycomap, Myco, and docgen.

```text
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" config
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" status
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" search memory --project <PROJECT_NAME> --limit 5
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" functions verify --project <PROJECT_NAME> --limit 5
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" shared memory --limit 5
node "<MYCO_REPO>/project-cache/bin/project-cache.mjs" build --project <PROJECT_NAME>
```

Query it when reusing an interface or looking for transferable work across those projects. Search refreshes automatically; run `build` when `status` or `check` reports a missing or stale cache. `--no-refresh` returns an error if the cache is missing or stale. It skips private Markdown, archives, evidence, and files larger than 2 MiB, so it is not a substitute for searching the knowledge base.

### 1B.4 lookup-cache — previous R&D and pending findings

**lookup-cache** finds previous R&D records in the knowledge base. Use it before starting research and before deciding whether a new finding supports an existing RD or needs a new one.

```text
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" status --kb "<KB_ROOT>"
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" lookup cache --kb "<KB_ROOT>" --details
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" lookup <RD_ID> --kb "<KB_ROOT>" --details
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" search thermal --kb "<KB_ROOT>" --limit 10
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" index --kb "<KB_ROOT>"
node "<MYCO_REPO>/lookup-cache/lookup-cache.mjs" pending --kb "<KB_ROOT>"
```

- Use `lookup` for a known subject or RD identifier, and `search` for a new topic. `types --kb "<KB_ROOT>"` lists subjects.
- Lookups refresh automatically when R&D files change. Run `index` when `status` reports a missing or stale cache (exit code 2). `--no-refresh` fails instead of refreshing a stale cache.
- Check `pending` for finished findings that have not yet been written into the knowledge base. When permitted, `queue --input <FINDING_JSON> --kb "<KB_ROOT>"` saves a finished finding, and `export --kb "<KB_ROOT>"` writes a draft receipt. Queuing or exporting does **not** register the finding: follow Section 4.3, and run `ack <BATCH> --kb "<KB_ROOT>"` only after the reviewed finding has been recorded.
- `--public-only` and `--include-private` **save** the privacy choice for that knowledge base; do not change it casually.
- Never delete `.lookup-cache-pending/` when clearing caches. It holds durable research findings that cannot be rebuilt.

### 1B.5 docgen — function and module documentation

**docgen** generates and searches documentation for functions and modules, and checks documentation links.

```text
node "<MYCO_REPO>/docgen/bin/docgen.mjs" build "<PROJECT_ROOT>"
node "<MYCO_REPO>/docgen/bin/docgen.mjs" search cache "<PROJECT_ROOT>" --limit 10
node "<MYCO_REPO>/docgen/bin/docgen.mjs" show "<FILE_OR_SYMBOL>" "<PROJECT_ROOT>"
node "<MYCO_REPO>/docgen/bin/docgen.mjs" docs "<PROJECT_ROOT>"
node "<MYCO_REPO>/docgen/bin/docgen.mjs" check "<PROJECT_ROOT>"
node "<MYCO_REPO>/docgen/bin/docgen.mjs" build "<PROJECT_ROOT>" --out "<SEPARATE_OUTPUT_DIR>"
```

Query docgen to understand an existing function or module before changing or reusing it. `search`, `show`, and `docs` refresh automatically; `--cached` reads the existing cache without refreshing. Rebuild after changing code or interfaces, and run the read-only `check` before a release or when documentation may be stale. Use a separate `--out` directory for a read-only project, and repeat that option on later commands. Use `build --ack-docs` only after reviewing the stale documentation. docgen skips files larger than 2 MiB.

### 1B.6 Mandatory four-step knowledge-base search

Complete all four steps before concluding what prior R&D exists. Repeat the search when the build moves to a new topic or the knowledge base changes.

1. **Read the master index first.** Open `<KB_ROOT>/AI_INDEX.md` (or the equivalent master index named in the Project Profile). Follow its subject and category indexes, and note which documents are canonical, superseded, or deprecated.
2. **Run mycomap first among the search tools.** Search the knowledge base with mycomap, one singular keyword at a time, then search the current project the same way. Add `--no-refresh` for read-only work. Use Myco and lookup-cache to broaden the search.
3. **Run a full keyword search for every relevant topic.** Search each **singular primary keyword** separately, then its synonyms, abbreviations, and symbols. Include terms for failed experiments and negative results. Never rely only on exact multi-word phrases. For example, for cache eviction, search `cache`, `eviction`, `evict`, `memo`, and `reuse`.

   ```text
   git -C "<KB_ROOT>" grep -n -i -I --untracked -F -e "cache"
   rg -n -i -F -e "cache" "<KB_ROOT>"
   ```

   Use `-l` instead of `-n` to list matching files first when there are many hits. Plain `git grep` searches tracked files only; `--untracked` also searches untracked files that are not ignored. If the knowledge base is not a Git repository, use `rg`. Open the relevant original records, including contradictory and failed results, and record relevant hits in the R&D Dependency Register (Appendix E6).
4. **Investigate zero hits before concluding that no prior R&D exists.** Confirm the directory and spelling, try shorter stems and synonyms, and search for a term known to exist. Check ignore rules (`.gitignore`, `.mycoignore`), file-size caps (mycomap skips content above 1 MiB by default; docgen and project-cache skip files above 2 MiB), hidden archives, result limits, stale or missing indexes, and branch or worktree mismatches (`git -C "<KB_ROOT>" branch --show-current`). Check for ignored or untracked files where authorized, without bypassing secret exclusions. Distinguish a genuine no-match result from a command error. Record the keywords, scope, and outcome; if coverage remains incomplete, record the search as incomplete rather than as proof of absence.

### 1B.7 Read a local diagnostics receipt

For execution evidence and controlled runs, use the [experiment workflow](../myco-diagnostics/docs/experiments.md). The optional coverage importer retains the original observations. The experiment command previews a serial schedule and executes trusted commands only with its execution flag. Supply source and input digests, an independent result checker, normal feature observations and the project's actual budget. The viewer shows per-case results and missing evidence.

When the project uses [Myco Diagnostics](../myco-diagnostics/README.md), identify the project and cache first. To inspect saved receipts, replace `<PORT>` with an unused local port for this project.

```powershell
node "<MYCO_REPO>/myco-diagnostics/bin/myco-diagnostics.mjs" serve "<PROJECT_ROOT>" --port <PORT>
```

Serving displays existing observations. Capture or import is a separate operation. Compare the selected run's artifact hash with the target manifest and the profile's workload with the claimed workload. A viewer can hold build history, an older profile and a newer experiment at once. If the adapter is stale, cite the matching archived records and mark the adapter out of date. Preserve prior receipts. Relabelling the adapter cannot supply missing observations.

When a document moves, update the active entry points and check links in both directions. If a frozen receipt recorded an older file hash, preserve it. Record the new location and digest separately. A new path with changed content is a revision.

---

### 1B.8 Review research and engineering evidence

For a research-only request, use the [search guide](RD-SEARCH-GUIDE.md). Identify the decision, locate original evidence, record competing explanations and state what would disprove the conclusion. An evidence receipt can close this task without a new implementation.

Use the [Hub and Review workflow](MYCO-REVIEW-WORKFLOW.md) to inspect selected project records. Predeclare case identities and families, verify equal outputs within and across orders, and check each receipt against the intended workload, artifact and exit. Keep observed dependencies that the static graph missed. Record reviewer judgements separately from source location and automated checks.

When replay changes, identify which component changed before replacing a baseline. Preserve historical pins. Keep local audit details private and preview the limited summary before an authorised handoff.

Before a long trial, decide [which observations can be reused](SAVED-TRACE-REVIEW.md). Reproduce the original result and reject a deliberate fault. If a decision changes later inputs or state, regenerate them from the first affected step. Keep timing and packaging claims tied to the actual implementation.

## 2. Lifecycle, Repeat Loops & Diagnostic Loop-Back Triggers

```mermaid
flowchart TD
    P1["Phase I: Foundation & Truth<br/>B00 Download & Document Task → B01 Workspace → B02 Baseline<br/>→ B03 Independent Scorer → B04 Data & Noise Floor"]
    P2["Phase II: Discovery & Tooling (Repeatable)<br/>B05 Profile → B06 Plugins & Defaults → B07 R&D Sweep"]
    P3["Phase III: Controlled Improvement Loop (One Hypothesis/Comparison)<br/>B08 Core Method ↔ B09 Bespoke Plugin ↔ B10 Memory/Cache<br/>↔ B11 Batch/Parallel/Routing → B12 Interactions & Calibration"]
    P4["Phase IV: Adversarial Hardening<br/>B13 Zero-Trust (+ optional K3) → B14 Mutations & Bypass Grid → B15 Recovery & Endurance"]
    P5["Phase V: Revival, Audit & Release<br/>B16 Revival Sweep → B16a Cross-Project Transfer → B17 Clean-Room Rehearsal → B18 Freeze, Holdout & Submit"]

    P1 --> P2
    P2 --> P3
    P3 -->|"New bottleneck or tool/R&D gap"| P2
    P3 -->|"Next single-lever experiment"| P3
    P3 --> P4
    P4 -->|"Surviving mutant, ZT fail, or crash defect"| P3
    P4 -->|"Evaluator bug found"| P1
    P4 --> P5
    P5 -->|"Revived idea meets reopen trigger (before freeze)"| P3
    P5 -->|"Rehearsal reveals hidden env dependency"| P4
    P5 -->|"Transferred idea is promising (before freeze)"| P3
    ANY["Any stage: failed check or contradictory R&D"]
    Q["Champion Quarantine<br/>Suspend promotion & submission → trace dependencies<br/>→ revalidate → restore verified build → retain regression test"]
    ANY -->|"Investigate checker and champion"| Q
    Q -->|"Checker or data invalid"| P1
    Q -->|"Champion or supporting research invalid"| P3
    Q -->|"Resolved; independent verification passed"| P4
```

### Which builds are one-time vs. repeatable?

| Category | Builds | Repeat rule |
|---|---|---|
| **One-time gates** (reopen only on trigger) | **B00, B01, B02, B03, B04, B17, B18** | Reopen **B00** if rules change; **B03** if any scoring anomaly appears; **B04** if a holdout leaks into tuning; **B17** after any post-rehearsal edit. |
| **Repeatable discovery** | **B05, B06, B07** | Re-run **B05** whenever the champion changes significantly; **B06** when tools/plugins update; **B07** whenever a new bottleneck or contradiction emerges. |
| **Core iterative engine** | **B08, B09, B10, B11, B12** | Loop freely with unique IDs (`B08-01`, `B08-02`, …), testing **one hypothesis per comparison**. A build may contain several isolated comparisons; distinguish the release number from each experiment ID. Re-run **B12** after every 2–3 promoted wins. |
| **Hardening gates** | **B13, B14, B15** | Run targeted mini-mutations (**B14**) on *every* build touching critical logic; run the full Phase IV suite for release candidates and after major architectural shifts. |
| **Revival loop** | **B16, B16a** | Run both before final freeze (while budget remains) and once after submission to seed the next cycle. Repeat if new research, tools, or failure reports appear. |

### Diagnostic loop-back table ("Where to go next")

| Observed symptom | Loop back to | Required action |
|---|---|---|
| A failed check, or a simple or hand-checked case, contradicts a score | **B00, B03, B04 & B14** | Investigate **both the checker and the current champion** (and the candidate). Triangulate the example, specification, checker, and implementations; do not assume either the checker or the champion is right. Freeze promotion while the discrepancy is unresolved. If either the champion or the checker may be invalid, start **Champion Quarantine** (Section 3). |
| A high local score fails to repeat or vanishes on unseen cases | **B04, B08v & B17** | Check noise floor, split leakage, and tuning exposure; demote leaked validation data to regression material. |
| A local win becomes a loss on the judge | **B12 & B17** | [Check the ranking reversal](RELEASE-AND-SCORING.md#when-the-ranking-reverses). Match reference IDs, denominators, release bytes, placements and host before projecting points. |
| A plugin or integration is slower than its published benchmark | **B05, B06 & B09** | Measure startup, marshaling, and transfer overhead before building a bespoke replacement. |
| Short runs pass, but long runs slow down or drift | **B10, B15** | Audit retained memory, cache eviction, queues, checkpoints, and thermal throttling. |
| More workers look faster, but finish less *valid* work | **B04, B11** | Compare total valid output including waits, contention, sync, and failed retries. |
| A long test finishes early with unused budget | **B02 & B15** | Inspect monotonic clock, stop reasons, scheduler accounting, and follow-up work. |
| Two individual wins regress when combined | **B12** | Run 4-arm ablation (`Baseline`, `A`, `B`, `A+B`) and donor-slot removal. |
| A previously dismissed idea gains new evidence or a rule/tool changes | **B07 & B16** | Retrieve the original objection and run the smallest discriminating retest. |
| New research, a failed check, or a retained regression test suggests the champion or scorer is invalid | **Champion Quarantine (Section 3); then B03, B04, B07 or B08–B12** | Suspend promotion and submission; use the R&D Dependency Register (Appendix E6) to find every affected build; revalidate; restore the most recent independently verified valid build or stop release if none exists; retain the failure as a permanent regression test. |
| An R&D sprint reaches its time limit, or a build is blocked by an unknown question | **Section 0.3** | Close the current sprint, record its outcome, and switch between bounded R&D and a versioned build or verification step. |
| Benchmark results change with input, buffer placement, or binary layout | **B04 & B10** | Vary input, memory position, and binary layout independently; repeat paired runs and report spread and tails before claiming a gain. |
| Another project or competition reveals a new method, capability, or failure mode | **B16a & B07** | Check applicability; give any promising transfer its own build ID and return to Phase III. Add newly discovered failure modes as tests. |

---

## 3. Unified Decision Framework (Evidence State, Engineering Action & Test Retention)

Every comparison must end with **three separate records**: the evidence state of the tested claim, the engineering action for the candidate, and whether to retain a test. **Keep the champion active unless a candidate earns promotion, provided the champion itself remains verified.** If the champion or its checker is suspect, start Champion Quarantine below.

### 3.1 Evidence state
| Evidence state | Meaning | K3 notation (optional — if required by the project or instructed) |
|---|---|---|
| **`verified`** | **Claim verified:** independent evidence supports the specific claim under the predeclared conditions. | `+1` |
| **`inconclusive`** | **Insufficient / ambiguous evidence:** evidence is noisy, incomplete, contradictory, within normal variation, confounded, or not collected. | `0` |
| **`disproven`** | **Claim disproven:** evidence shows the specific claim is false. | `-1` |

**K3 tri-state (`+1 / 0 / -1`) is optional and used only when required by the project or explicitly instructed** (see `k3_evidence_mode` in Section 1A). Otherwise record the plain evidence states `verified`, `inconclusive`, and `disproven`. In either notation, keep evidence separate from the candidate action and test retention, and never promote a claim that is not verified.

### 3.2 Candidate action (independent)
| Candidate action | When to use | Required next action |
|---|---|---|
| **`PROMOTE`** | The required claims are verified; all rules & hard limits pass, independent exactness checks pass, gain clears the predeclared threshold above normal variation, and regressions stay within tolerance. | Promote candidate to **Champion**, archive the previous verified champion as rollback fallback, and record the receipt. Never promote while a relevant quarantine is open. |
| **`HOLD`** | Evidence is insufficient or contradictory, or a verified candidate is not ready for promotion. | Do not promote; write the smallest single observation or remaining check that will settle the decision. |
| **`REVERT`** | Candidate breaks a rule, gives a wrong output, exceeds a resource cap, regresses beyond tolerance, or adds complexity with no useful gain. | Restore the most recent independently verified valid build, verify restoration, save a minimised counterexample, and record a **mandatory reopen condition**. |
| **`SKIP`** | Stage is genuinely inapplicable or its maximum plausible gain (Amdahl's Law) cannot justify its cost. | Record the reason and what would make it worthwhile. If untested, leave the evidence state at `inconclusive` (K3 `0` only if K3 is required or instructed). *(A skipped required competition check still blocks submission.)* |

### 3.3 Fixture / test retention (independent)
| Fixture / test retention | Meaning |
|---|---|
| **`KEEP TEST`** | Retain the smallest useful fixture or regression test, with its expected result and the reason it is retained. Recheck prior wins that the old test could have misclassified. |
| **`NONE`** | No new fixture or test is retained; existing regression tests remain in place. |

**A disproven candidate (`disproven` + `REVERT`) can still produce a permanent regression fixture (`KEEP TEST`).** Test retention never implies candidate promotion.

Also record **output validity** (valid / invalid / unknown) and **measured benefit** (improved / no meaningful gain / worse / inconclusive) separately. A wrong result, an inconclusive timing, and an inapplicable stage require different actions.

| Example | Evidence state | Validity & measured benefit | Candidate action | Fixture / test retention |
|---|---|---|---|---|
| Candidate violates a required invariant | `disproven` | Invalid; not relevant | `REVERT` | `KEEP TEST` |
| Candidate is valid but slower | `disproven` for the claimed speed gain | Valid; worse | `REVERT` | `KEEP TEST` or `NONE` |
| Timing difference is within noise | `inconclusive` | Valid; inconclusive | `HOLD` | `KEEP TEST` or `NONE` |
| Candidate meets every promotion requirement | `verified` | Valid; improved | `PROMOTE` | `KEEP TEST` or `NONE` |
| Stage does not apply | `inconclusive` (untested) | Unknown; not measured | `SKIP` | `NONE` |

### 3.4 Failed Checks & Champion Quarantine

**Dual investigation:** When a failed check or new research suggests that the **champion itself**, or the **scorer/checker**, may be invalid, investigate **both the checker and the current champion**. Compare the failing example against the pinned specification, an independently computed expected result, the checker, and the implementations. A failed check alone does not prove which component is at fault. If the investigation shows that only an unpromoted candidate failed, and both the checker and champion are confirmed valid, record that finding and handle the candidate normally.

Start **Champion Quarantine** as soon as there is credible reason to doubt the champion, the checker, or a shared assumption:

1. **Suspend promotion and submission.** Mark the affected champion and dependent artifacts as quarantined. If an affected package was already submitted, record the exposure and notify the owner; any replacement or withdrawal requires the owner's approval.
2. **Identify all prior builds relying on the invalidated assumption.** Query the **R&D Dependency Register** (Appendix E6), including transitive dependencies, shared checkers, data splits, and caches. Mark contradicted assumptions `Disproven`, or `Unknown` while unresolved.
3. **Revalidate affected results.** Repair any faulty checker or implementation in a controlled change, verify the checker with known-right and known-wrong cases, and re-score affected builds independently. Record which results remain valid.
4. **Restore the most recent independently verified valid build.** Confirm that the fallback does not share the invalidated assumption. Verify restored file hashes and rerun the clean verification suite. **If no valid build exists, stop release** and return to B02 to rebuild a valid baseline.
5. **Retain the discovered failure as a permanent regression test (`KEEP TEST`).** Keep the smallest case, confirm it fails for the expected reason on the defective version and passes on the corrected version, and update the decision and research ledgers.

Lift quarantine only after an independent check confirms the restored or repaired champion and checker are valid. Record the resolution in the quarantine log (Appendix E7).

### Comparison & Reopen Rules
- **Paired sign convention:** For **higher-wins** metrics, compute `candidate - champion`. For **lower-wins** metrics, compute `champion - candidate`. Positive values always favour the candidate. Pair identical cases, alternate execution order, and **never hide an invalid entry inside an average**.
- **Independent measurement factors:** For noise floors and performance deltas, vary **input**, **memory position (buffer offset/alignment)**, and **binary layout (link placement)** independently, following B04.
- **Stop when the answer cannot matter:** Before starting or repeating a review, estimate the fraction of work the change could affect and its best plausible saving. Skip a repeated review if no possible answer would change the decision, and record why.
- **Complexity discipline:** A passing build with no useful gain should usually be **reverted** to prevent codebase bloat.
- **Twice-failed rule:** If the same idea has failed twice, do **not** attempt it a third time unless you document specific new evidence (rule change, new tool, new invariant, or newly exposed bottleneck) that directly invalidates the prior failure mode.
- **Separate release states:** Always track **built**, **tested**, **packaged**, **submitted**, **acknowledged**, and **officially scored** as distinct states. Never treat a local pass as an official acceptance.

- **Score labels:** Use **`local measured (official formula)`** for local runs that compute the competition's scoring formula, including baseline B0 and the locally scored sealed holdout. Use **`local measured`** for other local measurements, and **`projected`** for estimates (listing all assumptions). Reserve **`official`** strictly for a score returned by the competition organiser or platform. Leave the official score empty (`null`) until such a result exists.

### Workbench evidence and family decisions

Use this comparison when a change affects shared code, routing, an adaptive solver or a result that is close to normal variation. A plain table is sufficient. The [shared engineering guide](AGENTS.md#use-the-workbench-to-make-one-decision) explains how to use these checks.

**First decide which comparison answers the question.** Equal verified work measures time to solution. Equal resources measure the quality achieved within a budget. Use both when an earlier exit, timeout or approximation can reduce completed work. Compare the candidate directly with the eligible incumbent. Measure an external reference or qualifying threshold separately. A better relative result against a changing reference does not establish an improvement over the incumbent.

| Stage | Evidence to retain | What changes the decision |
|---|---|---|
| Identify | Project and local cache identity, family, workload digest, build and artifact digest, checker revision, runtime, budget and instrumentation | Defer a comparison if the selected receipt belongs to a different task or an older profile. Label the older evidence and keep it available. |
| Validate | Planned and observed case keys, duplicates, distinct inputs, repeats, order, exits, verified outputs and actual implementation used | Keep valid recovered output separate from incomplete execution. A fallback producing the same answer can leave the intended branch untested. |
| Compare | Direct paired measurements, unchanged copy where relevant, inspection of reversals and tails, actual objective and resource costs | Hold a narrow gain when placement, call order or control variation can explain it. Trace only to diagnose and confirm independently with tracing off. |
| Select | One row per family, plus the project's own aggregate and any qualifying baseline | Preserve unaffected winners. When a shared edit hurts a family, isolate the benefit and recheck the assembled artifact. Test a fresh holdout before promotion. |
| Recover | Decision, evidence state, regression fixture, withdrawal reason, known-good fallback and condition for retest | Invalidate stale selections after withdrawal. Verify a restart and new input. Record deployment separately. |

**Calculate explicitly.** For the same fixed work and positive times, a reduction from 120 ms to 100 ms is 16.67% less time and 20% more throughput. The denominators differ. Compute the requested ratio within each matched pair before aggregation. Keep repeated measurements of one input together. For zero or signed objectives report the defined score or an absolute change with units. When phases overlap, estimate the maximum end-to-end effect from exposed work. A 25% cut in a non-overlapping phase that takes 4% of the budget can save about 1% overall.

**Keep the viewer generic.** The adapter describes keys, units, metric direction, validation, budgets, aggregation and exclusions. The viewer can show evidence and suggest the next discriminating check. A project that has no per-function profiler can still supply stage or process measurements. Surface missing denominators as unknown and show which receipt each figure came from. Offer a read-only local export with private fields omitted by default. Existing authorisation rules still govern any action.

| Family | Incumbent → trial | Inputs / repeats | Validity / execution | Objective and time | Control / tail | Decision and next test |
|---|---|---|---|---|---|---|
| Example A | P → Q | 12 / 2 | Valid / complete | Equal output, 2% less time | Copy varied 3% | Inconclusive · HOLD · repeat on fresh layouts |
| Example B | P → Q | 12 / 2 | Valid checkpoint / worker failed | Unchanged cost, elapsed unreliable | Crash after save | Disproven completion · REVERT affected route · KEEP TEST |

---

### Trace a change from input to saved output

Before profiling a conditional feature, use the [generic path coverage check](PATH-COVERAGE-CHECK.md). Record which cases qualify under an independently stated rule. For numerical thresholds, test below, at and above the boundary. For other conditions, vary the triggering property while holding unrelated properties stable. Record the expected and observed decisions per case. A workload with no qualifying case leaves normal execution untested.

Use the [optional offline checker](check-path-coverage.mjs) when project receipts can supply the observations. It classifies the stated evidence for a single feature. The project's own checker remains responsible for validating the result. Compare quality or time only after checking the path that produced the outcome.

1. Before indexing by case or seed, compare raw identities and expected multiplicities with the plan. Include family, input digest, mode and repetition where applicable. Reject extra or missing rows even when counts match. Recompute the IDs of improved and regressed cases as well as the totals.
2. Follow one case through eligibility → entry → completion → acceptance → saved output. Record the first missing step, alternative explanation and the observation that would resolve it. Compare direct invocation with normal dispatch on either side of an eligibility boundary. A direct probe establishes local behaviour only.
3. For shared state, replay A → B → A, then repeat with B interrupted. Change the identity or order of equal-sized inputs. Compare both accepted and rejected results with a cold rebuild, including cached indices and any completion flags.
4. If a verified counterexample invalidates a path, remove the affected path from automatic selection and keep the witness. If the failing subgroup cannot be detected reliably, withdraw the entire affected implementation. Restore it only after replaying the witness, related callers, unseen boundary cases and a forced fallback in the assembled package.

## 4. Proportional Every-Build Checklist

For a shared change, apply [workbench evidence and family decisions](#workbench-evidence-and-family-decisions) to every affected family. Link to the matching measurements or state which are missing.

Use the [Everyday Build Checklist](EVERYDAY-BUILD-CHECKLIST.md) for routine work. Mark each item `DONE`, `BLOCKED`, or `N/A` with evidence; unknowns stay open; never claim a tool ran without output. Give a short reason for conditional items marked `N/A`.

**Comparison scope:** Use **one hypothesis per comparison**. A single build may run several **isolated comparisons** if each isolates one lever. Give each comparison its own experiment ID, start each from the same frozen comparator (or another explicitly pinned baseline), and record a separate decision. Do not carry changes from one comparison into another unless that combination is itself a planned B12 interaction test. Distinguish experiment IDs from release numbers. Set a total budget and a stopping rule for the build.

### 4.1 Core — mandatory on every experimental build
- [ ] **Check project location and version:** Confirm the task-documentation gate (Section 0.1) has passed before changing app code. Work in the open `apps/<version>/` and matching `documentation/<version>/`, following the build-versus-R&D cadence in Section 0.3. Never edit a frozen version.
- [ ] **Pin the baseline:** Record the exact champion revision or archive digest, rules revision, latest independently verified fallback, and current deadline. Preserve unrelated work and keep a reversible checkpoint.
- [ ] **Check relevant memory:** Consult project memory, previous decisions, disproof records, and the R&D Dependency Register for the current question. Verify governing claims against original sources. Before changing code, pick the relevant domains from [Appendix F](#appendix-f--basic-engineering--kb-search-checklist) and follow the four-step knowledge-base search in Section 1B when a knowledge base is configured.
- [ ] **Define one hypothesis per comparison:** Before running, state the change, hypothesis, frozen controls, affected fraction of work, promotion threshold (above noise floor), stop budget, falsifying outcome, positive control, and deliberately failing control.
- [ ] **Fair paired comparison:** Reproduce the champion first (or use its verified matched run). Run champion and candidate on identical inputs, seeds, and total budget (charging startup, preprocessing, data movement, checking, and serialisation). Alternate run order where timing matters.
- [ ] **Verify output against the falsifier:** Save the smallest failing or target example. Check real outputs on relevant ordinary, boundary, missing/null/zero/NaN, malformed, and stale-state cases. Run targeted regression tests and, when critical logic changes, at least one targeted mutation in an isolated copy. Confirm the intended assertion fails for the expected reason, restore the original, verify file hashes, and rerun clean tests. Keep the sealed holdout untouched.
- [ ] **Check evidence and basic hygiene:** Record whether tests ran, how many were expected, how many ran, and what was skipped (with reasons). Check worst-case behaviour, resource caps (wall/CPU time, RAM, VRAM, disk), path-leak/encoding guards, and scratch cleanup.
- [ ] **Record the decision:** Record **evidence state**, **candidate action**, and **fixture/test retention** separately, plus validity, measured benefit, rollback path, minimised counterexamples, **reopen condition**, supporting R&D dependencies, updated project memory and knowledge-base receipts where relevant, and the next experiment.
- [ ] **Record notes, issues, and changes:** Fill in `notes` (observations, context, surprises, side discoveries), `issues_occurred` (bugs, environment/tooling failures, regressions, blockers, each with its resolution or status), and `changes_made` (exact files, configs, parameters, or dependencies changed). Write `none` explicitly when a field is empty. Store these in `notes/build-log.md` and `notes/runs/<build-id>/`, with details in `notes/issues.md` and `notes/changes.md`.
- [ ] **Register new R&D:** If this build produced a new finding, register it using Section 4.3.

### 4.2 Conditional — proportional to change and risk
| Check | Run when | Action |
|---|---|---|
| **Engineering-domain search** | A new engineering topic, an unexpected bottleneck, or a changed assumption needs prior evidence | Use the corresponding rows of [Appendix F](#appendix-f--basic-engineering--kb-search-checklist), search its keywords and synonyms with Section 1B, and link relevant hits in Appendix E6. |
| **Index refresh** | Relevant sources changed, the index may be stale, or a search miss needs investigation | Refresh only the affected indexes configured in the project profile; do a full refresh only if needed. Exclude derived caches. Check ignore rules, size caps, stale data, and branch differences. For the Myco toolkit, use the commands in Section 1B. |
| **Plugins & dependencies** | Dependencies changed, a new capability is needed, or a bespoke component is proposed | Check available plugins, skills, and dependencies; compare reuse, a small adapter, a bespoke plugin, and doing nothing. |
| **External AI or independent review** | An unresolved question could change the decision | Run a bounded, sanitised independent check with the reviewers permitted by the project profile, then verify primary sources. |
| **Full mutation suite** | Release candidate, major architectural shift, or a targeted mutation reveals a broader testing gap | Run the full B14 suite. Routine changes use targeted mutations. |
| **Branch/worktree audit** | Branches or worktrees are created or changed, the configured policy requires an audit, or a release is being prepared | Check the version-control policy in the Configurable Project Profile. |
| **Recovery & endurance** | State, persistence, concurrency, or runtime behaviour changes; required by the competition; or preparing a release | Match B15 tests to the workload. A stateless function mainly needs boundary and numerical tests, while its experiment runner may still need crash recovery. Reserve sustained full-window endurance for release candidates or a demonstrated risk. |
| **Full audit** | Release candidate or major architectural shift | Run the independent review, full applicable regression and mutation suites, recovery checks, and clean release rehearsal (B13–B17). |
| **New R&D registration** | The build produced a new finding, measurement, disproof, or verified external result | Apply the registration check and format in Section 4.3. |

### 4.3 Registering & Documenting New R&D

Run this check whenever a build produces a new finding: a measurement, disproof, counterexample, verified external result, or transferable lesson.

- [ ] **Check support:** Decide whether the finding supports **current** R&D. If it does not, keep it only as a build note; do not register it as R&D.
- [ ] **Map it:** Search the register or knowledge base configured in the Project Profile (entry index, singular primary keywords, synonyms, and negative results). If the finding supports an **existing RD**, add it there as supporting evidence. Open a **new RD** only when the finding supports current R&D and no existing RD covers it. Follow Section 1B.6.
- [ ] **Document it:** Capture the primary sources (with exact locators), verification scripts or commands, the maths check, and the K3 maths check (`+1 / 0 / -1`) only when K3 evidence mode is on.
- [ ] **Log it:** Add the entry to the project's R&D register or central knowledge base (`rd_register` in the Project Profile), copy any source files it relies on into that register rather than leaving them in a temporary location, link the RD from the R&D Dependency Register (Appendix E6) and the build record, and record the registration in `rd_registrations` (Appendix A3) and `notes/rd-registration.md`.

**Lightweight registration format:**

| Build / experiment | Finding (one sentence) | Supports current R&D? | Mapping (`existing RD <id>` / `new RD` / `not registered`) | Primary sources & locators | Verification scripts / commands | Maths check | Evidence state | Logged in (register & entry) |
|---|---|---|---|---|---|---|---|---|
| | | yes / no | | | | | | |

---

### Diagnostic checks before a decision

Select checks relevant to the claim. Record the artifact, workload, comparison and unresolved limits in the project receipt.

| Observation | Independent check | Decision |
|---|---|---|
| Several repositories support a claim | Compare upstream history, paths and file hashes. Locate the primary implementation, test and raw measurement. | Count shared origins once. Label unreplicated findings as leads. |
| The workbench shows no gaps | Match the project root and source digest. Compare the expected module inventory with imports and observed calls. | Report missing modules, uncalled definitions and broken instrumentation separately. Limit coverage claims to the measured workload. |
| A profile uses a different runtime, misses dependencies or diverges from the expected output | Select the workload's runtime explicitly where supported. Compare the observed version, dependency lock and output digest with the baseline. | Treat incomplete or different work as a diagnostic. Use verified, uninstrumented runs for speed claims. |
| A run finishes unusually quickly | Check every worker exit, timeout and fallback. Independently validate the output. Replay a controlled child failure. | Exclude incomplete runs from timing comparisons even if the supervisor succeeds. |
| A watch ends or its supervisor disappears | Record the last observation time, worker exit, supervisor exit and output verification separately. Check the correct OS process identity. | A finished watch is an observation result. An unobserved target exit remains unknown, including when a recovered output verifies. |
| A host crashes during a run | Preserve logs and any crash dump, record boot time and the active phase, and review available resource and system events. | Timing and a bugcheck code establish neither responsibility nor root cause. Treat unreadable or incomplete dumps as missing evidence. |
| A cache returns the right count | Permute source rows, retain the cache, then rebuild cold. Compare ordered identities and offsets with a direct scan. | Reject stale results and keep the permutation as a regression case. |
| Two candidates beat a common reference | Pair them directly on identical cases in alternating order. Isolate competing workloads and retain raw times. | Use paired differences and the predeclared threshold. Hold if the result reverses or remains within noise. |
| A worked example gives the expected total | Independently derive each term. Mutate one convention, then introduce a compensating error. | Require the checker to localise both errors. Evaluate comprehension separately with reader evidence. |

For a fresh review, give the reviewer the goal, authorised scope, artifact identity and original sources. Ask which claim is least supported, which observation could disprove it and which check they actually ran. Keep project-specific prompts with the project.

## 5. Build-by-Build Roadmap (Builds 00–18)

### Phase I — Foundation & Truth

#### Build 00 · Competition Contract, Rules & Eligibility Gate *(One-Time Gate)*
**Critical change:** **First job: download and correctly document the task.** Convert the official competition brief and all its source material into a pinned, machine-checkable contract before writing app code or exploring solution ideas.
- [ ] **Create the project skeleton:** Create `D:\challenges\<app>\` and the folders in Section 0.2, write the root `README.md`, and set up cache exclusions before downloading or indexing. Complete and verify this skeleton in B01.
- [ ] **Capture live rules:** Save dated, unchanged snapshots of the live official rules, eligibility, deadlines, scoring, AI policy, and submission policy in `rules/<capture-date>/`. Record their URLs and capture times in `rules/inventory.md` and checksums in `rules/SHA256SUMS.txt`.
- [ ] **Download official sources:** Save the official task pages and attachments in `sources/pages/`, datasets in `sources/datasets/`, papers in `sources/papers/`, and videos in `sources/videos/`, as applicable. Respect access permissions, licences, and download restrictions. Do not execute downloaded files as part of capture.
- [ ] **Capture every video:** Give each video a folder `sources/videos/V01/` through `sources/videos/Vnn/`. Save the original video where permitted, a full timestamped transcript, and timestamped screenshots at least once per minute, more often for short clips, and at scene changes, equations, or other important visual content. Check transcripts and screenshots against the video. Prefer existing permitted capture tools; if a maintained helper is essential, limit it to capture and place it in `apps/<version>/capture/`. This does not authorise starting the competition app.
- [ ] **Inventory and hash:** In each source category, write `inventory.md` listing every item's ID, title, original URL or origin, capture date and time, licence or allowed use, local relative path, size, and status. Include transcripts and screenshots. Write `SHA256SUMS.txt` for all captured files and derived evidence, excluding the checksum file itself, and verify every checksum. Mark missing, truncated, inaccessible, or unreadable items explicitly; never record them as captured.
- [ ] **Write and verify the task:** Write `documentation/<version>/TASK.md` with the objective, definitions, inputs, outputs, constraints, scoring, deliverables, and acceptance criteria, citing the captured sources. Write `documentation/<version>/Task-and-Inventory.md` summarising the task and linking every source inventory, with counts, checksum verification, duplicates, contradictions, and gaps. Link both from `documentation/<version>/README.md` and the root `README.md`. Recheck the written task against the live official page and saved sources.
- [ ] **Changed sources:** If an official rule or source changes later, save a new dated snapshot without overwriting the earlier one, update the inventories and checksums, and record the effect on the task and existing app versions. If the corresponding documentation version is frozen, create a new version.
- [ ] Pin official rules version, track, deadline + time zone, submission quota, permitted datasets/models/AI assistance/plugins/licences, and privacy/confidentiality boundaries.
- [ ] Copy the exact official scoring formula: objective direction, normalisation, caps, missing-case penalties, tie-breaks, aggregation, and disqualification conditions.
- [ ] Hand-recalculate one worked valid example and one invalid/disqualified example to verify the scoring logic.
- [ ] Set separate hard caps for correctness, time, peak RAM/VRAM, package size, compute budget, and submissions; define abstention/coverage rules where the task allows abstention, and, only if K3 is required by the project or instructed, K3 abstention/coverage rules; record the K3 evidence mode in the Configurable Project Profile.
- [ ] Define the minimum useful gain (above normal variation), max tolerable regression, stop time, and **work backwards from the deadline** to reserve a protected release-rehearsal and fallback window.
- [ ] Complete the **Configurable Project Profile** (Section 1A), recording which project preferences apply.
- [ ] Define the failure policy for the sealed holdout **before opening it**: acceptance limits, who decides whether to submit, and which verified fallback is eligible.
- **Exit evidence:** Verified `documentation/<version>/TASK.md` and `documentation/<version>/Task-and-Inventory.md`, frozen `rules/` snapshots, complete `sources/` inventories and verified checksums, pinned `documentation/<version>/brief.md`, hand-verified valid & invalid scoring examples, and reserved release-freeze timestamp.

#### Build 01 · Workspace, Memory, Indexing & Hygiene *(One-Time Setup; refreshed when relevant sources change)*
**Critical change:** Establish clean project isolation, portable memory, and verified local search indexes.
- [ ] Use `D:\challenges\<app>\` as the dedicated project root (and repository root if using version control), with the standard layout in Section 0.2: versioned `documentation/<version>/`, `rules/`, `notes/`, `apps/<version>/`, `exports/<version>/`, `sources/`, `work/`, and ignored caches. Create `documentation/<version>/brief.md`, `documentation/<version>/project-profile.md`, `notes/decisions.md`, `notes/research.md`, `notes/build-log.md`, and `notes/handover.md`; create `notes/runs/<build-id>/`, `apps/<version>/tests/regressions/`, and `apps/<version>/scripts/` (or `apps/<version>/tools/`) as needed.
- [ ] **Verify the first-job gate:** Recheck `documentation/<version>/TASK.md` and `documentation/<version>/Task-and-Inventory.md` against `rules/` and `sources/`, and reverify all checksums. If a missing or contradictory item prevents understanding the task, its rules, or its acceptance criteria, mark intake **BLOCKED** and resolve it or obtain an explicit owner decision before B02. Record non-blocking gaps and their limits. Only after this gate may the project begin feasibility R&D and app development.
- [ ] Challenge inherited assumptions: mark every rule, parameter, or lesson carried over from prior projects as an unverified hypothesis until confirmed against this competition's sources.
- [ ] If the Myco toolkit is enabled, set it up and search with it as described in [Section 1B](#1b-myco-tooling--knowledge-base-search-how-to); never index `.mycomap` or `.project-cache` directories; exclude both from Myco indexing and Git.
- [ ] Initialise the local search, documentation, and cache tools chosen in the Configurable Project Profile. Exclude index caches and bulky derived artifacts from discovery indexes and VCS. Run known-answer retrieval queries (including an absent, changed, and contradictory item); never treat an index miss as proof a file is unused.
- [ ] Load the applicable workflow skills from the project profile (including anti-drift checks), apply the project's version-control policy, put helper scripts in `apps/<version>/scripts/` or `apps/<version>/tools/` (never temp dirs), and enable path-leak & UTF-8/encoding guards.
- [ ] Keep durable research receipts and primary-source links outside disposable caches.
- **Exit evidence:** Passed task-documentation gate, clean standard project structure, completed project profile, verified index retrieval test, and a dated memory entry recording which inherited assumptions survived review and which were superseded.

#### Build 02 · Reproducible Baseline (B0) & Feasibility Fallback *(One-Time Gate → Initial Champion)*
**Critical change:** **Second job: build the simplest legal end-to-end runnable entry through the normal entry point, balanced with bounded R&D.**
- [ ] Confirm that the B00–B01 task-documentation gate passed. Follow Section 0.3: complete the mandatory knowledge-base search and the time-limited feasibility R&D, then start building the first app in `apps/v1.0.0/baseline/` or `apps/v0.1.0/baseline/`.
- [ ] Keep R&D and building alternating under Section 0.3. Park ideas that are not needed for the first app, and move to the independent checker in B03 as soon as the first app runs.
- [ ] Implement the complete permitted input → valid submission path with the simplest straightforward method; give each run a fresh output directory.
- [ ] Pin runtime, dependency lockfiles, data revisions, seeds, and local vs. target hardware profiles.
- [ ] **Feasibility fallback (where applicable):** Produce a checked valid answer *before* launching expensive work; measure first-feasible time by deliberately stopping the heavy worker early.
- [ ] **Shared monotonic clock (for timed competitions):** Enforce one monotonic deadline across setup, workers, checking, and output; reserve transfer/packaging margin; test delayed startup and child-process cancellation.
- [ ] Reproduce from a clean checkout twice; record output checksum, **local measured (official formula)** score, time to first result, steady-state/wall time, peak memory, and package size. Save B0 as the initial fallback archive in `exports/<version>/`; it remains eligible only while independently verified. Keep the initial app version open for the B03 checker and B04 fixtures, then freeze it as described in Section 0.3.
- **Exit evidence:** Runnable B0 in `apps/<version>/baseline/` and its fallback archive in `exports/<version>/`, matching `documentation/<version>/`, replay receipt in `notes/runs/<build-id>/`, checksums, and initial score/time/memory baseline.

#### Build 03 · Independent Scorer & Measurement Verification *(One-Time Gate)*
**Critical change:** Build a second evaluator completely independent of the candidate producer.
- [ ] Place the independent checker in `apps/<version>/checker/` and its regression tests in `apps/<version>/tests/regressions/`. Do not begin broad improvement R&D until both the first app and this checker work (Section 0.3).
- [ ] Recompute the exact official objective and all constraints directly from saved output bytes on the exact competition scoring unit.
- [ ] Distinguish four outcomes explicitly: **valid success**, **wrong output**, **missing output**, and **explicit abstention** (a K3 abstention only if K3 is required by the project or instructed).
- [ ] Test hand-computable positive controls, exact ties, boundary values, empty/missing/malformed/infeasible outputs, and official examples (define rounding/tolerances before testing).
- [ ] Verify the test runner discovers the expected test count (check exit status *and* assertions; zero discovered tests is a failure). Force one controlled wrong answer and confirm the evaluator rejects it for the exact intended reason, then restore and rerun.
- [ ] Tag every reported number explicitly as **`official`**, **`local measured (official formula)`**, **`local measured`**, or **`projected`** (listing all assumptions). Only a score returned by the competition organiser or platform is **`official`**.
- [ ] Fix the scoring denominator before testing. Check the scorer with both a known-right result and a known-wrong result. If a check fails unexpectedly, investigate both the checker and the current champion (Section 3.4).
- **Exit evidence:** Reference hand calculation, recorded rejection of planted wrong answer, and clean passing rerun.

#### Build 04 · Data Contract, Sealed Holdout & Noise-Floor Benchmark *(One-Time Gate)*
**Critical change:** Lock input provenance, leak-free splits, edge-case validation, and a trustworthy comparator.
- [ ] Use the verified source inventories in `sources/` as the starting point for the data contract. Save the data contract and split records in `documentation/<version>/`, and freeze the initial version after this gate according to Section 0.3.
- [ ] **Data contract & source ledger:** Bind every input to its source, edition/revision, allowed use, units, axis/ordering, identity, and independent real-world group. Give unknown ancestry or unsupported inputs explicit statuses.
- [ ] **Leak-free splits:** Split development, validation, and **sealed holdout** by the independent real-world unit (source, entity, group, time, or device — keeping substantially overlapping regions and derivatives in the same split). Check duplicate and near-duplicate overlap; hash-lock splits; seal the holdout before any tuning. *(Once any holdout influences a design choice, demote it to regression material and register a new sealed split.)*
- [ ] Use known diagnostic cases for development only; reserve fresh, independently checked cases for the promotion decision.
- [ ] **Input correctness fixtures:** Test real-format examples plus missing, null, zero, false, NaN, Unicode, duplicate, and exact-boundary (`limit - 1`, `limit`, `limit + 1`) cases. Confirm rejected inputs leave prior state intact.
- [ ] **Noise-floor calibration:** Compare B0 against an **identical clone** (to measure normal run-to-run variation and placement noise), a **deliberately slower clone**, and a **deliberately wrong clone** (to verify the harness detects planted changes). Alternate run order, repeat across fresh processes, and record raw values, medians, upper-tail (p95/worst), CPU time, and wall time.
- [ ] **Independent benchmark factors:** Vary **input** (input families and values), **memory position (buffer offset/alignment)**, and **binary layout (link placement)** **independently**, holding the other factors fixed while changing one. Use the same procedure for noise floors and for candidate-versus-champion performance deltas.
- [ ] **Run identity & analysis:** Record separate IDs for input family, seed, memory placement, process, binary layout, and run order. Repeat the same inputs and offsets across binary layouts. Report paired differences, their spread, and both tails (favourable and unfavourable); a signed median near zero can conceal large swings. Aggregate repeated timings at the level of the independent case, not as if every repetition were a new independent case. If a factor cannot be controlled on the platform, record the limitation and use the closest available control.
- [ ] Freeze eligible public competitor baselines by version and date on the same hardware (label any competition-host estimate as a scenario).
- **Exit evidence:** Source ledger, split hashes, calibrated noise floor, and verified harness sensitivity.

---

### Phase II — Discovery, Profiling & Tooling *(Repeatable Discovery)*

#### Build 05 · End-to-End Profiling & Constraint Location *(Repeatable)*
**Critical change:** Instrument one complete run from input bytes to checked output to expose the true bottleneck.
- [ ] Time every stage separately: startup/imports, parsing, preprocessing, data movement/copies, hot computation, validation, serialisation, and teardown.
- [ ] Compare an **instrumented clone vs. the ordinary executable** so probe overhead is measured and visible.
- [ ] Measure wall time, CPU time, I/O bytes, peak working set/private RAM, and accelerator VRAM across small, representative, and worst permitted cases.
- [ ] **Amdahl's Law stop check:** Calculate the theoretical maximum end-to-end gain of eliminating each stage before optimising it (e.g., removing a 4 s serial step in a 100 s run saves at most 4 s).
- [ ] Measure how many calls or decisions the proposed change can affect before investing in it. If it affects too few to justify the cost, record `SKIP` and the evidence that would reopen it.
- [ ] Map the measured bottlenecks to the [Basic Engineering & KB-Search Checklist](#appendix-f--basic-engineering--kb-search-checklist) (Appendix F), and search its keywords for prior measurements and fixes.
- **Exit evidence:** Stage-by-stage timing & memory breakdown, probe-overhead delta, and ranked bottleneck list.

#### Build 06 · Existing Plugins, Libraries & Hidden-Defaults Audit *(Repeatable)*
**Critical change:** Evaluate existing permitted tools and lock down silent library defaults before writing custom code.
- [ ] Inventory installed plugins, skills, connectors, libraries, solvers, and startup steps: record version, licence, permissions, network/offline behaviour, judge compatibility, and whether initialisation runs repeatedly.
- [ ] Benchmark the strongest permitted option on one real task vs. the direct local workflow (including cold start, install/load time, data movement, and output provenance). Test disabling it to confirm fallback or clean stop.
- [ ] **Lock hidden defaults explicitly:** padding/border modes, eval-mode normalisation (e.g., live vs. frozen `InstanceNorm`/`BatchNorm`/`GroupNorm`), dtypes, integer wraparound, rounding/quantile conventions, fp16/partial-batch padding, thread counts, and RNG seeds. Rebuild cleanly from lockfiles.
- [ ] Keep a dependency only if its end-to-end gain or required functionality justifies its cost. Note whether a plugin is dev-only vs. permitted in the final package.
- **Exit evidence:** Plugin comparison record (Appendix C), locked defaults manifest, and adopt/reject/defer decision with removal instructions.

#### Build 07 · External R&D Sweep (Knowledge Base, Independent Reviewers & Primary Sources) *(Repeatable)*
**Critical change:** Replace one high-impact guess with primary-source-verified evidence.
- [ ] Run this as a bounded R&D sprint under Section 0.3, with one question and a time limit. Record the result in `notes/research.md` and return to a versioned build or verification step when it closes.
- [ ] Search the knowledge base configured in the project profile thoroughly (its entry index, configured search tools, singular primary keywords, exact phrases, synonyms, symbols, and negative-result records) plus project memory and disproof logs first. Follow the mandatory four-step search in [Section 1B](#1b-myco-tooling--knowledge-base-search-how-to) and use the domain keywords in [Appendix F](#appendix-f--basic-engineering--kb-search-checklist).
- [ ] **Independent review (where permitted):** Send the exact same sanitised brief (Appendix B — zero private data, credentials, or restricted competition inputs) to each reviewer configured in the project profile separately. Record both first replies before sharing either. Require primary-source locators, math derivations, weakest assumption, a counterexample, and the smallest discriminating local test.
- [ ] **Verification rule:** Agreement between two AIs or repeated wording from a shared source is *one* evidentiary trail, not independent verification. Open every cited primary source (check date, version, assumptions, scope). Use the project profile's documentation source for exact library API docs and its maths verification tool for symbolic/numerical verification.
- [ ] Run a tiny exact synthetic control to try to disprove the strongest claim. Cap unresolved AI back-and-forth at the **bounded attempt limit in the project profile** before switching to first-principles maths or a local experiment.
- [ ] Record all findings, disagreements, and unverified gaps; archive reusable findings supporting current R&D into the configured knowledge base.
- [ ] **Register new R&D (Section 4.3):** For each new finding, decide whether it supports current R&D and whether it supports an existing RD or warrants a new RD; capture primary sources, verification scripts, and maths; log it in the project's R&D register or central knowledge base configured in the Project Profile.
- [ ] Link every important engineering decision to its supporting research in the **R&D Dependency Register** (Appendix E6). If new evidence contradicts an assumption, immediately flag all dependent builds and start Champion Quarantine if the champion or checker may be affected.
- **Exit evidence:** Dated research ledger entry, verified primary-source locators, small discriminating test result, and next-build decision.

---

### Phase III — Controlled Improvement Loops *(Core Repeatable Engine)*

Each improvement cycle that changes a frozen app starts a new `apps/<version>/` with matching `documentation/<version>/`, copied from the latest independently verified champion. Alternate these builds with bounded R&D as defined in Section 0.3.

> Assign every build a unique sub-ID (e.g., `B08-01`, `B08-02`, `B10-01`) and every comparison within it an experiment ID (e.g., `B08-01-E1`). Test **one hypothesis per comparison**, isolating one critical lever. A build may run several isolated comparisons, each with its own record.

#### Build 08 · Core Algorithm, Representation & Exact Reformulation *(Repeatable Loop)*
**Critical change:** Replace one algorithmic, representational, mathematical, or search-allocation decision at the largest measured failure or bottleneck.
- [ ] State the exact mathematical/algorithmic invariant, its domain of validity, the baseline failure it targets, and the falsifier. Check **cheap alternatives first** (a simple heuristic or lookup faces the same promotion bar as a complex model).
- [ ] Choose **one** lever per comparison: core algorithm/model change, representation shift, exact mathematical reformulation (prove equivalence or bound relaxation on tiny exhaustive cases), search-budget/ordering allocation, candidate exchange/recombination (charging generation, dedup, and verification), or bounded local repair on a checked output (preserving the prior output if repair is slow/invalid/no gain).
- [ ] Run a bounded smoke test + exact synthetic oracle, then a **3-arm comparison** (`Champion`, `Treatment`, `Matched-Budget Control`) on identical cases, seeds, and budget. Report overall score, per-group deltas, worst regression, and changed cases.
- [ ] **Removal verification:** Disable the change and confirm the gain disappears. Investigate any gain that persists after removal.
- [ ] **Controlled variant sweeps (`B08v`):** Vary one legal parameter/hyperparameter at a time across a bounded set; record parent, seed, and trial cost; select on development cases, verify on validation cases, and keep sealed holdout untouched.
- **Exit evidence:** 3-arm paired comparison, per-group error deltas, removal check, and separate evidence, action, and test-retention records.

#### Build 09 · Bespoke Plugin, Language Boundary & Custom Kernel Decision *(Optional / Repeatable)*
**Critical change:** Prototype one narrow custom component only when Build 05 & Build 06 prove an unaddressed bottleneck or repeated workflow seam.
- [ ] Confirm existing plugins cannot cover the gap and Amdahl's Law justifies engineering + maintenance cost. Prefer a local script for a single deterministic action; build a bespoke plugin (in a permitted language from the project profile) only for a repeated stable interface or hot inner loop.
- [ ] **Language-boundary benchmark:** Compare current language vs. vectorisation or native kernel with matched semantics, batch sizes, startup, marshaling/conversion, loading, licensing, and packaging rules.
- [ ] Define the smallest stable I/O contract, bounds, memory ownership, permissions, cancellation, and fallback switch (keeping the incumbent as reference/fallback).
- [ ] **Exactness-before-speed gate:** Pass bit-for-bit parity (or predeclared tolerance) on normal, empty, malformed, boundary, and interrupted cases *before* benchmarking speed. Confirm the real entry point actually dispatches the kernel (no dead fast path).
- [ ] Run the whole packaged app end-to-end and report **absolute seconds saved** alongside speedup. Skip/remove if the gain does not survive integration.
- **Exit evidence:** Parity test results, full-app paired benchmark (absolute + relative gain), and keep/remove decision.

#### Build 10 · Memory Layout, Cache Ownership & Numerical Stability *(Repeatable)*
**Critical change:** Improve one memory lifetime, data layout, cache-reuse policy, or numerical-precision guarantee.
- [ ] **Memory bounding:** Measure peak memory across the entire process tree (parsing, buffers, caches, device VRAM, teardown, retained objects, OOM behaviour) on cold runs, warm runs, and a scale sweep. Bound one retained structure (cache, queue, history) and verify valid work survives cleanup.
- [ ] **Layout & shifted-work check:** Change one layout, stride, packing, or tiling rule; verify you did not merely shift cost from compute to packing. Validate on changing inputs (not just repeated inputs) and use identical-code controls to separate real gains from placement noise. Vary **input**, **memory position (buffer offset/alignment)**, and **binary layout (link placement)** independently, using the same inputs and offsets across binary layouts, and report paired differences, spread, and both tails as in B04.
- [ ] **Cache ownership contract (when caching or padded data is used):** Define what is cached, who owns it, strict byte cap (including metadata/masks), versioned keys, and staleness rules. Require explicit **validity masks** separating real zeros from padding/fill. Test cold miss, warm hit, mutated content at the same key, eviction, restart, and concurrent callers. Measure the **break-even reuse count** where the cache actually saves time.
- [ ] **Hardware vs. app counters:** Keep hardware misses, software-cache hits, and time saved in separate columns; record L1/L2/LLC events only when the host genuinely captures and calibrates them; mark unsupported counters `unmeasured`.
- [ ] **Numerical stability:** Choose counter widths that provably cover the maximum permitted count; widen counters (e.g., `uint8`/`uint16` → `uint64`) where overflow is possible, or reject overflow explicitly. Reject NaN/NULL/Inf explicitly; check rounding, cancellation, tie-breaking, and quantile conventions against exact or higher-precision arithmetic.
- **Exit evidence:** Scale-sweep memory profile, cache break-even & invalidation tests, exact-arithmetic checks, and equal-output verification.

#### Build 11 · Batching, Parallelism, Hardware Acceleration & Workload Routing *(Repeatable)*
**Critical change:** Tune one execution-scheduling lever (batch size, worker count, accelerator target, or workload router).
- [ ] Confirm competition rules permit threads, processes, GPUs, external services, or precomputation; explicitly scope any local-only variant.
- [ ] Change **one** execution lever: batch size, worker count, or execution device. Measure total *valid* work, throughput, tail latency, startup/queue/synchronisation/transfer costs, determinism under concurrency, and saturation behaviour. Record whether each device is native, remote, or emulated and where execution actually occurred.
- [ ] **Workload specialisation & routing (optional):** Rank complete implementations by workload family. Compare the incumbent, a simple deterministic shape/metadata rule, an equal-shortlist control, and (only if data/budget warrant) a small learned router. Count changed decisions and charge feature extraction, routing overhead, and the cost of wrong routing in the measured call; prefer offline selection when cheap and reproducible; verify gains in one category do not hide regressions in another.
- **Exit evidence:** Paired end-to-end throughput/tail/resource table, determinism check, and per-workload winner + fallback table.

#### Build 12 · Component Interactions, Calibration & Competitor Benchmarking *(Repeatable)*
**Critical change:** Verify how promoted changes interact together, calibrate decision thresholds, and benchmark against public baselines.
- [ ] For a switch between methods, verify the decision signal comes from the same source at discovery and deployment. Check boundary cases, freeze the rule and compare against each simpler method on separate cases. [Worked example](SAVED-TRACE-REVIEW.md#worked-example)
- [ ] When targeting a different processor, pin the supported instruction set and vary compiler tuning separately. [Check transfer](BENCHMARK-TRANSFER.md) on each available host. For interoperable formats, have each implementation read the other's output.
- [ ] **4-arm interaction test:** Never assume two individual wins compose cleanly. Compare `Baseline`, `A only`, `B only`, and `A + B` on identical cases at matched total budget. Run leave-one-out / donor-slot ablations on fresh inputs. A planned test of complementary changes is allowed even if neither has won alone; treat the interaction itself as the hypothesis. Admit combinations only when they beat every simpler subset within reliability and cost caps.
- [ ] **Calibration & decision policy:** Fit thresholds, stopping rules, or review budgets on development data for the real release objective; report useful positives and coverage at the fixed error budget in every subgroup, carrying abstentions into release checks.
- [ ] **Competitor comparison:** Run the strongest eligible reproducible public baseline on the exact same inputs and scoring budget where feasible. Strictly separate published scores measured on other datasets, splits, or grading rules from this project's measured rank.
- [ ] For rank-based points, [work back from the last scoring place](RELEASE-AND-SCORING.md#work-backwards-from-the-last-scoring-place). Check attainable totals against the time and authority available. Distinguish the throughput increase from the equivalent time reduction.
- **Exit evidence:** Ablation & interaction matrix, per-group calibration curve, and matched public-baseline comparison table.

---

### Phase IV — Adversarial Hardening & Reliability

#### Build 13 · Zero-Trust Hardening *(Verification Gate; K3 hardening optional — if required by the project or instructed)*
**Critical change:** Eliminate silent fallbacks, ambiguous states, and unvalidated trust boundaries.
- [ ] Enforce fail-closed input validation, explicit exit codes on every branch, zero silent fallbacks, and reject oversized/malformed inputs *before* allocation.
- [ ] Keep arithmetic values, booleans, and evidence states as separate types. Enforce best/worst-case abstention bounds, anti-gaming coverage gates, explicit `undefined` on zero denominators, and whole-output consistency checks (locally valid units can still form a contradictory whole).
- [ ] **K3 type checks (optional — if required by the project or instructed):** When K3 evidence mode is on, also keep K3 evidence states (`+1 / 0 / -1`) as a type separate from arithmetic values and booleans, and audit K3 types and coverage. When it is off, skip this K3-specific formalism; the fail-closed and evidence-separation checks above still apply.
- [ ] Separate transport, storage, and model claims; run a Zero-Trust 0–10 posture check against competition threat/failure surfaces.
- **Exit evidence:** Fail-closed test log, ZT posture checklist, and (only when K3 evidence mode is on) the K3 type/coverage audit.

#### Build 14 · Source Mutation Testing, Falsifying Fixtures & Bypass Grid *(Comprehensive Gate + Targeted Check for Changed Critical Logic)*
**Critical change:** Prove that the test suite actually catches realistic defects in critical logic.
- [ ] **Keep the two uses of mutation distinct:** Build 14 plants *deliberate faults* in disposable source copies to test the assertions (unlike Build 08v, which varies *legal parameters* to search for better candidates).
- [ ] Plant at least **one mutant per critical claim** in isolated copies, keeping the evaluator unchanged (Appendix D): boundary flip (`<=` → `<`), dropped final item, reversed tie order, zero treated as missing, stale cache key, sign flip, skipped constraint, expired candidate accepted, or duplicate retry.
- [ ] Classify every mutant: **`killed`** (intended assertion failed), **`survived`**, **`equivalent`**, **`timeout`**, or **`invalid/setup crash`**. Strengthen assertions for meaningful survivors, restore originals, verify file hashes, and rerun the clean suite. Keep the smallest case that caught each defect.
- [ ] Run synthetic falsifying fixtures (boundaries, overflow/ties, stale cache, masked padding vs. real zeros, external-step drift), a **bypass grid**, a clean-clone independent check, and the anti-drift check.
- **Exit evidence:** Mutation ledger (Appendix D), restored file hashes, new regression tests for all meaningful survivors, and clean full-suite pass.

#### Build 15 · Resilience, Crash Recovery, Failure Domains & Endurance *(Reliability Gate)*
**Critical change:** Prove bounded, recoverable operation under real interruptions, with endurance testing matched to the workload and competition contract.
- [ ] **Runtime/delivery fault rehearsal (separate from source mutations):** Trigger real process kills (not just injected exceptions), interrupted/partial writes, corrupt or missing checkpoint pointers, lost acknowledgements, timeouts, bad schemas, duplicate retries, and stale consumer snapshots.
- [ ] **Common recovery checks:** Verify idempotent recovery and zero duplicate or stale effects. Verify failure-domain independence (e.g., two volumes on one host, or a host and a virtual machine on that same host, are *not* independent failure domains).
- [ ] **Deterministic workloads / frozen-submission retries:** Retry with the same frozen inputs, configuration, and seeds. Require **byte-for-byte equality** with the uninterrupted run or the frozen expected output.
- [ ] **Time-limited / stochastic optimizers:** Recovery may correctly finish with a **different valid plan**. Require the recovered run to preserve the last verified incumbent, reject stale or duplicate output, return an independently checked valid result no worse than that preserved incumbent, and complete cleanly within the deadline. Do not require byte-for-byte equality for this workload class.
- [ ] **Endurance & real-target check:** Run the full authorised time window on actual target hardware for release candidates when the competition contract or workload risk requires it; otherwise run a shorter justified test and record why. Account for every authorised minute in the log (including early completion, waiting, retries, cleanup, and stop reasons), distinguishing allocated runtime from actual productive work. Monitor cold vs. warm timings, RAM/VRAM growth, disk footprint, and thermal throttling.
- **Exit evidence:** Kill-and-resume receipt against the predeclared workload-specific recovery criteria, time-accounting log for the endurance test performed, and target-hardware thermal/memory profile.

---

### Phase V — Revival, Clean-Room Audit & Submission

#### Build 16 · Revival & Retrospective Sweep *(Pre-Freeze Loop-Back & Post-Submission)*
**Critical change:** Re-evaluate every prior build's parked, excluded, or rejected ideas using all evidence now available.
- [ ] Review all prior build records and the R&D Dependency Register and categorise every non-promoted idea: `validated (superseded)`, `unconfirmed`, `timing failure`, `accuracy failure`, `scope-limited`, or `missing evidence`.
- [ ] Reopen an idea **only** if its recorded reopen condition is now met (new measurement, rule change, tool update, or shifted bottleneck). Respect the twice-failed rule.
- [ ] Give any revived idea its own build ID and run the cheapest decisive paired test against the current champion before the release freeze.
- **Exit evidence:** Updated revival ledger distinguishing proven regressions from resolved evidence gaps, plus ranked next-cycle backlog.

#### Build 16a · Cross-Project Technology & Research Transfer *(Pre-Freeze Loop-Back)*
**Critical change:** Determine whether developments outside this project change what should be built or tested before freezing.
- [ ] Has another project solved a similar problem, and can its solution or test be transferred under this competition's rules?
- [ ] Have new compiler, language, runtime, plugin, library, or ecosystem capabilities become available?
- [ ] Has another project developed a better memory-management or caching pattern?
- [ ] Have the permitted independent reviewers identified relevant developments? Verify any such lead against primary sources.
- [ ] Has new mathematics changed an earlier assumption in the R&D Dependency Register?
- [ ] Can a previously expensive approach now be implemented economically, given current hardware, tools, or algorithms?
- [ ] Has another competition or project exposed a failure mode that this project has not yet tested?
- [ ] Record the sources checked, applicability, and transfer decisions. If a discovery undermines the champion or checker, start **Champion Quarantine** (Section 3.4).
- [ ] **Any promising discovery enters Phase III with its own build ID and full evidence gate.** Do not fold an untested transfer into the frozen candidate.
- **Exit evidence:** Dated transfer review, updated R&D Dependency Register, any new regression tests, and separate build records for transferred ideas.

#### Build 17 · Independent Review & Clean-Environment Release Rehearsal *(Mandatory Pre-Submission Gate)*
**Critical change:** Prove an independent operator can rebuild and reproduce the exact submission package from scratch.
- [ ] Package the release candidate into `exports/<version>/` from the matching `apps/<version>/` and `documentation/<version>/`. Exclude caches, `work/`, and sealed holdout data.
- [ ] Give an authorised independent reviewer (or fresh isolated environment) *only* the documented inputs, rules, revision, diff, evidence, and known gaps. Ask for the smallest case where the claim could fail; reproduce findings and fix confirmed issues one per follow-up build.
- [ ] Build/unpack the exact submission archive in a **clean checkout/directory** with pinned dependencies and run the timed entry point through the official competition interface under judge-like limits.
- [ ] Audit the archive manifest: verify zero private inputs, credentials, local paths, generated caches, or unrelated files; check file names, encoding, package size, licences, and required credits/disclosures.
- [ ] Verify the **fallback archive** also runs cleanly from scratch.
- [ ] [Measure the actual export](RELEASE-AND-SCORING.md#check-the-exact-payload) under each applicable size rule. Recheck disclosure, correctness and whole-call performance after isolating or compacting an entry.
- [ ] Run the full applicable audit for the release candidate, including the project profile's version-control policy, and confirm no Champion Quarantine remains open.
- **Exit evidence:** Clean-room replay receipt, independent review notes tied to revision, verified archive SHA-256 hash, and tested fallback.

#### Build 18 · Freeze, Single-Shot Sealed Holdout, Submission & Archive *(Final Gate)*
**Critical change:** Freeze the winning candidate, score the sealed holdout once, and execute the authorised submission.
- [ ] Submit only the frozen, approved package from `exports/<version>/`. Save submission receipts in `notes/runs/<build-id>/`, update `notes/decisions.md` and `notes/handover.md`, and update the root `README.md`.
- [ ] Confirm B16 and B16a are complete, all relevant R&D dependencies are current, and no Champion Quarantine is open. Hash-lock the winning validation champion and freeze all code, configs, dependencies, and weights.
- [ ] Run the **sealed holdout ONCE** through the normal entry point with **zero post-hoc tuning**. Record the complete receipt: **local measured (official formula)** score, per-group scores, denominators, independent-unit uncertainty, failures, and abstentions. Leave the **official** score empty until the organiser or platform returns a result.
- [ ] If the sealed holdout fails, apply the failure policy defined in B00: record the failed release, demote the used cases to regression data, and do not tune and rerun against the same holdout as if it were still sealed. Investigate both the checker and the champion.
- [ ] Verify authority, current rules, deadline/time zone, remaining submission quota, eligibility, and exact package checksum. Stop immediately if any required check is missing.
- [ ] [Reconcile each attempt](RELEASE-AND-SCORING.md#reconcile-each-attempt) with the platform record. An unreadable reply leaves the outcome unknown. Record rank, credited points and publication independently of acceptance.
- [ ] **Obtain explicit owner approval** at the external submission boundary. Submit the frozen archive once, save the platform acknowledgement, and **wait for terminal status** before interpreting the result or considering any retry. Confirm the package is not quarantined. Keep enough reserve time to substitute the verified fallback if needed.
- [ ] Record any score returned by the competition organiser or platform as **`official`**, with its source and time. Compare it against local measured/projected expectations; archive receipts, disproofs, and decision boundaries; ingest reusable R&D into the configured knowledge base (only where supporting current R&D).
- [ ] **Close out R&D registration:** Confirm every new finding from the project, including lessons from the sealed holdout and submission, is registered under Section 4.3 (supporting an existing RD, or a new RD only when it supports current R&D), with primary sources, verification scripts, and maths captured, and that every build record has its `notes`, `issues_occurred`, and `changes_made` completed.
- **Exit evidence:** Sealed holdout receipt labelled **local measured (official formula)**, submission acknowledgement, separate official score record (pending until returned), retrospective, and archived fallback.

---

## Appendix A — Start-Each-Build AI Prompt & Build Record Templates

### A1. Copy-Paste Prompt to Start Every Build
```text
Work only in D:\challenges\<app>\ (replace <app> with [project folder name]) on [competition name].
Project instructions, active holds and latest receipt: [paths and scope]
Expected workload and evidence of coverage: [inputs, modules, trace and digest]
Current app version: [v1.0.0 or other recorded version]. Target app version: [same open version or new version].
Objective: [official metric and direction].
Controlling rules: [official source/local copy and version/date].
Deadline & time zone: [deadline + TZ]. Reserved release freeze: [freeze time].
Current champion: [revision / archive ID / verified score].
This run: [Build ID, e.g., B08-03]. Budget: [time / compute / RAM / VRAM limits].

For a new project, or if the task has not yet been fully captured, create the standard folder layout in Section 0.2 and make the first job downloading and correctly documenting the task (B00-B01). Save live rules in rules/, and official pages, attachments, datasets, papers, and videos with full timestamped transcripts and timestamped screenshots in sources/, with inventory.md and verified SHA256SUMS.txt files. Write and verify documentation/<version>/TASK.md and documentation/<version>/Task-and-Inventory.md. Do not write the competition app or explore solution ideas before this gate passes.
After that gate, balance building and R&D according to Section 0.3: complete the mandatory knowledge-base search and bounded feasibility R&D, build the first runnable app and independent checker, then alternate time-limited R&D sprints with versioned builds. Keep earlier frozen versions intact. Use matching apps/<version>/, documentation/<version>/, and exports/<version>/ folders. Never index or commit .mycomap or .project-cache directories.

Read the Master Competition Build Roadmap, the root README.md, and, where they already exist, documentation/<version>/TASK.md, documentation/<version>/Task-and-Inventory.md, documentation/<version>/project-profile.md, documentation/<version>/brief.md, notes/decisions.md, notes/research.md, notes/build-log.md, the last build record in notes/runs/<build-id>/, failed experiments, and notes/handover.md first. Work through the Core Every-Build Checklist and only the Conditional checks triggered by this change. Mark each item DONE, BLOCKED, or N/A with evidence. Unknowns stay open; never claim a tool ran without actual output.

1. Confirm repo, baseline revision, latest independently verified fallback, and working state (preserve unrelated work). Check version-control policy if a branch/worktree audit is triggered.
2. Refresh permitted local indexes only if relevant sources changed or may be stale. Verify material claims against original sources. If the Myco toolkit is enabled, follow Section 1B of the master roadmap, starting with mycomap.
3. If the build needs a new capability or dependencies changed, check existing plugins, skills, and dependencies; consider reuse vs. adapter vs. bespoke plugin only for a measured gap.
4. Check local R&D, the R&D Dependency Register, and disproof logs. If an unresolved question changes this decision, run a sanitised independent check with permitted reviewers and verify primary sources locally. Before changing code, select 2–4 relevant domains from Appendix F and complete the four-step knowledge-base search in Section 1B.6; record relevant hits in the R&D Dependency Register.
5. State ONE hypothesis per comparison, isolating one critical lever, with frozen controls, promotion threshold (above noise floor), falsifier, and stop condition before editing. Several isolated comparisons may share a build if each has its own experiment ID and decision.
6. Reproduce/pair against the champion on identical inputs, seeds, and full end-to-end budget. Test relevant ordinary, boundary, missing/zero/NaN, malformed, and stale-state cases. For performance measurements, vary input, memory position, and binary layout independently. Keep sealed holdout untouched.
7. Run targeted mutation testing on changed critical logic in an isolated copy; verify the intended assertion fails, restore originals, verify hashes, and rerun clean tests.
8. Return the End-of-Build Short Report below with separate evidence state (verified / inconclusive / disproven; K3 +1 / 0 / -1 only if required by the project or instructed), candidate action (PROMOTE / HOLD / REVERT / SKIP), fixture/test retention (KEEP TEST / NONE), rollback path, reopen condition, and ONE next build.
9. Record notes (observations, surprises, side discoveries), issues occurred (bugs, environment/tooling failures, regressions, blockers, with resolution or status), and changes made (exact files, configs, parameters, or dependencies) in notes/build-log.md, notes/issues.md, notes/changes.md, and notes/runs/<build-id>/. Register any new R&D finding (Section 4.3): existing RD or new RD, only when it supports current R&D.
10. If a failed check or new research puts the champion or checker in doubt, investigate both and start Champion Quarantine when either may be invalid. Label local scores as local measured; reserve official for scores returned by the competition organiser or platform.

Keep built, tested, packaged, submitted, acknowledged, and officially scored as separate states. Do not send private data externally, spend money, or submit without explicit owner approval.
```

### A2. End-of-Build Short Report Table
| Field | Required answer |
|---|---|
| **Comparison identity** | Project, artifact, family, input digest, policy, profile receipt, distinct inputs and repeats |
| **Path coverage** | Independent eligibility rule and units, qualifying and excluded cases, boundary probes, source of the final result and remaining gaps |
| **Execution and result** | Intended and observed route, first missing step, direct versus normal evidence, completion, validated output, affected case IDs, unchanged control and worst case |
| **Build & champion** | Build ID, experiment ID, release number (if any), `apps/<version>/` path, parent champion revision/archive, date, owner |
| **Hypotheses & changes** | One hypothesis and one lever per isolated comparison, frozen controls, promotion threshold, falsifier |
| **Tools, plugins & R&D** | Indexes refreshed, plugins/bespoke evaluated, R&D/reviewers verified or unavailable |
| **Paired result** | Champion vs. candidate score with score label (signed delta), variation/tail, wall/CPU time, peak RAM/VRAM |
| **Tests & mutations** | Tests run or not run; expected, actual, and skipped counts with reasons; boundary/failure controls; mutant outcomes (killed/survived/equiv/timeout) & restoration evidence |
| **Validity & measured benefit** | Valid / invalid / unknown; improved / no meaningful gain / worse / inconclusive |
| **Evidence state** | Tested claim + `verified` / `inconclusive` (insufficient or ambiguous) / `disproven`; K3 `+1 / 0 / -1` only if required by the project or instructed |
| **Candidate action** | `PROMOTE` / `HOLD` / `REVERT` / `SKIP` + concise reason |
| **Fixture / test retention** | `KEEP TEST` (fixture path) / `NONE` |
| **Evidence & rollback** | Exact commands, artifact paths, package checksum, rollback target |
| **Memory & reopen rule** | What changed in project understanding + exact condition that would reopen this idea |
| **Next build** | Single highest-value next experiment, expected gain, and what would disprove it |
| **Notes** | Observations, context, surprises, side discoveries |
| **Issues occurred** | Bugs, environment/tooling failures, regressions, blockers, each with resolution or status |
| **Changes made** | Exact files, configs, parameters, or dependencies changed |
| **New R&D registered** | Finding, existing RD or new RD (only if it supports current R&D), sources, verification, and where logged; or `none` |

### A3. Machine-Readable Build Record (YAML)
Copy the `comparisons` entry for each isolated comparison. Leave unverified values as `null`.

**Restoration rule:** Set `restored_clean` to `true` only after verifying the restored files against their before/after hashes **and** rerunning the clean verification suite successfully. Record who verified it and the evidence. Use `false` if restoration failed, and leave `null` if it has not been verified or was not needed (explain which in the record).

```yaml
build_id: ""                 # save this record in notes/runs/<build-id>/
release_version: null
parent_champion: ""
rules_version: ""
project_root: 'D:\challenges\<app>\'
app_path: "apps/<version>/"
documentation_path: "documentation/<version>/"
export_path: "exports/<version>/"
project_profile: "documentation/<version>/project-profile.md"
k3_mode: "off"                 # optional — on only when required by the project or explicitly instructed
objective: ""
budget_and_stop_rule: ""
allowed_tools: []
source_references: []
research_dependencies: []       # Appendix E6 entries
evaluation_split_and_hash: ""
hardware_and_runtime: ""
reproduction_command: ""
fixtures_and_seeds: ""
comparisons:
  - experiment_id: ""
    critical_change: ""
    hypothesis: ""
    falsifier: ""
    frozen_controls: []
    promotion_threshold: ""
    affected_fraction: null
    result:
      score_label: null          # local measured (official formula) | local measured | projected
      champion_score: null
      candidate_score: null
      projected_score: null
      projection_assumptions: []
      paired_delta: null
      per_group_scores: {}
      failure_and_abstention_counts: {}
      end_to_end_duration_s: null
      peak_ram_mb: null
      peak_vram_mb: null
      artifact_size_bytes: null
      repetitions_and_variability: ""
      benchmark_factors:
        input_families: []
        seeds: []
        memory_placements: []
        binary_layouts: []
        processes: []
        run_order: []
      exclusions: []
      worst_case: null
    validity: null               # valid | invalid | unknown
    measured_benefit: null       # improved | no_meaningful_gain | worse | inconclusive
    tests:
      status: "not_run"          # not_run | passed | failed | error
      expected: null
      actual: null
      skipped: null
      skip_reasons: []
    mutation_summary:
      status: "not_run"          # not_run | completed | not_applicable
      killed: null
      survived: null
      equivalent: null
      timeout: null
      invalid: null
      restored_clean: null
      restoration_verified_by: null
      restoration_evidence: null # before/after file hashes and passing clean rerun
    decision:
      evidence_state: null       # verified | inconclusive | disproven (K3 +1 | 0 | -1 only if k3_mode is on)
      candidate_action: null     # PROMOTE | HOLD | REVERT | SKIP
      test_retention: null       # KEEP TEST | NONE
      retained_tests: []
      evidence: ""
      reopen_when: ""
conditional_checks: []           # check, done/blocked/not applicable, reason or evidence
notes: []                        # observations, context, surprises, side discoveries
issues_occurred: []              # each: issue, type (bug | environment | tooling | regression | blocker), resolution, status (open | resolved | deferred)
changes_made: []                 # each: file, config, parameter, or dependency changed, with before/after
rd_registrations: []             # each: finding, supports_current_rd, mapping (existing_rd | new_rd | not_registered), rd_id, primary_sources, verification_scripts, maths_check, logged_in
champion_quarantine:
  status: null                   # null until assessed | none | active | resolved
  affected_builds: []
  evidence: null
fallback_artifact: ""
release:
  package_sha256: null
  authorised_by: null
  platform_acknowledgement: null
  official_score: null           # only a result returned by the competition organiser/platform
  official_score_source: null
```
---

## Appendix B — Independent Research Prompt

Send this **identical, sanitised brief separately** to the independent reviewers named in the Configurable Project Profile (or approved human reviewers) when permitted. **Never include** private source code, credentials, personal data, restricted competition inputs, or sealed holdout cases — use reduced synthetic examples instead. Record both first replies before sharing either one.

```text
Competition objective & constraints:
We are optimising [metric and direction] under [rules version, time/memory/hardware limits, allowed tools].

Current measured baseline & bottleneck:
[Sanitised description of current champion, measured stage costs, and key failure modes.]

Single decision under review:
We are considering exactly ONE change: [proposed change].
(If revisiting a parked idea: We previously set aside [idea] because [reason]. What new evidence could change that decision?)

Please answer independently without assuming access to our local environment:
1. Weakest assumption: What assumption in our approach or proposed change is most likely to be wrong?
2. Counterexample & plain comparator: Give one concrete counterexample that could falsify the claim, plus the simplest plain comparator we should beat first.
3. Primary sources & maths: Cite precise primary sources (title, author, date, version, exact section/equation/URL) and show any key derivation. Explicitly mark any claim you inferred or could not verify.
4. Discriminating local test: Propose the smallest fair reproducible experiment (with exact inputs and expected outcomes under each competing explanation) and state what result would make you change your recommendation.
```

**Post-reply verification checklist:**
- [ ] Record provider, model/version, date, exact prompt, and raw reply separately for each reviewer.
- [ ] Check whether both reviewers cite the same underlying source (shared source = **one** evidentiary trail, not two).
- [ ] Open every cited primary source directly and verify version, scope, and assumptions.
- [ ] If reviewers disagree, run the smallest local experiment that gives different outcomes under their assumptions.

---

## Appendix C — Plugin vs. Adapter vs. Bespoke Plugin Decision Matrix

### C1. Decision Card
| Criterion | Prefer Existing Plugin / Built-In | Prefer Small Adapter | Consider Bespoke Plugin / Kernel |
|---|---|---|---|
| **Functional fit** | Passes the acceptance fixture directly | Core logic works; only I/O needs translating | Core capability is missing or provably too slow |
| **Amdahl / total cost** | Setup, load, transfer & runtime fit budget | One cheap translation layer fits budget | Measured end-to-end saving clearly beats build + upkeep cost |
| **Reproducibility** | Permitted version can be pinned offline | Underlying tool can be pinned and wrapped | Can be rebuilt offline, deterministically tested, and packaged |
| **Failure & exit path** | Documented fallback or clean stop works | Adapter fails closed on unsupported inputs | Has a narrow contract, parity tests, fallback switch, and removal plan |

> **Hard rule:** Reject any option that violates competition rules, licences, or judge environment constraints. A tool helpful during local development may be forbidden inside the submission archive.

### C2. Plugin Comparison Table
| Option & version | Permitted & offline-reproducible | Parity / output checks | Full end-to-end score & time (incl. cold start & transfers) | Peak RAM / VRAM | Build & upkeep cost | Fallback / removal cmd | Decision |
|---|---|---|---|---|---|---|---|
| Current implementation | | | | | | | |
| Existing plugin | | | | | | | |
| Small adapter | | | | | | | |
| Bespoke prototype | | | | | | | |

---

## Appendix D — Mutation-Testing Register & Falsifying Fixture Checklist

### D1. Core Mutation & Falsifier Checklist
Run every mutant in an **isolated disposable copy** against a passing baseline, keeping the evaluator unchanged. A **kill** requires the *intended* assertion to fail (setup crashes, syntax errors, zero discovered tests, or timeouts are tracked separately and investigated).

| Fault family | Example deliberate mutant / falsifier | Test expected to catch it |
|---|---|---|
| **Boundary / limit** | Change `<=` to `<` or off-by-one index | Exact-at-limit (`limit - 1`, `limit`, `limit + 1`) fixture |
| **Truncation / omission** | Drop first or final output item | Known output length + first/last item assertion |
| **Tie-breaking & sign** | Reverse equal-score ordering or flip objective sign | Hand-checked tie fixture & direction test |
| **Zero vs. missing vs. fill** | Treat real `0` as missing/padding or mask wrong entries | Separate `0`, `null`, `NaN`, and masked-padding fixtures |
| **Integer overflow / precision** | Narrow `uint64` counter to `uint16`/`uint8` or truncate median | `> 65,536` bin-count & even-length quantile/wraparound fixture |
| **Stale cache / version** | Return cached output after mutating content at same key | Same-key content-mutation & version-bump invalidation test |
| **Constraint / expiry** | Remove one hard constraint or accept expired/late candidate | Deliberately infeasible & post-deadline fixtures |
| **Duplicate retry / routing** | Process identical retry twice or route to wrong worker | Byte-for-byte parity for deterministic retries; incumbent preservation, stale/duplicate rejection, and deadline compliance for time-limited or stochastic optimizers |
| **Receipt integrity** | Replace a missing case with a duplicate, keep a stale success flag, or pair a receipt from a different cache | Check exact keys and result evidence before aggregation. Preserve the incomplete receipt with the specific reason. |
| **Hidden recovery** | Return a verified checkpoint after a deliberate worker failure or force the wrong route with a correct answer | Preserve the valid output. Mark the failed execution or missed branch separately and exclude the unsupported timing claim. |

### D2. Mutation Register Table
| Fault ID | Target file & line | Deliberate fault | Expected assertion | Outcome (`killed` / `survived` / `equiv` / `timeout` / `invalid`) | Regression test added | Clean restore & hash verified? | Restoration verified by & clean rerun evidence |
|---|---|---|---|---|---|---|---|
| | | | | | | unknown | |

---

## Appendix E — Portable Project Ledger Templates

Store these ledgers in the following files, as mapped in Section 0.2:

| Template | File |
|---|---|
| E1, E2, E5 | `notes/decisions.md` |
| E2a | `notes/build-log.md`; detailed issues in `notes/issues.md` and detailed changes in `notes/changes.md` |
| E3 | `notes/dismissed-ideas.md` |
| E4, E6 | `notes/research.md` |
| E6a | `notes/rd-registration.md` |
| E7 | `notes/quarantine.md` |


### E1. Resume-Here Card (Top of `notes/decisions.md`)
| Item | Current record |
|---|---|
| Current champion version (`apps/<version>/`) & verified archive hash (`exports/<version>/`) | |
| Champion quarantine status & latest independently verified fallback | |
| Last completed build: tested claim, evidence state, candidate action & test retention | |
| Largest measured bottleneck (Build 05) | |
| Highest unresolved rule, accuracy, or reliability risk | |
| Time remaining, submission quota & release-freeze timestamp | |
| Single next critical change & owner | |
| Open issues from the last build & their status |
| New R&D registered from the last build (RD IDs) |

### E2. Decision Log & Build History Ledger (`notes/decisions.md`)
| Build ID | Experiment ID | Parent | Hypothesis & one critical change | Primary paired result (signed) & score label | Validity & measured benefit | Limits, failures & worst case | Evidence state (K3 only if required or instructed) | Candidate action | Fixture / test retention | Evidence path | Reopen condition | Next step |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | | | |

### E2a. Per-Build Notes, Issues & Changes Log
| Build ID | Experiment ID | Notes (observations, surprises, side discoveries) | Issues occurred (type) | Resolution / status | Changes made (files, configs, parameters, dependencies) |
|---|---|---|---|---|---|
| | | | | | |

### E3. Dismissed Ideas & Reopen-Condition Register
| Idea | Category (`timing` / `accuracy` / `scope` / `missing evidence`) | Original reason to stop | Reopen trigger / condition | Smallest decisive retest | Review date | Status |
|---|---|---|---|---|---|---|
| | | | | | | |

### E4. Research Verification Ledger
| Claim | Reviewer, model/version & date | Primary source & exact locator | Contradiction or unverified gap | Local test ID | Evidence state (K3 only if required or instructed) | Candidate action | Fixture / test retention |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

### E5. Release & Submission History
| Package ID & SHA-256 | Clean-room rehearsal | Local measured (official formula) | Projected score & assumptions | Authorised by | Submitted time & TZ | Platform acknowledgement | Official score (organiser/platform only) | Final outcome |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

### E6. R&D Dependency Register (`notes/research.md`)
Record one row per important assumption. If several builds depend on the same research, list each build separately.

| Build | Research reference | Assumption | Status (Verified / Unknown / Disproven) | Reopen trigger |
|---|---|---|---|---|
| B08-01 | Research reference A | Method improves performance | Disproven | New implementation |
| B09-02 | Research reference B | Custom plugin reduces overhead | Unknown | Larger dataset |
| B10-03 | Research reference C | Cache remains bounded | Verified | Memory layout change |

Whenever new R&D or a failed check contradicts an assumption, update its status immediately and flag **every** build that depends on it, including later builds that inherited the affected change. If the champion, a fallback, or the checker is affected, start **Champion Quarantine** (Section 3.4). Review this register during B16 and B16a.

### E6a. New R&D Registration Log
| Build / experiment | Finding | Supports current R&D? | Mapping (`existing RD` / `new RD` / `not registered`) | RD ID | Primary sources & locators | Verification scripts / commands | Maths check | Logged in |
|---|---|---|---|---|---|---|---|---|
| | | | | | | | | |

Register a finding only when it supports current R&D. Prefer adding support to an existing RD; open a new RD only when no existing RD covers it.

### E7. Champion Quarantine Log
| Quarantine ID & trigger | Checker investigation | Champion investigation | Affected builds & dependencies | Revalidation evidence | Restored build & verification | Permanent regression test | Resolution & independent verifier |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

---

## Appendix F — Basic Engineering & KB-Search Checklist

**Usage:** Pick the 2–4 domains relevant to the current build, run their singular keywords through mycomap + KB grep (Section 1B), and record any relevant hit in the build's R&D Dependency Register (Appendix E6).

| # | Domain | What to inspect | Singular primary keywords |
|---|---|---|---|
| 1 | **Cache** | Hit and miss rates; eviction policy; byte caps; versioned keys; validity masks; break-even reuse count; application cache versus hardware L1/L2/LLC caches | `cache`, `eviction`, `key`, `mask`, `locality`, `reuse` |
| 2 | **Memory & Layout** | Contiguous versus strided access; packing data once; alignment and false sharing; peak RAM/VRAM; retention and leaks; pre-allocation size limits | `memory`, `layout`, `alignment`, `packing`, `stride`, `allocation`, `vram`, `leak` |
| 3 | **Timing & Benchmark Noise** | Monotonic clock; cold versus warm runs; identical-clone noise floor; probe overhead; placement and offset variance; median, spread, and both tails; thermal throttling | `timing`, `benchmark`, `noise`, `latency`, `clock`, `variance`, `thermal`, `throttle` |
| 4 | **Routing, Scheduling & Search** | Budget allocation; donor and candidate diversity; tie-breaking; workload routing overhead; feasibility fallback; local repair | `routing`, `schedule`, `donor`, `budget`, `heuristic`, `fallback`, `repair` |
| 5 | **Numerics & Precision** | Integer overflow and widening to `uint64`; rounding, tie, and quantile conventions; NaN/Inf/NULL rejection; fp16 and mixed precision; exact-arithmetic oracle | `overflow`, `rounding`, `precision`, `quantile`, `float`, `exact`, `stability` |
| 6 | **Parallelism & Hardware** | Worker scaling; serial versus parallel parity; batching; partial-batch padding; host–device transfer; native target versus emulator | `parallel`, `batch`, `thread`, `gpu`, `simd`, `arm`, `transfer` |
| 7 | **I/O, Parsing & Interchange** | Canonical format; cross-reader parity; compression and serialization overhead; chunk size; encoding, BOM, and LF line endings | `format`, `parse`, `canonical`, `chunk`, `serial`, `compress`, `encoding` |
| 8 | **Resilience, Retries & Recovery** | Idempotency; write-ahead log (WAL) and two-phase commit (2PC); leases and fencing; process kill versus exception; snapshot rollback; independent failure domains; freshness generation | `retry`, `idempot`, `snapshot`, `rollback`, `recovery`, `lease`, `freshness`, `quorum` |
| 9 | **Validation, Boundaries & Security** | Padding and border modes; evaluation-mode normalization; fail-closed exits; input bounds; path-leak and secret hygiene | `boundary`, `padding`, `halo`, `norm`, `validation`, `trust`, `leak` |
| 10 | **Testing, Mutation & Holdout** | Independent oracle; per-claim mutants; falsifying fixtures; bypass grid; whole-entity holdout; leakage; anti-gaming coverage | `mutant`, `falsif`, `holdout`, `leakage`, `coverage`, `abstain`, `bypass` |

Search each keyword separately. `idempot` and `falsif` are word stems: use substring matching (Myco `--substring`, or the fixed-string `git grep -F` and `rg -F` commands in Section 1B.6). Broad terms such as `key`, `arm`, and `format` may return many unrelated hits; narrow those results after the initial search rather than skipping the term.

---

## Version History

| Version | Date | Changes |
|---|---|---|
| Previous unified edition | 2026-12-28 | Merged the generic competition roadmaps into Builds 00–18. |
| 2.1 | 2026-12-28 | Separated K3 evidence, candidate action, and test retention; reserved official scores for the organiser; made restoration evidence default to unverified; added Champion Quarantine, the R&D Dependency Register, and the Configurable Project Profile; split core and conditional checks; clarified isolated comparisons; added B16a cross-project transfer; matched recovery checks to workload; required independent benchmark-factor variation; added the companion Everyday Build Checklist. |
| 2.2 | 2026-12-28 | Made K3 evidence optional: added the `k3_evidence_mode` toggle to the Configurable Project Profile and `k3_mode` to the build record; made `verified` / `inconclusive` / `disproven` the universal evidence states, with K3 `+1 / 0 / -1` used only when required by the project or explicitly instructed; flagged K3 as optional in the phase overview, B00, B03, B13, the every-build prompt, report and ledger templates, while keeping fail-closed validation, separation of evidence from action, and no promotion of unverified claims. Added an explicit new-R&D registration check and lightweight registration format (Section 4.3, B07, B18, build record, Appendix E6a); added per-build `notes`, `issues_occurred`, and `changes_made` to the every-build checklist, start prompt, short report, YAML record, and Appendix E2a. |
| 2.3 | 2026-12-28 | Added Section 1B with commands for all five Myco tools and the mandatory four-step knowledge-base search; added Appendix F, the Basic Engineering & KB-Search Checklist, with linked checks in the every-build routine, B01, B05, B07, the start prompt, and the Everyday Build Checklist. |
| **2.4** | **2026-12-28** | Added Section 0 with the direct plan, the standard project layout under the challenges root, the mapping of existing artifacts, and the balance between building and bounded R&D; made downloading and documenting the task the first job in B00–B01; added versioned app, documentation, and export folders throughout the roadmap, start prompt, ledgers, and Everyday Build Checklist. |
| **2.5** | **2026-12-30** | Linked the shared guide and added diagnostic checks for source independence, coverage, worker failures, stale caches, paired timing and worked examples. |
| **2.5 supplement** | **2026-12-30** | Added lessons on incomplete observation, independent exit and output evidence, and host-crash recovery without assuming causation. |
| **2.6** | **2026-12-30** | Added optional workbench identity, paired comparisons by family, control and recovery tests, and evidence fields shared with the everyday checklist. |
| **2.7** | **2026-12-30** | Added local receipt checks, case identity checks before indexing, direct versus normal dispatch, interrupted cache reuse and restoration criteria. |
| **2.8** | **2026-12-30** | Added the generic eligibility, execution and output contribution check, with a manual checklist and optional offline JSON checker. |
| **2.9** | **2026-12-30** | Linked workbench 0.3 execution evidence, independent result verification, serial controlled comparisons and retained experiment receipts. |
| **2.10** | **2026-12-30** | Added research-only decisions, a keyword guide, Hub and Review checks, private record handling and comparison controls. |
| **2.11** | **2026-12-30** | Added checks for attainable points, reversed rankings, final export size and uncertain submission outcomes. |
| **2.11 supplement** | **2026-12-30** | Added controlled replay, incumbent comparisons, portable CPU tuning checks and a worked example of a ranking reversal. |
