// indexer.mjs — Incremental multi-plane (X/Y/Z) intent indexer, .mycomap/ store,
// auto-generated INDEX.md and GRAPH.md visual graph, and stale-entry detection.
// Strictly read-only outside <project>/.mycomap/. Locator-only: never stores file bodies.

import { promises as fs } from "node:fs";
import * as path from "node:path";
import { parseFile } from "./parser.mjs";
import { classifyFile } from "./classifier.mjs";
import { buildGraph } from "./graph.mjs";
import { CATEGORIES, CATEGORY_MAP } from "./taxonomy.mjs";
import { discoverPlanes, readBranchPlane, walkDiskPlane } from "./planes.mjs";
import { DEFAULT_MAX_FILE_BYTES, looksBinaryBuffer, sha256Hex } from "./security.mjs";

export const SCHEMA_VERSION = 6; // 6: named .fungi imports and host file wiring
export const INDEX_DIR_NAME = ".mycomap";
const BT = String.fromCharCode(96);
const FENCE = BT + BT + BT;

async function loadPreviousTarget(targetFile) {
  try {
    const raw = await fs.readFile(targetFile, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && parsed.schemaVersion === SCHEMA_VERSION && Array.isArray(parsed.files)) {
      return parsed;
    }
  } catch {
    // absent or invalid -> full rebuild of this target
  }
  return null;
}

function buildFileRecord(meta, parsed, classification) {
  return {
    path: meta.path,
    language: parsed.language,
    lineCount: parsed.lineCount,
    size: meta.size,
    mtimeMs: meta.mtimeMs ?? null,
    sha256: meta.sha256,
    uncommitted: Boolean(meta.uncommitted),
    primaryCategory: classification.primaryCategory,
    secondaryCategories: classification.secondaryCategories,
    confidence: classification.confidence,
    basis: classification.basis,
    status: classification.status,
    wiring: "connected",
    evidence: classification.evidence,
    symbols: parsed.symbols,
    imports: parsed.imports,
    headings: parsed.headings,
    docPathRefs: parsed.docPathRefs,
    wasmRefs: parsed.wasmRefs || [],
    fungiRefs: parsed.fungiRefs || [],
    ...(parsed.hostWiring ? { hostWiring: parsed.hostWiring } : {}),
    artifactKind: classification.artifactKind ?? null,
    artifact: Boolean(meta.artifact),
  };
}

// Locator-only record for a compiled .wasm artifact. The bytes are never read.
function buildArtifactRecord(meta) {
  const parsed = { language: "wasm", lineCount: 0, symbols: [], imports: [], headings: [], docPathRefs: [], wasmRefs: [], fungiRefs: [], markers: {} };
  const classification = classifyFile(meta.path, { ...parsed, markers: { isStub: false } }, "");
  return buildFileRecord({ ...meta, artifact: true, sha256: meta.sha256 ?? (meta.oid ? "git:" + meta.oid : null) }, parsed, classification);
}

async function indexDiskTarget(planeInfo, prevTarget, opts) {
  const prevByPath = new Map((prevTarget?.files || []).map((f) => [f.path, f]));
  const walk = await walkDiskPlane(planeInfo.worktree, {
    maxBytes: opts.maxBytes,
    isGit: opts.isGit,
  });

  if (walk.error) {
    return {
      schemaVersion: SCHEMA_VERSION,
      ...planeInfo,
      indexedAt: new Date().toISOString(),
      status: "error",
      error: walk.error,
      incremental: { reused: 0, reparsed: 0, removed: 0 },
      skipped: walk.skipped,
      skippedSamples: walk.skippedSamples,
      summary: { totalFiles: 0, categoryCounts: {}, statusCounts: {}, wiringCounts: {}, totalEdges: 0 },
      docDrift: [],
      files: [],
    };
  }

  const records = [];
  let reused = 0;
  let reparsed = 0;

  for (const entry of walk.files) {
    if (entry.artifact) {
      records.push(buildArtifactRecord(entry));
      reparsed++;
      continue;
    }
    const prev = prevByPath.get(entry.path);
    if (
      prev &&
      !opts.deep &&
      prev.size === entry.size &&
      prev.mtimeMs === entry.mtimeMs &&
      Boolean(prev.uncommitted) === Boolean(entry.uncommitted)
    ) {
      records.push(prev);
      reused++;
      continue;
    }

    let buf;
    try {
      buf = await fs.readFile(entry.absPath);
    } catch {
      walk.skipped.unreadable++;
      continue;
    }
    if (looksBinaryBuffer(buf)) {
      walk.skipped.binary++;
      continue;
    }

    const hash = sha256Hex(buf);
    if (prev && prev.sha256 === hash && Boolean(prev.uncommitted) === Boolean(entry.uncommitted)) {
      prev.mtimeMs = entry.mtimeMs;
      records.push(prev);
      reused++;
      continue;
    }

    const text = buf.toString("utf8");
    const parsed = parseFile(entry.path, text);
    const classification = classifyFile(entry.path, parsed, text);
    records.push(buildFileRecord({ ...entry, sha256: hash }, parsed, classification));
    reparsed++;
  }

  const currentPaths = new Set(records.map((r) => r.path));
  let removed = 0;
  for (const p of prevByPath.keys()) {
    if (!currentPaths.has(p)) removed++;
  }

  const graphStats = buildGraph(records);

  return {
    schemaVersion: SCHEMA_VERSION,
    plane: planeInfo.plane,
    kind: planeInfo.kind,
    id: planeInfo.id,
    name: planeInfo.name,
    token: planeInfo.token,
    branch: planeInfo.branch,
    worktree: planeInfo.worktree,
    commit: planeInfo.commit,
    indexedAt: new Date().toISOString(),
    status: "ok",
    incremental: { reused, reparsed, removed },
    skipped: walk.skipped,
    skippedSamples: walk.skippedSamples,
    summary: {
      totalFiles: records.length,
      categoryCounts: graphStats.categoryCounts,
      statusCounts: graphStats.statusCounts,
      wiringCounts: graphStats.wiringCounts,
      totalEdges: graphStats.totalEdges,
    },
    docDrift: graphStats.docDrift,
    files: records,
  };
}

async function indexBranchTarget(gitTop, planeInfo, prevTarget, opts) {
  if (prevTarget && !opts.deep && prevTarget.commit === planeInfo.commit && prevTarget.status === "ok") {
    return {
      ...prevTarget,
      incremental: { reused: prevTarget.files.length, reparsed: 0, removed: 0 },
    };
  }

  const prevByPath = new Map((prevTarget?.files || []).map((f) => [f.path, f]));
  const read = await readBranchPlane(gitTop, planeInfo.fullCommit || planeInfo.commit, {
    maxBytes: opts.maxBytes,
  });

  if (read.error) {
    return {
      schemaVersion: SCHEMA_VERSION,
      ...planeInfo,
      indexedAt: new Date().toISOString(),
      status: "error",
      error: read.error,
      incremental: { reused: 0, reparsed: 0, removed: 0 },
      skipped: read.skipped,
      skippedSamples: read.skippedSamples,
      summary: { totalFiles: 0, categoryCounts: {}, statusCounts: {}, wiringCounts: {}, totalEdges: 0 },
      docDrift: [],
      files: [],
    };
  }

  const records = [];
  let reused = 0;
  let reparsed = 0;

  for (const blob of read.blobs) {
    if (blob.artifact) {
      records.push(buildArtifactRecord(blob));
      reparsed++;
      continue;
    }
    const prev = prevByPath.get(blob.path);
    if (prev && !opts.deep && prev.sha256 === blob.sha256) {
      records.push(prev);
      reused++;
      continue;
    }
    const parsed = parseFile(blob.path, blob.content);
    const classification = classifyFile(blob.path, parsed, blob.content);
    records.push(buildFileRecord({
      path: blob.path,
      size: blob.size,
      mtimeMs: null,
      sha256: blob.sha256,
      uncommitted: false,
    }, parsed, classification));
    reparsed++;
  }

  const currentPaths = new Set(records.map((r) => r.path));
  let removed = 0;
  for (const p of prevByPath.keys()) {
    if (!currentPaths.has(p)) removed++;
  }

  const graphStats = buildGraph(records);

  return {
    schemaVersion: SCHEMA_VERSION,
    plane: planeInfo.plane,
    kind: planeInfo.kind,
    id: planeInfo.id,
    name: planeInfo.name,
    token: planeInfo.token,
    branch: planeInfo.branch,
    worktree: null,
    commit: planeInfo.commit,
    indexedAt: new Date().toISOString(),
    status: "ok",
    incremental: { reused, reparsed, removed },
    skipped: read.skipped,
    skippedSamples: read.skippedSamples,
    summary: {
      totalFiles: records.length,
      categoryCounts: graphStats.categoryCounts,
      statusCounts: graphStats.statusCounts,
      wiringCounts: graphStats.wiringCounts,
      totalEdges: graphStats.totalEdges,
    },
    docDrift: graphStats.docDrift,
    files: records,
  };
}

function code(s) {
  return BT + s + BT;
}

function renderIndexMarkdown(projectName, manifest, targets) {
  const lines = [];
  lines.push("# MycoMap Index — " + projectName);
  lines.push("");
  lines.push("> Auto-generated by " + code("mycomap") + " (locator-only graph index; no source bodies or secrets stored).");
  lines.push("> Indexed at: " + manifest.indexedAt + " · Git repo: " + (manifest.isGit ? "yes" : "no") + (manifest.primaryBranch ? " · Primary branch: " + code(manifest.primaryBranch) : ""));
  lines.push("");

  lines.push("## 1. Indexed Planes (X = Working Tree, Y = Branches, Z = Worktrees)");
  lines.push("");
  lines.push("| Plane | Kind | Name | Branch | Commit | Files | Skipped | Status |");
  lines.push("|---|---|---|---|---|---:|---:|---|");
  for (const t of targets) {
    const skipTotal = Object.values(t.skipped || {}).reduce((a, b) => a + b, 0);
    lines.push("| " + code(t.plane) + " | " + t.kind + " | " + code(t.name) + " | " + code(t.branch || "-") + " | " + code(t.commit || "-") + " | " + t.summary.totalFiles + " | " + skipTotal + " | " + t.status + " |");
  }
  lines.push("");

  const primary = targets.find((t) => t.plane === "X") || targets[0];
  if (primary) {
    lines.push("## 2. Category Breakdown (X Working Tree)");
    lines.push("");
    lines.push("| Category | Group | Files | Description |");
    lines.push("|---|---|---:|---|");
    for (const cat of CATEGORIES) {
      const count = primary.summary.categoryCounts[cat.id] || 0;
      if (count > 0) {
        lines.push("| " + code(cat.id) + " | " + cat.group + " | " + count + " | " + cat.description + " |");
      }
    }
    lines.push("");

    lines.push("## 3. Implementation Status & Wiring (X Working Tree)");
    lines.push("");
    lines.push("- **Status:** " + Object.entries(primary.summary.statusCounts).map(([k, v]) => code(k) + ": " + v).join(" · "));
    lines.push("- **Wiring:** " + Object.entries(primary.summary.wiringCounts).map(([k, v]) => code(k) + ": " + v).join(" · "));
    lines.push("- **Graph edges:** " + primary.summary.totalEdges);
    lines.push("- **Skipped (explicit coverage):** " + Object.entries(primary.skipped).map(([k, v]) => k + "=" + v).join(", "));
    lines.push("");

    const highlightCats = ["service-auth", "service-crypto", "self-correction", "doc-math", "doc-engineering"];
    lines.push("## 4. High-Visibility Capabilities");
    lines.push("");
    for (const catId of highlightCats) {
      const matches = primary.files.filter((f) => f.primaryCategory === catId || (f.secondaryCategories || []).includes(catId));
      if (matches.length === 0) continue;
      const meta = CATEGORY_MAP.get(catId);
      lines.push("### " + code(catId) + " — " + (meta ? meta.label : catId) + " (" + matches.length + ")");
      lines.push("");
      for (const f of matches.slice(0, 20)) {
        const ev = (f.evidence || []).slice(0, 2).map((e) => e.kind + ":" + e.signal).join("; ");
        lines.push("- " + code(f.path) + " [" + f.status + " · " + f.wiring + " · " + f.confidence + "/" + f.basis + "]" + (ev ? " — " + ev : ""));
      }
      if (matches.length > 20) lines.push("- _…and " + (matches.length - 20) + " more (query via " + code("mycomap search --category " + catId) + ")._");
      lines.push("");
    }

    const unwired = primary.files.filter((f) => f.wiring === "unwired" || f.wiring === "test-only");
    if (unwired.length > 0) {
      lines.push("## 5. Unwired or Test-Only Modules (" + unwired.length + ")");
      lines.push("");
      for (const f of unwired.slice(0, 25)) {
        lines.push("- " + code(f.path) + " (" + code(f.primaryCategory) + ", " + code(f.wiring) + ", " + code(f.status) + ")");
      }
      if (unwired.length > 25) lines.push("- _…and " + (unwired.length - 25) + " more._");
      lines.push("");
    }

    if (primary.docDrift && primary.docDrift.length > 0) {
      lines.push("## 6. Potential Doc-vs-Code Drift (" + primary.docDrift.length + ")");
      lines.push("");
      for (const d of primary.docDrift.slice(0, 25)) {
        lines.push("- **" + d.kind + "**: " + code(d.doc) + " → " + code(d.target) + " (" + d.detail + ")");
      }
      if (primary.docDrift.length > 25) lines.push("- _…and " + (primary.docDrift.length - 25) + " more._");
      lines.push("");
    }
  }

  const primaryRef = targets.find((t) => t.plane === "Y" && t.branch === manifest.primaryBranch) || primary;
  const primaryPaths = new Set((primaryRef?.files || []).map((f) => f.path));
  const nonPrimary = targets.filter((t) => t !== primary && !(t.plane === "Y" && t.branch === manifest.primaryBranch));
  if (nonPrimary.length > 0) {
    lines.push("## 7. Items Outside Primary Branch (Branches Y & Worktrees Z)");
    lines.push("");
    for (const t of nonPrimary) {
      const unique = t.files.filter((f) => !primaryPaths.has(f.path));
      const uncommitted = t.files.filter((f) => f.uncommitted);
      lines.push("- **" + code(t.plane + ":" + t.name) + "** (commit " + code(t.commit || "-") + "): " + unique.length + " file(s) not on " + code(manifest.primaryBranch || "X") + (uncommitted.length > 0 ? ", " + uncommitted.length + " uncommitted" : ""));
      for (const u of unique.slice(0, 10)) {
        lines.push("  - " + code(u.path) + " (" + code(u.primaryCategory) + (u.uncommitted ? ", UNCOMMITTED" : "") + ")");
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

export function renderGraphMarkdown(projectName, manifest, targets) {
  const lines = [];
  lines.push("# MycoMap Visual Graph — " + projectName);
  lines.push("");
  lines.push("> Covers X (working tree structure & category dependencies), Y (Git branches), and Z (Git worktrees).");
  lines.push("");
  lines.push(FENCE + "mermaid");
  lines.push("graph LR");

  const primary = targets.find((t) => t.plane === "X") || targets[0];
  if (primary) {
    lines.push('  subgraph X_Working["X: Working Tree (' + primary.name + " @ " + (primary.commit || "local") + ')"]');
    const activeCats = Object.entries(primary.summary.categoryCounts)
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[1] - a[1]);
    for (const [cat, count] of activeCats) {
      const nid = "cat_" + cat.replace(/[^a-z0-9]/gi, "_");
      lines.push("    " + nid + '["' + cat + " (" + count + ')"]');
    }
    const byPath = new Map(primary.files.map((f) => [f.path, f]));
    const catEdges = new Map();
    for (const f of primary.files) {
      for (const dep of f.relations?.dependencies || []) {
        const target = byPath.get(dep.target);
        if (!target || target.primaryCategory === f.primaryCategory) continue;
        const key = f.primaryCategory + "->" + target.primaryCategory;
        catEdges.set(key, (catEdges.get(key) || 0) + 1);
      }
    }
    for (const [edge, count] of [...catEdges.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)) {
      const [from, to] = edge.split("->");
      const a = "cat_" + from.replace(/[^a-z0-9]/gi, "_");
      const b = "cat_" + to.replace(/[^a-z0-9]/gi, "_");
      lines.push("    " + a + " -->|" + count + "| " + b);
    }
    lines.push("  end");
  }

  const yTargets = targets.filter((t) => t.plane === "Y");
  if (yTargets.length > 0) {
    const primaryPaths = new Set((primary?.files || []).map((f) => f.path));
    lines.push('  subgraph Y_Branches["Y: Git Branches (' + yTargets.length + ')"]');
    for (let i = 0; i < yTargets.length; i++) {
      const t = yTargets[i];
      const unique = t.files.filter((f) => !primaryPaths.has(f.path)).length;
      lines.push("    y_" + i + '["Y: ' + t.branch + " @ " + (t.commit || "-") + " (" + t.summary.totalFiles + " files, +" + unique + ' unique)"]');
    }
    lines.push("  end");
  }

  const zTargets = targets.filter((t) => t.plane === "Z");
  if (zTargets.length > 0) {
    const primaryPaths = new Set((primary?.files || []).map((f) => f.path));
    lines.push('  subgraph Z_Worktrees["Z: Git Worktrees (' + zTargets.length + ')"]');
    for (let i = 0; i < zTargets.length; i++) {
      const t = zTargets[i];
      const unique = t.files.filter((f) => !primaryPaths.has(f.path)).length;
      const uncomm = t.files.filter((f) => f.uncommitted).length;
      lines.push("    z_" + i + '["Z: ' + path.basename(t.worktree || t.name) + " (" + t.branch + ") · " + t.summary.totalFiles + " files, +" + unique + " unique, " + uncomm + ' dirty"]');
    }
    lines.push("  end");
  }

  lines.push(FENCE);
  lines.push("");
  return lines.join("\n");
}

export async function indexProject(rootDir, opts = {}) {
  const absRoot = path.resolve(rootDir);
  const projectName = path.basename(absRoot);
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  const targetsDir = path.join(indexDir, "targets");
  const maxBytes = opts.maxBytes || DEFAULT_MAX_FILE_BYTES;
  const deep = Boolean(opts.deep);
  const includeBranches = opts.branches !== false;
  const includeWorktrees = opts.worktrees !== false;

  const discovered = await discoverPlanes(absRoot);
  const selectedPlanes = discovered.planes.filter((p) => {
    if (p.plane === "Y" && !includeBranches) return false;
    if (p.plane === "Z" && !includeWorktrees) return false;
    if (opts.branch && p.branch !== opts.branch) return false;
    if (opts.worktree && p.worktree && !p.worktree.toLowerCase().includes(opts.worktree.toLowerCase())) return false;
    return true;
  });

  await fs.mkdir(targetsDir, { recursive: true });

  const indexedTargets = [];
  for (const planeInfo of selectedPlanes) {
    const tDir = path.join(targetsDir, planeInfo.token);
    const tFile = path.join(tDir, "index.json");
    const prev = await loadPreviousTarget(tFile);

    let result;
    if (planeInfo.kind === "branch") {
      result = await indexBranchTarget(discovered.gitTop, planeInfo, prev, { maxBytes, deep });
    } else {
      result = await indexDiskTarget(planeInfo, prev, { maxBytes, deep, isGit: discovered.isGit });
    }

    await fs.mkdir(tDir, { recursive: true });
    await fs.writeFile(tFile, JSON.stringify(result, null, 2) + "\n", "utf8");
    indexedTargets.push(result);
  }

  const manifest = {
    schemaVersion: SCHEMA_VERSION,
    tool: "mycomap",
    project: projectName,
    root: absRoot,
    isGit: discovered.isGit,
    primaryBranch: discovered.primaryBranch,
    indexedAt: new Date().toISOString(),
    discoveryErrors: discovered.errors,
    targets: indexedTargets.map((t) => ({
      plane: t.plane,
      kind: t.kind,
      id: t.id,
      name: t.name,
      token: t.token,
      branch: t.branch,
      worktree: t.worktree,
      commit: t.commit,
      status: t.status,
      error: t.error || null,
      totalFiles: t.summary.totalFiles,
      totalEdges: t.summary.totalEdges,
      skipped: t.skipped,
      incremental: t.incremental,
      categoryCounts: t.summary.categoryCounts,
      statusCounts: t.summary.statusCounts,
      wiringCounts: t.summary.wiringCounts,
      docDriftCount: (t.docDrift || []).length,
    })),
  };

  await fs.writeFile(path.join(indexDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  await fs.writeFile(path.join(indexDir, "INDEX.md"), renderIndexMarkdown(projectName, manifest, indexedTargets), "utf8");
  await fs.writeFile(path.join(indexDir, "GRAPH.md"), renderGraphMarkdown(projectName, manifest, indexedTargets), "utf8");

  return { manifest, targets: indexedTargets };
}

export async function loadIndex(rootDir) {
  const absRoot = path.resolve(rootDir);
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  const manifestPath = path.join(indexDir, "manifest.json");
  let raw;
  try {
    raw = await fs.readFile(manifestPath, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
  const manifest = JSON.parse(raw);
  const targets = [];
  for (const t of manifest.targets || []) {
    const tFile = path.join(indexDir, "targets", t.token, "index.json");
    try {
      const tr = await fs.readFile(tFile, "utf8");
      targets.push(JSON.parse(tr));
    } catch {
      targets.push({ ...t, status: "error", error: "Target index file unreadable", files: [], docDrift: [] });
    }
  }
  return { manifest, targets };
}

export async function checkStale(rootDir) {
  const loaded = await loadIndex(rootDir);
  if (!loaded) return { exists: false, staleFiles: [], addedFiles: [], removedFiles: [], docDrift: [] };

  const xTarget = loaded.targets.find((t) => t.plane === "X");
  if (!xTarget) return { exists: true, staleFiles: [], addedFiles: [], removedFiles: [], docDrift: [] };

  const walk = await walkDiskPlane(path.resolve(rootDir), { isGit: loaded.manifest.isGit });
  const indexedMap = new Map(xTarget.files.map((f) => [f.path, f]));
  const diskMap = new Map(walk.files.map((f) => [f.path, f]));

  const staleFiles = [];
  const addedFiles = [];
  const removedFiles = [];

  for (const [p, df] of diskMap) {
    const ix = indexedMap.get(p);
    if (!ix) {
      addedFiles.push(p);
    } else if (ix.size !== df.size || ix.mtimeMs !== df.mtimeMs) {
      staleFiles.push({ path: p, reason: "modified-since-index" });
    }
  }
  for (const p of indexedMap.keys()) {
    if (!diskMap.has(p)) removedFiles.push(p);
  }

  return {
    exists: true,
    indexedAt: loaded.manifest.indexedAt,
    staleFiles,
    addedFiles,
    removedFiles,
    docDrift: xTarget.docDrift || [],
  };
}
