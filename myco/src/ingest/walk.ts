// walk.ts — enumerate candidate files under a root.
//
// The walk is metadata-only: it returns (path, mtime, size) and never reads
// content. The indexer decides what to actually read, so an incremental
// re-index can skip unchanged files entirely.
//
// Ignore handling is a *practical subset* of .gitignore, chosen to be
// predictable rather than bug-for-bug compatible (see DESIGN.md):
//   - a pattern with no "/"     -> basename glob, matched at any depth
//   - a leading "/"             -> anchored to the ignore file's directory
//   - another pattern containing "/" -> path prefix, anchored at that directory
//   - a trailing "/"            -> directory-only
//   - a leading "!"             -> negate (un-ignore); last match wins
//   - "*" and "?" are globs; "**" and other advanced forms are NOT supported.
//
// NESTED ignore files are honoured: descending into a directory that carries its
// own .gitignore / .mycoignore loads those rules SCOPED to that subtree (a rule
// from `sub/.gitignore` only matches paths under `sub/`). Before this, only the
// root ignore file was read, so a subproject's own build-output ignore (e.g. a
// Rust `dss-host/.gitignore` with `/target`) was silently violated and its
// cargo `target/` tree — thousands of build artefacts — got indexed, bloating
// the index and the incremental refresh (the 28k-file timeout, owner 2026-07-25).

import { execFileSync } from "node:child_process";
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { MYCOMAP_CACHE_DIR, assertNotMycomapCacheLocation, isMycomapCachePath, isMycomapCacheSegment } from "../util/mycomap-cache.ts";
import { assertNotSecretLocation, isSecretPath, isSecretSegment } from "../util/secret-files.ts";
import { isConfiguredProjectCache, projectCacheLocations } from "../util/project-cache.ts";

export interface FileMeta {
  relPath: string; // POSIX, relative to root
  absPath: string;
  mtimeMs: number;
  size: number;
  /**
   * When set, the file is still *listed* so the name index can see it, but
   * content must not be read (DESIGN §10). Still named in `skippedLarge` so the
   * size-cap remains a loud coverage report.
   */
  contentSkip?: "large";
}

export interface WalkOptions {
  maxFileSize: number; // bytes; larger files are skipped
  useGitignore: boolean;
  // Descend into vendored-dependency dirs (node_modules). Default false: at an
  // un-gitted root nothing ignores them, so a hub-level index drowns in vendored
  // trees (field report 2026-07-25). Skips are REPORTED via `skippedVendored`,
  // never silent — the "no silent caps" contract (DESIGN §8/§10).
  includeVendored?: boolean;
  // Index git-TRACKED files even when a .gitignore rule matches them (default
  // true). A tracked file is part of the repo whatever .gitignore says, so leaving
  // it out was a silent coverage gap. Each such file is REPORTED via the
  // `trackedIgnored` out-param. A .mycoignore rule still wins: it is an explicit
  // myco choice, not a git one. Untracked files under an ignored dir stay out.
  // (Folded from the parallel Work-driver slice wd-f62bd880.)
  includeTrackedIgnored?: boolean;
}

interface Rule {
  glob: string;
  dirOnly: boolean;
  negate: boolean;
  basename: boolean; // no-slash rule -> test the basename, else the full path
  base: string; // relDir of the ignore file that declared this rule ("" = root); scopes it to that subtree
  source: "myco" | "git"; // .mycoignore rules always win; .gitignore rules yield to git-tracked files
}

// Directories we never descend into, regardless of ignore files.
const ALWAYS_SKIP = new Set([".git", ".myco", MYCOMAP_CACHE_DIR]);

// Vendored-dependency dirs: skipped BY DEFAULT (overridable via includeVendored),
// and always counted so the skip is visible. Unlike ALWAYS_SKIP (infrastructure,
// silent), a vendored skip is a coverage cap the user must be able to see and lift.
const VENDORED_SKIP = new Set(["node_modules"]);

const MAX_IGNORE_PATTERN_LENGTH = 4096;
const MAX_GLOB_OPERATIONS_PER_PATH = 5_000;

function globMatches(glob: string, target: string, budget: { remaining: number }): boolean {
  let patternIndex = 0;
  let targetIndex = 0;
  let lastStar = -1;
  let retryTarget = -1;
  while (targetIndex < target.length) {
    if (--budget.remaining < 0) throw new Error("MYCO-GLOB-BUDGET: ignore glob matching exceeded its fixed work budget");
    const token = glob[patternIndex];
    const char = target[targetIndex];
    if (token === "?" && char !== "/" || token !== undefined && token !== "*" && token === char) {
      patternIndex++;
      targetIndex++;
    } else if (token === "*") {
      lastStar = patternIndex++;
      retryTarget = targetIndex;
    } else if (lastStar >= 0 && target[retryTarget + 1] !== "/") {
      patternIndex = lastStar + 1;
      targetIndex = ++retryTarget;
    } else {
      return false;
    }
  }
  while (glob[patternIndex] === "*") patternIndex++;
  return patternIndex === glob.length;
}

function parseIgnore(text: string, base: string, source: "myco" | "git" = "git"): Rule[] {
  const rules: Rule[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#")) continue;
    let body = line;
    const negate = body.startsWith("!");
    if (negate) body = body.slice(1);
    const dirOnly = body.endsWith("/");
    if (dirOnly) body = body.slice(0, -1);
    const anchored = body.startsWith("/");
    if (anchored) body = body.slice(1);
    // A leading `**/` means "at any depth" — strip it so the remainder matches by
    // basename (git's very common `**/build/`, `**/.fungi-cache/`, `**/node_modules/`
    // idiom). This is the one `**` form worth honouring; deeper mid-path `**` stays
    // unsupported (documented) — but silently missing `**/x` was indexing build caches
    // a correct .gitignore already excluded (owner 2026-07-25, the .fungi-cache case).
    if (body.startsWith("**/")) body = body.slice(3);
    if (body === "") continue;
    const basename = !anchored && !body.includes("/");
    if (body.length > MAX_IGNORE_PATTERN_LENGTH) {
      throw new Error(`MYCO-IGNORE-PATTERN-LIMIT: ignore pattern exceeds ${MAX_IGNORE_PATTERN_LENGTH} characters`);
    }
    rules.push({ glob: body, dirOnly, negate, basename, base, source });
  }
  return rules;
}

async function readIfPresent(file: string): Promise<string> {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return "";
  }
}

// Load the ignore rules declared IN a single directory (`.mycoignore` + `.gitignore`),
// scoped to that directory's subtree via `relDir`. `fileNames` is the dir's own file
// listing, so we only read an ignore file that is actually present (no failing reads
// per directory). Returns [] when the directory carries none.
async function loadDirRules(
  absDir: string,
  relDir: string,
  useGitignore: boolean,
  fileNames: Set<string>,
): Promise<Rule[]> {
  const rules: Rule[] = [];
  if (fileNames.has(".mycoignore")) {
    const text = await readIfPresent(path.join(absDir, ".mycoignore"));
    if (text.trim() !== "") rules.push(...parseIgnore(text, relDir, "myco"));
  }
  if (useGitignore && fileNames.has(".gitignore")) {
    const text = await readIfPresent(path.join(absDir, ".gitignore"));
    if (text.trim() !== "") rules.push(...parseIgnore(text, relDir, "git"));
  }
  return rules;
}

// Returns true when `relPath` (a POSIX path, relative to the walk root) should be
// ignored. `isDir` lets directory-only rules apply, and lets a matched directory
// prune the descent. A rule from a nested ignore file (`r.base !== ""`) only applies
// within its own subtree, and is tested against the path RELATIVE to that base.
function isIgnored(rules: Rule[], relPath: string, isDir: boolean): boolean {
  let ignored = false;
  const budget = { remaining: MAX_GLOB_OPERATIONS_PER_PATH };
  for (const r of rules) {
    if (r.dirOnly && !isDir) continue;
    let sub = relPath;
    if (r.base !== "") {
      if (relPath !== r.base && !relPath.startsWith(r.base + "/")) continue;
      sub = relPath.slice(r.base.length + 1);
    }
    const target = r.basename ? sub.slice(sub.lastIndexOf("/") + 1) : sub;
    if (globMatches(r.glob, target, budget)) ignored = !r.negate;
  }
  return ignored;
}

// Paths git TRACKS under `root` (POSIX, root-relative; `git ls-files -z`, so
// names with spaces, quotes, newlines or unicode arrive verbatim). A tracked file
// is part of the repo whatever .gitignore says, so it must be indexed — the
// 2026-10-28 gap. Returns undefined when `root` is not in a git work tree or git
// is unavailable; the walk then behaves exactly as before (ignore rules only).
export function gitTrackedPaths(root: string): Set<string> | undefined {
  let out: Buffer;
  try {
    out = execFileSync("git", ["-C", root, "ls-files", "-z", "--cached", "--"], {
      encoding: "buffer",
      maxBuffer: 1024 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
  } catch {
    return undefined;
  }
  const tracked = new Set<string>();
  for (const p of out.toString("utf8").split("\0")) if (p !== "" && !isMycomapCachePath(p) && !isSecretPath(p)) tracked.add(p);
  return tracked;
}

// Every ancestor directory of a tracked path, so the walk knows which ignored
// directories still hold tracked files and must be descended (tracked-only).
function trackedAncestors(tracked: Set<string>): Set<string> {
  const dirs = new Set<string>();
  for (const p of tracked) {
    let i = p.lastIndexOf("/");
    while (i > 0) {
      const d = p.slice(0, i);
      if (dirs.has(d)) break;
      dirs.add(d);
      i = d.lastIndexOf("/");
    }
  }
  return dirs;
}

// Walk `root` breadth-unspecified, yielding every file that survives the ignore
// rules and the size cap. Symlinks are not followed (avoids cycles and escapes);
// each one is named in `skippedSymlinks` so the gap is visible (MYCO-HARD-1).
export async function walk(
  root: string,
  opts: WalkOptions,
  skippedLarge?: string[], // out: paths skipped for exceeding maxFileSize — reported, never silent
  skippedVendored?: string[], // out: vendored dirs (node_modules) pruned by default — reported, never silent
  trackedIgnored?: string[], // out: git-tracked files a .gitignore rule matched, indexed anyway and reported
  skippedSymlinks?: string[], // out: symlinks (and junctions) never followed - reported, never silent (MYCO-HARD-1)
): Promise<FileMeta[]> {
  await assertNotMycomapCacheLocation(root);
  await assertNotSecretLocation(root);
  const projectCaches = projectCacheLocations();
  const rootStat = await fs.lstat(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error("MYCO-SYMLINK_ROOT: search root must be a physical directory");
  }
  const out: FileMeta[] = [];
  const keepTracked = opts.useGitignore && opts.includeTrackedIgnored !== false;
  const tracked = keepTracked ? gitTrackedPaths(root) : undefined;
  const trackedDirs = tracked ? trackedAncestors(tracked) : new Set<string>();
  const mycoOnly = (rules: Rule[]): Rule[] => rules.filter((r) => r.source === "myco");

  // `trackedOnly`: this directory is ignored but holds git-tracked paths, so it is
  // descended ONLY for those — untracked ignored content stays ignored.
  async function recur(
    absDir: string,
    relDir: string,
    inherited: Rule[],
    trackedOnly = false,
  ): Promise<void> {
    let entries: import("node:fs").Dirent[];
    try {
      entries = await fs.readdir(absDir, { withFileTypes: true });
    } catch {
      return; // unreadable dir — skip rather than crash the whole index
    }
    // Stack this directory's own ignore file(s) onto the inherited (ancestor) rules,
    // scoped to this subtree — so a subproject's build-output ignore is honoured.
    const fileNames = new Set(
      entries.filter((e) => e.isFile()).map((e) => e.name),
    );
    const local = await loadDirRules(absDir, relDir, opts.useGitignore, fileNames);
    const rules = local.length === 0 ? inherited : inherited.concat(local);

    for (const ent of entries) {
      const rel = relDir === "" ? ent.name : `${relDir}/${ent.name}`;
      if (isMycomapCacheSegment(ent.name) || isSecretSegment(ent.name)) continue;
      if (isConfiguredProjectCache(path.join(absDir, ent.name), projectCaches)) continue;
      if (ent.isSymbolicLink()) {
        // Never followed (cycles, escapes out of the root), but no longer silent:
        // a link's target content is not in the index, and the report says so.
        if (!isIgnored(mycoOnly(rules), rel, false)) skippedSymlinks?.push(rel);
        continue;
      }
      if (ent.isDirectory()) {
        if (ALWAYS_SKIP.has(ent.name)) continue;
        if (VENDORED_SKIP.has(ent.name) && !opts.includeVendored) {
          skippedVendored?.push(rel); // a pruned vendored tree must be visible, not silent
          continue;
        }
        if (isIgnored(mycoOnly(rules), rel, true)) continue;
        const dirIgnored = trackedOnly || isIgnored(rules, rel, true);
        if (dirIgnored && !trackedDirs.has(rel)) continue;
        await recur(path.join(absDir, ent.name), rel, rules, dirIgnored);
      } else if (ent.isFile()) {
        if (isIgnored(mycoOnly(rules), rel, false)) continue;
        if (trackedOnly || isIgnored(rules, rel, false)) {
          if (!tracked?.has(rel)) continue;
          trackedIgnored?.push(rel); // indexed although .gitignore matches: reported, never silent
        }
        let st: import("node:fs").Stats;
        try {
          // lstat, not stat: if the entry was swapped for a symlink after readdir,
          // refuse it instead of following the link out of the root.
          st = await fs.lstat(path.join(absDir, ent.name));
        } catch {
          continue;
        }
        if (st.isSymbolicLink() || !st.isFile()) {
          skippedSymlinks?.push(rel);
          continue;
        }
        if (st.size > opts.maxFileSize) {
          skippedLarge?.push(rel); // a bounded coverage cap must be visible, not silent
          // Still emit a meta so the indexer can name-index the path (DESIGN §10).
          // Content is never read for these; contentSkip="large" is the contract.
          out.push({
            relPath: rel,
            absPath: path.join(absDir, ent.name),
            mtimeMs: st.mtimeMs,
            size: st.size,
            contentSkip: "large",
          });
          continue;
        }
        out.push({
          relPath: rel,
          absPath: path.join(absDir, ent.name),
          mtimeMs: st.mtimeMs,
          size: st.size,
        });
      }
    }
  }

  await recur(root, "", []);
  return out;
}
