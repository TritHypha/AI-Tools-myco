// indexer.ts — build or refresh the search graph for a root directory.
//
// Incremental by construction: an existing index is loaded, the tree is walked
// for metadata only, and a file is re-read + re-tokenized ONLY when its mtime or
// size changed. Unchanged files reuse their stored term counts; vanished files
// are dropped. That is what makes a re-index after editing one file nearly free.

import { createHash } from "node:crypto";
import { constants as bufferConstants } from "node:buffer";
import { createReadStream, promises as fs } from "node:fs";
import { pipeline } from "node:stream/promises";
import * as path from "node:path";

import { SearchGraph } from "../graph/model.ts";
import type { UnknownMarker } from "../graph/model.ts";
import { blockOf, blockShardBudget, legacyMycomapCount, loadGraphOutcome, prepareGraph, saveGraph } from "../graph/store.ts";
import type { LoadStatus, MemoryOptions, SaveOutcome } from "../graph/store.ts";
import { STREAM_THRESHOLD_BYTES, readHead, textBlocks } from "../util/text-stream.ts";
import { looksBinary } from "../util/binary.ts";
import { assertNotMycomapCacheLocation, isMycomapCachePath } from "../util/mycomap-cache.ts";
import { assertNotSecretLocation, isSecretPath } from "../util/secret-files.ts";
import { isConfiguredProjectCache, projectCacheLocations } from "../util/project-cache.ts";
import { countTerms } from "./tokenize.ts";
import { walk } from "./walk.ts";
import type { FileMeta } from "./walk.ts";
import { pinnedListing, readPinnedBlob } from "./pinned.ts";

export interface IndexOptions {
  maxFileSize: number;
  useGitignore: boolean;
  includeVendored?: boolean; // descend into node_modules (default false; skips reported)
  /** Stream-hash over-size files (bounded streamed read, never tokenized). Default false. */
  hashOversize?: boolean;
  /** Index git-tracked files that .gitignore matches (default true; reported). */
  includeTrackedIgnored?: boolean;
  /**
   * Index the tree of this revision (resolved once to a full commit SHA) from the
   * git object store instead of the working folder (MYCO-HARD-1). Symlinks and
   * submodules are reported, never followed. Unresolvable revision = throw.
   */
  atCommit?: string;
  /** Withhold secret-looking terms from the stored index (default true; reported). */
  withholdSecrets?: boolean;
  /** Opt in to disk-backed edges once the graph outgrows this budget. */
  memory?: MemoryOptions;
  /** Called once with the state of the index found on disk, before indexing. */
  onPrior?: (status: LoadStatus) => void;
}

export interface IndexStats {
  files: number; // files in the index after the run
  added: number; // newly indexed
  updated: number; // re-indexed because they changed
  unchanged: number; // reused from the previous index
  removed: number; // dropped because they vanished
  skippedBinary: number; // detected as binary and skipped
  skippedLarge: number; // skipped for exceeding maxFileSize (reported, never silent)
  skippedVendored: number; // vendored dirs (node_modules) pruned by default (reported, never silent)
  omittedOverlongTerms: number; // overlong token occurrences omitted from term edges
  filesWithOmittedOverlongTerms: number; // files retained with omission metadata
  trackedIgnored: number; // git-tracked files indexed although .gitignore matches them (reported)
  unreadable: number; // listed files whose content read failed this run (reported, never silent)
  skippedSymlinks: number; // symlinks never followed (reported, never silent)
  withheldSecretTerms: number; // secret-looking term occurrences kept out of the stored index this run
  filesWithWithheldSecrets: number; // files (re-)read this run that had any term withheld
  pinnedCommit?: string; // full SHA when indexed with atCommit
}

/** "No size cap" — the default since 2026-10-28 (index everything, miss nothing). */
export const UNLIMITED_FILE_SIZE = Number.MAX_SAFE_INTEGER;

export const DEFAULT_INDEX_OPTIONS: IndexOptions = {
  // No default size limit: every file is content-indexed (owner 2026-10-28).
  // --max-size remains an optional, reported cap.
  maxFileSize: UNLIMITED_FILE_SIZE,
  useGitignore: true,
  hashOversize: false,
  includeTrackedIgnored: true,
  withholdSecrets: true,
};

// Largest text one in-process string can hold (bytes >= UTF-16 units for UTF-8).
export const ENGINE_TEXT_LIMIT = Math.min(bufferConstants.MAX_STRING_LENGTH, 2 ** 31 - 1);

async function streamSha256(absPath: string): Promise<string | undefined> {
  try {
    const hash = createHash("sha256");
    await pipeline(createReadStream(absPath), hash);
    return hash.digest("hex");
  } catch {
    // Read error leaves the marker without sha256. Never drop the node.
    return undefined;
  }
}

function oversizeMarker(thresholdBytes: number, sha256?: string): UnknownMarker {
  const marker: UnknownMarker = {
    type: "UNKNOWN",
    state: "INDEXED_UNKNOWN",
    reason: "OVERSIZE",
    thresholdBytes,
  };
  if (sha256 !== undefined) marker.sha256 = sha256;
  return marker;
}

export async function buildIndex(
  root: string,
  opts: IndexOptions = DEFAULT_INDEX_OPTIONS,
): Promise<{
  graph: SearchGraph;
  priorStatus: LoadStatus; // state of the index found on disk before this run
  stats: IndexStats;
  saved: SaveOutcome; // whether the cache actually persisted, and why not
  skippedLargePaths: string[];
  skippedVendoredDirs: string[];
  omittedOverlongTermPaths: string[];
  unreadablePaths: string[];
  trackedIgnoredPaths: string[];
  skippedSymlinkPaths: string[];
  withheldSecretPaths: string[];
  submodulePaths: string[];
}> {
  await assertNotMycomapCacheLocation(root);
  await assertNotSecretLocation(root);
  const prior = await loadGraphOutcome(root, undefined, opts.memory);
  opts.onPrior?.(prior.status);
  const graph = prior.status === "ok" ? prior.graph : opts.memory ? prepareGraph(new SearchGraph(), opts.memory) : new SearchGraph();

  const stats: IndexStats = {
    files: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    removed: 0,
    skippedBinary: 0,
    skippedLarge: 0,
    skippedVendored: 0,
    omittedOverlongTerms: 0,
    filesWithOmittedOverlongTerms: 0,
    trackedIgnored: 0,
    unreadable: 0,
    skippedSymlinks: 0,
    withheldSecretTerms: 0,
    filesWithWithheldSecrets: 0,
  };

  const skippedLargePaths: string[] = [];
  const skippedVendoredDirs: string[] = [];
  const unreadablePaths: string[] = [];
  const trackedIgnoredPaths: string[] = [];
  const skippedSymlinkPaths: string[] = [];
  const withheldSecretPaths: string[] = [];
  const submodulePaths: string[] = [];
  const withhold = opts.withholdSecrets !== false;

  // Pinned mode: list the commit's tree from git objects; content comes from blobs.
  // mtimeMs is 0 for every pinned file, so incremental reuse is OFF in this mode
  // (size alone cannot prove a blob unchanged); every file is re-read from its blob.
  const pinned = opts.atCommit !== undefined ? pinnedListing(root, opts.atCommit) : undefined;
  const blobByPath = new Map<string, string>();
  let metas: FileMeta[];
  if (pinned) {
    stats.pinnedCommit = pinned.commit;
    skippedSymlinkPaths.push(...pinned.symlinks.filter((p) => !isMycomapCachePath(p) && !isSecretPath(p)));
    submodulePaths.push(...[...pinned.submodules, ...pinned.other].filter((p) => !isMycomapCachePath(p) && !isSecretPath(p)));
    // Same always-skipped folders as the working-folder walk (.git, .myco at any depth),
    // so a committed index or nested repo dir is never indexed into itself.
    const alwaysSkipped = (p: string): boolean => isMycomapCachePath(p) || isSecretPath(p) || p.split("/").some((seg) => seg === ".git" || seg === ".myco");
    metas = pinned.entries.filter((e) => !alwaysSkipped(e.relPath)).map((e) => {
      blobByPath.set(e.relPath, e.blob);
      const large = e.size > opts.maxFileSize;
      if (large) skippedLargePaths.push(e.relPath);
      return {
        relPath: e.relPath,
        absPath: "",
        mtimeMs: 0,
        size: e.size,
        ...(large ? { contentSkip: "large" as const } : {}),
      };
    });
  } else {
    metas = await walk(
      root, opts, skippedLargePaths, skippedVendoredDirs, trackedIgnoredPaths, skippedSymlinkPaths,
    );
  }
  const seen = new Set<string>();
  const projectCaches = projectCacheLocations();

  // Block-wise indexing: at each boundary new links go to disk and the
  // finished block's walk records are released.
  const block = blockOf(opts.memory);
  let inBlock = 0, blockBytes = 0;
  for (let mi = 0; mi < metas.length; mi++) {
    const meta = metas[mi]!;
    if (opts.memory) {
      if (inBlock > 0 && (inBlock >= block.files || blockBytes >= block.bytes)) {
        graph.diskStore()?.endBlock();
        inBlock = 0; blockBytes = 0;
      }
      inBlock++;
      const known = graph.fileByPath(meta.relPath);
      if (!known || known.mtimeMs !== meta.mtimeMs || known.size !== meta.size) blockBytes += meta.size;
      delete metas[mi];
    }
    if (isMycomapCachePath(meta.relPath) || isSecretPath(meta.relPath) || isConfiguredProjectCache(path.join(root, meta.relPath), projectCaches)) continue;
    seen.add(meta.relPath);
    const existing = graph.fileByPath(meta.relPath);
    // A file beyond what one JS string can hold cannot be tokenized in-process.
    // It is never dropped: it is name-indexed with an explicit OVERSIZE marker
    // (threshold = the engine limit) and listed in skippedLargePaths.
    const engineLimited = meta.contentSkip !== "large" && meta.size > ENGINE_TEXT_LIMIT;
    if (engineLimited) skippedLargePaths.push(meta.relPath);
    const wantLarge = meta.contentSkip === "large" || engineLimited;
    const threshold = engineLimited ? ENGINE_TEXT_LIMIT : opts.maxFileSize;

    // Incremental reuse when size+mtime match AND the content-skip role is stable.
    // Role changes (cap raised/lowered, binary↔text) fall through and re-classify.
    if (
      !pinned &&
      existing &&
      existing.mtimeMs === meta.mtimeMs &&
      existing.size === meta.size
    ) {
      if (
        wantLarge
        && existing.contentSkip === "large"
        && existing.unknown?.thresholdBytes === threshold
        && (!opts.hashOversize || existing.unknown?.sha256 !== undefined)
      ) {
        stats.unchanged++;
        continue;
      }
      if (!wantLarge && existing.contentSkip === "binary") {
        stats.unchanged++;
        stats.skippedBinary++; // still binary this run; no re-sniff needed
        continue;
      }
      if (!wantLarge && existing.contentSkip === undefined) {
        stats.unchanged++;
        continue;
      }
      // otherwise: large↔content or content↔large transition under same size —
      // only happens when maxFileSize policy moved; re-apply classification.
    }

    // Over-size: name-index only, never open the file (DESIGN §10).
    if (wantLarge) {
      const sha256 = opts.hashOversize && !pinned ? await streamSha256(meta.absPath) : undefined;
      graph.setFile(
        meta.relPath,
        meta.mtimeMs,
        meta.size,
        new Map(),
        "large",
        0,
        oversizeMarker(threshold, sha256),
      );
      if (existing) stats.updated++;
      else stats.added++;
      continue;
    }

    let buf: Buffer;
    const stream = !pinned && meta.size > STREAM_THRESHOLD_BYTES;
    try {
      buf = stream ? await readHead(meta.absPath) : pinned
        ? readPinnedBlob(root, blobByPath.get(meta.relPath) ?? "")
        : await fs.readFile(meta.absPath);
    } catch {
      // Races with deletion, permission errors: don't crash, but never silently —
      // the path is reported so a miss cannot read as absence.
      unreadablePaths.push(meta.relPath);
      continue;
    }
    if (looksBinary(buf)) {
      // Name-index only — still findable by `-f`, never opened for content.
      graph.setFile(meta.relPath, meta.mtimeMs, meta.size, new Map(), "binary");
      stats.skippedBinary++;
      if (existing) stats.updated++;
      else stats.added++;
      continue;
    }

    const tokenizeReport = withhold
      ? { omittedOverlongTerms: 0, withheldSecretTerms: 0 }
      : { omittedOverlongTerms: 0 };
    let counts: Map<string, number>;
    if (stream) {
      counts = new Map();
      try {
        for await (const block of textBlocks(meta.absPath, ENGINE_TEXT_LIMIT)) countTerms(block.text, tokenizeReport, counts);
      } catch {
        unreadablePaths.push(meta.relPath);
        continue;
      }
    } else {
      counts = countTerms(buf.toString("utf8"), tokenizeReport);
    }
    const withheld = tokenizeReport.withheldSecretTerms ?? 0;
    if (withheld > 0) {
      stats.withheldSecretTerms += withheld;
      withheldSecretPaths.push(meta.relPath);
    }
    // A withheld term is counted with the omitted ones, so search re-reads this
    // file directly: the token stays findable, it is just never stored in .myco.
    graph.setFile(
      meta.relPath,
      meta.mtimeMs,
      meta.size,
      counts,
      undefined,
      tokenizeReport.omittedOverlongTerms + withheld,
    );
    if (existing) stats.updated++;
    else stats.added++;

  }

  // Drop files that were indexed before but are gone (or now ignored) now.
  stats.removed += legacyMycomapCount(graph);
  for (const rec of [...graph.files()]) {
    if (!seen.has(rec.path)) {
      graph.removeFile(rec.path);
      stats.removed++;
    }
  }

  stats.skippedLarge = skippedLargePaths.length;
  stats.skippedVendored = skippedVendoredDirs.length;
  stats.trackedIgnored = trackedIgnoredPaths.length;
  stats.unreadable = unreadablePaths.length;
  stats.skippedSymlinks = skippedSymlinkPaths.length;
  stats.filesWithWithheldSecrets = withheldSecretPaths.length;
  stats.files = graph.fileCount();
  const omittedOverlongTermPaths = [...graph.files()]
    .filter((file) => (file.omittedOverlongTerms ?? 0) > 0)
    .map((file) => file.path)
    .sort();
  stats.filesWithOmittedOverlongTerms = omittedOverlongTermPaths.length;
  stats.omittedOverlongTerms = [...graph.files()]
    .reduce((sum, file) => sum + (file.omittedOverlongTerms ?? 0), 0);
  // The save may decline (see saveGraph). Hand the outcome back rather than
  // discarding it: a cache that did not persist is a fact the caller must be
  // able to report, otherwise the next run repeats the work with no explanation.
  // A large, fully verified index with no changes is left as it is.
  const disk = graph.diskStore();
  const saved: SaveOutcome = disk && !disk.dirty && stats.removed === 0 && prior.status === "ok" ? { written: true } : await saveGraph(root, graph, disk ? blockShardBudget(opts.memory) : undefined);
  return {
    graph,
    priorStatus: prior.status,
    stats,
    saved,
    skippedLargePaths,
    skippedVendoredDirs,
    omittedOverlongTermPaths,
    unreadablePaths,
    trackedIgnoredPaths,
    skippedSymlinkPaths,
    withheldSecretPaths: withheldSecretPaths.sort(),
    submodulePaths,
  };
}
