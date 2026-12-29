// store.ts — persist and reload the search graph.
//
// Only the FORWARD index is written to disk (each file with its term counts);
// the inverted and name indexes are rebuilt in memory by SearchGraph.setFile()
// on load. That keeps the on-disk format small and makes it the single source
// of truth for incremental re-indexing.
//
// The index lives at <root>/.myco/index.json. We deliberately do NOT store the
// absolute root path — it is derived from where the index file sits — so the
// artifact never embeds a machine-specific path.

import { createHash, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { assertNotMycomapCacheLocation, isMycomapCacheLocation, isMycomapCachePath } from "../util/mycomap-cache.ts";
import { assertNotSecretLocation, isSecretLocation, isSecretPath } from "../util/secret-files.ts";
import { isConfiguredProjectCache, projectCacheLocations } from "../util/project-cache.ts";

import {
  DEFAULT_INDEX_LIMITS,
  MAX_INDEX_FILES,
  validateStoredIndex,
} from "./index-contract.ts";
import type { StoredFile, StoredIndex } from "./index-contract.ts";
import { SearchGraph } from "./model.ts";
import type { FileRecord, TermCounts, UnknownMarker } from "./model.ts";
import { looksBinary } from "../util/binary.ts";
import { DistinctCounter, residentEdgeLimit } from "./term-store.ts";
import type { DiskTermStore, ShardRef, TermProbe } from "./term-store.ts";

const FORMAT = 1;
export const INDEX_DIR = ".myco";
export const INDEX_FILE = "index.json";
// Per encoded cache file, not the sum of a sharded index. Keep individual
// allocation/JSON reads bounded while allowing complete larger corpora to persist.
export const MAX_STORED_INDEX_BYTES = 128 * 1024 * 1024;
// Decimal GB: total active persisted graph (manifest + shards), not one allocation.
export const MAX_CACHE_BYTES = 100_000_000_000;
export interface CacheBudget { maxTotalBytes: number; }
export const DEFAULT_CACHE_BUDGET: Readonly<CacheBudget> = Object.freeze({ maxTotalBytes: MAX_CACHE_BYTES });
function cacheByteLimit(budget: Readonly<CacheBudget>): number {
  const maxTotalBytes = budget.maxTotalBytes;
  if (!Number.isSafeInteger(maxTotalBytes) || maxTotalBytes < 1 || maxTotalBytes > MAX_CACHE_BYTES) {
    throw new RangeError("MYCO-CACHE-BUDGET: expected integer bytes from 1 through 100 GB");
  }
  return maxTotalBytes;
}
export const MAX_STORED_INDEX_FILES = MAX_INDEX_FILES;
// Sharded layout (written when the index exceeds one shard's budget): a manifest
// listing index-NNN.json shards with sha256, byte length and counts. Loading
// verifies EVERY shard and fails closed (rejected) on any mismatch or absence.
export const MANIFEST_FILE = "index-manifest.json";
export const SHARD_FORMAT = 2;
// Binary records share the canonical MAX_INDEX_FILES admission bound with all
// other records. A smaller reader-only count cap would reject valid saved graphs.
const MAX_BINARY_REVALIDATION_BYTES = 64 * 1024 * 1024;
export interface ShardBudget { maxEntries: number; maxChars: number; }
export const DEFAULT_SHARD_BUDGET: Readonly<ShardBudget> = Object.freeze({
  maxEntries: 250_000,
  maxChars: 32 * 1024 * 1024,
});
const SHARD_NAME = /^index-(\d{3,})\.json$/;
function shardName(i: number): string { return `index-${String(i).padStart(3, "0")}.json`; }

interface ShardPiece extends StoredFile { c?: 1; }
interface ManifestEntry { name: string; sha256: string; bytes: number; pieces: number; terms: number; }
interface Manifest {
  format: 2; kind: "myco-manifest"; createdAt: number;
  fileCount: number; termEdges: number; shards: ManifestEntry[];
}

// Split stored files into shards. A file whose terms exceed the budget is split
// into consecutive pieces (continuation pieces carry c:1 and only p/m/s/t).
export function planShards(files: StoredFile[], budget: Readonly<ShardBudget>): ShardPiece[][] {
  const shards: ShardPiece[][] = [];
  let current: ShardPiece[] = [];
  let entries = 0;
  let chars = 0;
  const flush = () => { if (current.length > 0) { shards.push(current); current = []; entries = 0; chars = 0; } };
  for (const file of files) {
    let piece: ShardPiece = { ...file, t: [] };
    let first = true;
    const startPiece = () => { entries += 1; chars += file.p.length + 64; };
    if (entries + 1 > budget.maxEntries || chars + file.p.length + 64 > budget.maxChars) flush();
    startPiece();
    for (const term of file.t) {
      const cost = term[0].length + 16;
      if (entries + 1 > budget.maxEntries || chars + cost > budget.maxChars) {
        if (piece.t.length > 0 || first) current.push(piece);
        flush();
        first = false;
        piece = { p: file.p, m: file.m, s: file.s, t: [], c: 1 };
        startPiece();
      }
      piece.t.push(term);
      entries += 1;
      chars += cost;
    }
    current.push(piece);
  }
  flush();
  return shards;
}

async function atomicWrite(dir: string, name: string, data: string): Promise<void> {
  const temporary = path.join(dir, `.${name}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`);
  try {
    const handle = await fs.open(temporary, "wx");
    try { await handle.writeFile(data, "utf8"); } finally { await handle.close(); }
    await fs.rename(temporary, path.join(dir, name));
  } catch (error: unknown) {
    await fs.unlink(temporary).catch(() => undefined);
    throw error;
  }
}

/** Stored layout for coverage summaries: legacy single file, or manifest + N shards. */
export async function storedIndexLayout(root: string): Promise<{ layout: "none" | "legacy" | "sharded"; shards: number }> {
  let names: string[];
  try {
    names = await fs.readdir(path.join(root, INDEX_DIR));
  } catch {
    return { layout: "none", shards: 0 };
  }
  if (names.includes(MANIFEST_FILE)) {
    return { layout: "sharded", shards: names.filter((n) => SHARD_NAME.test(n)).length };
  }
  return names.includes(INDEX_FILE) ? { layout: "legacy", shards: 1 } : { layout: "none", shards: 0 };
}

/** Total bytes of the stored index (legacy single file or manifest + shards). */
export async function storedIndexBytes(root: string): Promise<number> {
  const dir = path.join(root, INDEX_DIR);
  let total = 0;
  for (const name of await fs.readdir(dir)) {
    if (name === INDEX_FILE || name === MANIFEST_FILE || SHARD_NAME.test(name)) {
      total += (await fs.stat(path.join(dir, name))).size;
    }
  }
  return total;
}

export interface IndexMeta {
  createdAt: number;
  fileCount: number;
  termCount: number;
  omittedOverlongTerms: number;
  filesWithOmittedOverlongTerms: number;
}

function indexPath(root: string): string {
  return path.join(root, INDEX_DIR, INDEX_FILE);
}

function compareCodeUnits(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

// Invalid graph payloads and persisted-cache resource caps are separate refusal
// reasons so callers can explain why a valid in-memory graph was not cached.
export type SaveOutcome =
  | { written: true }
  | { written: false; reason: "invalid-payload" | "resource-limit" };

// Write the graph to <root>/.myco/index.json (creating the dir if needed).
//
function applyStoredMarkers(stored: StoredFile, rec: FileRecord): void {
    if (rec.contentSkip === "binary") {
      if (rec.unknown !== undefined) {
        throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
      }
      stored.k = "b";
    } else if (rec.contentSkip === "large") {
      const marker = rec.unknown;
      if (
        marker === undefined
        || marker.type !== "UNKNOWN"
        || marker.state !== "INDEXED_UNKNOWN"
        || marker.reason !== "OVERSIZE"
      ) {
        throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
      }
      stored.k = "l";
      if (marker.thresholdBytes !== "NOT_RECORDED") {
        if (
          !Number.isSafeInteger(marker.thresholdBytes)
          || marker.thresholdBytes <= 0
          || rec.size <= marker.thresholdBytes
        ) {
          throw new Error("MYCO-INDEX-UNKNOWN: invalid oversize threshold");
        }
        stored.u = {
          st: "INDEXED_UNKNOWN",
          r: "OVERSIZE",
          th: marker.thresholdBytes,
          ...(marker.sha256 ? { h: marker.sha256 } : {}),
        };
      }
    } else if (rec.contentSkip !== undefined) {
      throw new Error("MYCO-INDEX-UNKNOWN: unlisted contentSkip");
    } else if (rec.unknown !== undefined) {
      throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
    } else if (rec.omittedOverlongTerms) {
      stored.o = rec.omittedOverlongTerms;
    }
}

/** Streaming writer for disk-backed graphs: one shard in memory at a time. */
async function saveDiskGraph(
  root: string, dir: string, graph: SearchGraph, disk: DiskTermStore,
  budget: Readonly<ShardBudget>, maxTotalBytes: number,
): Promise<SaveOutcome> {
  const projectCaches = projectCacheLocations();
  const recs = [...graph.files()]
    .filter((rec) => !isMycomapCachePath(rec.path) && !isSecretPath(rec.path) && !isConfiguredProjectCache(path.join(root, rec.path), projectCaches))
    .sort((left, right) => compareCodeUnits(left.path, right.path));
  if (recs.length > MAX_STORED_INDEX_FILES) return { written: false, reason: "resource-limit" };
  const createdAt = Date.now();
  await fs.mkdir(dir, { recursive: true });
  const physicalRoot = await fs.realpath(root);
  const physicalDir = await fs.realpath(dir);
  const physicalRel = path.relative(physicalRoot, physicalDir);
  if (physicalRel !== INDEX_DIR || path.isAbsolute(physicalRel)) {
    throw new Error("MYCO-CACHE-PATH: index directory resolves outside the root");
  }
  const existing = await fs.readdir(dir).catch(() => [] as string[]);
  const staged: string[] = [];
  const entries: ManifestEntry[] = [];
  const where = new Map<number, [number, number]>();
  let held: ShardPiece[] | null = null; // first shard, kept until we know the layout
  let shardBytes = 0;
  let termEdges = 0;
  let failure: SaveOutcome | null = null;

  let current: ShardPiece[] = [];
  let entriesIn = 0;
  let chars = 0;
  let index = 0;
  const emit = async (pieces: ShardPiece[]): Promise<void> => {
    const i = entries.length;
    if (i >= MAX_STORED_INDEX_FILES) { failure = { written: false, reason: "resource-limit" }; return; }
    const text = JSON.stringify({ format: SHARD_FORMAT, kind: "myco-shard", index: i, files: pieces });
    const bytes = Buffer.byteLength(text, "utf8");
    shardBytes += bytes;
    if (bytes > MAX_STORED_INDEX_BYTES || shardBytes > maxTotalBytes) { failure = { written: false, reason: "resource-limit" }; return; }
    const name = shardName(i);
    const tmp = path.join(dir, `.${name}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`);
    staged.push(tmp);
    await fs.writeFile(tmp, text, { encoding: "utf8", flag: "wx" });
    const terms = pieces.reduce((sum, piece) => sum + piece.t.length, 0);
    termEdges += terms;
    entries.push({ name, sha256: createHash("sha256").update(text, "utf8").digest("hex"), bytes, pieces: pieces.length, terms });
  };
  const flush = async (): Promise<void> => {
    if (current.length === 0) return;
    const pieces = current;
    current = []; entriesIn = 0; chars = 0; index++;
    if (index === 1) { held = pieces; return; }
    if (held) { const h = held; held = null; await emit(h); }
    if (!failure) await emit(pieces);
  };

  try {
    for (const rec of recs) {
      const stored: StoredFile = {
        p: rec.path, m: rec.mtimeMs, s: rec.size,
        t: disk.get(rec.id).slice().sort(([left], [right]) => compareCodeUnits(left, right)),
      };
      applyStoredMarkers(stored, rec);
      const one = validateStoredIndex({ format: FORMAT, createdAt, files: [stored] }, DEFAULT_INDEX_LIMITS);
      if (one === null) return { written: false, reason: "invalid-payload" };
      const file = one.files[0]!;
      // Mirrors planShards exactly.
      let piece: ShardPiece = { ...file, t: [] };
      let first = true;
      if (entriesIn + 1 > budget.maxEntries || chars + file.p.length + 64 > budget.maxChars) await flush();
      entriesIn += 1; chars += file.p.length + 64;
      const span: [number, number] = [index, index];
      where.set(rec.id, span);
      for (const term of file.t) {
        const cost = term[0].length + 16;
        if (entriesIn + 1 > budget.maxEntries || chars + cost > budget.maxChars) {
          if (piece.t.length > 0 || first) current.push(piece);
          await flush();
          if (failure) return failure;
          first = false;
          piece = { p: file.p, m: file.m, s: file.s, t: [], c: 1 };
          entriesIn += 1; chars += file.p.length + 64;
          span[1] = index;
        }
        piece.t.push(term);
        entriesIn += 1;
        chars += cost;
      }
      current.push(piece);
      if (failure) return failure;
    }
    await flush();
    if (failure) return failure;
    if (index <= 1) {
      const files = ((held ?? []) as ShardPiece[]);
      const text = JSON.stringify({ format: FORMAT, createdAt, files });
      const bytes = Buffer.byteLength(text, "utf8");
      if (bytes > Math.min(MAX_STORED_INDEX_BYTES, maxTotalBytes)) return { written: false, reason: "resource-limit" };
      await atomicWrite(dir, INDEX_FILE, text);
      await fs.unlink(path.join(dir, MANIFEST_FILE)).catch(() => undefined);
      for (const name of existing) if (SHARD_NAME.test(name)) await fs.unlink(path.join(dir, name)).catch(() => undefined);
      disk.rebind([{ file: indexPath(root), sha256: createHash("sha256").update(text, "utf8").digest("hex"), bytes }], where);
      return { written: true };
    }
    const manifest: Manifest = { format: 2, kind: "myco-manifest", createdAt, fileCount: recs.length, termEdges, shards: entries };
    const manifestText = JSON.stringify(manifest);
    const mBytes = Buffer.byteLength(manifestText, "utf8");
    if (mBytes > MAX_STORED_INDEX_BYTES || mBytes + shardBytes > maxTotalBytes) return { written: false, reason: "resource-limit" };
    for (let i = 0; i < staged.length; i++) await fs.rename(staged[i]!, path.join(dir, entries[i]!.name));
    staged.length = 0;
    await atomicWrite(dir, MANIFEST_FILE, manifestText);
    await fs.unlink(path.join(dir, INDEX_FILE)).catch(() => undefined);
    const keep = new Set(entries.map((entry) => entry.name));
    for (const name of existing) if (SHARD_NAME.test(name) && !keep.has(name)) await fs.unlink(path.join(dir, name)).catch(() => undefined);
    disk.rebind(entries.map((e) => ({ file: path.join(dir, e.name), sha256: e.sha256, bytes: e.bytes })), where);
    return { written: true };
  } finally {
    disk.release();
    for (const tmp of staged) await fs.unlink(tmp).catch(() => undefined);
  }
}

export async function saveGraph(
  root: string,
  graph: SearchGraph,
  budget: Readonly<ShardBudget> = DEFAULT_SHARD_BUDGET,
  cacheBudget: Readonly<CacheBudget> = DEFAULT_CACHE_BUDGET,
): Promise<SaveOutcome> {
  await assertNotMycomapCacheLocation(root);
  await assertNotSecretLocation(root);
  const maxTotalBytes = cacheByteLimit(cacheBudget);
  await fs.mkdir(root, { recursive: true });
  const rootStat = await fs.lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("MYCO-CACHE-PATH: root must be a physical directory");
  }
  const dir = path.join(root, INDEX_DIR);
  try {
    const dirStat = await fs.lstat(dir);
    if (!dirStat.isDirectory() || dirStat.isSymbolicLink()) {
      throw new Error("MYCO-CACHE-PATH: index directory must be a physical directory");
    }
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  const disk = graph.diskStore();
  if (disk) return saveDiskGraph(root, dir, graph, disk, budget, maxTotalBytes);

  const files: StoredFile[] = [];
  const projectCaches = projectCacheLocations();
  for (const rec of graph.files()) {
    if (isMycomapCachePath(rec.path) || isSecretPath(rec.path) || isConfiguredProjectCache(path.join(root, rec.path), projectCaches)) continue;
    const counts = graph.forwardOf(rec.id);
    if (!counts) continue;
    const stored: StoredFile = {
      p: rec.path,
      m: rec.mtimeMs,
      s: rec.size,
      t: [...counts].sort(([left], [right]) => compareCodeUnits(left, right)),
    };
    // Persist name-only reason so a reload does not re-open content search.
    applyStoredMarkers(stored, rec);
    files.push(stored);
  }
  files.sort((left, right) => compareCodeUnits(left.p, right.p));
  if (files.length > MAX_STORED_INDEX_FILES) return { written: false, reason: "resource-limit" };
  const payload: StoredIndex = { format: FORMAT, createdAt: Date.now(), files };
  const validated = validateStoredIndex(payload, DEFAULT_INDEX_LIMITS);
  if (validated === null) {
    return { written: false, reason: "invalid-payload" };
  }
  await fs.mkdir(dir, { recursive: true });
  const physicalRoot = await fs.realpath(root);
  const physicalDir = await fs.realpath(dir);
  const physicalRel = path.relative(physicalRoot, physicalDir);
  if (physicalRel !== INDEX_DIR || path.isAbsolute(physicalRel)) {
    throw new Error("MYCO-CACHE-PATH: index directory resolves outside the root");
  }
  const shards = planShards(validated.files, budget);
  // The loader bounds manifest entries separately from reconstructed files.
  if (shards.length > MAX_STORED_INDEX_FILES) return { written: false, reason: "resource-limit" };
  const existing = await fs.readdir(dir).catch(() => [] as string[]);
  if (shards.length <= 1) {
    // Fits one shard: keep the legacy single-file layout (format 1).
    const text = JSON.stringify(validated);
    if (Buffer.byteLength(text, "utf8") > Math.min(MAX_STORED_INDEX_BYTES, maxTotalBytes)) {
      return { written: false, reason: "resource-limit" };
    }
    await atomicWrite(dir, INDEX_FILE, text);
    await fs.unlink(path.join(dir, MANIFEST_FILE)).catch(() => undefined);
    for (const name of existing) {
      if (SHARD_NAME.test(name)) await fs.unlink(path.join(dir, name)).catch(() => undefined);
    }
    return { written: true };
  }
  const entries: ManifestEntry[] = [];
  const shardTexts: string[] = [];
  let shardBytes = 0;
  for (let i = 0; i < shards.length; i += 1) {
    const name = shardName(i);
    const text = JSON.stringify({ format: SHARD_FORMAT, kind: "myco-shard", index: i, files: shards[i] });
    const bytes = Buffer.byteLength(text, "utf8");
    if (bytes > MAX_STORED_INDEX_BYTES) return { written: false, reason: "resource-limit" };
    shardBytes += bytes;
    if (shardBytes > maxTotalBytes) return { written: false, reason: "resource-limit" };
    shardTexts.push(text);
    entries.push({
      name,
      sha256: createHash("sha256").update(text, "utf8").digest("hex"),
      bytes,
      pieces: shards[i]!.length,
      terms: shards[i]!.reduce((sum, piece) => sum + piece.t.length, 0),
    });
  }
  const manifest: Manifest = {
    format: 2,
    kind: "myco-manifest",
    createdAt: validated.createdAt,
    fileCount: validated.files.length,
    termEdges: validated.files.reduce((sum, file) => sum + file.t.length, 0),
    shards: entries,
  };
  const manifestText = JSON.stringify(manifest);
  if (Buffer.byteLength(manifestText, "utf8") > MAX_STORED_INDEX_BYTES) return { written: false, reason: "resource-limit" };
  if (Buffer.byteLength(manifestText, "utf8") + shardBytes > maxTotalBytes) return { written: false, reason: "resource-limit" };
  for (let i = 0; i < shardTexts.length; i += 1) {
    await atomicWrite(dir, entries[i]!.name, shardTexts[i]!);
  }
  await atomicWrite(dir, MANIFEST_FILE, manifestText);
  await fs.unlink(path.join(dir, INDEX_FILE)).catch(() => undefined);
  const keep = new Set(entries.map((entry) => entry.name));
  for (const name of existing) {
    if (SHARD_NAME.test(name) && !keep.has(name)) await fs.unlink(path.join(dir, name)).catch(() => undefined);
  }
  return { written: true };
}

// Why a load produced no graph. `absent` = nothing to read (a genuine first
// run); `rejected` = an index EXISTS on disk but failed the contract.
//
// These are different facts and must not share a signal. A malformed index is
// refused, never mislabeled as a first run.
export type LoadStatus = "ok" | "absent" | "rejected";

// Load the graph from disk, or null if there is no (compatible) index yet.
// Kept for callers that only need the graph; `loadGraphOutcome` is the form
// that can tell "no index" apart from "index refused".
export async function loadGraph(
  root: string,
  cacheBudget: Readonly<CacheBudget> = DEFAULT_CACHE_BUDGET,
): Promise<{ graph: SearchGraph; meta: IndexMeta } | null> {
  const outcome = await loadGraphOutcome(root, cacheBudget);
  return outcome.status === "ok"
    ? { graph: outcome.graph, meta: outcome.meta }
    : null;
}

const hiddenMycomap = new WeakMap<SearchGraph, number>();

/** Number of legacy mycomap cache entries hidden when this graph was loaded. */
export function legacyMycomapCount(graph: SearchGraph): number {
  return hiddenMycomap.get(graph) ?? 0;
}

// Load the graph and SAY WHY when there is none.
export interface MemoryOptions {
  /** Soft memory budget in bytes. Indexes whose edges exceed it stay on disk. */
  budgetBytes: number;
  /** Override the number of edges kept resident (mainly for tests). */
  maxResidentEdges?: number;
  /** Query postings to gather while the index is being validated. */
  probe?: TermProbe | null;
  /** Bytes of input handled per block. */
  blockBytes?: number;
  /** Files handled per block. */
  blockFiles?: number;
  /** Compute meta.termCount for disk-backed graphs (default true). */
  countTerms?: boolean;
}

export function vocabularyCap(budgetBytes: number): number {
  return Math.floor((budgetBytes * 0.25) / 100);
}

export function prepareGraph(graph: SearchGraph, memory: MemoryOptions): SearchGraph {
  if (memory.blockBytes) graph.spoolBytes = Math.max(64 * 1024, Math.min(memory.blockBytes, 16 * 1024 * 1024));
  graph.enableSpill(memory.maxResidentEdges ?? residentEdgeLimit(memory.budgetBytes), memory.probe ?? null, vocabularyCap(memory.budgetBytes));
  return graph;
}

export function blockOf(memory?: MemoryOptions): { bytes: number; files: number } {
  const bytes = memory?.blockBytes ?? Math.max(1, Math.min(64, Math.floor((memory?.budgetBytes ?? 2 ** 30) / 2 ** 20 / 32))) * 2 ** 20;
  return { bytes, files: memory?.blockFiles ?? Math.min(8192, Math.max(64, Math.floor(bytes / 16384))) };
}

/** Shard limits for a block-wise save. Never larger than the default layout. */
export function blockShardBudget(memory?: MemoryOptions): Readonly<ShardBudget> {
  if (!memory?.blockBytes) return DEFAULT_SHARD_BUDGET;
  return {
    maxEntries: Math.min(DEFAULT_SHARD_BUDGET.maxEntries, Math.max(10_000, Math.floor(memory.blockBytes / 32))),
    maxChars: Math.min(DEFAULT_SHARD_BUDGET.maxChars, memory.blockBytes),
  };
}

type LoadOutcome =
  | { status: "ok"; graph: SearchGraph; meta: IndexMeta }
  | { status: "absent" | "rejected" };

export async function loadGraphOutcome(
  root: string,
  cacheBudget: Readonly<CacheBudget> = DEFAULT_CACHE_BUDGET,
  memory?: MemoryOptions,
): Promise<LoadOutcome> {
  if (await isMycomapCacheLocation(root) || await isSecretLocation(root)) return { status: "rejected" };
  if (memory) {
    const limit = memory.maxResidentEdges ?? residentEdgeLimit(memory.budgetBytes);
    const streamed = await loadDiskGraph(root, cacheByteLimit(cacheBudget), limit, memory);
    if (streamed) return streamed;
    const loaded = await loadGraphOutcome(root, cacheBudget);
    if (loaded.status === "ok") prepareGraph(loaded.graph, memory);
    return loaded;
  }
  const read = await readStoredIndex(root, cacheByteLimit(cacheBudget));
  if (read.status !== "ok") return { status: read.status };
  const decoded = read.value;
  const data = validateStoredIndex(decoded);
  if (data === null) return { status: "rejected" };

  // Validate the complete stored index first, then hide legacy mycomap cache
  // entries in memory. Reading never rewrites the stored index.
  const rootExcluded = await isMycomapCacheLocation(root) || await isSecretLocation(root);
  const projectCaches = projectCacheLocations();
  const visibleFiles = data.files.filter((f) => !rootExcluded && !isMycomapCachePath(f.p) && !isSecretPath(f.p) && !isConfiguredProjectCache(path.join(root, f.p), projectCaches));

  let binaryBytes = 0;
  for (const file of visibleFiles) {
    if (file.k !== "b") continue;
    const check = await verifyBinaryMarker(root, file);
    if (!check.valid || binaryBytes + check.bytesRead > MAX_BINARY_REVALIDATION_BYTES) {
      return { status: "rejected" };
    }
    binaryBytes += check.bytesRead;
  }

  const graph = new SearchGraph();
  try {
    for (const f of visibleFiles) {
      const counts: TermCounts = new Map(f.t);
      let skip: "binary" | "large" | undefined;
      let unknown: UnknownMarker | undefined;
      if (f.k === "b") {
        skip = "binary";
      } else if (f.k === "l") {
        skip = "large";
        // legacy k:"l" without u loads as UNKNOWN with thresholdBytes "NOT_RECORDED"
        unknown = {
          type: "UNKNOWN",
          state: "INDEXED_UNKNOWN",
          reason: "OVERSIZE",
          thresholdBytes: f.u?.th ?? "NOT_RECORDED",
          ...(f.u?.h ? { sha256: f.u.h } : {}),
        };
      } else if (f.k !== undefined) {
        throw new Error("MYCO-INDEX-UNKNOWN: unlisted k");
      }
      graph.setFile(f.p, f.m, f.s, counts, skip, f.o ?? 0, unknown);
    }
  } catch {
    return { status: "rejected" };
  }
  if (visibleFiles.length !== data.files.length) {
    hiddenMycomap.set(graph, data.files.length - visibleFiles.length);
  }
  return {
    status: "ok",
    graph,
    meta: {
      createdAt: data.createdAt,
      fileCount: graph.fileCount(),
      termCount: graph.termCount(),
      omittedOverlongTerms: visibleFiles.reduce((sum, file) => sum + (file.o ?? 0), 0),
      filesWithOmittedOverlongTerms: visibleFiles.filter((file) => (file.o ?? 0) > 0).length,
    },
  };
}

/** Validate and load a large sharded index one shard at a time. null = use the resident loader. */
async function loadDiskGraph(root: string, maxTotalBytes: number, limit: number, memory: MemoryOptions): Promise<LoadOutcome | null> {
  const budget = { usedBytes: 0, maxTotalBytes };
  const manifestRead = await readIndexFile(root, MANIFEST_FILE, budget);
  if (manifestRead.status === "absent") return null;
  if (manifestRead.status !== "ok") return manifestRead;
  let manifest: unknown;
  try { manifest = JSON.parse(manifestRead.bytes.toString("utf8")); } catch { return { status: "rejected" }; }
  if (
    !isPlainRecord(manifest)
    || manifest.format !== 2
    || manifest.kind !== "myco-manifest"
    || typeof manifest.createdAt !== "number"
    || typeof manifest.fileCount !== "number"
    || !Number.isSafeInteger(manifest.fileCount)
    || !Number.isSafeInteger(manifest.termEdges)
    || !Array.isArray(manifest.shards)
    || manifest.shards.length === 0
    || manifest.fileCount > MAX_STORED_INDEX_FILES
    || manifest.shards.length > MAX_STORED_INDEX_FILES
  ) return { status: "rejected" };
  if ((manifest.termEdges as number) <= limit) return null;
  const createdAt = manifest.createdAt;
  if (validateStoredIndex({ format: 1, createdAt, files: [] }) === null) return { status: "rejected" };

  const refs: ShardRef[] = [];
  const graph = prepareGraph(new SearchGraph(), memory);
  graph.useDisk(refs);
  const counter = memory.countTerms === false ? null : new DistinctCounter(vocabularyCap(memory.budgetBytes));
  const projectCaches = projectCacheLocations();
  const seen = new Set<string>();
  let termEdges = 0, binaryBytes = 0, hidden = 0, omitted = 0, omittedFiles = 0;

  // Same checks as the resident loader, run in small parallel groups.
  let binaries: StoredFile[] = [];
  const checkBinaries = async (): Promise<boolean> => {
    const group = binaries;
    binaries = [];
    for (const check of await Promise.all(group.map((f) => verifyBinaryMarker(root, f)))) {
      if (!check.valid || binaryBytes + check.bytesRead > MAX_BINARY_REVALIDATION_BYTES) return false;
      binaryBytes += check.bytesRead;
    }
    return true;
  };
  const accept = async (raw: Record<string, unknown>, shard: number, last: number): Promise<boolean> => {
    const one = validateStoredIndex({ format: 1, createdAt, files: [raw] });
    if (one === null) return false;
    const f = one.files[0]!;
    if (seen.has(f.p)) return false;
    seen.add(f.p);
    if (isMycomapCachePath(f.p) || isSecretPath(f.p) || isConfiguredProjectCache(path.join(root, f.p), projectCaches)) { hidden++; return true; }
    if (f.k === "b") {
      binaries.push(f);
      if (binaries.length >= Math.min(32, blockOf(memory).files) && !(await checkBinaries())) return false;
    }
      let skip: "binary" | "large" | undefined;
      let unknown: UnknownMarker | undefined;
      if (f.k === "b") {
        skip = "binary";
      } else if (f.k === "l") {
        skip = "large";
        // legacy k:"l" without u loads as UNKNOWN with thresholdBytes "NOT_RECORDED"
        unknown = {
          type: "UNKNOWN",
          state: "INDEXED_UNKNOWN",
          reason: "OVERSIZE",
          thresholdBytes: f.u?.th ?? "NOT_RECORDED",
          ...(f.u?.h ? { sha256: f.u.h } : {}),
        };
      } else if (f.k !== undefined) {
        throw new Error("MYCO-INDEX-UNKNOWN: unlisted k");
      }
    try { graph.setStoredFile(f.p, f.m, f.s, f.t, shard, last, skip, f.o ?? 0, unknown); } catch { return false; }
    if (f.o) { omitted += f.o; omittedFiles++; }
    if (counter) for (const e of f.t) counter.add(e[0]);
    return true;
  };

  try {
    let prev: Record<string, unknown> | undefined;
    let prevShard = 0, prevLast = 0;
    for (let i = 0; i < manifest.shards.length; i += 1) {
      const entry = manifest.shards[i] as unknown;
      if (
        !isPlainRecord(entry)
        || entry.name !== shardName(i)
        || typeof entry.sha256 !== "string"
        || !/^[0-9a-f]{64}$/.test(entry.sha256)
        || !Number.isSafeInteger(entry.bytes)
        || !Number.isSafeInteger(entry.pieces)
        || !Number.isSafeInteger(entry.terms)
      ) return { status: "rejected" };
      const shardRead = await readIndexFile(root, entry.name, budget);
      // A MISSING shard is never "absent": the manifest says it exists.
      if (shardRead.status !== "ok") return { status: "rejected" };
      const bytes = shardRead.bytes;
      if (
        bytes.length !== entry.bytes
        || createHash("sha256").update(bytes).digest("hex") !== entry.sha256
      ) return { status: "rejected" };
      let shard: unknown;
      try { shard = JSON.parse(bytes.toString("utf8")); } catch { return { status: "rejected" }; }
      if (
        !isPlainRecord(shard)
        || shard.format !== SHARD_FORMAT
        || shard.kind !== "myco-shard"
        || shard.index !== i
        || !Array.isArray(shard.files)
        || shard.files.length !== entry.pieces
      ) return { status: "rejected" };
      refs.push({ file: path.join(root, INDEX_DIR, entry.name), sha256: entry.sha256, bytes: bytes.length });
      let shardTerms = 0;
      for (const piece of shard.files as unknown[]) {
        if (!isPlainRecord(piece) || !Array.isArray(piece.t)) return { status: "rejected" };
        shardTerms += piece.t.length;
        if (piece.c !== undefined) {
          if (
            piece.c !== 1
            || Object.keys(piece).sort().join(",") !== "c,m,p,s,t"
            || prev === undefined
            || prev.p !== piece.p || prev.m !== piece.m || prev.s !== piece.s
            || prev.k !== undefined
          ) return { status: "rejected" };
          for (const term of piece.t as unknown[]) (prev!.t as unknown[]).push(term);
          prevLast = i;
        } else {
          if (prev && !(await accept(prev, prevShard, prevLast))) return { status: "rejected" };
          if (seen.size >= MAX_STORED_INDEX_FILES) return { status: "rejected" };
          prev = { ...piece, t: [...(piece.t as unknown[])] };
          prevShard = prevLast = i;
        }
      }
      if (shardTerms !== entry.terms) return { status: "rejected" };
      termEdges += shardTerms;
      // One shard per block: finish its checks before the next is read.
      if (!(await checkBinaries())) return { status: "rejected" };
      shard = null;
    }
    if (prev && !(await accept(prev, prevShard, prevLast))) return { status: "rejected" };
    if (seen.size !== manifest.fileCount || termEdges !== manifest.termEdges) return { status: "rejected" };
    if (!(await checkBinaries())) return { status: "rejected" };
    if (hidden > 0) hiddenMycomap.set(graph, hidden);
    const termCount = counter ? counter.total() : 0;
    if (counter) graph.setVocabularySize(termCount);
    return { status: "ok", graph, meta: { createdAt, fileCount: graph.fileCount(), termCount, omittedOverlongTerms: omitted, filesWithOmittedOverlongTerms: omittedFiles } };
  } finally {
    counter?.dispose();
  }
}

async function verifyBinaryMarker(
  root: string,
  file: StoredFile,
): Promise<{ valid: boolean; bytesRead: number }> {
  try {
    const rootStat = await fs.lstat(root);
    if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) return { valid: false, bytesRead: 0 };
    let requested = root;
    const segments = file.p.split("/");
    for (let i = 0; i < segments.length; i += 1) {
      requested = path.join(requested, segments[i]!);
      const stat = await fs.lstat(requested);
      if (stat.isSymbolicLink() || (i < segments.length - 1 && !stat.isDirectory())) {
        return { valid: false, bytesRead: 0 };
      }
      if (i === segments.length - 1 && (!stat.isFile() || stat.size !== file.s || stat.mtimeMs !== file.m)) {
        return { valid: false, bytesRead: 0 };
      }
    }
    const handle = await fs.open(requested, "r");
    try {
      const before = await handle.stat();
      if (!before.isFile() || before.size !== file.s || before.mtimeMs !== file.m) {
        return { valid: false, bytesRead: 0 };
      }
      const length = Math.min(8000, before.size);
      const buffer = Buffer.alloc(length);
      let bytesRead = 0;
      let binary = false;
      while (bytesRead < length) {
        // A real zero byte is sufficient evidence. Try a small prefix first so
        // image-heavy indexes do not spend the entire budget on proven markers.
        const end = bytesRead < 256 ? Math.min(256, length) : length;
        const start = bytesRead;
        const result = await handle.read(buffer, start, end - start, start);
        if (result.bytesRead === 0) break;
        bytesRead += result.bytesRead;
        // Never inspect the zero-filled, unread tail of the allocated buffer.
        if (looksBinary(buffer.subarray(start, bytesRead))) {
          binary = true;
          break;
        }
      }
      const after = await handle.stat();
      if ((!binary && bytesRead !== length) || after.size !== before.size || after.mtimeMs !== before.mtimeMs) {
        return { valid: false, bytesRead };
      }
      return { valid: binary, bytesRead };
    } finally {
      await handle.close();
    }
  } catch {
    return { valid: false, bytesRead: 0 };
  }
}

// Read a file under <root>/.myco, refusing symlinks and paths escaping the root.
async function readIndexFile(
  root: string,
  name: string,
  budget: { usedBytes: number; maxTotalBytes: number },
): Promise<{ status: "ok"; bytes: Buffer } | { status: "absent" | "rejected" }> {
  try {
    const requested = path.join(root, INDEX_DIR, name);
    const [realRoot, realFile] = await Promise.all([fs.realpath(root), fs.realpath(requested)]);
    const relative = path.relative(realRoot, realFile);
    if (
      relative === ""
      || relative === ".."
      || relative.startsWith(`..${path.sep}`)
      || path.isAbsolute(relative)
    ) {
      return { status: "rejected" };
    }
    const stat = await fs.lstat(requested);
    if (!stat.isFile() || stat.isSymbolicLink() || !Number.isSafeInteger(stat.size) || stat.size < 0) {
      return { status: "rejected" };
    }
    if (stat.size > MAX_STORED_INDEX_BYTES) return { status: "rejected" };
    if (stat.size > budget.maxTotalBytes - budget.usedBytes) return { status: "rejected" };
    const handle = await fs.open(requested, "r");
    try {
      const opened = await handle.stat();
      if (!opened.isFile() || opened.size !== stat.size || opened.mtimeMs !== stat.mtimeMs) {
        return { status: "rejected" };
      }
      const buffer = Buffer.alloc(opened.size + 1);
      let bytesRead = 0;
      while (bytesRead < buffer.length) {
        const chunk = await handle.read(buffer, bytesRead, buffer.length - bytesRead, bytesRead);
        if (chunk.bytesRead === 0) break;
        bytesRead += chunk.bytesRead;
      }
      const after = await handle.stat();
      if (bytesRead !== opened.size || after.size !== opened.size || after.mtimeMs !== opened.mtimeMs) {
        return { status: "rejected" };
      }
      budget.usedBytes += bytesRead;
      return { status: "ok", bytes: buffer.subarray(0, bytesRead) };
    } finally {
      await handle.close();
    }
  } catch (error: unknown) {
    // Only a genuinely missing path is absence. Permission failures, invalid
    // paths and I/O faults are rejected evidence, never a reassuring first run.
    if ((error as NodeJS.ErrnoException)?.code === "ENOENT") return { status: "absent" };
    return { status: "rejected" };
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Return the decoded format-1 shape, from the manifest+shards layout when a
// manifest exists (every shard verified), else from legacy index.json.
async function readStoredIndex(
  root: string,
  maxTotalBytes: number,
): Promise<{ status: "ok"; value: unknown } | { status: "absent" | "rejected" }> {
  const budget = { usedBytes: 0, maxTotalBytes };
  const manifestRead = await readIndexFile(root, MANIFEST_FILE, budget);
  if (manifestRead.status === "rejected") return manifestRead;
  if (manifestRead.status !== "ok") {
    const legacy = await readIndexFile(root, INDEX_FILE, budget);
    if (legacy.status !== "ok") return legacy;
    try {
      return { status: "ok", value: JSON.parse(legacy.bytes.toString("utf8")) as unknown };
    } catch {
      return { status: "rejected" }; // a file IS there; it is corrupt, not missing
    }
  }
  let manifest: unknown;
  try { manifest = JSON.parse(manifestRead.bytes.toString("utf8")); } catch { return { status: "rejected" }; }
  if (
    !isPlainRecord(manifest)
    || manifest.format !== 2
    || manifest.kind !== "myco-manifest"
    || typeof manifest.createdAt !== "number"
    || typeof manifest.fileCount !== "number"
    || !Number.isSafeInteger(manifest.fileCount)
    || !Number.isSafeInteger(manifest.termEdges)
    || !Array.isArray(manifest.shards)
    || manifest.shards.length === 0
    || manifest.fileCount > MAX_STORED_INDEX_FILES
    || manifest.shards.length > MAX_STORED_INDEX_FILES
  ) return { status: "rejected" };
  const files: Array<Record<string, unknown>> = [];
  let termEdges = 0;
  for (let i = 0; i < manifest.shards.length; i += 1) {
    const entry = manifest.shards[i] as unknown;
    if (
      !isPlainRecord(entry)
      || entry.name !== shardName(i)
      || typeof entry.sha256 !== "string"
      || !/^[0-9a-f]{64}$/.test(entry.sha256)
      || !Number.isSafeInteger(entry.bytes)
      || !Number.isSafeInteger(entry.pieces)
      || !Number.isSafeInteger(entry.terms)
    ) return { status: "rejected" };
    const shardRead = await readIndexFile(root, entry.name, budget);
    // A MISSING shard is never "absent": the manifest says it exists.
    if (shardRead.status !== "ok") return { status: "rejected" };
    const bytes = shardRead.bytes;
    if (
      bytes.length !== entry.bytes
      || createHash("sha256").update(bytes).digest("hex") !== entry.sha256
    ) return { status: "rejected" };
    let shard: unknown;
    try { shard = JSON.parse(bytes.toString("utf8")); } catch { return { status: "rejected" }; }
    if (
      !isPlainRecord(shard)
      || shard.format !== SHARD_FORMAT
      || shard.kind !== "myco-shard"
      || shard.index !== i
      || !Array.isArray(shard.files)
      || shard.files.length !== entry.pieces
    ) return { status: "rejected" };
    let shardTerms = 0;
    for (const piece of shard.files as unknown[]) {
      if (!isPlainRecord(piece) || !Array.isArray(piece.t)) return { status: "rejected" };
      shardTerms += piece.t.length;
      if (piece.c !== undefined) {
        const prev = files[files.length - 1];
        if (
          piece.c !== 1
          || Object.keys(piece).sort().join(",") !== "c,m,p,s,t"
          || prev === undefined
          || prev.p !== piece.p || prev.m !== piece.m || prev.s !== piece.s
          || prev.k !== undefined
        ) return { status: "rejected" };
        for (const term of piece.t as unknown[]) (prev.t as unknown[]).push(term);
      } else {
        if (files.length >= MAX_STORED_INDEX_FILES) return { status: "rejected" };
        files.push({ ...piece, t: [...(piece.t as unknown[])] });
      }
    }
    if (shardTerms !== entry.terms) return { status: "rejected" };
    termEdges += shardTerms;
  }
  if (files.length !== manifest.fileCount || termEdges !== manifest.termEdges) {
    return { status: "rejected" };
  }
  return { status: "ok", value: { format: 1, createdAt: manifest.createdAt, files } };
}
