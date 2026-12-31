// planes.mjs — Multi-plane discovery and read-only enumeration:
//   X = working tree (current project directory on disk)
//   Y = local Git branches (read directly from Git objects via ls-tree + cat-file, NEVER checked out)
//   Z = Git worktrees (discovered via git worktree list --porcelain, read on disk including uncommitted files)

import { detectMoves } from "./moved-files.mjs";
import { isProjectCacheLocation, excludedLocations, within } from "../../project-cache/src/exclusions.mjs";
import { execFile, spawn } from "node:child_process";
import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import * as path from "node:path";
import {
  DEFAULT_MAX_FILE_BYTES,
  SKIP_DIRS,
  SKIP_FILES,
  compileGitignoreRules,
  isCachePath,
  encodeToken,
  isBinaryExtension,
  isInsideRoot,
  looksBinaryBuffer,
  secretSkipReason,
  sha256Hex,
  toPosix,
} from "./security.mjs";

export function runGit(cwd, args) {
  return new Promise((resolve) => {
    execFile(
      "git",
      ["--no-optional-locks", "-c", "core.quotePath=false", "-c", "core.fsmonitor=false", "-C", cwd, ...args],
      { maxBuffer: 64 * 1024 * 1024, encoding: "utf8", windowsHide: true },
      (error, stdout, stderr) => {
        const code = error ? (typeof error.code === "number" ? error.code : 128) : 0;
        resolve({ code, stdout: stdout || "", stderr: String(stderr || "") });
      },
    );
  });
}

export async function detectGitTop(rootDir) {
  const r = await runGit(rootDir, ["rev-parse", "--show-toplevel"]);
  if (r.code !== 0 || !r.stdout.trim()) return null;
  return path.resolve(r.stdout.trim());
}

/**
 * Discover X (working tree), Y (all local branches), and Z (all worktrees).
 */
export async function discoverPlanes(rootDir, opts = {}) {
  const absRoot = path.resolve(rootDir);
  if (isProjectCacheLocation(absRoot)) throw new Error("Project cache storage is excluded");
  const topInfo = await runGit(absRoot, ["rev-parse", "--show-toplevel"]);
  const gitTop = topInfo.code === 0 && topInfo.stdout.trim() ? path.resolve(topInfo.stdout.trim()) : null;

  const planes = [];
  const errors = [];

  if (!gitTop) {
    planes.push({
      plane: "X",
      kind: "working",
      id: "working",
      name: "working-tree",
      token: "working__root",
      branch: null,
      worktree: absRoot,
      commit: null,
      isPrimary: true,
    });
    return { isGit: false, gitTop: null, primaryBranch: null, planes, errors };
  }

  // Use the selected project, even when its Git repository contains siblings.
  const projectPath = path.relative(await fs.realpath(gitTop), await fs.realpath(absRoot));
  if (path.isAbsolute(projectPath) || projectPath.split(path.sep).includes("..")) {
    throw new Error("Selected project resolves outside the Git working tree");
  }
  // Current HEAD info for X
  const [headRef, headSha] = await Promise.all([
    runGit(absRoot, ["rev-parse", "--abbrev-ref", "HEAD"]),
    runGit(absRoot, ["rev-parse", "--short=12", "HEAD"]),
  ]);
  const currentBranch = headRef.code === 0 ? headRef.stdout.trim() : "DETACHED";
  const currentCommit = headSha.code === 0 ? headSha.stdout.trim() : "";

  planes.push({
    plane: "X",
    kind: "working",
    id: "X:working",
    name: currentBranch === "HEAD" ? "DETACHED" : currentBranch,
    token: "working__" + encodeToken(currentBranch || "head"),
    branch: currentBranch === "HEAD" ? "DETACHED" : currentBranch,
    worktree: absRoot,
    commit: currentCommit,
    isPrimary: true,
  });

  if (opts.branches === false && opts.worktrees === false) {
    return { isGit: true, gitTop, primaryBranch: opts.primaryBranch || currentBranch, planes, errors };
  }

  // Discover Y: all local branches (refs/heads/*)
  const br = opts.branches === false ? { code: 0, stdout: "", stderr: "" } : await runGit(gitTop, [
    "for-each-ref",
    "--format=%(refname:short)%09%(objectname:short=12)%09%(objectname)",
    "refs/heads",
  ]);
  const branchNames = [];
  if (br.code === 0) {
    for (const line of br.stdout.split(/\r?\n/)) {
      if (!line.trim()) continue;
      const [name, shortSha, fullSha] = line.split("\t");
      if (!name || !fullSha) continue;
      branchNames.push(name);
      planes.push({
        plane: "Y",
        kind: "branch",
        id: "Y:" + name,
        name,
        token: "branch__" + encodeToken(name),
        branch: name,
        worktree: null,
        commit: shortSha,
        fullCommit: fullSha,
        projectPath: toPosix(projectPath),
        isPrimary: name === "main" || name === "master",
      });
    }
  } else {
    errors.push("Failed to enumerate local branches: " + br.stderr.trim());
  }

  const primaryBranch = branchNames.includes("main")
    ? "main"
    : branchNames.includes("master")
      ? "master"
      : currentBranch;

  // Discover Z: all Git worktrees (excluding the exact root already captured as X)
  const wt = opts.worktrees === false ? { code: 0, stdout: "", stderr: "" } : await runGit(gitTop, ["worktree", "list", "--porcelain"]);
  if (wt.code === 0) {
    const blocks = wt.stdout.split(/\r?\n\r?\n/).filter((b) => b.trim());
    const normRoot = await fs.realpath(gitTop);
    for (const block of blocks) {
      let wtPath = null;
      let wtHead = "";
      let wtBranch = "DETACHED";
      let isBare = false;
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith("worktree ")) wtPath = line.slice("worktree ".length).trim();
        else if (line.startsWith("HEAD ")) wtHead = line.slice("HEAD ".length).trim().slice(0, 12);
        else if (line.startsWith("branch ")) wtBranch = line.slice("branch ".length).trim().replace(/^refs\/heads\//, "");
        else if (line === "bare") isBare = true;
      }
      if (!wtPath || isBare) continue;
      const resolvedWt = path.resolve(wtPath);
      const wtReal = await fs.realpath(resolvedWt).catch(() => null);
      if (wtReal && !path.relative(normRoot, wtReal)) continue; // Already indexed as X
      const selectedRoot = path.join(resolvedWt, projectPath);
      if (projectPath) {
        if (!wtReal) { errors.push("Unavailable worktree: " + wtPath); continue; }
        // A linked checkout can predate this project entirely.
        try { await fs.lstat(selectedRoot); }
        catch (err) { if (err.code === "ENOENT") continue; throw err; }
        const selected = await isInsideRoot(wtReal, selectedRoot);
        if (!selected.ok || path.relative(wtReal, selected.resolved) !== projectPath ||
            !(await fs.stat(selected.resolved)).isDirectory()) {
          errors.push("Missing or redirected project in worktree: " + selectedRoot);
          continue;
        }
      }
      planes.push({
        plane: "Z",
        kind: "worktree",
        id: "Z:" + resolvedWt,
        name: path.basename(resolvedWt) + " (" + wtBranch + ")",
        token: "worktree__" + encodeToken(resolvedWt),
        branch: wtBranch,
        worktree: selectedRoot,
        commit: wtHead,
        isPrimary: false,
      });
    }
  } else {
    errors.push("Failed to enumerate worktrees: " + wt.stderr.trim());
  }

  return { isGit: true, gitTop, primaryBranch, planes, errors };
}

/**
 * Detect uncommitted / untracked files in a disk worktree (read-only git status).
 */
export async function getUncommittedSet(dirPath, strict = false) {
  const r = await runGit(dirPath, ["status", "--porcelain", "-z", "--untracked-files=all", "--", "."]);
  const set = new Set();
  if (strict && r.code !== 0) throw new Error("git status failed: " + (r.stderr.trim() || "unknown error"));
  if (r.code !== 0 || !r.stdout) return set;
  const prefixInfo = await runGit(dirPath, ["rev-parse", "--show-prefix"]);
  if (prefixInfo.code !== 0) throw new Error("Cannot resolve the project prefix");
  const prefix = prefixInfo.stdout.replace(/\r?\n$/, "");
  const entries = r.stdout.split("\0");
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || entry.length < 4) continue;
    const status = entry.slice(0, 2);
    const filePath = toPosix(entry.slice(3));
    if (filePath && filePath.startsWith(prefix)) set.add(filePath.slice(prefix.length));
    if (status[0] === "R" || status[0] === "C") i++; // skip old path
  }
  return set;
}

/**
 * Walk a disk directory (X or Z) read-only, enforcing secret exclusions,
 * symlink containment, .gitignore, binary skip, and max file size.
 */
export async function walkDiskPlane(dirPath, opts = {}) {
  const maxBytes = opts.maxBytes || DEFAULT_MAX_FILE_BYTES;
  const skipped = {
    secret: 0,
    binary: 0,
    oversize: 0,
    symlinkOutside: 0,
    ignored: 0,
    unreadable: 0,
  };
  const skippedSamples = [];
  const files = [];
  const ignoreFingerprint = createHash("sha256");
  const ignoreFiles = [];

  let rootReal;
  try {
    rootReal = await fs.realpath(dirPath);
  } catch (err) {
    return { files, skipped, skippedSamples, error: "Cannot access directory: " + err.message };
  }

  if (isProjectCacheLocation(rootReal)) return { files, skipped, skippedSamples, error: "Project cache storage is excluded" };
  const projectCaches = excludedLocations();
  const uncommittedPromise = opts.isGit ? getUncommittedSet(rootReal, opts.strict) : Promise.resolve(new Set());
  // Attach a handler immediately so a concurrent walk failure cannot leave an unhandled rejection.
  uncommittedPromise.catch(() => {});

  let active = 0;
  const queue = [];
  function limit(fn) {
    return new Promise((resolve, reject) => {
      const run = () => {
        active++;
        Promise.resolve().then(fn).then(resolve, reject).finally(() => {
          active--;
          const next = queue.shift();
          if (next) next();
        });
      };
      if (active < 48) run();
      else queue.push(run);
    });
  }

  const sample = (p, reason) => {
    if (skippedSamples.length < 30) skippedSamples.push({ path: p, reason });
  };

  async function visit(absDir, relDir, parentRules) {
    let entries;
    try {
      entries = await limit(() => fs.readdir(absDir, { withFileTypes: true }));
    } catch (err) {
      skipped.unreadable++;
      if (opts.strict) throw new Error("Cannot read directory " + (relDir || ".") + ": " + err.code);
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));

    let rules = parentRules;
    const ignoreEntry = entries.find((e) => e.name === ".gitignore");
    if (ignoreEntry && ignoreEntry.isFile()) {
      const ignorePath = path.join(absDir, ".gitignore");
      try {
        const st = await limit(() => fs.lstat(ignorePath));
        if (st.isFile() && st.size <= DEFAULT_MAX_FILE_BYTES) {
          const gi = await limit(() => fs.readFile(ignorePath, "utf8"));
          rules = [...parentRules, { base: relDir, decide: compileGitignoreRules(gi) }];
          ignoreFiles.push((relDir ? relDir + "/" : "") + ".gitignore\0" + sha256Hex(gi));
        } else if (opts.strict) {
          throw new Error("Cannot safely read ignore file in " + (relDir || "."));
        }
      } catch (err) {
        if (opts.strict) throw err;
      }
    }

    const isIgnored = (relPosix, isDir) => {
      let ignored = false;
      for (const r of rules) {
        const local = r.base ? relPosix.slice(r.base.length + 1) : relPosix;
        const decision = r.decide(local, isDir);
        if (decision !== undefined) ignored = decision;
      }
      return ignored;
    };

    const tasks = [];
    const localFiles = [];
    for (const ent of entries) {
      const relPosix = relDir ? relDir + "/" + ent.name : ent.name;
      const absPath = path.join(absDir, ent.name);

      if (isCachePath(relPosix) || projectCaches.some((c) => within(c, absPath))) {
        skipped.ignored++;
        continue;
      }

      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name) || SKIP_DIRS.has(ent.name.toLowerCase())) {
          skipped.ignored++;
          continue;
        }
        if (isIgnored(relPosix, true)) {
          skipped.ignored++;
          continue;
        }
        tasks.push(visit(absPath, relPosix, rules));
        continue;
      }

      const handleFile = async () => {
        if (ent.isSymbolicLink()) {
          const inside = await limit(() => isInsideRoot(rootReal, absPath));
          if (!inside.ok) {
            skipped.symlinkOutside++;
            sample(relPosix, inside.reason);
            return;
          }
          const resolvedRel = toPosix(path.relative(rootReal, inside.resolved));
          const resolvedParts = resolvedRel.split("/");
          if (
            secretSkipReason(resolvedRel) ||
            isCachePath(resolvedRel) || projectCaches.some((c) => within(c, inside.resolved)) ||
            resolvedParts.slice(0, -1).some((seg) => SKIP_DIRS.has(seg.toLowerCase()))
          ) {
            skipped.secret++;
            sample(relPosix, "symlink-to-excluded-path");
            return;
          }
          try {
            const st = await limit(() => fs.stat(inside.resolved));
            if (!st.isFile()) return;
          } catch {
            skipped.unreadable++;
            return;
          }
        } else if (!ent.isFile()) {
          return;
        }

        if (SKIP_FILES.has(ent.name) || SKIP_FILES.has(ent.name.toLowerCase())) {
          skipped.ignored++;
          return;
        }

        const secReason = secretSkipReason(relPosix);
        if (secReason) {
          skipped.secret++;
          sample(relPosix, secReason);
          return;
        }

        if (isIgnored(relPosix, false)) {
          skipped.ignored++;
          return;
        }

        const wasm = relPosix.toLowerCase().endsWith(".wasm");
        if (isBinaryExtension(relPosix) && !wasm) {
          skipped.binary++;
          return;
        }

        let st;
        try {
          st = await limit(() => fs.stat(absPath));
        } catch (err) {
          skipped.unreadable++;
          if (opts.strict) throw new Error("Cannot inspect file " + relPosix + ": " + err.code);
          return;
        }

        if (wasm) {
          localFiles.push({ path: relPosix, absPath, size: st.size, mtimeMs: st.mtimeMs, ctimeMs: st.ctimeMs, artifact: true });
          return;
        }
        if (st.size > maxBytes) {
          skipped.oversize++;
          sample(relPosix, "oversize:" + st.size);
          return;
        }
        localFiles.push({
          path: relPosix,
          absPath,
          size: st.size,
          mtimeMs: st.mtimeMs,
          ctimeMs: st.ctimeMs,
        });
      };
      tasks.push(handleFile());
    }

    const results = await Promise.allSettled(tasks);
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    for (const f of localFiles) files.push(f);
  }

  await visit(rootReal, "", []);
  const uncommitted = await uncommittedPromise;
  files.sort((a, b) => a.path.localeCompare(b.path));
  for (const f of files) f.uncommitted = uncommitted.has(f.path);
  ignoreFiles.sort();
  for (const item of ignoreFiles) ignoreFingerprint.update(item + "\0");
  return { files, skipped, skippedSamples, error: null, ignoreFingerprint: ignoreFingerprint.digest("hex") };
}

/**
 * Enumerate & read a Git branch (Y) directly from Git objects WITHOUT checking it out.
 * Uses git ls-tree -r -z + git cat-file --batch.
 */
export async function readBranchPlane(gitTop, commitSha, opts = {}) {
  const maxBytes = opts.maxBytes || DEFAULT_MAX_FILE_BYTES;
  const skipped = {
    secret: 0,
    binary: 0,
    oversize: 0,
    symlinkOutside: 0,
    ignored: 0,
    unreadable: 0,
  };
  const skippedSamples = [];

  const ls = await runGit(gitTop, ["ls-tree", "-r", "-l", "-z", commitSha]);
  if (ls.code !== 0) {
    return { blobs: [], skipped, skippedSamples, error: "git ls-tree failed: " + ls.stderr.trim() };
  }

  const candidates = [];
  const artifacts = [];
  const projectCaches = excludedLocations();
  for (const rec of ls.stdout.split("\0")) {
    if (!rec) continue;
    const tabIdx = rec.indexOf("\t");
    if (tabIdx < 0) continue;
    const meta = rec.slice(0, tabIdx).trim().split(/\s+/);
    const relPosix = toPosix(rec.slice(tabIdx + 1));
    const mode = meta[0];
    const objType = meta[1];
    const oid = meta[2];
    const size = Number.parseInt(meta[3], 10);

    if (objType !== "blob" || mode === "120000") continue; // skip trees & symlinks

    if (isCachePath(relPosix) || projectCaches.some((c) => within(c, path.join(gitTop, relPosix)))) {
      skipped.ignored++;
      continue;
    }

    // Check SKIP_DIRS segments
    const parts = relPosix.split("/");
    if (parts.slice(0, -1).some((seg) => SKIP_DIRS.has(seg) || SKIP_DIRS.has(seg.toLowerCase()))) {
      skipped.ignored++;
      continue;
    }

    const secReason = secretSkipReason(relPosix);
    if (secReason) {
      skipped.secret++;
      if (skippedSamples.length < 30) skippedSamples.push({ path: relPosix, reason: secReason });
      continue;
    }

    if (isBinaryExtension(relPosix)) {
      if (relPosix.toLowerCase().endsWith(".wasm")) {
        artifacts.push({ path: relPosix, oid, size: Number.isFinite(size) ? size : 0, artifact: true });
        continue;
      }
      skipped.binary++;
      continue;
    }

    if (!Number.isFinite(size) || size > maxBytes) {
      skipped.oversize++;
      if (skippedSamples.length < 30) skippedSamples.push({ path: relPosix, reason: "oversize:" + size });
      continue;
    }

    candidates.push({ path: relPosix, oid, size });
  }

  // With onBlob, contents are consumed in bounded batches and never all held at once.
  if (opts.onBlob) {
    const limit = opts.batchBytes || 16 * 1024 * 1024;
    for (let i = 0; i < candidates.length;) {
      let j = i, bytes = 0;
      while (j < candidates.length && (j === i || (bytes + candidates[j].size <= limit && j - i < (opts.batchFiles || 2048)))) bytes += candidates[j++].size;
      const batch = await batchReadGitBlobs(gitTop, candidates.slice(i, j), skipped);
      for (let k = 0; k < batch.length; k++) { opts.onBlob(batch[k]); batch[k] = null; }
      i = j;
    }
    for (const a of artifacts) opts.onBlob(a);
    return { blobs: [], skipped, skippedSamples, error: null };
  }
  if (candidates.length === 0) {
    return { blobs: artifacts, skipped, skippedSamples, error: null };
  }

  // Batch read all candidate blobs via one git cat-file --batch process
  const blobs = await batchReadGitBlobs(gitTop, candidates, skipped);
  return { blobs: [...blobs, ...artifacts], skipped, skippedSamples, error: null };
}

function batchReadGitBlobs(gitTop, candidates, skipped) {
  return new Promise((resolve) => {
    const child = spawn("git", ["-C", gitTop, "cat-file", "--batch"], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const chunks = [];
    child.stdout.on("data", (d) => chunks.push(d));
    child.on("error", () => resolve([]));
    child.stdin.on("error", () => {});
    child.on("close", () => {
      const buf = Buffer.concat(chunks);
      const results = [];
      let offset = 0;
      for (const cand of candidates) {
        const nl = buf.indexOf(0x0a, offset);
        if (nl < 0) break;
        const header = buf.slice(offset, nl).toString("utf8");
        offset = nl + 1;
        if (header.endsWith(" missing")) {
          skipped.unreadable++;
          continue;
        }
        const parts = header.split(" ");
        const byteLen = Number.parseInt(parts[2], 10);
        if (!Number.isFinite(byteLen) || offset + byteLen > buf.length) {
          skipped.unreadable++;
          break;
        }
        const body = buf.slice(offset, offset + byteLen);
        offset += byteLen + 1; // trailing LF after blob
        if (looksBinaryBuffer(body)) {
          skipped.binary++;
          continue;
        }
        results.push({
          path: cand.path,
          oid: cand.oid,
          size: byteLen,
          sha256: sha256Hex(body),
          content: body.toString("utf8"),
        });
      }
      resolve(results);
    });

    const input = candidates.map((c) => c.oid).join("\n") + "\n";
    child.stdin.end(input);
  });
}

/**
 * Compare two target index objects (e.g. main vs a branch or worktree).
 */
export function compareTargets(targetA, targetB) {
  const mapA = new Map(targetA.files.map((f) => [f.path, f]));
  const mapB = new Map(targetB.files.map((f) => [f.path, f]));

  let onlyInA = [];
  let onlyInB = [];
  const changed = [];

  for (const [p, fa] of mapA) {
    const fb = mapB.get(p);
    if (!fb) {
      onlyInA.push({ path: p, category: fa.primaryCategory, status: fa.status, wiring: fa.wiring });
    } else if (fa.sha256 !== fb.sha256) {
      const symsA = new Set((fa.symbols || []).map((s) => s.name));
      const symsB = new Set((fb.symbols || []).map((s) => s.name));
      const addedSymbols = [...symsB].filter((s) => !symsA.has(s)).slice(0, 15);
      const removedSymbols = [...symsA].filter((s) => !symsB.has(s)).slice(0, 15);
      changed.push({
        path: p,
        categoryA: fa.primaryCategory,
        categoryB: fb.primaryCategory,
        statusA: fa.status,
        statusB: fb.status,
        wiringA: fa.wiring,
        wiringB: fb.wiring,
        addedSymbols,
        removedSymbols,
      });
    }
  }
  for (const [p, fb] of mapB) {
    if (!mapA.has(p)) {
      onlyInB.push({
        path: p,
        category: fb.primaryCategory,
        status: fb.status,
        wiring: fb.wiring,
        uncommitted: Boolean(fb.uncommitted),
      });
    }
  }

  const moves = detectMoves(
    onlyInA.map((f) => mapA.get(f.path)),
    onlyInB.map((f) => mapB.get(f.path)),
  );
  const movedFrom = new Set(moves.moved.map((m) => m.from));
  const movedTo = new Set(moves.moved.map((m) => m.to));
  const unchanged = mapA.size - onlyInA.length - changed.length;
  onlyInA = onlyInA.filter((f) => !movedFrom.has(f.path));
  onlyInB = onlyInB.filter((f) => !movedTo.has(f.path));

  return {
    targetA: { plane: targetA.plane, name: targetA.name, branch: targetA.branch, commit: targetA.commit },
    targetB: { plane: targetB.plane, name: targetB.name, branch: targetB.branch, commit: targetB.commit },
    summary: {
      onlyInA: onlyInA.length,
      onlyInB: onlyInB.length,
      changed: changed.length,
      unchanged,
      moved: moves.moved.length,
      movedFolders: moves.movedFolders.length,
      ambiguousMoves: moves.ambiguousMoves.length,
    },
    onlyInA,
    onlyInB,
    changed,
    movedFolders: moves.movedFolders,
    moved: moves.moved,
    ambiguousMoves: moves.ambiguousMoves,
  };
}
