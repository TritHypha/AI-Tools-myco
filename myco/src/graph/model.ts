// model.ts — the search graph.
//
// myco models a tree of files as a bipartite graph:
//
//     (file) --contains[count]--> (content-term)
//     (file) --named-by-------->  (name-term)
//
// A search is a *traversal* of that graph — look up the term node, walk its
// edges to the file nodes — instead of a linear scan of every byte on disk.
// That is the whole idea: grep re-reads the world on every query; myco reads a
// prebuilt graph and only ever touches the handful of files an edge points at.
//
// Implementation note: the "nodes" and "edges" are backed by plain Maps for
// O(1) lookup. The graph is the *model*; the Maps are the *representation*. The
// forward index (file -> term counts) is the persisted source of truth; the
// inverted index (term -> files) and the name index are derived from it in
// memory, which is what makes incremental re-indexing cheap.

import { isCanonicalIndexPath } from "./index-contract.ts";
import { isMycomapCachePath } from "../util/mycomap-cache.ts";
import { isSecretPath } from "../util/secret-files.ts";

export type FileId = number;

// Why a file has no content terms. Name-indexed only (DESIGN §10): `-f` can
// find it; content search must never open it (regex would defeat the size cap
// and binary-as-utf8 would invent false hits).
export type ContentSkip = "binary" | "large";

/** Fail-closed marker: the file EXISTS but its content is UNKNOWN. Never "no content". */
export interface UnknownMarker {
  type: "UNKNOWN";
  state: "INDEXED_UNKNOWN";
  reason: "OVERSIZE";
  thresholdBytes: number | "NOT_RECORDED";
  sha256?: string;
}

// A file node.
export interface FileRecord {
  id: FileId;
  path: string; // POSIX-relative to the index root, e.g. "src/cli.ts"
  mtimeMs: number; // change-detection inputs for incremental indexing
  size: number;
  /** Absent/undefined ⇒ content is indexed. Set ⇒ name-only. */
  contentSkip?: ContentSkip;
  /** Present iff contentSkip === "large". Consumers MUST treat as unknown, not empty. */
  unknown?: UnknownMarker;
  /** Count of overlong content terms omitted from the persisted term graph. */
  omittedOverlongTerms?: number;
}

// term -> occurrence count within a single file (the forward edge weight).
export type TermCounts = Map<string, number>;

export class SearchGraph {
  // file node id -> record
  private readonly filesById = new Map<FileId, FileRecord>();
  // path -> file node id (so re-indexing can find an existing node)
  private readonly idByPath = new Map<string, FileId>();

  // FORWARD index (persisted): file -> its content-term counts.
  private readonly forward = new Map<FileId, TermCounts>();

  // INVERTED index (derived): content-term -> (file -> count). The edges.
  private readonly inverted = new Map<string, Map<FileId, number>>();

  // NAME index (derived): a term appearing in a file's path -> file ids.
  private readonly names = new Map<string, Set<FileId>>();

  // Running total of forward (file -> term) edges. Kept incrementally because
  // the index contract caps this number, and a cap you can only measure by
  // walking every file is a cap you will check too late to act on.
  private edges = 0;

  private nextId: FileId = 0;
  private mycomapFiles = 0;

  // ---- construction -------------------------------------------------------

  // Insert or replace a file and its content-term counts, keeping every derived
  // index in sync. Returns the (possibly reused) node id.
  //
  // When `contentSkip` is set the file is name-indexed only: `counts` are
  // ignored (forced empty) so content prune never surfaces it and regex full
  // scan can filter it out. That is how a binary / over-size path stays
  // findable by `-f` without reopening the silent-absence hole on content.
  setFile(
    path: string,
    mtimeMs: number,
    size: number,
    counts: TermCounts,
    contentSkip?: ContentSkip,
    omittedOverlongTerms = 0,
    unknown?: UnknownMarker,
  ): FileId {
    if (!isCanonicalIndexPath(path)) {
      throw new Error("MYCO-INDEX-PATH: file path must be canonical and root-relative");
    }
    if ((contentSkip === "large") !== (unknown !== undefined)) {
      throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
    }
    if (contentSkip !== undefined && contentSkip !== "binary" && contentSkip !== "large") {
      throw new Error("MYCO-INDEX-UNKNOWN: unlisted contentSkip");
    }
    if (unknown !== undefined) {
      if (
        unknown.type !== "UNKNOWN"
        || unknown.state !== "INDEXED_UNKNOWN"
        || unknown.reason !== "OVERSIZE"
        || (
          unknown.thresholdBytes !== "NOT_RECORDED"
          && (!Number.isSafeInteger(unknown.thresholdBytes) || unknown.thresholdBytes <= 0)
        )
      ) {
        throw new Error("MYCO-INDEX-UNKNOWN: marker shape refused");
      }
    }
    if (
      !Number.isSafeInteger(omittedOverlongTerms)
      || omittedOverlongTerms < 0
      || (contentSkip !== undefined && omittedOverlongTerms !== 0)
    ) {
      throw new Error("MYCO-INDEX-OMISSION: omitted-term count is invalid");
    }
    const existing = this.idByPath.get(path);
    if (existing !== undefined) this.removeFile(path);

    const id = this.nextId++;
    // Content-skipped nodes carry no terms — never invent postings for them.
    const termCounts: TermCounts = contentSkip ? new Map() : counts;
    const record: FileRecord = contentSkip
      ? (unknown
        ? { id, path, mtimeMs, size, contentSkip, unknown }
        : { id, path, mtimeMs, size, contentSkip })
      : omittedOverlongTerms > 0
        ? { id, path, mtimeMs, size, omittedOverlongTerms }
        : { id, path, mtimeMs, size };
    this.filesById.set(id, record);
    this.idByPath.set(path, id);
    if (isMycomapCachePath(path) || isSecretPath(path)) this.mycomapFiles++;
    this.forward.set(id, termCounts);

    for (const [term, count] of termCounts) {
      let bucket = this.inverted.get(term);
      if (bucket === undefined) {
        bucket = new Map();
        this.inverted.set(term, bucket);
      }
      bucket.set(id, count);
    }
    this.edges += termCounts.size;
    this.indexName(record);
    return id;
  }

  /** A searchable view without legacy mycomap cache entries; leaves this graph unchanged. */
  withoutMycomapCache(): SearchGraph {
    if (this.mycomapFiles === 0) return this;
    const copy = new SearchGraph();
    for (const rec of this.filesById.values()) {
      if (isMycomapCachePath(rec.path) || isSecretPath(rec.path)) continue;
      copy.setFile(rec.path, rec.mtimeMs, rec.size, this.forward.get(rec.id) ?? new Map(),
        rec.contentSkip, rec.omittedOverlongTerms ?? 0, rec.unknown);
    }
    return copy;
  }

  /** True when content search may open this file (not binary / over-size). */
  hasContent(id: FileId): boolean {
    const rec = this.filesById.get(id);
    return rec !== undefined && rec.contentSkip === undefined;
  }

  // Remove a file node and every edge that touched it.
  removeFile(path: string): void {
    const id = this.idByPath.get(path);
    if (id === undefined) return;

    const counts = this.forward.get(id);
    if (counts) {
      this.edges -= counts.size;
      for (const term of counts.keys()) {
        const bucket = this.inverted.get(term);
        if (!bucket) continue;
        bucket.delete(id);
        if (bucket.size === 0) this.inverted.delete(term);
      }
    }
    for (const [term, ids] of this.names) {
      if (ids.delete(id) && ids.size === 0) this.names.delete(term);
    }
    if (isMycomapCachePath(path) || isSecretPath(path)) this.mycomapFiles--;
    this.forward.delete(id);
    this.filesById.delete(id);
    this.idByPath.delete(path);
  }

  // Tokenize a file's path into the name index so `-f` filename search is a
  // graph lookup too, not a scan.
  private indexName(record: FileRecord): void {
    for (const term of nameTermsOf(record.path)) {
      let ids = this.names.get(term);
      if (ids === undefined) {
        ids = new Set();
        this.names.set(term, ids);
      }
      ids.add(record.id);
    }
  }

  // ---- lookups ------------------------------------------------------------

  file(id: FileId): FileRecord | undefined {
    return this.filesById.get(id);
  }

  fileByPath(path: string): FileRecord | undefined {
    const id = this.idByPath.get(path);
    return id === undefined ? undefined : this.filesById.get(id);
  }

  files(): IterableIterator<FileRecord> {
    return this.filesById.values();
  }

  /** All INDEXED_UNKNOWN markers, so queries can report them. */
  unknownFiles(): FileRecord[] {
    const out: FileRecord[] = [];
    for (const rec of this.filesById.values()) {
      if (rec.contentSkip === "large") {
        if (rec.unknown === undefined) {
          throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
        }
        out.push(rec);
      } else if (rec.unknown !== undefined) {
        throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
      } else if (rec.contentSkip !== undefined && rec.contentSkip !== "binary") {
        throw new Error("MYCO-INDEX-UNKNOWN: unlisted contentSkip");
      }
    }
    return out;
  }

  fileCount(): number {
    return this.filesById.size;
  }

  termCount(): number {
    return this.inverted.size;
  }

  // Total forward (file -> term) edges, maintained for metrics and tests.
  termEdgeCount(): number {
    return this.edges;
  }

  // The forward edges of a file node (its term counts) — used to persist.
  forwardOf(id: FileId): TermCounts | undefined {
    return this.forward.get(id);
  }

  // Files that contain an exact content term (the core traversal).
  filesWithTerm(term: string): Map<FileId, number> | undefined {
    return this.inverted.get(term);
  }

  // Every indexed content term — the dictionary, walked for prefix/substring
  // queries where an exact key won't do.
  terms(): IterableIterator<string> {
    return this.inverted.keys();
  }

  // Files whose path contains a name term.
  filesWithNameTerm(term: string): Set<FileId> | undefined {
    return this.names.get(term);
  }
}

// Split a POSIX path into lower-cased word terms: "src/CLI.ts" -> src, cli, ts.
// Exported because both the graph and filename queries need identical splitting.
export function nameTermsOf(path: string): string[] {
  const out: string[] = [];
  const re = /[\p{L}\p{N}_]+/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(path)) !== null) out.push(m[0].toLowerCase());
  return out;
}
