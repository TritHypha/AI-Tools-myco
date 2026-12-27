// cache.mjs — Safe, self-ignoring storage for generated .mycomap caches.
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { randomUUID } from "node:crypto";

async function lstatOrNull(p) {
  try {
    return await fs.lstat(p);
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

export function validToken(token) {
  return typeof token === "string" && token.length > 0 && token !== "." && token !== ".." &&
    !/[\/\\:\0]/.test(token);
}

export async function assertCachePath(indexDir, target = indexDir, kind = "directory") {
  const rel = path.relative(indexDir, target);
  if (rel.startsWith("..") || path.isAbsolute(rel)) throw new Error("Cache path escapes .mycomap");
  const parts = rel ? rel.split(path.sep) : [];
  let current = indexDir;
  for (let i = -1; i < parts.length; i++) {
    if (i >= 0) current = path.join(current, parts[i]);
    const st = await lstatOrNull(current);
    if (!st) continue;
    if (st.isSymbolicLink()) throw new Error("Refusing symbolic link in .mycomap cache");
    const last = i === parts.length - 1;
    if (last && kind === "file") {
      if (!st.isFile()) throw new Error("Cache file is not a regular file");
    } else if (!st.isDirectory()) {
      throw new Error("Cache directory is not a directory");
    }
  }
}

export async function ensureCache(indexDir) {
  await assertCachePath(indexDir);
  await fs.mkdir(indexDir, { recursive: true });
  await assertCachePath(indexDir);
  const ignore = path.join(indexDir, ".gitignore");
  await assertCachePath(indexDir, ignore, "file");
  let existing = null;
  try {
    existing = await fs.readFile(ignore, "utf8");
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  if (existing === null) {
    await fs.writeFile(ignore, "*\n", { encoding: "utf8", flag: "wx" });
  } else {
    const lines = existing.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines[lines.length - 1] !== "*") {
      await atomicWrite(indexDir, ignore, existing + (existing.endsWith("\n") || !existing ? "" : "\n") + "*\n");
    }
  }
  const targets = path.join(indexDir, "targets");
  await assertCachePath(indexDir, targets);
  await fs.mkdir(targets, { recursive: true });
}

export async function stageWrite(indexDir, target, content) {
  await assertCachePath(indexDir, target, "file");
  await fs.mkdir(path.dirname(target), { recursive: true });
  await assertCachePath(indexDir, target, "file");
  const temp = target + "." + process.pid + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(temp, content, { encoding: "utf8", flag: "wx" });
  } catch (err) {
    await fs.unlink(temp).catch(() => {});
    throw err;
  }
  return { temp, target };
}

export async function commitWrite(indexDir, staged) {
  await assertCachePath(indexDir, staged.target, "file");
  await fs.rename(staged.temp, staged.target);
}

export async function atomicWrite(indexDir, target, content) {
  const staged = await stageWrite(indexDir, target, content);
  try {
    await commitWrite(indexDir, staged);
  } catch (err) {
    await fs.unlink(staged.temp).catch(() => {});
    throw err;
  }
}

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code !== "ESRCH";
  }
}

export async function withCacheLock(indexDir, fn, timeoutMs = 15000) {
  await ensureCache(indexDir);
  const lock = path.join(indexDir, "refresh.lock");
  const owner = JSON.stringify({ pid: process.pid, id: randomUUID() }) + "\n";
  const start = Date.now();
  for (;;) {
    await assertCachePath(indexDir, lock, "file");
    try {
      const h = await fs.open(lock, "wx");
      try {
        await h.writeFile(owner, "utf8");
      } finally {
        await h.close();
      }
      break;
    } catch (err) {
      if (err.code !== "EEXIST") throw err;
    }
    try {
      const raw = await fs.readFile(lock, "utf8");
      let info = null;
      try { info = JSON.parse(raw); } catch {}
      const st = await fs.lstat(lock);
      if ((info && !alive(info.pid)) || (!info && Date.now() - st.mtimeMs > 60000)) {
        if ((await fs.readFile(lock, "utf8")) === raw) await fs.unlink(lock);
        continue;
      }
    } catch (err) {
      if (err.code === "ENOENT") continue;
      throw err;
    }
    if (Date.now() - start >= timeoutMs) throw new Error("Another mycomap refresh is still running");
    await new Promise((r) => setTimeout(r, 100));
  }
  try {
    return await fn();
  } finally {
    try {
      if ((await fs.readFile(lock, "utf8")) === owner) await fs.unlink(lock);
    } catch {}
  }
}

export function savedSettings(manifest) {
  if (!manifest) return { branches: true, worktrees: true, branch: null, worktree: null };
  if (manifest.settings && typeof manifest.settings === "object") {
    const s = manifest.settings;
    return {
      branches: s.branches === true,
      worktrees: s.worktrees === true,
      branch: typeof s.branch === "string" ? s.branch : null,
      worktree: typeof s.worktree === "string" ? s.worktree : null,
    };
  }
  const targets = manifest.targets || [];
  return {
    branches: targets.some((t) => t.plane === "Y"),
    worktrees: targets.some((t) => t.plane === "Z"),
    branch: null,
    worktree: null,
  };
}


// Publish staged files together as far as possible, restoring earlier files if a write fails.
export async function publishWrites(indexDir, staged) {
  const applied = [];
  try {
    for (const item of staged) {
      await assertCachePath(indexDir, item.target, "file");
      const existing = await lstatOrNull(item.target);
      let backup = null;
      if (existing) {
        backup = item.target + "." + process.pid + "." + randomUUID() + ".bak";
        try {
          await fs.link(item.target, backup);
        } catch {
          await fs.copyFile(item.target, backup, fs.constants.COPYFILE_EXCL);
        }
      }
      try {
        await commitWrite(indexDir, item);
      } catch (err) {
        if (backup) await fs.unlink(backup).catch(() => {});
        throw err;
      }
      applied.push({ target: item.target, backup });
    }
  } catch (err) {
    for (const item of applied.reverse()) {
      try {
        if (item.backup) await fs.rename(item.backup, item.target);
        else await fs.unlink(item.target);
      } catch (restoreErr) {
        err.message += "; could not restore cache file: " + restoreErr.message;
      }
    }
    throw err;
  } finally {
    for (const item of staged) await fs.unlink(item.temp).catch(() => {});
  }
  for (const item of applied) {
    if (item.backup) await fs.unlink(item.backup).catch(() => {});
  }
}
