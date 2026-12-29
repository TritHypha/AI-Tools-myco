import * as path from "node:path";

// No fixed path-length or terms-per-file cap (owner 2026-10-28: "index
// everything"). Large indexes are sharded on disk instead (store.ts), so nothing
// is dropped to fit a single file. These are kept as exported names for
// compatibility; both are the largest safe integer, i.e. "no cap".
export const MAX_INDEX_PATH_LENGTH = Number.MAX_SAFE_INTEGER;
export const MAX_INDEX_TERMS_PER_FILE = Number.MAX_SAFE_INTEGER;
// A single token longer than this is not stored as a term edge; the file keeps
// an explicit `o` marker (count) and is DIRECTLY verified at search time, so the
// content is still searchable — never silently dropped — and the count is reported.
export const MAX_INDEX_TERM_LENGTH = 4096;
// Cache admission bound. Search builds may still index larger source trees in
// memory; those trees do not get trusted from an unbounded persisted payload.
export const MAX_INDEX_FILES = 250_000;

export interface IndexLimits {
  maxTermsPerFile: number;
  maxFiles?: number;
}

export const DEFAULT_INDEX_LIMITS: Readonly<IndexLimits> = Object.freeze({
  maxTermsPerFile: MAX_INDEX_TERMS_PER_FILE,
  maxFiles: MAX_INDEX_FILES,
});

/** Optional content-skip tag on a stored file (format 1, additive).
 *  Absent ⇒ content indexed. `b` binary · `l` over-size. */
export type StoredContentSkip = "b" | "l";

/** Over-size marker (only with k:"l"): state is always INDEXED_UNKNOWN. */
export interface StoredUnknown {
  st: "INDEXED_UNKNOWN";
  r: "OVERSIZE";
  th: number;
  h?: string;
}

export interface StoredFile {
  p: string;
  m: number;
  s: number;
  t: Array<[string, number]>;
  /** Name-only: content was not tokenized (DESIGN §10). */
  k?: StoredContentSkip;
  /** Count of overlong terms omitted while retaining other searchable terms. */
  o?: number;
  /** Over-size marker (only with k:"l"): state is always INDEXED_UNKNOWN. */
  u?: StoredUnknown;
}

export interface StoredIndex {
  format: 1;
  createdAt: number;
  files: StoredFile[];
}

// Pure ASCII is always in NFC form.
const ASCII_ONLY = /^[\x00-\x7f]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasExactKeys(
  value: Record<string, unknown>,
  expected: readonly string[],
): boolean {
  const actual = Object.keys(value).sort();
  const required = [...expected].sort();
  return actual.length === required.length
    && actual.every((key, index) => key === required[index]);
}

export function isCanonicalIndexPath(value: unknown): value is string {
  if (
    typeof value !== "string"
    || value.length === 0
    || value.length > MAX_INDEX_PATH_LENGTH
    || value.includes("\0")
    || value.includes("\\")
    || path.posix.isAbsolute(value)
    || path.win32.isAbsolute(value)
  ) {
    return false;
  }

  const segments = value.split("/");
  if (segments.some((segment) =>
    segment.length === 0 || segment === "." || segment === "..")) {
    return false;
  }
  return path.posix.normalize(value) === value;
}

export function validateStoredIndex(
  value: unknown,
  limits: Readonly<IndexLimits> = DEFAULT_INDEX_LIMITS,
): StoredIndex | null {
  if (
    !Number.isSafeInteger(limits.maxTermsPerFile)
    || limits.maxTermsPerFile < 0
    || limits.maxTermsPerFile > MAX_INDEX_TERMS_PER_FILE
    || (limits.maxFiles !== undefined && (!Number.isSafeInteger(limits.maxFiles) || limits.maxFiles < 0))
    || !isRecord(value)
    || !hasExactKeys(value, ["format", "createdAt", "files"])
    || value.format !== 1
    || typeof value.createdAt !== "number"
    || !Number.isFinite(value.createdAt)
    || value.createdAt < 0
    || !Array.isArray(value.files)
    || value.files.length > (limits.maxFiles ?? Number.MAX_SAFE_INTEGER)
  ) {
    return null;
  }

  const paths = new Set<string>();
  const files: StoredFile[] = [];
  for (const candidate of value.files) {
    if (
      !isRecord(candidate)
      || !isCanonicalIndexPath(candidate.p)
      || typeof candidate.m !== "number"
      || !Number.isFinite(candidate.m)
      || candidate.m < 0
      || typeof candidate.s !== "number"
      || !Number.isSafeInteger(candidate.s)
      || candidate.s < 0
      || !Array.isArray(candidate.t)
      || candidate.t.length > limits.maxTermsPerFile
      || paths.has(candidate.p)
    ) {
      return null;
    }
    // Closed shape: required p/m/s/t; optional k ∈ {b,l} for name-only nodes;
    // optional u only with k:"l". Unknown keys still refuse (hostile cache).
    const keys = Object.keys(candidate).sort().join(",");
    if (
      keys !== "m,p,s,t"
      && keys !== "k,m,p,s,t"
      && keys !== "k,m,p,s,t,u"
      && keys !== "m,o,p,s,t"
    ) return null;
    let contentSkip: StoredContentSkip | undefined;
    let storedUnknown: StoredUnknown | undefined;
    if (keys === "k,m,p,s,t,u") {
      const raw = candidate.u;
      if (
        candidate.k !== "l"
        || !isRecord(raw)
        || Array.isArray(raw)
      ) return null;
      const uKeys = Object.keys(raw).sort().join(",");
      const expectKeys = raw.h === undefined ? "r,st,th" : "h,r,st,th";
      if (
        uKeys !== expectKeys
        || raw.st !== "INDEXED_UNKNOWN"
        || raw.r !== "OVERSIZE"
        || !Number.isSafeInteger(raw.th)
        || (raw.th as number) <= 0
        || candidate.s <= (raw.th as number)
        || (raw.h !== undefined && (typeof raw.h !== "string" || !/^[0-9a-f]{64}$/.test(raw.h)))
      ) return null;
      storedUnknown = raw.h === undefined
        ? { st: "INDEXED_UNKNOWN", r: "OVERSIZE", th: raw.th as number }
        : { st: "INDEXED_UNKNOWN", r: "OVERSIZE", th: raw.th as number, h: raw.h };
    }
    if (keys === "k,m,p,s,t" || keys === "k,m,p,s,t,u") {
      if (candidate.k !== "b" && candidate.k !== "l") return null;
      contentSkip = candidate.k;
      // Name-only files must not carry term postings (would re-open content paths).
      if (candidate.t.length !== 0) return null;
    }
    let omittedOverlongTerms: number | undefined;
    if (keys === "m,o,p,s,t") {
      if (
        !Number.isSafeInteger(candidate.o)
        || (candidate.o as number) <= 0
        || (candidate.o as number) > MAX_INDEX_TERMS_PER_FILE
      ) return null;
      omittedOverlongTerms = candidate.o as number;
    }
    paths.add(candidate.p);

    const terms = new Set<string>();
    const storedTerms: Array<[string, number]> = [];
    for (const entry of candidate.t) {
      if (
        !Array.isArray(entry)
        || entry.length !== 2
        || typeof entry[0] !== "string"
        || entry[0].length === 0
        || entry[0].length > MAX_INDEX_TERM_LENGTH
        || entry[0].includes("\0")
        || (!ASCII_ONLY.test(entry[0]) && entry[0].normalize("NFC") !== entry[0])
        || typeof entry[1] !== "number"
        || !Number.isSafeInteger(entry[1])
        || entry[1] <= 0
        || terms.has(entry[0])
      ) {
        return null;
      }
      terms.add(entry[0]);
      storedTerms.push([entry[0], entry[1]]);
    }

    const stored: StoredFile = {
      p: candidate.p,
      m: candidate.m,
      s: candidate.s,
      t: storedTerms,
    };
    if (contentSkip) stored.k = contentSkip;
    if (omittedOverlongTerms) stored.o = omittedOverlongTerms;
    if (keys === "k,m,p,s,t,u" && storedUnknown) stored.u = storedUnknown;
    files.push(stored);
  }

  return {
    format: 1,
    createdAt: value.createdAt,
    files,
  };
}
