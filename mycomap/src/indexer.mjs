// indexer.mjs — Incremental multi-plane (X/Y/Z) intent indexer, .mycomap/ store,
// auto-generated INDEX.md and GRAPH.md visual graph, and stale-entry detection.
// Strictly read-only outside <project>/.mycomap/. Locator-only: never stores file bodies.

import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import * as path from "node:path";
import { isProjectCacheLocation, excludedLocations, within } from "../../project-cache/src/exclusions.mjs";
import { parseFile } from "./parser.mjs";
import { archiveDirFor, classifyFile } from "./classifier.mjs";
import { buildGraph, LINKS_FILE } from "./graph.mjs";
import { CATEGORIES, CATEGORY_MAP } from "./taxonomy.mjs";
import { discoverPlanes, readBranchPlane, walkDiskPlane } from "./planes.mjs";
import { DEFAULT_MAX_FILE_BYTES, isInsideRoot, looksBinaryBuffer, secretSkipReason, isCachePath, SKIP_DIRS, toPosix, sha256Hex } from "./security.mjs";
import { assertCachePath, atomicWrite, commitWrite, ensureCache, publishWrites, savedSettings, stageWrite, validToken, withCacheLock } from "./cache.mjs";

export const SCHEMA_VERSION = 6; // 6: named .fungi imports and host file wiring
export const CLASSIFICATION_REVISION = 3; // Rebuild relations for opt-in project declarations.
export const INDEX_DIR_NAME = ".mycomap";

function needsReclassification(prevTarget, prev) {
  if (!prev || prevTarget?.classificationRevision === CLASSIFICATION_REVISION) return false;
  return prev.status === "deprecated" && !archiveDirFor(prev.path);
}
const BT = String.fromCharCode(96);
const FENCE = BT + BT + BT;

export async function readManifest(rootDir) {
  const indexDir = path.join(path.resolve(rootDir), INDEX_DIR_NAME);
  const manifestPath = path.join(indexDir, "manifest.json");
  await assertCachePath(indexDir, manifestPath, "file");
  try {
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    if (!manifest || !Array.isArray(manifest.targets)) throw new Error("Invalid .mycomap manifest");
    for (const t of manifest.targets) {
      if (!validToken(t.token)) throw new Error("Invalid target token in .mycomap manifest");
    }
    return manifest;
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

export async function loadPreviousTarget(targetFile) {
  try {
    const indexDir = path.resolve(path.dirname(targetFile), "..", "..");
    await assertCachePath(indexDir, targetFile, "file");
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
    ...(meta.ctimeMs != null ? { ctimeMs: meta.ctimeMs } : {}),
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

export function scanFingerprint(walk) {
  const h = createHash("sha256");
  h.update("scan-v1\0");
  for (const f of walk.files) {
    h.update(JSON.stringify([f.path, f.size, f.mtimeMs, f.ctimeMs ?? null, Boolean(f.uncommitted), Boolean(f.artifact)]));
    h.update("\n");
  }
  h.update(walk.ignoreFingerprint || "");
  return h.digest("hex");
}

export async function readIndexedFile(rootReal, entry, maxBytes = DEFAULT_MAX_FILE_BYTES) {
  if (isProjectCacheLocation(entry.absPath)) throw new Error("File is excluded from indexing");
  const inside = await isInsideRoot(rootReal, entry.absPath);
  if (!inside.ok) throw new Error("File is outside the project or unreadable");
  const rel = toPosix(path.relative(rootReal, inside.resolved));
  if (secretSkipReason(entry.path) || secretSkipReason(rel) || isCachePath(entry.path) || isCachePath(rel) ||
      rel.split("/").slice(0, -1).some((seg) => SKIP_DIRS.has(seg.toLowerCase()))) {
    throw new Error("File is excluded from indexing");
  }
  const h = await fs.open(inside.resolved, "r");
  try {
    const st = await h.stat();
    if (!st.isFile() || st.size > maxBytes) throw new Error("File is not a bounded regular file");
    const buf = await h.readFile();
    if (buf.length > maxBytes) throw new Error("File exceeds size limit");
    return buf;
  } finally {
    await h.close();
  }
}

export async function indexDiskTarget(planeInfo, prevTarget, opts) {
  const prevByPath = new Map((prevTarget?.files || []).map((f) => [f.path, f]));
  const walk = opts.walk || await walkDiskPlane(planeInfo.worktree, {
    maxBytes: opts.maxBytes,
    isGit: opts.isGit,
    strict: opts.strict,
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
  let declarations;
  let reused = 0;
  let reparsed = 0;
  let rootReal = null;

  for (const entry of walk.files) {
    if (entry.artifact) {
      records.push(buildArtifactRecord(entry));
      reparsed++;
      continue;
    }
    const prev = prevByPath.get(entry.path);
    if (
      prev && entry.path !== LINKS_FILE &&
      !opts.deep &&
      prev.size === entry.size &&
      prev.mtimeMs === entry.mtimeMs &&
      (prev.ctimeMs == null || prev.ctimeMs === entry.ctimeMs) &&
      !needsReclassification(prevTarget, prev)
    ) {
      prev.uncommitted = Boolean(entry.uncommitted);
      if (entry.ctimeMs != null) prev.ctimeMs = entry.ctimeMs;
      records.push(prev);
      reused++;
      continue;
    }

    let buf;
    try {
      if (!rootReal) rootReal = await fs.realpath(planeInfo.worktree);
      buf = await readIndexedFile(rootReal, entry, opts.maxBytes || DEFAULT_MAX_FILE_BYTES);
    } catch (err) {
      if (opts.strict) throw new Error("Cannot read " + entry.path + ": " + (err.code || err.message));
      walk.skipped.unreadable++;
      continue;
    }
    if (looksBinaryBuffer(buf)) {
      walk.skipped.binary++;
      continue;
    }

    const hash = sha256Hex(buf);
    if (entry.path === LINKS_FILE) declarations = buf.toString("utf8");
    if (prev && !opts.deep && prev.sha256 === hash && !needsReclassification(prevTarget, prev)) {
      prev.mtimeMs = entry.mtimeMs;
      if (entry.ctimeMs != null) prev.ctimeMs = entry.ctimeMs;
      prev.uncommitted = Boolean(entry.uncommitted);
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

  const graphStats = buildGraph(records, declarations);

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
    scanFingerprint: scanFingerprint(walk),
    classificationRevision: CLASSIFICATION_REVISION,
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

export async function indexBranchTarget(gitTop, planeInfo, prevTarget, opts) {
  const projectPath = planeInfo.projectPath || "";
  if ((prevTarget?.projectPath || "") !== projectPath) prevTarget = null;
  if (prevTarget && !opts.deep && prevTarget.commit === planeInfo.commit && prevTarget.status === "ok" &&
      prevTarget.classificationRevision === CLASSIFICATION_REVISION) {
    return {
      ...prevTarget,
      incremental: { reused: prevTarget.files.length, reparsed: 0, removed: 0 },
    };
  }

  const prevByPath = new Map((prevTarget?.files || []).map((f) => [f.path, f]));
  const records = [];
  let declarations;
  let reused = 0;
  let reparsed = 0;

  const onBlob = (blob) => {
    if (blob.artifact) {
      records.push(buildArtifactRecord(blob));
      reparsed++;
      return;
    }
    if (blob.path === LINKS_FILE) declarations = blob.content;
    const prev = prevByPath.get(blob.path);
    if (prev && !opts.deep && prev.sha256 === blob.sha256 && !needsReclassification(prevTarget, prev)) {
      records.push(prev);
      reused++;
      return;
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
  };

  // Git ls-tree reports names relative to the current directory by default.
  const read = await readBranchPlane(path.join(gitTop, projectPath), planeInfo.fullCommit || planeInfo.commit, {
    maxBytes: opts.maxBytes,
    onBlob,
    batchBytes: opts.batchBytes,
    batchFiles: opts.batchFiles,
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

  const currentPaths = new Set(records.map((r) => r.path));
  let removed = 0;
  for (const p of prevByPath.keys()) {
    if (!currentPaths.has(p)) removed++;
  }

  const graphStats = buildGraph(records, declarations);

  return {
    schemaVersion: SCHEMA_VERSION,
    plane: planeInfo.plane,
    kind: planeInfo.kind,
    id: planeInfo.id,
    name: planeInfo.name,
    token: planeInfo.token,
    branch: planeInfo.branch,
    worktree: null,
    projectPath,
    commit: planeInfo.commit,
    indexedAt: new Date().toISOString(),
    status: "ok",
    classificationRevision: CLASSIFICATION_REVISION,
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

export function renderIndexMarkdown(projectName, manifest, targets) {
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

/** Keep only what the cross-plane sections of INDEX.md and GRAPH.md need. */
export function slimTarget(t) {
  return { ...t, docDrift: [], files: (t.files || []).map((f) => ({ path: f.path, primaryCategory: f.primaryCategory, uncommitted: f.uncommitted })) };
}

/** Approximate heap cost of a parsed target, relative to its JSON size. */
export const HEAP_PER_JSON_BYTE = 4;

export function manifestEntry(t) {
  return {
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
  };
}

export function allowedBySettings(p, settings) {
  if (p.plane === "Y" && !settings.branches) return false;
  if (p.plane === "Z" && !settings.worktrees) return false;
  if (settings.branch && p.branch !== settings.branch) return false;
  if (settings.worktree && p.worktree && !p.worktree.toLowerCase().includes(settings.worktree.toLowerCase())) return false;
  return true;
}

export function reuseWorkingToken(p, previous) {
  if (p.plane !== "X" || !previous) return { ...p };
  const old = (previous.targets || []).find((t) => t.plane === "X");
  return old ? { ...p, token: old.token } : { ...p };
}

export async function indexProject(rootDir, opts = {}) {
  const absRoot = path.resolve(rootDir);
  if (isProjectCacheLocation(absRoot)) throw new Error("Project cache storage is excluded");
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  return withCacheLock(indexDir, () => indexProjectLocked(absRoot, opts));
}

async function indexProjectLocked(absRoot, opts) {
  const projectName = path.basename(absRoot);
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  const targetsDir = path.join(indexDir, "targets");
  let previous = null;
  try {
    previous = await readManifest(absRoot);
  } catch (err) {
    // A manual rebuild must not silently broaden unknown saved settings.
    throw err;
  }
  const base = savedSettings(previous);
  const settings = {
    branches: opts.branches !== undefined ? Boolean(opts.branches) : base.branches,
    worktrees: opts.worktrees !== undefined ? Boolean(opts.worktrees) : base.worktrees,
    branch: opts.branch !== undefined ? (opts.branch || null) : base.branch,
    worktree: opts.worktree !== undefined ? (opts.worktree || null) : base.worktree,
  };
  const maxBytes = opts.maxBytes || previous?.settings?.maxBytes || DEFAULT_MAX_FILE_BYTES;
  if (opts.maxBytes || previous?.settings?.maxBytes) settings.maxBytes = maxBytes;
  const deep = Boolean(opts.deep);

  const discovered = await discoverPlanes(absRoot, {
    branches: settings.branches,
    worktrees: settings.worktrees,
    primaryBranch: previous?.primaryBranch,
  });
  const selectedPlanes = discovered.planes
    .filter((p) => allowedBySettings(p, settings))
    .map((p) => reuseWorkingToken(p, previous));

  await ensureCache(indexDir);

  const indexedTargets = [];
  let retained = 0;
  const staged = [];
  try {
    for (const planeInfo of selectedPlanes) {
      const tFile = path.join(targetsDir, planeInfo.token, "index.json");
      let prev = await loadPreviousTarget(tFile);

      let result;
      if (planeInfo.kind === "branch") {
        result = await indexBranchTarget(discovered.gitTop, planeInfo, prev, { maxBytes, deep, batchBytes: opts.batchBytes, batchFiles: opts.batchFiles });
      } else {
        result = await indexDiskTarget(planeInfo, prev, { maxBytes, deep, isGit: discovered.isGit });
      }

      prev = null;
      const json = JSON.stringify(result) + "\n";
      staged.push(await stageWrite(indexDir, tFile, json));
      retained += json.length * HEAP_PER_JSON_BYTE;
      const isPrimary = result.plane === "X" || indexedTargets.length === 0;
      indexedTargets.push(opts.memoryBudgetBytes && !isPrimary && retained > opts.memoryBudgetBytes ? slimTarget(result) : result);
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
      settings,
      targets: indexedTargets.map(manifestEntry),
    };

    staged.push(await stageWrite(indexDir, path.join(indexDir, "INDEX.md"), renderIndexMarkdown(projectName, manifest, indexedTargets)));
    staged.push(await stageWrite(indexDir, path.join(indexDir, "GRAPH.md"), renderGraphMarkdown(projectName, manifest, indexedTargets)));
    staged.push(await stageWrite(indexDir, path.join(indexDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n"));
    await publishWrites(indexDir, staged);
    return { manifest, targets: indexedTargets };
  } finally {
    for (const item of staged) await fs.unlink(item.temp).catch(() => {});
  }
}

export async function loadIndex(rootDir, opts = {}) {
  const absRoot = path.resolve(rootDir);
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  const manifest = opts.manifest || await readManifest(absRoot);
  if (!manifest) return null;
  const targets = [];
  for (const t of manifest.targets || []) {
    if (opts.filter && !opts.filter(t)) continue;
    const loaded = await loadTarget(absRoot, t);
    targets.push(opts.reduce ? await opts.reduce(loaded) : loaded);
  }
  return { manifest, targets };
}

/** Load one indexed target. */
export async function loadTarget(rootDir, t) {
  const absRoot = path.resolve(rootDir);
  const indexDir = path.join(absRoot, INDEX_DIR_NAME);
  {
    const tFile = path.join(indexDir, "targets", t.token, "index.json");
    try {
      await assertCachePath(indexDir, tFile, "file");
      const tr = await fs.readFile(tFile, "utf8");
      const parsed = JSON.parse(tr);
      if (!parsed || !Array.isArray(parsed.files)) throw new Error("Invalid target index");
      const caches = excludedLocations();
      return { ...parsed, files: parsed.files.filter((f) => !f || typeof f.path !== "string" || (!isCachePath(f.path) && !caches.some((c) => within(c, path.join(parsed.worktree || absRoot, f.path))))) };
    } catch {
      return { ...t, status: "error", error: "Target index file unreadable", files: [], docDrift: [] };
    }
  }
}

export async function checkStale(rootDir) {
  const loaded = await loadIndex(rootDir, { filter: (t) => t.plane === "X" });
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
