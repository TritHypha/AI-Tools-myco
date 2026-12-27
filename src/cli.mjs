// cli.mjs — Command-line interface for mycomap.

import { parseArgs } from "node:util";
import * as path from "node:path";
import { CATEGORIES } from "./taxonomy.mjs";
import { indexProject, loadIndex, checkStale, renderGraphMarkdown } from "./indexer.mjs";
import { searchIndex } from "./search.mjs";
import { compareTargets } from "./planes.mjs";

const HELP = [
  "mycomap 0.1.0 — Graph-like project intent indexer & X/Y/Z (working tree, branches, worktrees) search.",
  "",
  "USAGE",
  "  mycomap index [dir] [options]          Index X (working tree), Y (branches), and Z (worktrees)",
  "  mycomap search <query> [dir] [options] Synonym-aware search across X, Y, and Z",
  "  mycomap status [dir] [--json]          Show indexed planes, categories, and coverage",
  "  mycomap stale [dir] [--json]           Check stale index entries and doc-vs-code drift",
  "  mycomap compare <A> <B> [dir] [--json] Compare two planes/branches/worktrees",
  "  mycomap graph [dir]                    Print visual Mermaid graph covering X, Y, and Z",
  "  mycomap categories                     List the fixed 17-category taxonomy",
  "",
  "OPTIONS",
  "  --root <dir>        Project root directory (default: cwd)",
  "  --plane <X|Y|Z>     Filter search to one plane",
  "  --branch <name>     Filter index/search to a specific branch",
  "  --worktree <substr> Filter index/search to a specific worktree",
  "  --category <id>     Filter search by category ID",
  "  --status <status>   Filter search by unverified|test|planned|deprecated",
  "  --wiring <wiring>   Filter search by connected|entrypoint|unwired|test-only|document",
  "  --no-synonyms       Disable synonym expansion during search",
  "  --no-branches       Skip Y (branches) during index",
  "  --no-worktrees      Skip Z (worktrees) during index",
  "  --deep              Re-hash and re-parse all files during index",
  "  --limit <n>         Max search results (default: 50)",
  "  --json              Output structured JSON",
  "  -h, --help          Show this help",
].join("\n");

export async function runCli(argv = process.argv.slice(2)) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      root: { type: "string" },
      plane: { type: "string" },
      branch: { type: "string" },
      worktree: { type: "string" },
      category: { type: "string" },
      status: { type: "string" },
      wiring: { type: "string" },
      "no-synonyms": { type: "boolean", default: false },
      "no-branches": { type: "boolean", default: false },
      "no-worktrees": { type: "boolean", default: false },
      deep: { type: "boolean", default: false },
      limit: { type: "string" },
      json: { type: "boolean", default: false },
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

  if (cmd === "index") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    const res = await indexProject(dir, {
      deep: values.deep,
      branches: !values["no-branches"],
      worktrees: !values["no-worktrees"],
      branch: values.branch,
      worktree: values.worktree,
    });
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
    const loaded = await loadIndex(dir);
    if (!loaded) {
      console.error("No .mycomap index found at " + dir + ". Run: mycomap index " + dir);
      return 1;
    }
    if (values.json) {
      console.log(JSON.stringify(loaded.manifest, null, 2));
    } else {
      console.log("Project: " + loaded.manifest.project + " · Indexed: " + loaded.manifest.indexedAt);
      for (const t of loaded.manifest.targets) {
        console.log("  [" + t.plane + "] " + t.name + " (" + (t.branch || "-") + " @ " + (t.commit || "-") + "): " + t.totalFiles + " files, " + t.totalEdges + " edges, drift=" + t.docDriftCount);
      }
    }
    return 0;
  }

  if (cmd === "stale") {
    const dir = path.resolve(values.root || positionals[1] || ".");
    const report = await checkStale(dir);
    if (values.json) {
      console.log(JSON.stringify(report, null, 2));
    } else if (!report.exists) {
      console.error("No .mycomap index found at " + dir);
      return 1;
    } else {
      console.log("Stale report for " + dir + " (indexed " + report.indexedAt + ")");
      console.log("  Modified: " + report.staleFiles.length + " · Added: " + report.addedFiles.length + " · Removed: " + report.removedFiles.length + " · Doc-drift: " + report.docDrift.length);
      for (const d of report.docDrift.slice(0, 15)) {
        console.log("  [DRIFT:" + d.kind + "] " + d.doc + " -> " + d.target);
      }
    }
    return 0;
  }

  if (cmd === "search") {
    const query = positionals[1] || "";
    const dir = path.resolve(values.root || positionals[2] || ".");
    const loaded = await loadIndex(dir);
    if (!loaded) {
      console.error("No .mycomap index found at " + dir + ". Run: mycomap index " + dir);
      return 1;
    }
    const res = searchIndex(loaded, query, {
      plane: values.plane,
      branch: values.branch,
      worktree: values.worktree,
      category: values.category,
      status: values.status,
      wiring: values.wiring,
      synonyms: !values["no-synonyms"],
      limit: values.limit ? Number.parseInt(values.limit, 10) : 50,
    });
    if (values.json) {
      console.log(JSON.stringify(res, null, 2));
    } else {
      console.log("Search '" + query + "' -> " + res.totalHits + " hit(s)" + (res.truncated ? " (showing " + res.hits.length + ")" : ""));
      for (const h of res.hits) {
        const loc = "[" + h.plane + " branch=" + (h.branch || "-") + " commit=" + (h.commit || "-") + (h.worktree ? " wt=" + path.basename(h.worktree) : "") + (h.uncommitted ? " UNCOMMITTED" : "") + (h.onlyInTarget ? " ONLY-HERE" : "") + "]";
        console.log("  " + loc + " " + h.path + " (" + h.primaryCategory + ", " + h.status + ", " + h.wiring + ") via=" + h.matchedVia.join(","));
      }
    }
    return 0;
  }

  if (cmd === "compare") {
    const nameA = positionals[1];
    const nameB = positionals[2];
    const dir = path.resolve(values.root || positionals[3] || ".");
    const loaded = await loadIndex(dir);
    if (!loaded) {
      console.error("No .mycomap index found at " + dir);
      return 1;
    }
    const findTarget = (q) => loaded.targets.find((t) =>
      t.id === q || t.name === q || t.branch === q || (t.worktree && path.basename(t.worktree) === q)
    );
    const tA = findTarget(nameA);
    const tB = findTarget(nameB);
    if (!tA || !tB) {
      console.error("Target not found. Available: " + loaded.targets.map((t) => t.id + " (" + t.name + ")").join(", "));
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
    const loaded = await loadIndex(dir);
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
