// cli.mjs — Command-line interface for mycomap.

import { parseArgs } from "node:util";
import * as path from "node:path";
import { CATEGORIES } from "./taxonomy.mjs";
import { promises as fs } from "node:fs";
import { indexProject, loadIndex, loadTarget, readManifest, slimTarget, HEAP_PER_JSON_BYTE, checkStale, renderGraphMarkdown } from "./indexer.mjs";
import { GpuSession, resolveRuntime } from "./gpu-runtime.mjs";
import { candidateReducer, compactSearch, describeResults, formatCompactResults, DEFAULT_SEARCH_LIMIT, cleanPath } from "./compact-search.mjs";
import { refreshForSearch } from "./refresh.mjs";
import { matchesScope, searchScope } from "./scope.mjs";
import { savedSettings } from "./cache.mjs";
import { compareTargets } from "./planes.mjs";
import { referenceStatus } from "./reference-status.mjs";

const HELP = [
  "mycomap 0.1.0 — Graph-like project intent indexer & X/Y/Z (working tree, branches, worktrees) search.",
  "",
  "USAGE",
  "  mycomap index [dir] [options]          Create or update the index; remembers indexing settings",
  "  mycomap search <query> [dir] [options] Refresh if needed and search the current working tree",
  "  mycomap status [dir] [--json]          Show indexed planes, categories, and coverage",
  "  mycomap stale [dir] [--json]           Check stale index entries and doc-vs-code drift",
  "  --check-refs [--reference-root DIR]   Classify unindexed documentation targets by file presence",
  "  mycomap compare <A> <B> [dir] [--json] Compare two planes/branches/worktrees",
  "  mycomap graph [dir]                    Print visual Mermaid graph covering X, Y, and Z",
  "  mycomap categories                     List the fixed 17-category taxonomy",
  "",
  "SEARCH OPTIONS",
  "  --limit <n>         Max search results (default: 10)",
  "  --include-archives  Include archived and deprecated files (hidden by default)",
  "  --branches          Include all local Git branches with the current working tree",
  "  --worktrees         Include all other Git worktrees with the current working tree",
  "  --all               Search working tree, branches, and worktrees",
  "  --plane <X|Y|Z|all> Search only X (working tree), Y (branches), Z (worktrees), or all",
  "  --category <id>     Filter search by category ID",
  "  --status <status>   Filter search by unverified|test|planned|deprecated",
  "  --wiring <wiring>   Filter search by connected|entrypoint|unwired|test-only|document",
  "  --no-synonyms       Disable synonym expansion during search",
  "  --no-refresh        Use the cached index without refreshing (may be stale)",
  "  --verbose           Show scores, matching fields, and wiring details",
  "",
  "INDEX OPTIONS",
  "  --no-branches       Disable and remember skipping Y (branches)",
  "  --no-worktrees      Disable and remember skipping Z (worktrees)",
  "  --branches          Enable and remember Y (all branches)",
  "  --worktrees         Enable and remember Z (all worktrees)",
  "  --deep              Re-hash and re-parse all files during index",
  "",
  "COMMON OPTIONS",
  "  --root <dir>        Project root directory (default: cwd)",
  "  --branch <name>     Search a specific branch, or restrict indexing to it",
  "  --worktree <substr> Search a specific other worktree, or restrict indexing to it",
  "  --memory-budget <MiB> Soft memory budget (default 1024, min 64; env MYCOMAP_MEMORY_BUDGET)",
  "  --block-size <MiB>  Work per block (default 1/32 of the budget; env MYCOMAP_BLOCK_SIZE)",
  "  --gpu <auto|on|off> auto (default): use a GPU that passes its self-test, else CPU;",
  "                      on: require a GPU; off: CPU only (env MYCOMAP_GPU)",
  "  --json              Output structured JSON",
  "  -h, --help          Show this help",
].join("\n");

export async function runCli(argv = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: "string" },
      "check-refs": { type: "boolean", default: false },
      "reference-root": { type: "string" },
      plane: { type: "string" },
      branch: { type: "string" },
      worktree: { type: "string" },
      category: { type: "string" },
      status: { type: "string" },
      wiring: { type: "string" },
      "no-synonyms": { type: "boolean", default: false },
      "no-branches": { type: "boolean", default: false },
      "no-worktrees": { type: "boolean", default: false },
      branches: { type: "boolean", default: false },
      worktrees: { type: "boolean", default: false },
      all: { type: "boolean", default: false },
      "include-archives": { type: "boolean", default: false },
      "no-refresh": { type: "boolean", default: false },
      verbose: { type: "boolean", default: false },
      deep: { type: "boolean", default: false },
      limit: { type: "string" },
      json: { type: "boolean", default: false },
      gpu: { type: "string" },
      "memory-budget": { type: "string" },
      "block-size": { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  const cmd = positionals[0];
  if (values.help || !cmd) {
    console.log(HELP);
    return 0;
  }

  if (cmd === "categories") {
    if (values.json) {
      console.log(JSON.stringify(CATEGORIES, null, 2));
    } else {
      for (const c of CATEGORIES) {
        console.log(c.id.padEnd(18) + " [" + c.group.padEnd(11) + "] " + c.label + " — " + c.description);
      }
    }
    return 0;
  }

  let runtime;
  let gpu;
  try {
    runtime = resolveRuntime({ gpu: values.gpu, memoryBudget: values["memory-budget"], blockSize: values["block-size"] }, process.env, "MYCOMAP");
    gpu = new GpuSession(runtime.gpu, { blockBytes: runtime.blockBytes });
    if (runtime.gpu === "on") await gpu.init();
  } catch (err) {
    console.error("mycomap: " + cleanPath(err?.message || err));
    return 1;
  }
  const budget = runtime.memoryBudgetBytes;
  const batchBytes = runtime.blockBytes;
  try {
    return await dispatch(cmd, values, positionals, { runtime, gpu, budget, batchBytes });
  } finally {
    gpu.close();
  }
}

async function dispatch(cmd, values, positionals, { runtime, gpu, budget, batchBytes }) {
  if (cmd === "index") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    if ((values.branches && values["no-branches"]) || (values.worktrees && values["no-worktrees"])) {
      console.error("Conflicting index options: cannot enable and disable the same plane.");
      return 1;
    }
    const indexOpts = { deep: values.deep, memoryBudgetBytes: budget, batchBytes, batchFiles: runtime.blockFiles };
    if (values.branches || values["no-branches"]) indexOpts.branches = values.branches;
    if (values.worktrees || values["no-worktrees"]) indexOpts.worktrees = values.worktrees;
    if (values.branch !== undefined) indexOpts.branch = values.branch;
    else if (values.branches) indexOpts.branch = null;
    if (values.worktree !== undefined) indexOpts.worktree = values.worktree;
    else if (values.worktrees) indexOpts.worktree = null;
    const res = await indexProject(dir, indexOpts);
    if (values.verbose) { gpu.note("indexing runs on the CPU"); console.error("memory: budget " + runtime.memoryBudgetMb + " MiB, block " + runtime.blockSizeMb + " MiB"); console.error(gpu.describe()); }
    if (values.json) {
      console.log(JSON.stringify(res.manifest, null, 2));
    } else {
      console.log("Indexed " + res.manifest.project + " (" + res.manifest.targets.length + " plane target(s)) -> " + path.join(dir, ".mycomap"));
      for (const t of res.manifest.targets) {
        const skipSum = Object.values(t.skipped || {}).reduce((a, b) => a + b, 0);
        console.log("  [" + t.plane + ":" + t.kind + "] " + t.name + " @ " + (t.commit || "local") + " — " + t.totalFiles + " indexed, " + skipSum + " skipped (reused:" + t.incremental.reused + " reparsed:" + t.incremental.reparsed + ")");
      }
    }
    return 0;
  }

  if (cmd === "status") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    const loaded = await loadIndex(dir, { filter: () => false });
    if (!loaded) {
      console.error("No .mycomap index found at " + dir + ". Run: mycomap index " + dir);
      return 1;
    }
    if (values.json) {
      console.log(JSON.stringify(loaded.manifest, null, 2));
      if (values.verbose) console.error(await gpu.statusLine());
    } else {
      console.log("Project: " + loaded.manifest.project + " · Indexed: " + loaded.manifest.indexedAt);
      for (const t of loaded.manifest.targets) {
        console.log("  [" + t.plane + "] " + t.name + " (" + (t.branch || "-") + " @ " + (t.commit || "-") + "): " + t.totalFiles + " files, " + t.totalEdges + " edges, drift=" + t.docDriftCount);
      }
      console.log("memory: budget " + runtime.memoryBudgetMb + " MiB, block " + runtime.blockSizeMb + " MiB");
      console.log(await gpu.statusLine());
    }
    return 0;
  }

  if (cmd === "stale") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    const report = await checkStale(dir);
    if (report.exists && (values["check-refs"] || values["reference-root"] !== undefined)) {
      report.references = await referenceStatus(dir, report.docDrift, values["reference-root"]);
    }
    if (values.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (!report.exists) {
      console.error("No .mycomap index found at " + dir);
      return 1;
    } else {
      console.log("Stale report for " + dir + " (indexed " + report.indexedAt + ")");
      console.log("  Modified: " + report.staleFiles.length + " · Added: " + report.addedFiles.length + " · Removed: " + report.removedFiles.length + " · Doc-drift: " + report.docDrift.length);
        if (report.references) console.log("  File presence only: " + JSON.stringify(report.references.counts));
        for (const d of report.docDrift.slice(0, 15)) {
        console.log("  [DRIFT:" + d.kind + "] " + d.doc + " -> " + d.target);
      }
    }
    return 0;
  }

  if (cmd === "search") {
    if (positionals.length < 2 || positionals.length > 3) {
      console.error('Usage: mycomap search <query> [dir] [options]. Quote queries containing spaces.');
      return 1;
    }
    const query = positionals[1] || "";
    const dir = path.resolve(values.root || positionals[2] || ".");
    let limit = DEFAULT_SEARCH_LIMIT;
    if (values.limit !== undefined) {
      if (!/^[1-9][0-9]*$/.test(values.limit) || !Number.isSafeInteger(Number(values.limit))) {
        console.error("--limit must be a positive integer");
        return 1;
      }
      limit = Number(values.limit);
    }
    const scopeFlags = [values.all, Boolean(values.plane)].filter(Boolean).length;
    if (scopeFlags > 1 || ((values.all || values.plane) && (values.branches || values.worktrees))) {
      console.error("Use only one of --all, --plane, or a combination of --branches and --worktrees.");
      return 1;
    }
    if (values["no-branches"] || values["no-worktrees"] || values.deep) {
      console.error("--no-branches, --no-worktrees, and --deep are index options.");
      return 1;
    }
    if (values.branch === "" || values.worktree === "") {
      console.error("--branch and --worktree require a non-empty value.");
      return 1;
    }

    try {
      const opts = searchScope({
        plane: values.plane,
        branch: values.branch,
        worktree: values.worktree,
        includeBranches: values.branches,
        includeWorktrees: values.worktrees,
        allPlanes: values.all,
        category: values.category,
        status: values.status,
        wiring: values.wiring,
        synonyms: !values["no-synonyms"],
        includeArchives: values["include-archives"],
        noRefresh: values["no-refresh"],
        limit,
      });
      let jsonBytes = 0;
      const manifest = await readManifest(dir);
      for (const t of manifest?.targets || []) {
        if (!matchesScope(t, opts)) continue;
        jsonBytes += await fs.lstat(path.join(dir, ".mycomap", "targets", t.token, "index.json")).then((s) => s.size, () => 0);
      }
      const lowMemory = jsonBytes * HEAP_PER_JSON_BYTE > budget;
      const gpuWanted = gpu.eligible(jsonBytes);
      // Each target is loaded, filtered block by block, and released before the next.
      const reduce = await candidateReducer(query, opts, gpuWanted ? gpu : null, jsonBytes, batchBytes, runtime.blockFiles);
      const loaded = await refreshForSearch(dir, { ...opts, reduce, batchBytes, batchFiles: runtime.blockFiles });
      if (values.verbose) {
        console.error("memory: budget " + runtime.memoryBudgetMb + " MiB, block " + runtime.blockSizeMb + " MiB, one target at a time" + (lowMemory ? " (index exceeds budget)" : ""));
        console.error(gpu.describe());
      }
      if (!loaded) {
        console.error("No .mycomap index found at " + dir + ". Run: mycomap index " + dir);
        return 1;
      }
      const ranked = compactSearch(loaded, query, opts);
      const res = await describeResults(dir, ranked, loaded, { verbose: values.verbose });
      const settings = savedSettings(loaded.manifest);
      const omitted = [];
      if (values.all || opts.plane === "ALL") {
        if (!settings.branches) omitted.push("branches");
        if (!settings.worktrees) omitted.push("worktrees");
      }
      const warnings = [];
      if (loaded.freshness?.warning) warnings.push(loaded.freshness.warning);
      if (omitted.length) warnings.push("WARNING: omitted " + omitted.join(" and ") + " because saved index settings disable them. Enable with: mycomap index " + '"' + dir + '" ' + omitted.map((o) => "--" + o).join(" "));
      for (const w of warnings) console.error(cleanPath(w));
      if (values.json) {
        if (omitted.length) res.omitted = omitted;
        console.log(JSON.stringify(res, null, values.verbose ? 2 : 0));
      } else {
        console.log(formatCompactResults(res));
      }
      return 0;
    } catch (err) {
      console.error("mycomap search failed: " + cleanPath(err?.message || err));
      return 1;
    }
  }

  if (cmd === "compare") {
    const nameA = positionals[1];
    const nameB = positionals[2];
    const dir = path.resolve(values.root || positionals[3] || ".");
    const loaded = await loadIndex(dir, { filter: () => false });
    if (!loaded) {
      console.error("No .mycomap index found at " + dir);
      return 1;
    }
    const findTarget = (q) => loaded.manifest.targets.find((t) =>
      t.id === q || t.name === q || t.branch === q || (t.worktree && path.basename(t.worktree) === q)
    );
    const mA = findTarget(nameA);
    const mB = findTarget(nameB);
    const tA = mA && mB ? await loadTarget(dir, mA) : null;
    const tB = mA && mB ? await loadTarget(dir, mB) : null;
    if (!tA || !tB) {
      console.error("Target not found. Available: " + loaded.manifest.targets.map((t) => t.id + " (" + t.name + ")").join(", "));
      return 1;
    }
    const diff = compareTargets(tA, tB);
    if (values.json) {
      console.log(JSON.stringify(diff, null, 2));
    } else {
      console.log("Compare " + tA.id + " vs " + tB.id + ": onlyInA=" + diff.summary.onlyInA + " onlyInB=" + diff.summary.onlyInB + " changed=" + diff.summary.changed + " unchanged=" + diff.summary.unchanged + " moved=" + diff.summary.moved);
      for (const f of diff.movedFolders) {
        console.log("  [moved folder] " + f.from + "/ -> " + f.to + "/ (" + f.files + " files, " + f.identical + " identical, " + f.changed + " changed, " + f.unknownContent + " unknown content; INFERRED)");
      }
      for (const f of diff.moved.filter((m) => m.reason === "unique-identical-content").slice(0, 20)) {
        console.log("  [moved file] " + f.from + " -> " + f.to + " (identical content; INFERRED)");
      }
      if (diff.ambiguousMoves.length) {
        console.log("  " + diff.ambiguousMoves.length + " ambiguous move(s) left unmatched; use --json for details.");
      }
      for (const f of diff.onlyInB.slice(0, 20)) {
        console.log("  [+B] " + f.path + " (" + f.category + (f.uncommitted ? ", UNCOMMITTED" : "") + ")");
      }
    }
    return 0;
  }

  if (cmd === "graph") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    let seen = 0;
    const loaded = await loadIndex(dir, { reduce: (t) => (seen++ === 0 || t.plane === "X" ? t : slimTarget(t)) });
    if (!loaded) {
      console.error("No .mycomap index found at " + dir);
      return 1;
    }
    console.log(renderGraphMarkdown(loaded.manifest.project, loaded.manifest, loaded.targets));
    return 0;
  }

  console.error("Unknown command: " + cmd);
  return 1;
}
