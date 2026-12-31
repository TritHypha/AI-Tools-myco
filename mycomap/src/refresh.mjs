// refresh.mjs — Refresh only the planes requested by a search.
import { promises as fs } from "node:fs";
import * as path from "node:path";
import {
  CLASSIFICATION_REVISION, SCHEMA_VERSION, allowedBySettings, indexDiskTarget, indexBranchTarget, loadIndex,
  loadPreviousTarget, slimTarget, manifestEntry, readManifest, renderGraphMarkdown,
  renderIndexMarkdown, reuseWorkingToken, scanFingerprint,
} from "./indexer.mjs";
import { discoverPlanes, walkDiskPlane } from "./planes.mjs";
import { DEFAULT_MAX_FILE_BYTES } from "./security.mjs";
import { assertCachePath, ensureCache, publishWrites, savedSettings, stageWrite, withCacheLock } from "./cache.mjs";
import { matchesScope, searchScope } from "./scope.mjs";

function sameTarget(a, b) {
  if (a.plane === "X" && b.plane === "X") return true;
  return a.id === b.id;
}

function requestedPlanes(opts) {
  const plane = opts.plane;
  const all = Boolean(opts.allPlanes || plane === "ALL");
  if (all) return { branches: true, worktrees: true };
  if (plane) return { branches: plane === "Y", worktrees: plane === "Z" };
  if (opts.includeBranches || opts.includeWorktrees) {
    return { branches: Boolean(opts.includeBranches), worktrees: Boolean(opts.includeWorktrees) };
  }
  return {
    branches: Boolean(opts.branch && !opts.worktree),
    worktrees: Boolean(opts.worktree),
  };
}

function checkRequestedScope(settings, opts, root, manifest) {
  const wanted = requestedPlanes(opts);
  const all = Boolean(opts.allPlanes || opts.plane === "ALL");
  if (all) return;
  const legacy = !manifest.settings || typeof manifest.settings !== "object";
  for (const [plane, label] of [["branches", "Branch"], ["worktrees", "Worktree"]]) {
    if (wanted[plane] && !settings[plane]) {
      const reason = legacy
        ? "This older index has no indexed " + label.toLowerCase() + " targets."
        : label + " indexing is disabled by this project's saved settings.";
      throw new ScopeError(reason + ' Enable it with: mycomap index "' + root + '" --' + plane +
        ' (or node <path-to-mycomap>/bin/mycomap.mjs index "' + root + '" --' + plane + "), then repeat the search.");
    }
  }
}

class ScopeError extends Error {}

async function inspect(root, manifest, opts) {
  const settings = savedSettings(manifest);
  checkRequestedScope(settings, opts, root, manifest);

  const wanted = requestedPlanes(opts);
  const wantBranches = settings.branches && wanted.branches;
  const wantWorktrees = settings.worktrees && wanted.worktrees;

  const discovered = await discoverPlanes(root, {
    branches: wantBranches,
    worktrees: wantWorktrees,
    primaryBranch: manifest.primaryBranch,
  });
  if (manifest.isGit && !discovered.isGit) throw new Error("Git repository is no longer accessible");
  if (discovered.errors.length) throw new Error(discovered.errors.join("; "));

  const selected = discovered.planes
    .filter((p) => allowedBySettings(p, settings) && matchesScope(p, opts))
    .map((p) => reuseWorkingToken(p, manifest));

  const emptyWorktrees = !selected.length && opts.plane === "Z" && !opts.worktree && !opts.branch;
  if (!selected.length && !emptyWorktrees) {
    throw new ScopeError("No indexed target matches this search within the project's saved settings. Check mycomap status and the index options.");
  }

  const indexDir = path.join(root, ".mycomap");
  const maxBytes = manifest.settings?.maxBytes || DEFAULT_MAX_FILE_BYTES;
  const items = [];
  for (const p of selected) {
    const file = path.join(indexDir, "targets", p.token, "index.json");
    await assertCachePath(indexDir, file, "file");
    const prev = await loadPreviousTarget(file);
    let walk = null;
    let changed = !prev || prev.status !== "ok" || prev.schemaVersion !== SCHEMA_VERSION ||
      prev.classificationRevision !== CLASSIFICATION_REVISION;
    if (p.kind === "branch") {
      if (!changed && (prev.commit !== p.commit || (prev.projectPath || "") !== (p.projectPath || ""))) changed = true;
    } else {
      walk = await walkDiskPlane(p.worktree, { maxBytes, isGit: discovered.isGit, strict: true });
      if (walk.error) throw new Error(walk.error);
      if (!changed && prev.scanFingerprint !== scanFingerprint(walk)) changed = true;
    }
    const metadataChanged = Boolean(prev && (
      prev.commit !== p.commit || prev.branch !== p.branch || prev.id !== p.id ||
      prev.name !== p.name || prev.worktree !== p.worktree
    ));
    if (opts.reduce) {
      const reduced = prev && !changed && !metadataChanged ? await opts.reduce(prev) : null;
      items.push({ p, file, prev: reduced, deferred: true, walk: changed ? walk : null, changed, metadataChanged });
      continue;
    }
    items.push({ p, file, prev, walk, changed, metadataChanged });
  }

  const removed = manifest.targets.filter((t) =>
    matchesScope(t, opts) && !selected.some((p) => sameTarget(t, p))
  );
  const omitted = [];
  if (wanted.branches && !settings.branches) omitted.push("branches");
  if (wanted.worktrees && !settings.worktrees) omitted.push("worktrees");
  return { items, removed, discovered, settings, maxBytes, omitted };
}

function splitSections(markdown) {
  const parts = String(markdown || "").split(/(?=^## )/m);
  return parts;
}

async function readCacheText(indexDir, name) {
  const file = path.join(indexDir, name);
  await assertCachePath(indexDir, file, "file");
  try {
    return await fs.readFile(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return "";
    throw err;
  }
}

// Update generated documentation without loading every unrequested branch into memory.
async function documentation(root, manifest, loaded, previousManifest) {
  const indexDir = path.join(root, ".mycomap");
  const byToken = new Map(loaded.map((t) => [t.token, t]));
  if (manifest.targets.every((t) => byToken.has(t.token))) {
    const all = manifest.targets.map((t) => byToken.get(t.token));
    return {
      index: renderIndexMarkdown(manifest.project, manifest, all),
      graph: renderGraphMarkdown(manifest.project, manifest, all),
    };
  }

  const oldIndex = await readCacheText(indexDir, "INDEX.md");
  const oldGraph = await readCacheText(indexDir, "GRAPH.md");
  const x = loaded.find((t) => t.plane === "X");

  const metadata = manifest.targets.map((t) => {
    const full = byToken.get(t.token);
    if (full) return full;
    return {
      ...t,
      summary: {
        totalFiles: t.totalFiles,
        totalEdges: t.totalEdges,
        categoryCounts: t.categoryCounts || {},
        statusCounts: t.statusCounts || {},
        wiringCounts: t.wiringCounts || {},
      },
      files: [],
      docDrift: [],
    };
  });

  // Render the overview table from manifest metadata, and working-tree sections from X.
  const overview = splitSections(renderIndexMarkdown(manifest.project, manifest, metadata));
  const oldParts = splitSections(oldIndex);
  const parts = overview.filter((s) => /^## 1\./.test(s) || !s.startsWith("## "));
  if (x) {
    const fresh = splitSections(renderIndexMarkdown(manifest.project, manifest, [x]));
    parts.push(...fresh.filter((s) => /^## [2-6]\./.test(s)));
  } else {
    parts.push(...oldParts.filter((s) => /^## [2-6]\./.test(s)));
  }
  const oldOutside = oldParts.find((s) => /^## 7\./.test(s));
  if (oldOutside) {
    let section = oldOutside;
    if (!section.includes("> Cross-plane details below are from the last full index.")) {
      section = section.replace(/^(## 7\.[^\n]*\n)/, "$1\n> Cross-plane details below are from the last full index.\n");
    }
    parts.push(section);
  }

  let graph;
  if (x) {
    graph = renderGraphMarkdown(manifest.project, manifest, [x]);
  } else {
    const m = oldGraph.match(/  subgraph X_Working[\s\S]*?\n  end\n/);
    graph = renderGraphMarkdown(manifest.project, manifest, []);
    if (m) graph = graph.replace(/\nend\n/, "\nend\n").replace(/(graph LR\n)/, "$1" + m[0]);
  }

  // Preserve graph sections for planes that this search did not load.
  for (const [plane, prefix] of [["Y", "Y_"], ["Z", "Z_"]]) {
    const planeTargets = manifest.targets.filter((t) => t.plane === plane);
    if (!planeTargets.length) continue;
    const loadedPlane = planeTargets.filter((t) => byToken.has(t.token));
    const pattern = new RegExp("  subgraph " + prefix + "[\\s\\S]*?\\n  end\\n", "g");
    const oldBlocks = [...oldGraph.matchAll(pattern)].map((m) => m[0]);
    let blocks = [];
    if (loadedPlane.length === planeTargets.length && x) {
      const rendered = renderGraphMarkdown(manifest.project, manifest, [x, ...loadedPlane.map((t) => byToken.get(t.token))]);
      blocks = [...rendered.matchAll(pattern)].map((m) => m[0]);
    } else {
      blocks = oldBlocks;
      for (const t of loadedPlane) {
        const rendered = renderGraphMarkdown(manifest.project, manifest, x ? [x, byToken.get(t.token)] : [byToken.get(t.token)]);
        const replacement = [...rendered.matchAll(pattern)].map((m) => m[0])[0];
        if (!replacement) continue;
        const id = replacement.match(/subgraph (\S+)/)?.[1];
        const pos = blocks.findIndex((b) => b.match(/subgraph (\S+)/)?.[1] === id);
        if (pos >= 0) blocks[pos] = replacement;
        else blocks.push(replacement);
      }
    }
    const fence = String.fromCharCode(96).repeat(3);
    const end = graph.lastIndexOf(fence);
    if (end >= 0) graph = graph.slice(0, end) + blocks.join("") + graph.slice(end);
  }
  return { index: parts.join(""), graph };
}

export async function refreshForSearch(rootDir, rawOpts = {}) {
  const root = path.resolve(rootDir);
  const indexDir = path.join(root, ".mycomap");
  const opts = searchScope(rawOpts);
  const manifest = await readManifest(root);
  if (!manifest) return null;

  const fallback = async (err) => {
    if (err instanceof ScopeError) throw err;
    const loaded = await loadIndex(root, { filter: (t) => matchesScope(t, opts), reduce: opts.reduce });
    if (!loaded) return null;
    const reason = String(err?.message || err).replace(/[\r\n]+/g, " ");
    return {
      ...loaded,
      freshness: {
        stale: true,
        refreshed: false,
        warning: "WARNING: mycomap refresh failed; results are STALE. " + reason,
      },
    };
  };

  if (opts.noRefresh) {
    checkRequestedScope(savedSettings(manifest), opts, root, manifest);
    const loaded = await loadIndex(root, { filter: (t) => matchesScope(t, opts), reduce: opts.reduce });
    return loaded && {
      ...loaded,
      freshness: {
        stale: null,
        refreshed: false,
        warning: "WARNING: automatic refresh disabled; results may be STALE.",
      },
    };
  }

  try {
    let state = await inspect(root, manifest, opts);
    const needsWrite = (st) => st.removed.length > 0 || st.items.some((i) => i.changed || i.metadataChanged);
    if (!needsWrite(state)) {
      const ignore = path.join(indexDir, ".gitignore");
      await assertCachePath(indexDir, ignore, "file");
      let currentIgnore = "";
      try { currentIgnore = await fs.readFile(ignore, "utf8"); } catch (err) {
        if (err.code !== "ENOENT") throw err;
      }
      const lines = currentIgnore.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines[lines.length - 1] !== "*") {
        await withCacheLock(indexDir, async () => {});
      }
      return {
        manifest,
        targets: state.items.map((i) => i.prev),
        freshness: { stale: false, refreshed: false },
      };
    }

    // Release the first inspection before taking the lock and checking again.
    state = null;
    return await withCacheLock(indexDir, async () => {
      const current = await readManifest(root);
      if (!current) throw new Error("Index manifest disappeared during refresh");
      const st = await inspect(root, current, opts);
      if (!needsWrite(st)) {
        return {
          manifest: current,
          targets: st.items.map((i) => i.prev),
          freshness: { stale: false, refreshed: false },
        };
      }

      const staged = [];
      try {
        const results = [];
        const reduced = [];
        const docEntries = [];
        for (const item of st.items) {
          if (item.deferred) item.prev = await loadPreviousTarget(item.file);
          let result = item.prev;
          if (item.changed) {
            result = item.p.kind === "branch"
              ? await indexBranchTarget(st.discovered.gitTop, item.p, item.prev, { maxBytes: st.maxBytes, deep: false, batchBytes: opts.batchBytes, batchFiles: opts.batchFiles })
              : await indexDiskTarget(item.p, item.prev, {
                  maxBytes: st.maxBytes, deep: false, isGit: st.discovered.isGit, strict: true, walk: item.walk,
                });
            if (result.status !== "ok") throw new Error(result.error || "Indexing failed");
          } else if (item.metadataChanged) {
            result = {
              ...item.prev,
              id: item.p.id,
              name: item.p.name,
              branch: item.p.branch,
              worktree: item.p.worktree,
              commit: item.p.commit,
              indexedAt: new Date().toISOString(),
            };
          }
          item.prev = null;
          item.walk = null;
          if (item.changed || item.metadataChanged) {
            staged.push(await stageWrite(indexDir, item.file, JSON.stringify(result) + "\n"));
          }
          if (opts.reduce) {
            docEntries.push(manifestEntry(result));
            reduced.push(await opts.reduce(result));
            results.push(result.plane === "X" || results.length === 0 ? result : slimTarget(result));
          } else results.push(result);
        }

        const entries = [];
        const used = new Set();
        for (const old of current.targets) {
          const idx = results.findIndex((r) => sameTarget(old, r));
          if (idx >= 0) {
            entries.push(docEntries[idx] || manifestEntry(results[idx]));
            used.add(idx);
          } else if (!st.removed.some((r) => sameTarget(r, old))) {
            entries.push(old);
          }
        }
        results.forEach((r, idx) => {
          if (!used.has(idx)) entries.push(docEntries[idx] || manifestEntry(r));
        });

        const next = {
          ...current,
          schemaVersion: SCHEMA_VERSION,
          root,
          indexedAt: new Date().toISOString(),
          settings: { ...st.settings, ...(current.settings?.maxBytes ? { maxBytes: current.settings.maxBytes } : {}) },
          targets: entries,
        };
        const docs = await documentation(root, next, results, current);
        staged.push(await stageWrite(indexDir, path.join(indexDir, "INDEX.md"), docs.index));
        staged.push(await stageWrite(indexDir, path.join(indexDir, "GRAPH.md"), docs.graph));
        staged.push(await stageWrite(indexDir, path.join(indexDir, "manifest.json"), JSON.stringify(next, null, 2) + "\n"));
        await publishWrites(indexDir, staged);
        return {
          manifest: next,
          targets: opts.reduce ? reduced : results,
          freshness: { stale: false, refreshed: true },
        };
      } finally {
        for (const item of staged) await fs.unlink(item.temp).catch(() => {});
      }
    });
  } catch (err) {
    return fallback(err);
  }
}
