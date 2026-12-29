// term-store.ts — disk-backed storage for file/term edges of large indexes.
//
// A resident SearchGraph keeps every edge twice in JS Maps (roughly 300 bytes
// per edge). Past the memory budget only file records stay resident; edges are
// read back on demand from the verified index shards or from a private spool.

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export type TermList = Array<[string, number]>;

/** Approximate resident cost of one file/term edge in the in-memory graph. */
export const BYTES_PER_RESIDENT_EDGE = 320;

export function residentEdgeLimit(budgetBytes: number): number {
  return Math.max(1, Math.floor((budgetBytes * 0.5) / BYTES_PER_RESIDENT_EDGE));
}

export interface ShardRef { file: string; sha256: string; bytes: number; }

interface Loc { n: number; shard: number; last: number; off: number; len: number; }

/** Collects, in one streaming pass, the postings one query needs. */
export class TermProbe {
  readonly key: string;
  readonly tokens: string[];
  readonly substring: boolean;
  /** token index -> dictionary term -> file ids, both in first-seen order. */
  readonly hits: Array<Map<string, number[]>>;
  private readonly exact = new Map<string, number>();

  constructor(tokens: string[], substring: boolean) {
    this.tokens = tokens;
    this.substring = substring;
    this.key = (substring ? "s:" : "w:") + tokens.join("\0");
    this.hits = tokens.map(() => new Map());
    tokens.forEach((t, i) => this.exact.set(t, i));
  }

  private add(i: number, term: string, id: number): void {
    const m = this.hits[i]!;
    const ids = m.get(term);
    if (ids) ids.push(id); else m.set(term, [id]);
  }

  feed(id: number, terms: Iterable<[string, number]>): void {
    if (!this.substring) {
      for (const e of terms) {
        const i = this.exact.get(e[0]);
        if (i !== undefined) this.add(i, e[0], id);
      }
      return;
    }
    for (const e of terms) {
      for (let i = 0; i < this.tokens.length; i++) if (e[0].includes(this.tokens[i]!)) this.add(i, e[0], id);
    }
  }

  /** Same candidate order as the resident inverted index. */
  postings(i: number, live: (id: number) => boolean): Set<number> {
    const out = new Set<number>();
    for (const ids of this.hits[i]!.values()) for (const id of ids) if (live(id)) out.add(id);
    return out;
  }
}

const openStores = new Set<DiskTermStore>();
let exitHooked = false;

export class DiskTermStore {
  private locs = new Map<number, Loc>();
  private shards: ShardRef[];
  private pathOf: (id: number) => string | undefined;
  private dir: string | null = null;
  private fd = -1;
  private size = 0;
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private cache: { shard: number; pieces: Map<string, TermList> } | null = null;
  probe: TermProbe | null = null;
  dirty = false;
  /** Most bytes buffered before the spool is flushed. */
  spoolBytes = 4 * 1024 * 1024;

  constructor(pathOf: (id: number) => string | undefined, shards: ShardRef[] = []) {
    this.pathOf = pathOf;
    this.shards = shards;
  }

  attach(id: number, shard: number, last: number, terms: TermList): void {
    if (terms.length === 0) return;
    this.locs.set(id, { n: terms.length, shard, last, off: 0, len: 0 });
    this.probe?.feed(id, terms);
  }

  put(id: number, terms: Iterable<[string, number]>, n: number): void {
    this.dirty = true;
    if (n === 0) return;
    const list = Array.isArray(terms) ? (terms as TermList) : [...terms];
    this.probe?.feed(id, list);
    if (this.fd < 0) {
      this.dir = fs.mkdtempSync(path.join(os.tmpdir(), "myco-spool-"));
      this.fd = fs.openSync(path.join(this.dir, "terms"), "wx+", 0o600);
      openStores.add(this);
      if (!exitHooked) {
        exitHooked = true;
        process.on("exit", () => { for (const s of openStores) s.dispose(); });
      }
    }
    const buf = Buffer.from(JSON.stringify(list), "utf8");
    this.locs.set(id, { n, shard: -1, last: -1, off: this.size, len: buf.length });
    this.size += buf.length;
    this.pending.push(buf);
    this.pendingBytes += buf.length;
    if (this.pendingBytes >= this.spoolBytes) this.flush();
  }

  private flush(): void {
    if (this.pendingBytes === 0) return;
    const buf = Buffer.concat(this.pending, this.pendingBytes);
    let done = 0;
    const base = this.size - this.pendingBytes;
    while (done < buf.length) done += fs.writeSync(this.fd, buf, done, buf.length - done, base + done);
    this.pending = [];
    this.pendingBytes = 0;
  }

  count(id: number): number { return this.locs.get(id)?.n ?? 0; }

  has(id: number): boolean { return this.locs.has(id); }

  drop(id: number): void { this.dirty = true; this.locs.delete(id); }

  private shardPieces(i: number): Map<string, TermList> {
    if (this.cache?.shard === i) return this.cache.pieces;
    const ref = this.shards[i]!;
    const changed = "MYCO-INDEX-CHANGED: index shard changed while in use; re-run the command";
    const st = fs.lstatSync(ref.file);
    if (!st.isFile() || st.size !== ref.bytes) throw new Error(changed);
    const bytes = fs.readFileSync(ref.file);
    if (createHash("sha256").update(bytes).digest("hex") !== ref.sha256) throw new Error(changed);
    const parsed = JSON.parse(bytes.toString("utf8")) as { files: Array<{ p: string; t: TermList }> };
    const pieces = new Map<string, TermList>();
    for (const f of parsed.files) {
      const prev = pieces.get(f.p);
      if (prev) for (const t of f.t) prev.push(t); else pieces.set(f.p, f.t);
    }
    this.cache = { shard: i, pieces };
    return pieces;
  }

  get(id: number): TermList {
    const loc = this.locs.get(id);
    if (!loc) return [];
    if (loc.shard < 0) {
      this.flush();
      const buf = Buffer.allocUnsafe(loc.len);
      let done = 0;
      while (done < loc.len) {
        const r = fs.readSync(this.fd, buf, done, loc.len - done, loc.off + done);
        if (r === 0) throw new Error("MYCO-SPOOL: truncated term spool");
        done += r;
      }
      return JSON.parse(buf.toString("utf8")) as TermList;
    }
    const p = this.pathOf(id)!;
    const first = this.shardPieces(loc.shard).get(p) ?? [];
    if (loc.last === loc.shard) return first;
    const all = first.slice();
    for (let i = loc.shard + 1; i <= loc.last; i++) for (const t of this.shardPieces(i).get(p) ?? []) all.push(t);
    return all;
  }

  *entries(): Generator<[number, TermList]> {
    for (const id of this.locs.keys()) yield [id, this.get(id)];
    this.cache = null;
  }

  run(probe: TermProbe): TermProbe {
    if (this.probe?.key === probe.key) return this.probe;
    for (const [id, terms] of this.entries()) probe.feed(id, terms);
    this.probe = probe;
    return probe;
  }

  /** After a save, point every file at the freshly written shards. */
  rebind(shards: ShardRef[], where: Map<number, [number, number]>): void {
    this.dispose();
    this.shards = shards;
    for (const [id, loc] of this.locs) {
      const w = where.get(id);
      if (w) { loc.shard = w[0]; loc.last = w[1]; }
    }
    this.dirty = false;
  }

  release(): void { this.cache = null; }
  /** End of a block: write buffered links to disk and free cached ones. */
  endBlock(): void { this.flush(); this.cache = null; }

  dispose(): void {
    this.cache = null;
    this.pending = [];
    this.pendingBytes = 0;
    this.size = 0;
    if (this.fd >= 0) { try { fs.closeSync(this.fd); } catch { /* ignore */ } this.fd = -1; }
    if (this.dir) { try { fs.rmSync(this.dir, { recursive: true, force: true }); } catch { /* ignore */ } this.dir = null; }
    openStores.delete(this);
  }
}

/**
 * Exact distinct-term count with bounded memory: once the in-memory set passes
 * cap, terms are partitioned by hash into temp files and counted per partition.
 */
export class DistinctCounter {
  private set = new Set<string>();
  private cap: number;
  private dir: string | null = null;
  private parts: string[][] = [];
  private partCount = 0;
  constructor(cap: number) { this.cap = Math.max(1000, cap); }
  add(term: string): void {
    if (this.dir === null) {
      this.set.add(term);
      if (this.set.size > this.cap) {
        this.dir = fs.mkdtempSync(path.join(os.tmpdir(), "myco-vocab-"));
        this.parts = Array.from({ length: 32 }, () => []);
        for (const t of this.set) this.spill(t);
        this.set = new Set();
      }
      return;
    }
    this.spill(term);
  }
  private spill(term: string): void {
    let h = 0x811c9dc5;
    for (let i = 0; i < term.length; i++) h = Math.imul(h ^ term.charCodeAt(i), 0x01000193);
    this.parts[(h >>> 0) % 32]!.push(term);
    if (++this.partCount >= 200_000) this.flush();
  }
  private flush(): void {
    this.parts.forEach((p, i) => { if (p.length) fs.appendFileSync(path.join(this.dir!, String(i)), p.join("\0") + "\0"); });
    this.parts = Array.from({ length: 32 }, () => []);
    this.partCount = 0;
  }
  total(): number {
    if (this.dir === null) return this.set.size;
    try {
      this.flush();
      let n = 0;
      for (let i = 0; i < 32; i++) {
        const f = path.join(this.dir, String(i));
        if (!fs.existsSync(f)) continue;
        n += new Set(fs.readFileSync(f, "utf8").split("\0")).size - 1;
      }
      return n;
    } finally { this.dispose(); }
  }
  dispose(): void {
    if (this.dir) fs.rmSync(this.dir, { recursive: true, force: true });
    this.dir = null;
    this.set = new Set();
  }
}
