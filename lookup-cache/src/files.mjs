import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { isProjectCacheName, isProjectCacheLocation, excludedLocations, within } from "../../project-cache/src/exclusions.mjs";

export const CACHE_DIR = ".lookup-cache";
export const DURABLE_DIR = ".lookup-cache-pending";
export const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
export const slash = (p) => p.split(path.sep).join("/");
export const normPath = (p) => process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
export function inside(root, p) {
  const r = normPath(root), x = normPath(p);
  const rel = path.relative(r, x);
  return rel === "" || (!rel.startsWith(".." + path.sep) && rel !== ".." && !path.isAbsolute(rel));
}

const SKIP_DIRS = new Set([
  ".git", ".myco", ".mycomap", CACHE_DIR, ".lookupcache", DURABLE_DIR, ".docgen", "node_modules", ".worktrees",
  "key", "keys", "key-custody", "private-keys", "private_keys", "secrets", "wallets",
  ".ssh", ".aws", ".gnupg", "gdpr-agent", ".claude"
]);

export function blockedSegment(segment) {
  if (isProjectCacheName(segment)) return true;
  const s = segment.toLowerCase().replace(/[. ]+$/, "");
  if (SKIP_DIRS.has(s)) return true;
  if (s.startsWith(".env") || s.includes(".cookie") || /^cookies?(?:\.|$)/.test(s)) return true;
  if (s === "bitcoin.conf" || s.startsWith("receiving.local")) return true;
  if (/wallet|private[-_ .]?keys?|seed[-_ .]?phrases?|seed[-_ .]?words?|mnemonic/.test(s)) return true;
  if (/^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519)(?:\.|$)/.test(s)) return true;
  if (/\.(?:pem|key|p12|pfx|jks|keystore|kdbx)$/.test(s)) return true;
  if (/^(?:credentials|secrets?)(?:\..*)?$/.test(s)) return true;
  if (s.includes(":") || s.includes("\0")) return true;
  return false;
}
export function blocked(rel) {
  return rel.replace(/\\/g, "/").split("/").some(blockedSegment);
}

const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AKIA[0-9A-Z]{16}|sk-[A-Za-z0-9_-]{32,})\b/g,
  /\b(?:password|passwd|api[_-]?key|client[_-]?secret|access[_-]?token|secret[_-]?key)\s*[:=]\s*["']?[^\s"'<>]{8,}/gi
];
export function hasSecret(text) {
  return SECRET_PATTERNS.some((re) => { re.lastIndex = 0; const yes = re.test(text); re.lastIndex = 0; return yes; });
}
export function redact(text) {
  let out = String(text);
  for (const re of SECRET_PATTERNS) { re.lastIndex = 0; out = out.replace(re, "[REDACTED]"); re.lastIndex = 0; }
  return out;
}

export function rootOf(p) {
  const abs = path.resolve(p);
  const st = fs.lstatSync(abs);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error("Root must be a real directory, not a link");
  const real = fs.realpathSync(abs);
  if (isProjectCacheLocation(real)) throw new Error("Project cache storage is excluded");
  return real;
}

// Reject every symlink or junction, including links that remain inside the root.
export function checkedPath(root, rel, memo = new Map()) {
  if (typeof rel === "string" && excludedLocations().some((c) => within(c, path.resolve(root, rel)))) throw new Error("Project cache storage is excluded");
  if (typeof rel !== "string" || !rel || path.isAbsolute(rel) || /^[A-Za-z]:/.test(rel) || rel.startsWith("/") || rel.startsWith("\\"))
    throw new Error("Unsafe relative path");
  const parts = rel.replace(/\\/g, "/").split("/");
  if (parts.some((p) => !p || p === "." || p === ".." || blockedSegment(p))) throw new Error("Excluded or unsafe path");
  let cur = root;
  for (let i = 0; i < parts.length; i++) {
    cur = path.join(cur, parts[i]);
    if (i < parts.length - 1 && memo.get(cur) === true) continue;
    const st = fs.lstatSync(cur);
    if (st.isSymbolicLink()) throw new Error("Linked path excluded");
    if (i < parts.length - 1) {
      if (!st.isDirectory()) throw new Error("Not a directory");
      memo.set(cur, true);
    } else if (!st.isFile()) throw new Error("Not a regular file");
  }
  return cur;
}

export const MAX_FILE = 16 * 1024 * 1024;
export function readSafe(root, rel, memo = new Map(), max = MAX_FILE) {
  const p = checkedPath(root, rel, memo);
  const before = fs.lstatSync(p);
  if (before.isSymbolicLink() || !before.isFile()) throw new Error("Unsafe file");
  if (before.nlink > 1) throw new Error("Hard-linked file excluded");
  if (before.size > max) throw new Error("File exceeds size limit");
  const fd = fs.openSync(p, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.ino !== before.ino || st.dev !== before.dev) throw new Error("File changed while opening");
    const buf = fs.readFileSync(fd);
    const after = fs.fstatSync(fd);
    if (buf.length > max || st.size !== after.size || st.mtimeMs !== after.mtimeMs) throw new Error("File changed while reading");
    return buf;
  } finally { fs.closeSync(fd); }
}

export function walk(root, opts = {}) {
  if (isProjectCacheLocation(root)) throw new Error("Project cache storage is excluded");
  const projectCaches = excludedLocations();
  const files = [];
  const skipped = { links: 0, errors: 0 };
  function visit(dir, rel) {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
    catch (e) {
      if (!rel) throw e;
      skipped.errors++;
      return;
    }
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const e of entries) {
      const r = rel ? rel + "/" + e.name : e.name;
      if (blockedSegment(e.name)) continue;
      if (projectCaches.some((c) => within(c, path.join(dir, e.name)))) continue;
      if (opts.excludePrivate && isPrivate(r)) continue;
      if (e.isSymbolicLink()) { skipped.links++; continue; }
      if (e.isDirectory()) {
        if (opts.skipDir && opts.skipDir(r, e.name)) continue;
        visit(path.join(dir, e.name), r);
      } else if (e.isFile() && (!opts.accept || opts.accept(r))) files.push(r);
    }
  }
  visit(root, "");
  return { files, skipped };
}
export function isPrivate(rel) {
  return /(?:^|\/)private(?:\/|$)/i.test(rel) || /[-_]PRIVATE\.md$/i.test(rel);
}

export function assertNoLinks(abs) {
  const resolved = path.resolve(abs);
  const parsed = path.parse(resolved);
  let cur = parsed.root;
  for (const part of resolved.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    cur = path.join(cur, part);
    try {
      if (fs.lstatSync(cur).isSymbolicLink()) throw new Error("Storage path contains a link");
    } catch (e) {
      if (e.code === "ENOENT") return;
      throw e;
    }
  }
}

export function ensureDir(dir) {
  assertNoLinks(dir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  assertNoLinks(dir);
}

export function atomicWrite(file, data) {
  ensureDir(path.dirname(file));
  assertNoLinks(file);
  const tmp = file + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
  let fd;
  try {
    fd = fs.openSync(tmp, "wx", 0o600);
    fs.writeFileSync(fd, data, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    fs.renameSync(tmp, file);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
}

export function readJson(file, fallback = undefined) {
  assertNoLinks(file);
  let text;
  try { text = fs.readFileSync(file, "utf8"); }
  catch (e) { if (e.code === "ENOENT" && fallback !== undefined) return fallback; throw e; }
  return JSON.parse(text);
}

export function saveSealed(file, data) {
  const body = JSON.stringify(data);
  atomicWrite(file, JSON.stringify({ sha256: sha(body), data }) + "\n");
}
export function loadSealed(file) {
  try {
    const obj = readJson(file);
    if (!obj || obj.sha256 !== sha(JSON.stringify(obj.data))) return null;
    return obj.data;
  } catch { return null; }
}

export function withLock(dir, fn) {
  ensureDir(dir);
  const lock = path.join(dir, ".lock");
  assertNoLinks(lock);
  let fd;
  try { fd = fs.openSync(lock, "wx", 0o600); }
  catch (e) {
    if (e.code === "EEXIST") throw new Error("Lookup cache is locked by another process. If no process is running, remove the .lock file in its storage directory.");
    throw e;
  }
  try {
    fs.writeFileSync(fd, String(process.pid) + "\n");
    return fn();
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

export function prepareStorage(home, protectedRoots = []) {
  home = path.resolve(home);
  if (path.basename(home).toLowerCase() !== CACHE_DIR) throw new Error("Storage directory must be named .lookup-cache");
  assertNoLinks(home);
  for (const root of protectedRoots) {
    if (inside(root, home) || inside(home, root)) throw new Error("Storage must be separate from source repositories");
  }
  if (fs.existsSync(home)) {
    const names = fs.readdirSync(home);
    if (names.length && !names.includes(".lookup-cache-owner")) throw new Error("Refusing to use an existing directory not owned by Lookup cache");
  }
  ensureDir(home);
  const marker = path.join(home, ".lookup-cache-owner");
  if (!fs.existsSync(marker)) atomicWrite(marker, "Lookup cache storage. Rebuildable cache; durable data is in the sibling .lookup-cache-pending directory.\n");
  for (const name of [".gitignore", ".mycoignore"]) {
    const p = path.join(home, name);
    assertNoLinks(p);
    if (!fs.existsSync(p) || fs.readFileSync(p, "utf8") !== "*\n") atomicWrite(p, "*\n");
  }
  return home;
}
