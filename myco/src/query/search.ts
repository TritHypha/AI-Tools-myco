// search.ts — run a query against the graph.
//
// Two-phase, and this is the whole performance story:
//   1. PRUNE  — use the inverted index (the graph edges) to find the small set
//               of files that could possibly match. No file I/O.
//   2. VERIFY — read only those candidate files and confirm real matches with a
//               precise matcher (word boundaries / substring / regex).
//
// grep does phase 2 against *every* file. myco does phase 2 against only the
// files an edge points at, so a selective query touches a handful of files
// instead of the whole tree.

import { promises as fs } from "node:fs";
import * as path from "node:path";
import { MYCOMAP_CACHE_ERROR, isMycomapCacheLocation } from "../util/mycomap-cache.ts";
import { SECRET_FILE_ERROR, isSecretLocation, isSecretPath, resolvesIntoSecretPath } from "../util/secret-files.ts";

import type { FileId, SearchGraph, UnknownMarker } from "../graph/model.ts";
import { foldCase, hasUpper, wordScanner } from "../util/normalize.ts";
import { applyPathFilter, type PathFilter } from "./path-filter.ts";
import { constants as bufferConstants } from "node:buffer";
import { RegexExecutor, REGEX_BATCH_LINES, REGEX_BATCH_CHARS } from "./regex-executor.ts";
import type { RegexScanResult } from "./regex-executor.ts";
import { TermProbe } from "../graph/term-store.ts";
import { STREAM_THRESHOLD_BYTES, detach, textBlocks } from "../util/text-stream.ts";
import { makeFilter } from "../gpu/runtime.ts";
import type { GpuFilter, GpuSessionLike } from "../gpu/runtime.ts";
import {
  assessRegexSafety,
  MAX_REGEX_LINE_LEN,
  REGEX_OPERATION_TIME_BUDGET_MS,
  SEARCH_TIME_BUDGET_MS,
} from "./regex-guard.ts";
import { compile as triCompile } from "../vendor/triregex/index.ts";

export type MatchMode = "word" | "substring" | "regex";

export interface SearchOptions {
  mode: MatchMode;
  // "smart" => case-sensitive only if the query contains an upper-case letter.
  caseSensitive: boolean | "smart";
  files: boolean; // search file paths instead of file contents
  limit: number;
  context: number; // lines of context on each side (content search only)
  /** Optional direct-file content cap in bytes; over-cap content is UNKNOWN. */
  maxFileSize?: number;
  // Restrict the search to part of the tree (`--in`). A user-requested coverage
  // cap, so the result reports what it removed — see pathFilterExcluded below.
  pathFilter?: PathFilter;
  /** Optional GPU prefilter session. Results are identical with or without it. */
  gpu?: GpuSessionLike;
  /** Soft memory budget in bytes; bounds GPU read-ahead batches. */
  memoryBudgetBytes?: number;
  /** Bytes and files handled per search block. */
  blockBytes?: number;
  blockFiles?: number;
}

export interface Match {
  path: string;
  line: number; // 1-based; 0 for a filename match
  col: number; // 1-based
  length: number;
  text: string; // the whole line (or the path, for filename matches)
  before: string[];
  after: string[];
}

export interface SearchResult {
  matches: Match[];
  filesSearched: number;
  filesMatched: number;
  truncated: boolean;
  /** Output was capped by --limit or the internal bounded-collection path. */
  resultLimitExceeded: boolean;
  /** The whole-search wall-clock budget expired before every candidate was read. */
  searchTimeBudgetExceeded: boolean;
  /** An isolated JavaScript regex operation exceeded its deadline and was killed. */
  regexTimedOut: boolean;
  /** Lines whose suffix was not searched because it exceeded the regex input cap. */
  regexLinesTruncated: number;
  /**
   * Lines longer than MAX_REGEX_LINE_LEN are matched in full by the vendored
   * TriRegex streaming engine. When TriRegex REFUSES (unsupported construct,
   * budget, ASCII-only case folding, match cap) the refusal is recorded here and
   * the result is incomplete — a refusal is never treated as "no hit".
   */
  longLineRefusals: LongLineRefusal[];
  // Word-mode only: files that CONTAIN the pattern verbatim but produced no match
  // because the word-boundary test rejected them. Surfaced so a narrowed result can
  // never be mistaken for absence — the "no silent caps" contract (DESIGN §8/§10)
  // applied to the matcher itself, not just to the walker's size cap.
  wordBoundaryExcluded: number;
  // Content search only: phase-1 pruning intersected the query's word-terms and NO
  // file contained all of them, so zero files were even opened. Without this flag
  // the summary's "(0 searched)" is cryptic — and for a regex-intent pattern run
  // literally (e.g. `a|b` in word mode) it silently reads as absence (field report
  // 2026-07-25: two sessions independently misled in one day).
  prunedToZero: boolean;
  // `--in` only: how many candidate files the path filter removed before phase 2.
  // A cap the user asked for is still a cap — it is reported for the same reason
  // the over-size skip is (DESIGN §8/§10).
  pathFilterExcluded: number;
  // `--in` only: the filter matched NOTHING anywhere in the index. Almost always a
  // mistyped or wrongly-rooted glob, and it is the dangerous case — every result is
  // excluded, so the search returns a confident zero that looks exactly like a real
  // absence. Tested against the WHOLE index, not just this query's candidates: a
  // query that legitimately finds nothing in a valid scope must NOT raise this.
  pathFilterMatchedNothing: boolean;
  /** INDEXED_UNKNOWN over-size nodes in scope. Never treat as absence. */
  unknown: UnknownSearchHit[];
  /** Source files that could not be read after their paths entered search scope. */
  unreadablePaths?: string[];
  /** Files/directories omitted by the index refresh that supplied this result. */
  skippedCoverage?: { largePaths: string[]; vendoredDirs: string[] };
  /** Fail-closed: false whenever unknown is non-empty or coverage is incomplete. */
  complete: boolean;
  /** repo@commit the stored index was built from (from .myco/index-files.json); null if unknown. */
  source?: { repo: string; commit: string | null; pinned: boolean } | null;
  /** File-manifest verdict for the stored index ("unusable" forces complete=false). */
  indexManifest?: { state: "ok" | "absent" | "unusable"; reasons: string[] };
}

export interface LongLineRefusal {
  path: string;
  line: number;
  code: string;
  reason: string;
}

export interface UnknownSearchHit {
  path: string;
  size: number;
  type: "UNKNOWN";
  state: "INDEXED_UNKNOWN";
  reason: "OVERSIZE";
  thresholdBytes: number | "NOT_RECORDED";
  sha256?: string;
}

export interface SearchError {
  error: string;
}

export type SearchOutcome = SearchResult | SearchError;

export function isError(o: SearchOutcome): o is SearchError {
  return (o as SearchError).error !== undefined;
}

function scopedUnknown(
  graph: SearchGraph,
  pathFilter?: PathFilter,
): UnknownSearchHit[] {
  const { kept } = applyPathFilter(graph.unknownFiles(), pathFilter);
  const out: UnknownSearchHit[] = [];
  for (const rec of kept) {
    const marker: UnknownMarker | undefined = rec.unknown;
    if (rec.contentSkip !== "large" || marker === undefined) {
      throw new Error("MYCO-INDEX-UNKNOWN: marker iff over-size node");
    }
    const hit: UnknownSearchHit = {
      path: rec.path,
      size: rec.size,
      type: marker.type,
      state: marker.state,
      reason: marker.reason,
      thresholdBytes: marker.thresholdBytes,
    };
    if (marker.sha256 !== undefined) hit.sha256 = marker.sha256;
    out.push(hit);
  }
  return out;
}

function resultComplete(
  unknown: UnknownSearchHit[],
  flags: {
    searchTimeBudgetExceeded: boolean;
    regexTimedOut: boolean;
    regexLinesTruncated: number;
    longLineRefusals: LongLineRefusal[];
    unreadablePaths?: string[];
  },
): boolean {
  return unknown.length === 0
    && !flags.searchTimeBudgetExceeded
    && !flags.regexTimedOut
    && flags.regexLinesTruncated === 0
    && flags.longLineRefusals.length === 0
    && (flags.unreadablePaths?.length ?? 0) === 0;
}

function withUnknown(
  graph: SearchGraph,
  pathFilter: PathFilter | undefined,
  base: Omit<SearchResult, "unknown" | "complete">,
): SearchResult {
  const unknown = scopedUnknown(graph, pathFilter);
  return {
    ...base,
    unknown,
    complete: resultComplete(unknown, base),
  };
}

function emptyUnknownResult(
  base: Omit<SearchResult, "unknown" | "complete">,
): SearchResult {
  return {
    ...base,
    unknown: [],
    complete: resultComplete([], base),
  };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Does a NON-regex-mode query look like it was MEANT as a regex? Word/substring
// mode escapes metacharacters and runs the pattern literally — correct, but a user
// typing `fromCodePoint|fromCharCode` or `codePoint\(\)` gets a literal miss with
// no hint (field report 2026-07-25: a probe nearly logged a false "absent" against
// a string that WAS present). Deliberately NARROW — only the strong signals:
//   alternation `|` · an escape sequence `\w \d \b \s \( …` · `.*`/`.+` · a
//   leading `^` or trailing `$` anchor.
// A bare `(`, `.`, or `+` does NOT fire: `foo(`, `.fungi`, and `c++` are common
// honest literal queries (the per-edge boundary comment above exists for exactly
// the `foo(` case), and a note that cries wolf trains users to ignore it.
export function detectRegexIntent(query: string): boolean {
  if (query.includes("|")) return true;
  if (/\\[wdbsWDBS(){}[\]+*?.]/.test(query)) return true;
  if (/\.[*+]/.test(query)) return true;
  if (query.startsWith("^") || query.endsWith("$")) return true;
  return false;
}

function resolveSensitivity(query: string, opt: boolean | "smart"): boolean {
  return opt === "smart" ? hasUpper(query) : opt;
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

// Compile the precise matcher used in phase 2.
function buildMatcher(query: string, mode: MatchMode, sensitive: boolean): RegExp {
  if (mode === "regex") {
    // No `u` flag: arbitrary user regexes are not always Unicode-valid.
    return new RegExp(query, sensitive ? "g" : "gi");
  }
  const esc = escapeRegExp(query);
  const flags = sensitive ? "gu" : "giu";
  if (mode === "word") {
    // PER-EDGE boundary test: apply a lookaround ONLY where the pattern's own edge
    // character is a word constituent.
    //
    // Applying both edges unconditionally is the bug this replaces. For a pattern
    // that already ENDS in punctuation — `foo(`, `foo.`, `foo[`, `#include <`, `-> `
    // — the trailing test lands on the character AFTER the punctuation and demands
    // it be a non-word char. So `foo(bar)` is rejected while `foo("x")` and `foo()`
    // survive: every call site passing a VARIABLE disappears, which is precisely the
    // query a developer types to enumerate call sites before changing a contract.
    // Measured in the field on a real API: 5 files returned where a full walk finds
    // ~90, and `assembleWAT(c` returned zero while a file contained
    // `assembleWAT(cleanWat)`. A miss reads as absence, so this was silent and wrong.
    //
    // `foo(` keeps whole-word protection on its LEFT edge (no match inside
    // `refoo(`), and simply stops filtering on its right.
    //
    // Deliberate divergence from `grep -w`, which applies both edges unconditionally
    // — but grep's DEFAULT is not `-w`, so a grep user never trips over it, while
    // myco's default IS whole-word. Same semantics, different blast radius.
    const lead = WORD_CHAR.test(query[0] ?? "") ? "(?<![\\p{L}\\p{N}_])" : "";
    const trail = WORD_CHAR.test(query[query.length - 1] ?? "")
      ? "(?![\\p{L}\\p{N}_])"
      : "";
    return new RegExp(`${lead}${esc}${trail}`, flags);
  }
  return new RegExp(esc, flags);
}

// A non-global, verbatim matcher for the same query — used ONLY to detect files the
// word-boundary test discarded, so the summary can say so rather than imply absence.
// Non-global on purpose: `.test()` on a /g/ regex is stateful and would alternate.
function buildLooseProbe(query: string, sensitive: boolean): RegExp {
  return new RegExp(escapeRegExp(query), sensitive ? "u" : "iu");
}

// The word-terms of the query, folded — the keys we traverse in phase 1.
function queryTerms(query: string): string[] {
  const set = new Set<string>();
  const re = wordScanner();
  let m: RegExpExecArray | null;
  while ((m = re.exec(query)) !== null) set.add(foldCase(m[0]));
  return [...set];
}

function intersect(a: Set<FileId>, b: Set<FileId>): Set<FileId> {
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  const out = new Set<FileId>();
  for (const id of small) if (large.has(id)) out.add(id);
  return out;
}

// Phase 1: candidate file ids, or null meaning "no usable prune — scan all".
/** Postings a query needs, so a disk-backed index can gather them while loading. */
export function probeFor(query: string, opts: Pick<SearchOptions, "mode" | "files">): TermProbe | null {
  if (opts.files || opts.mode === "regex") return null;
  const terms = queryTerms(query);
  return terms.length === 0 ? null : new TermProbe(terms, opts.mode !== "word");
}

/** Conservative GPU prefilter for a query, or null. */
export function gpuFilterFor(query: string, mode: MatchMode, sensitive: boolean): GpuFilter | null {
  if (mode !== "regex") return makeFilter([query], !sensitive);
  // Only plain literal alternations, optionally anchored.
  const parts = query.split("|").map((p) => p.replace(/^\^/, "").replace(/\$$/, ""));
  return parts.every((p) => /^[A-Za-z0-9_ ,:;=@#%&!-]+$/.test(p)) ? makeFilter(parts, !sensitive) : null;
}

function candidates(
  graph: SearchGraph,
  terms: string[],
  mode: MatchMode,
): FileId[] | null {
  if (mode === "regex" || terms.length === 0) return null;

  const disk = graph.diskStore();
  const probe = disk ? disk.run(new TermProbe(terms, mode !== "word")) : null;
  let acc: Set<FileId> | null = null;
  for (let t = 0; t < terms.length; t++) {
    const tok = terms[t]!;
    let fileSet = new Set<FileId>();
    if (probe) {
      fileSet = probe.postings(t, (id) => disk!.has(id));
    } else if (mode === "word") {
      const files = graph.filesWithTerm(tok);
      if (files) for (const id of files.keys()) fileSet.add(id);
    } else {
      // substring: any dictionary term that contains the token contributes.
      for (const dictTerm of graph.terms()) {
        if (dictTerm.includes(tok)) {
          const files = graph.filesWithTerm(dictTerm);
          if (files) for (const id of files.keys()) fileSet.add(id);
        }
      }
    }
    acc = acc === null ? fileSet : intersect(acc, fileSet);
    if (acc.size === 0) return [];
  }
  return acc === null ? [] : [...acc];
}

// Literal (word/substring) query description, needed to stream long lines.
export interface LiteralQuery {
  query: string;
  mode: "word" | "substring";
  sensitive: boolean;
}

// TriRegex escapes: identity escapes for ASCII punctuation; everything else literal.
function escapeTri(s: string): string {
  return s.replace(/[!-/:-@[-`{-~]/g, "\\$&");
}

const TRI_MAX_MATCHES = 10_000_000;

/**
 * Match a line longer than MAX_REGEX_LINE_LEN IN FULL with TriRegex's single
 * forward pass (non-backtracking, no rewind). Returns hits in UTF-16 columns, or
 * a refusal value — never a silent "no hit".
 */
export function scanLongLine(
  line: string,
  pattern: string,
  ignoreCase: boolean,
  word?: { lead: boolean; trail: boolean },
): { hits: Array<{ col: number; length: number }> } | { refused: { code: string; reason: string } } {
  const compiled = triCompile(pattern, { ignoreCase, budget: { maxPatternLength: Math.max(4096, pattern.length) } });
  if (!compiled.ok) return { refused: { code: compiled.code, reason: compiled.reason } };
  const res = compiled.findAll(line, { spanUnit: "utf16", maxMatches: TRI_MAX_MATCHES });
  if (res.truncated) {
    return { refused: { code: "TPRX-MAXMATCHES", reason: `more than ${TRI_MAX_MATCHES} matches on one line` } };
  }
  const hits: Array<{ col: number; length: number }> = [];
  for (const [start, end] of res.spans) {
    if (word) {
      const before = start > 0 ? String.fromCodePoint(line.codePointAt(start - 1 - (isLowSurrogate(line, start - 1) ? 1 : 0)) ?? 0) : "";
      const after = end < line.length ? String.fromCodePoint(line.codePointAt(end) ?? 0) : "";
      if (word.lead && before !== "" && WORD_CHAR.test(before)) continue;
      if (word.trail && after !== "" && WORD_CHAR.test(after)) continue;
    }
    hits.push({ col: start + 1, length: end - start });
  }
  return { hits };
}

function isLowSurrogate(s: string, i: number): boolean {
  const c = s.charCodeAt(i);
  return c >= 0xdc00 && c <= 0xdfff && i > 0;
}

function scanLiteralLongLine(
  line: string,
  lit: LiteralQuery,
): { hits: Array<{ col: number; length: number }> } | { refused: { code: string; reason: string } } {
  // TriRegex folds ASCII only; JS `iu` folds Unicode. Refuse rather than guess.
  if (!lit.sensitive && /[^\x00-\x7f]/.test(lit.query)) {
    return {
      refused: {
        code: "MYCO-TRI-CASEFOLD",
        reason: "case-insensitive non-ASCII query on an over-long line: TriRegex folds ASCII only",
      },
    };
  }
  const word = lit.mode === "word"
    ? {
      lead: WORD_CHAR.test(lit.query[0] ?? ""),
      trail: WORD_CHAR.test(lit.query[lit.query.length - 1] ?? ""),
    }
    : undefined;
  return scanLongLine(line, escapeTri(lit.query), !lit.sensitive, word);
}

function scanLine(
  line: string,
  matcher: RegExp,
): Array<{ col: number; length: number }> {
  const hits: Array<{ col: number; length: number }> = [];
  // Bound the input to any single exec — the ReDoS input-size guard. Positions in
  // the prefix are identical to the original line, so reported columns stay valid.
  // (Content lines over the cap never reach here: matchFile streams them through
  // TriRegex. Only file-name matching uses this directly.)
  const hay = line.length > MAX_REGEX_LINE_LEN ? line.slice(0, MAX_REGEX_LINE_LEN) : line;
  matcher.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = matcher.exec(hay)) !== null) {
    hits.push({ col: m.index + 1, length: m[0].length });
    if (m[0].length === 0) matcher.lastIndex++; // guard against zero-width loops
  }
  return hits;
}

// Phase 2 for one file: read it and collect line matches.
/** Matches kept per file: enough to fill the limit and to show it was exceeded. */
function keepCap(limit: number): number {
  return Number.isFinite(limit) ? Math.max(1, Math.floor(limit) + 1) : Number.POSITIVE_INFINITY;
}

function appendAll<T>(into: T[], items: T[]): void {
  for (const item of items) into.push(item);
}

async function matchFile(
  absPath: string,
  relPath: string,
  matcher: RegExp,
  context: number,
  loose?: RegExp,
  lit?: LiteralQuery,
  keep = Number.POSITIVE_INFINITY,
  preloaded?: string,
  size = 0,
): Promise<{ hits: Match[]; total: number; excludedByBoundary: boolean; refusals: LongLineRefusal[]; unreadable: boolean }> {
  const out: Match[] = [];
  const refusals: LongLineRefusal[] = [];
  let total = 0;
  let looseHit = false;
  let base = 0;
  // Lines from earlier blocks still needed as context.
  let carry: string[] = [];
  let pendingAfter: Match[] = [];

  const scanBlock = (lines: string[]): void => {
    for (const m of pendingAfter) {
      const need = context - m.after.length;
      for (let k = 0; k < need && k < lines.length; k++) m.after.push(detach(lines[k]!));
    }
    pendingAfter = pendingAfter.filter((m) => m.after.length < context);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i] ?? "";
      let lineHits: Array<{ col: number; length: number }>;
      if (line.length > MAX_REGEX_LINE_LEN && lit !== undefined) {
        const streamed = scanLiteralLongLine(line, lit);
        if ("refused" in streamed) {
          refusals.push({ path: relPath, line: base + i + 1, ...streamed.refused });
          lineHits = scanLine(line, matcher); // prefix only; the refusal marks the result incomplete
        } else {
          lineHits = streamed.hits;
        }
      } else {
        lineHits = scanLine(line, matcher);
      }
      total += lineHits.length;
      if (lineHits.length === 0 || out.length >= keep) continue;
      let before: string[] = [];
      let after: string[] = [];
      if (context > 0) {
        before = lines.slice(Math.max(0, i - context), i).map(detach);
        if (before.length < context && carry.length > 0) before = [...carry.slice(carry.length - Math.min(carry.length, context - before.length)), ...before];
        after = lines.slice(i + 1, i + 1 + context).map(detach);
      }
      const text = detach(line);
      for (const hit of lineHits) {
        if (out.length >= keep) break;
        const m: Match = { path: relPath, line: base + i + 1, col: hit.col, length: hit.length, text, before, after };
        out.push(m);
        if (context > 0 && after.length < context && hit === lineHits[0]) pendingAfter.push(m);
      }
    }
    if (context > 0) carry = [...carry, ...lines.slice(Math.max(0, lines.length - context)).map(detach)].slice(-context);
    base += lines.length;
  };

  try {
    if (preloaded === undefined && size > STREAM_THRESHOLD_BYTES) {
      for await (const block of textBlocks(absPath, bufferConstants.MAX_STRING_LENGTH)) {
        if (loose !== undefined && total === 0 && !looseHit) looseHit = loose.test(block.text);
        const lines = block.text.split("\n");
        if (!block.last) lines.pop();
        scanBlock(lines);
      }
    } else {
      const text = preloaded ?? await fs.readFile(absPath, "utf8");
      if (loose !== undefined) looseHit = loose.test(text);
      scanBlock(text.split("\n"));
    }
  } catch {
    return { hits: [], total: 0, excludedByBoundary: false, refusals: [], unreadable: true };
  }
  const excludedByBoundary = total === 0 && loose !== undefined && looseHit;
  return { hits: out, total, excludedByBoundary, refusals, unreadable: false };
}

async function matchFileRegex(
  absPath: string,
  relPath: string,
  executor: RegexExecutor,
  context: number,
  maxHits: number,
  operationTimeoutMs: number,
  tri?: { pattern: string; ignoreCase: boolean },
  preloaded?: string,
): Promise<{
  hits: Match[];
  regexLinesTruncated: number;
  regexTimedOut: boolean;
  hitLimitReached: boolean;
  refusals: LongLineRefusal[];
  unreadable: boolean;
}> {
  let text: string;
  try {
    text = preloaded ?? await fs.readFile(absPath, "utf8");
  } catch {
    return { hits: [], regexLinesTruncated: 0, regexTimedOut: false, hitLimitReached: false, refusals: [], unreadable: true };
  }
  const lines = text.split("\n");
  const out: Match[] = [];
  const refusals: LongLineRefusal[] = [];
  let regexLinesTruncated = 0;
  const done = (regexTimedOut: boolean, hitLimitReached: boolean) => ({ hits: out, regexLinesTruncated, regexTimedOut, hitLimitReached, refusals, unreadable: false });
  const add = (i: number, hits: Array<{ col: number; length: number }>): void => {
    if (hits.length === 0) return;
    const line = detach(lines[i] ?? "");
    const before = context > 0 ? lines.slice(Math.max(0, i - context), i).map(detach) : [];
    const after = context > 0 ? lines.slice(i + 1, i + 1 + context).map(detach) : [];
    for (const hit of hits) {
      if (out.length >= maxHits) break;
      out.push({ path: relPath, line: i + 1, col: hit.col, length: hit.length, text: line, before, after });
    }
  };
  const apply = (i: number, scanned: RegexScanResult): "timeout" | "limit" | null => {
    if (scanned.lineTruncated) regexLinesTruncated++;
    if (scanned.timedOut) return "timeout";
    add(i, scanned.hits);
    return scanned.hitLimitReached || out.length >= maxHits ? "limit" : null;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    if (line.length > MAX_REGEX_LINE_LEN && tri !== undefined) {
      const streamed = scanLongLine(line, tri.pattern, tri.ignoreCase);
      if (!("refused" in streamed)) {
        add(i, streamed.hits);
        if (out.length >= maxHits) return done(false, true);
        i++;
        continue;
      }
      refusals.push({ path: relPath, line: i + 1, ...streamed.refused });
      const r = apply(i, await executor.scan(line, MAX_REGEX_LINE_LEN, Math.max(1, maxHits - out.length), operationTimeoutMs));
      if (r) return done(r === "timeout", r === "limit");
      i++;
      continue;
    }
    let end = i;
    let chars = 0;
    while (end < lines.length && end - i < REGEX_BATCH_LINES && (end === i || chars < REGEX_BATCH_CHARS)) {
      const len = lines[end]!.length;
      if (len > MAX_REGEX_LINE_LEN && tri !== undefined) break;
      chars += len;
      end++;
    }
    const budget = Math.max(1, maxHits - out.length);
    const batch = await executor.scanBatch(lines.slice(i, end), MAX_REGEX_LINE_LEN, budget, budget, operationTimeoutMs);
    for (let k = 0; k < batch.length; k++) {
      const r = apply(i + k, batch[k]!);
      if (r) return done(r === "timeout", r === "limit");
    }
    i = end;
  }
  return done(false, false);
}

// Rank: files with more hits first, then shorter paths, then alphabetical;
// lines ascending within a file. Keeps the most relevant file at the top.
function rank(matches: Match[], totals?: Map<string, number>): Match[] {
  const perFile = totals ?? new Map<string, number>();
  if (!totals) for (const m of matches) perFile.set(m.path, (perFile.get(m.path) ?? 0) + 1);
  return matches.slice().sort((a, b) => {
    if (a.path !== b.path) {
      const ca = perFile.get(a.path) ?? 0;
      const cb = perFile.get(b.path) ?? 0;
      if (ca !== cb) return cb - ca;
      if (a.path.length !== b.path.length) return a.path.length - b.path.length;
      return a.path < b.path ? -1 : 1;
    }
    if (a.line !== b.line) return a.line - b.line;
    return a.col - b.col;
  });
}

// Filename search: match the query against every indexed path. Path lists are
// small, so a direct scan is fine and keeps behavior obvious.
function searchNames(
  graph: SearchGraph,
  matcher: RegExp,
  limit: number,
  loose?: RegExp,
  pathFilter?: PathFilter,
): SearchResult {
  const matches: Match[] = [];
  let searched = 0;
  let excluded = 0;
  const { kept, excluded: filtered } = applyPathFilter([...graph.files()], pathFilter);
  for (const rec of kept) {
    searched++;
    const nameHits = scanLine(rec.path, matcher);
    if (nameHits.length === 0) {
      if (loose !== undefined && loose.test(rec.path)) excluded++;
      continue;
    }
    for (const hit of nameHits) {
      matches.push({
        path: rec.path,
        line: 0,
        col: hit.col,
        length: hit.length,
        text: rec.path,
        before: [],
        after: [],
      });
    }
  }
  const ranked = matches.sort((a, b) =>
    a.path.length !== b.path.length
      ? a.path.length - b.path.length
      : a.path < b.path
        ? -1
        : 1,
  );
  const matched = new Set(ranked.map((m) => m.path)).size;
  return withUnknown(graph, pathFilter, {
    matches: ranked.slice(0, limit),
    filesSearched: searched,
    filesMatched: matched,
    truncated: ranked.length > limit,
    resultLimitExceeded: ranked.length > limit,
    searchTimeBudgetExceeded: false,
    regexTimedOut: false,
    regexLinesTruncated: 0,
    longLineRefusals: [],
    wordBoundaryExcluded: excluded,
    prunedToZero: false, // name search scans every indexed path — nothing is pruned
    pathFilterExcluded: filtered,
    // Name search already covers the whole index, so "kept nothing" IS "matched
    // nothing anywhere" — no second pass needed to tell the two apart.
    pathFilterMatchedNothing: pathFilter !== undefined && kept.length === 0,
  });
}

async function searchNamesRegex(
  graph: SearchGraph,
  executor: RegexExecutor,
  limit: number,
  pathFilter?: PathFilter,
): Promise<SearchResult> {
  const matches: Match[] = [];
  let searched = 0;
  let resultLimitExceeded = false;
  let searchTimeBudgetExceeded = false;
  let regexTimedOut = false;
  const { kept, excluded: filtered } = applyPathFilter([...graph.files()], pathFilter);
  const startedAt = Date.now();

  outer: for (let at = 0; at < kept.length; at += REGEX_BATCH_LINES) {
    const remaining = SEARCH_TIME_BUDGET_MS - (Date.now() - startedAt);
    if (remaining <= 0) {
      searchTimeBudgetExceeded = true;
      break;
    }
    const chunk = kept.slice(at, at + REGEX_BATCH_LINES);
    const budget = limit + 1 - matches.length;
    const batch = await executor.scanBatch(chunk.map((r) => r.path), MAX_REGEX_LINE_LEN, Math.max(1, budget), budget, Math.min(REGEX_OPERATION_TIME_BUDGET_MS, remaining));
    for (let k = 0; k < batch.length; k++) {
    const rec = chunk[k]!;
    const scanned = batch[k]!;
    searched++;
    if (scanned.timedOut) {
      regexTimedOut = true;
      break outer;
    }
    for (const hit of scanned.hits) {
      matches.push({
        path: rec.path,
        line: 0,
        col: hit.col,
        length: hit.length,
        text: rec.path,
        before: [],
        after: [],
      });
    }
    if (scanned.hitLimitReached || matches.length > limit) {
      resultLimitExceeded = true;
      break outer;
    }
    }
  }

  const ranked = matches.sort((a, b) =>
    a.path.length !== b.path.length
      ? a.path.length - b.path.length
      : a.path < b.path
        ? -1
        : 1,
  );
  return withUnknown(graph, pathFilter, {
    matches: ranked.slice(0, limit),
    filesSearched: searched,
    filesMatched: new Set(ranked.map((m) => m.path)).size,
    truncated: resultLimitExceeded || searchTimeBudgetExceeded || regexTimedOut,
    resultLimitExceeded,
    searchTimeBudgetExceeded,
    regexTimedOut,
    regexLinesTruncated: 0,
    longLineRefusals: [],
    wordBoundaryExcluded: 0,
    prunedToZero: false,
    pathFilterExcluded: filtered,
    pathFilterMatchedNothing: pathFilter !== undefined && kept.length === 0,
  });
}

export async function search(
  root: string,
  graph: SearchGraph,
  query: string,
  opts: SearchOptions,
): Promise<SearchOutcome> {
  if (query === "") return { error: "empty query" };
  if (await isMycomapCacheLocation(root)) return { error: MYCOMAP_CACHE_ERROR };
  if (await isSecretLocation(root)) return { error: SECRET_FILE_ERROR };
  graph = graph.withoutMycomapCache();
  // Refuse known exponential shapes before compilation. This is only a first
  // filter: every accepted raw regex still runs in the killable worker below.
  if (opts.mode === "regex") {
    const verdict = assessRegexSafety(query);
    if (!verdict.safe) return { error: `unsafe regex refused (ReDoS guard): ${verdict.reason}` };
  }
  const sensitive = resolveSensitivity(query, opts.caseSensitive);

  let matcher: RegExp;
  try {
    matcher = buildMatcher(query, opts.mode, sensitive);
  } catch (e) {
    return { error: `invalid ${opts.mode} pattern: ${(e as Error).message}` };
  }

  // Filename search: a leading-dot, slash-free WORD query is an EXTENSION query.
  // Word boundaries can never express ".fungi" against "cold-boot.fungi" — the
  // lookbehind at the dot demands a non-word char, but a stem's last char is a
  // word char, so the dotted query silently under-matches (found in the field:
  // 283/447 .fungi files). "-f .ext" therefore means "path ends with .ext".
  if (
    opts.files &&
    opts.mode === "word" &&
    query.length > 1 &&
    query.startsWith(".") &&
    !query.includes("/")
  ) {
    matcher = new RegExp(`${escapeRegExp(query)}$`, sensitive ? "gu" : "giu");
  }

  // Only word mode can discard a verbatim occurrence, so only word mode needs the probe.
  const loose =
    opts.mode === "word" ? buildLooseProbe(query, sensitive) : undefined;

  if (opts.files) {
    opts.gpu?.note("file-name search runs on the CPU");
    if (opts.mode !== "regex") {
      return searchNames(graph, matcher, opts.limit, loose, opts.pathFilter);
    }
    const executor = new RegexExecutor(query, matcher.flags);
    try {
      return await searchNamesRegex(graph, executor, opts.limit, opts.pathFilter);
    } finally {
      await executor.close();
    }
  }

  const ids = candidates(graph, queryTerms(query), opts.mode);
  // Content-skipped nodes (binary / over-size) are name-indexed only (DESIGN §10).
  // Word/substring prune never sees them (no terms); regex full-scan and empty-
  // term edge cases would — filter so size-cap and binary-as-utf8 cannot reopen.
  const candidateRecords = ids === null
    ? [...graph.files()]
    : ids.map((id) => graph.file(id)).filter((r) => r !== undefined);
  const recordsById = new Map(candidateRecords.map((record) => [record.id, record]));
  if (ids !== null) {
    for (const record of graph.files()) {
      if ((record.omittedOverlongTerms ?? 0) > 0) recordsById.set(record.id, record);
    }
  }
  const unfiltered = [...recordsById.values()]
    .filter((record) => record.contentSkip === undefined);

  // Scope AFTER the prune and BEFORE phase 2, so the filter also saves file reads.
  const { kept: records, excluded: pathExcluded } = applyPathFilter(unfiltered, opts.pathFilter);
  // Does the filter match anything AT ALL in the index? Answered against the whole
  // index rather than this query's candidates, because the two failures need
  // different words: "nothing here matches your query" is a normal result, while
  // "your --in matches no file in this tree" is a broken query dressed as one.
  // Costs one string test per indexed path, and only when --in was passed.
  const filterMatchedNothing =
    opts.pathFilter !== undefined &&
    ![...graph.files()].some((r) => opts.pathFilter?.test(r.path));

  const all: Match[] = [];
  const filesMatched = new Set<string>();
  const unreadablePaths: string[] = [];
  const startedAt = Date.now();
  let budgetExceeded = false;
  let regexTimedOut = false;
  let regexLinesTruncated = 0;
  const longLineRefusals: LongLineRefusal[] = [];
  let resultLimitExceeded = false;
  let searched = 0;
  let excluded = 0;
  const regexExecutor =
    opts.mode === "regex" ? new RegexExecutor(query, matcher.flags) : undefined;
  const totals = new Map<string, number>();
  let totalHits = 0;
  const keep = keepCap(opts.limit);
  // Search runs one bounded block at a time. With the GPU, the block's files
  // are read and prefiltered together, then released before the next block.
  type Ahead = { skip: boolean; text?: string; reject: boolean };
  const ahead = new Map<number, Ahead>();
  let useGpu = false;
  const windowBytes = opts.blockBytes ?? Math.max(1024 * 1024, Math.min(64 * 1024 * 1024, Math.floor((opts.memoryBudgetBytes ?? 1024 * 1024 * 1024) / 32)));
  const windowFiles = opts.blockFiles ?? 2048;
  let blockEnd = 0;
  try {
    if (opts.gpu && records.length > 0) {
      let estimate = 0;
      for (const r of records) estimate += r.size;
      useGpu = await opts.gpu.prepare(gpuFilterFor(query, opts.mode, sensitive), estimate);
    }
    const fill = async (from: number): Promise<void> => {
      ahead.clear();
      const bufs: Buffer[] = [];
      const owners: Ahead[] = [];
      let bytes = 0;
      let j = from;
      for (; j < records.length && (j === from || bytes + records[j]!.size <= windowBytes) && j - from < windowFiles; j++) {
        const rec = records[j]!;
        const abs = path.join(root, rec.path);
        const slot: Ahead = { skip: false, reject: false };
        ahead.set(j, slot);
        if (isSecretPath(rec.path) || await resolvesIntoSecretPath(abs)) { slot.skip = true; continue; }
        if (rec.size > STREAM_THRESHOLD_BYTES) continue; // large files stream on the CPU
        let buf: Buffer;
        try { buf = await fs.readFile(abs); } catch { continue; }
        bytes += buf.length;
        bufs.push(buf);
        owners.push(slot);
      }
      blockEnd = j;
      const mask = await opts.gpu!.scan(bufs);
      if (!mask) useGpu = false;
      bufs.forEach((buf, k) => {
        // Files that may hold an over-long line stay on the CPU so refusals are reported.
        if (mask && !mask[k] && buf.length <= MAX_REGEX_LINE_LEN) owners[k]!.reject = true;
        else owners[k]!.text = buf.toString("utf8");
      });
    };
    for (let idx = 0; idx < records.length; idx++) {
      const rec = records[idx]!;
    if (Date.now() - startedAt > SEARCH_TIME_BUDGET_MS) {
      budgetExceeded = true;
      break;
    }
      if (idx >= blockEnd) {
        ahead.clear();
        if (useGpu) await fill(idx);
        else {
          let bytes = 0;
          blockEnd = idx;
          while (blockEnd < records.length && blockEnd - idx < windowFiles && (blockEnd === idx || bytes + records[blockEnd]!.size <= windowBytes)) bytes += records[blockEnd++]!.size;
        }
      }
      const slot = ahead.get(idx);
      ahead.delete(idx);
      const abs = path.join(root, rec.path);
      if (slot ? slot.skip : isSecretPath(rec.path) || await resolvesIntoSecretPath(abs)) continue;
      searched++;
      if (slot?.reject) continue;
      let hits: Match[];
      let count = 0;
      let excludedByBoundary = false;
      if (regexExecutor !== undefined) {
        const remaining = SEARCH_TIME_BUDGET_MS - (Date.now() - startedAt);
        if (remaining <= 0) {
          budgetExceeded = true;
          break;
        }
        const scanned = await matchFileRegex(
          abs,
          rec.path,
          regexExecutor,
          opts.context,
          Math.max(1, opts.limit + 1 - all.length),
          Math.min(REGEX_OPERATION_TIME_BUDGET_MS, remaining),
          { pattern: query, ignoreCase: !sensitive },
          slot?.text,
        );
        if (scanned.unreadable) unreadablePaths.push(rec.path);
        hits = scanned.hits;
        count = hits.length;
        regexLinesTruncated += scanned.regexLinesTruncated;
        appendAll(longLineRefusals, scanned.refusals);
        if (scanned.regexTimedOut) {
          regexTimedOut = true;
          appendAll(all, hits);
          if (hits.length > 0) { filesMatched.add(rec.path); totals.set(rec.path, count); totalHits += count; }
          break;
        }
        if (scanned.hitLimitReached) resultLimitExceeded = true;
      } else {
        const matchedFile = await matchFile(
          abs,
          rec.path,
          matcher,
          opts.context,
          loose,
          { query, mode: opts.mode as "word" | "substring", sensitive },
          keep,
          slot?.text,
          rec.size,
        );
        hits = matchedFile.hits;
        count = matchedFile.total;
        excludedByBoundary = matchedFile.excludedByBoundary;
        appendAll(longLineRefusals, matchedFile.refusals);
        if (matchedFile.unreadable) unreadablePaths.push(rec.path);
      }
    if (count > 0) {
      filesMatched.add(rec.path);
      totals.set(rec.path, count);
      totalHits += count;
      appendAll(all, hits);
    } else if (excludedByBoundary) {
      excluded++;
    }
      if (resultLimitExceeded || totalHits > opts.limit) {
        resultLimitExceeded = true;
        break;
      }
    }
  } finally {
    if (regexExecutor !== undefined) await regexExecutor.close();
  }

  const ranked = rank(all, totals);
  resultLimitExceeded ||= totalHits > opts.limit;
  return withUnknown(graph, opts.pathFilter, {
    matches: ranked.slice(0, opts.limit),
    filesSearched: searched,
    filesMatched: filesMatched.size,
    truncated:
      resultLimitExceeded ||
      budgetExceeded ||
      regexTimedOut ||
      regexLinesTruncated > 0 ||
      longLineRefusals.length > 0,
    resultLimitExceeded,
    searchTimeBudgetExceeded: budgetExceeded,
    regexTimedOut,
    regexLinesTruncated,
    longLineRefusals,
    wordBoundaryExcluded: excluded,
    // The index pruned to an EMPTY candidate set (multi-term AND with no common
    // file) — surfaced so "(0 searched)" explains itself instead of reading as absence.
    // Measured on `unfiltered`, not `records`: with --in in play, an empty candidate
    // set caused by the FILTER must not be reported as the INDEX having pruned it,
    // or the summary blames the wrong mechanism and sends the user to fix a query
    // that was fine.
    prunedToZero: ids !== null && unfiltered.length === 0,
    pathFilterExcluded: pathExcluded,
    pathFilterMatchedNothing: filterMatchedNothing,
    ...(unreadablePaths.length > 0 ? { unreadablePaths } : {}),
  });
}

// Search a SINGLE file directly, with NO index — used when the path argument is a
// file, not a directory (`myco -s foo path/to/file.ts`). The graph index is
// per-directory (it mkdir's `<root>/.myco`), so a file root previously died with
// `ENOTDIR: not a directory, mkdir <file>`. A lone file needs no prune anyway, so
// read-and-match it directly and reuse the same precise matcher.
export async function searchFile(
  absFile: string,
  query: string,
  opts: SearchOptions,
): Promise<SearchOutcome> {
  if (query === "") return { error: "empty query" };
  if (await isMycomapCacheLocation(absFile)) return { error: MYCOMAP_CACHE_ERROR };
  if (await isSecretLocation(absFile)) return { error: SECRET_FILE_ERROR };
  let fileStat: import("node:fs").Stats;
  try {
    fileStat = await fs.lstat(absFile);
  } catch {
    return { error: "file unavailable" };
  }
  if (fileStat.isSymbolicLink() || !fileStat.isFile()) {
    return { error: "explicit search target must be a regular, non-symlink file" };
  }
  const maxFileSize = opts.maxFileSize ?? Number.POSITIVE_INFINITY;
  if (!Number.isSafeInteger(maxFileSize) && maxFileSize !== Number.POSITIVE_INFINITY) {
    return { error: "invalid direct-file size limit" };
  }
  if (maxFileSize < 0) return { error: "invalid direct-file size limit" };
  if (!opts.files && fileStat.size > maxFileSize) {
    const unknown: UnknownSearchHit = {
      path: path.basename(absFile), size: fileStat.size, type: "UNKNOWN",
      state: "INDEXED_UNKNOWN", reason: "OVERSIZE", thresholdBytes: maxFileSize,
    };
    const result = emptyUnknownResult({
      matches: [], filesSearched: 0, filesMatched: 0, truncated: true,
      resultLimitExceeded: false, searchTimeBudgetExceeded: false,
      regexTimedOut: false, regexLinesTruncated: 0, longLineRefusals: [],
      wordBoundaryExcluded: 0, prunedToZero: false, pathFilterExcluded: 0,
      pathFilterMatchedNothing: false,
    });
    return { ...result, unknown: [unknown], complete: false };
  }
  if (opts.mode === "regex") {
    const verdict = assessRegexSafety(query);
    if (!verdict.safe) return { error: `unsafe regex refused (ReDoS guard): ${verdict.reason}` };
  }
  const sensitive = resolveSensitivity(query, opts.caseSensitive);
  let matcher: RegExp;
  try {
    matcher = buildMatcher(query, opts.mode, sensitive);
  } catch (e) {
    return { error: `invalid ${opts.mode} pattern: ${(e as Error).message}` };
  }
  const loose = opts.mode === "word" ? buildLooseProbe(query, sensitive) : undefined;
  const rel = path.basename(absFile);

  if (opts.files) {
    const hits = scanLine(rel, matcher).map((h) => ({
      path: rel, line: 0, col: h.col, length: h.length, text: rel, before: [], after: [],
    }));
    return emptyUnknownResult({
      matches: hits.slice(0, opts.limit),
      filesSearched: 1,
      filesMatched: hits.length > 0 ? 1 : 0,
      truncated: hits.length > opts.limit,
      resultLimitExceeded: hits.length > opts.limit,
      searchTimeBudgetExceeded: false,
      regexTimedOut: false,
      regexLinesTruncated: 0,
    longLineRefusals: [],
      wordBoundaryExcluded: hits.length === 0 && loose !== undefined && loose.test(rel) ? 1 : 0,
      prunedToZero: false, // single-file search has no index to prune
      // --in scopes a tree; an explicit single-file target IS the scope. The CLI
      // refuses the combination rather than silently ignoring the flag.
      pathFilterExcluded: 0,
      pathFilterMatchedNothing: false,
    });
  }

  opts.gpu?.note("single-file search runs on the CPU");
  let hits: Match[];
  let excludedByBoundary = false;
  let regexTimedOut = false;
  let regexLinesTruncated = 0;
  const longLineRefusals: LongLineRefusal[] = [];
  let resultLimitExceeded = false;
  const unreadablePaths: string[] = [];
  if (opts.mode === "regex") {
    const executor = new RegexExecutor(query, matcher.flags);
    try {
      const scanned = await matchFileRegex(
        absFile,
        rel,
        executor,
        opts.context,
        Math.max(1, opts.limit + 1),
        REGEX_OPERATION_TIME_BUDGET_MS,
        { pattern: query, ignoreCase: !sensitive },
      );
      if (scanned.unreadable) unreadablePaths.push(rel);
      hits = scanned.hits;
      regexTimedOut = scanned.regexTimedOut;
      regexLinesTruncated = scanned.regexLinesTruncated;
      appendAll(longLineRefusals, scanned.refusals);
      resultLimitExceeded = scanned.hitLimitReached;
    } finally {
      await executor.close();
    }
  } else {
    const matchedFile = await matchFile(absFile, rel, matcher, opts.context, loose, {
      query,
      mode: opts.mode as "word" | "substring",
      sensitive,
    }, keepCap(opts.limit), undefined, fileStat.size);
    if (matchedFile.unreadable) unreadablePaths.push(rel);
    hits = matchedFile.hits;
    excludedByBoundary = matchedFile.excludedByBoundary;
    appendAll(longLineRefusals, matchedFile.refusals);
  }
  const ranked = rank(hits);
  resultLimitExceeded ||= ranked.length > opts.limit;
  return emptyUnknownResult({
    matches: ranked.slice(0, opts.limit),
    filesSearched: 1,
    filesMatched: hits.length > 0 ? 1 : 0,
    truncated: resultLimitExceeded || regexTimedOut || regexLinesTruncated > 0 || longLineRefusals.length > 0,
    resultLimitExceeded,
    searchTimeBudgetExceeded: false,
    regexTimedOut,
    regexLinesTruncated,
    longLineRefusals,
    wordBoundaryExcluded: excludedByBoundary ? 1 : 0,
    prunedToZero: false, // single-file search has no index to prune
    pathFilterExcluded: 0,
    pathFilterMatchedNothing: false,
    ...(unreadablePaths.length > 0 ? { unreadablePaths } : {}),
  });
}
