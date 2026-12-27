// Path validation, secret filtering and atomic storage.
import fs from "node:fs";
import * as path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { blockedSegment, hasSecret } from "../../lookup-cache/src/files.mjs";
import { sensitive } from "../../docgen/src/index.mjs";
import { hasPrivateKey, redact as docRedact } from "../../docgen/src/extract.mjs";
import { isProjectCacheName, within, norm } from "./exclusions.mjs";

export const sha = (data) => createHash("sha256").update(data).digest("hex");
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const MAX_FILE = 2 * 1024 * 1024;

export function lstat(p) {
  try { return fs.lstatSync(p); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
}

export function noLinks(abs) {
  const resolved = path.resolve(abs);
  const root = path.parse(resolved).root;
  let cur = root;
  for (const part of resolved.slice(root.length).split(path.sep).filter(Boolean)) {
    cur = path.join(cur, part);
    const st = lstat(cur);
    if (!st) break;
    if (st.isSymbolicLink()) throw new Error("Refusing symbolic link or junction: " + cur);
  }
  return resolved;
}

export function userPath(input) {
  if (typeof input !== "string" || !input.trim()) throw new Error("Path must be a non-empty string");
  if (/[\u0000-\u001f\u007f]/.test(input)) throw new Error("Path contains control characters");
  if (/^[\\/]{2}/.test(input)) throw new Error("Network and device paths are not allowed");
  const parts = input.split(/[\\/]/);
  if (parts.includes("..")) throw new Error("Path traversal is not allowed: " + input);
  if (process.platform === "win32") {
    if (/^[A-Za-z]:/.test(input) && !/^[A-Za-z]:[\\/]/.test(input)) throw new Error("Drive-relative paths are not allowed");
    if (/^[\\/]/.test(input)) throw new Error("Use a full drive path on Windows");
    const rest = input.replace(/^[A-Za-z]:/, "");
    for (const p of rest.split(/[\\/]/).filter(Boolean)) {
      if (p === ".") continue;
      if (/[<>:"|?*]/.test(p) || /[. ]$/.test(p) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(p))
        throw new Error("Unsafe Windows path: " + input);
    }
  }
  const abs = path.resolve(input);
  noLinks(abs);
  return abs;
}

export function validRel(rel) {
  if (typeof rel !== "string" || !rel || rel.length > 4096 || /[\\\u0000-\u001f\u007f:]/.test(rel) || rel.startsWith("/")) return false;
  return rel.split("/").every((s) => s && s !== "." && s !== ".." && !/[. ]$/.test(s));
}

export const SKIP_DIRS = new Set([
  ".git", ".hg", ".svn", ".myco", ".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending",
  ".project-cache", ".project-cache-config", ".codebase-memory", ".worktrees", ".next", ".nuxt", ".cache", ".turbo",
  ".venv", "venv", "__pycache__", "node_modules", "dist", "build", "out", "target", "coverage",
  "archive", "archives", "archive-ts-packages", "evidence", ".superpowers", ".git",
]);

export function secretSegment(segment) {
  const s = String(segment).toLowerCase().replace(/[. ]+$/, "");
  if (blockedSegment(segment) || sensitive(segment) || isProjectCacheName(segment)) return true;
  if (s.startsWith(".env") || s.includes(".env.") || s.endsWith(".env") || s.includes(".cookie")) return true;
  if (/^(?:\.ssh|\.aws|\.gnupg|keys|wallets|secrets|gdpr-agent|\.myco)$/.test(s)) return true;
  if (/^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519)(?:\.|$)/.test(s)) return true;
  if (/^(?:\.npmrc|\.pypirc|\.netrc|bitcoin\.conf|receiving\.local)$/.test(s)) return true;
  if (/[-_]private\.md$/i.test(s) || s === "private") return true;
  return false;
}

export function excludedRel(rel) {
  if (!validRel(rel)) return true;
  const parts = rel.split("/");
  return parts.some((s) => secretSegment(s)) || parts.slice(0, -1).some((s) => SKIP_DIRS.has(s.toLowerCase()));
}

const EXTRA_SECRETS = [
  /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{20,})\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /https?:\/\/[^\s/@:]+:[^\s/@]+@/i,
  /\b(?:password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|secret[_-]?key|private[_-]?key|seed[_-]?phrase|mnemonic)\s*["']?\s*[:=]\s*["'][^"'\r\n]{8,}["']/i,
  /\bBearer\s+[A-Za-z0-9._~+/-]{20,}/i,
];

export function containsSecret(text) {
  return hasPrivateKey(text) || hasSecret(text) || EXTRA_SECRETS.some((re) => re.test(text)) || docRedact(text) !== text;
}

export function clean(text, max = 240) {
  const s = String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

export function sourcePath(root, rel, memo = null) {
  if (!validRel(rel) || excludedRel(rel)) throw new Error("Excluded or unsafe source path");
  let cur = root;
  const parts = rel.split("/");
  for (let i = 0; i < parts.length; i++) {
    cur = path.join(cur, parts[i]);
    if (i < parts.length - 1 && memo?.has(cur)) continue;
    const st = fs.lstatSync(cur);
    if (st.isSymbolicLink()) throw new Error("Refusing symbolic link or junction");
    if (i < parts.length - 1) {
      if (!st.isDirectory()) throw new Error("Source parent is not a directory");
      memo?.add(cur);
    } else if (!st.isFile() || st.nlink > 1) throw new Error("Refusing non-regular or hard-linked file");
  }
  if (!within(root, cur)) throw new Error("Source path escapes project root");
  return cur;
}

export function readBounded(file, max = MAX_FILE) {
  const before = fs.lstatSync(file);
  if (!before.isFile() || before.isSymbolicLink() || before.nlink > 1) throw new Error("Refusing non-regular, linked or hard-linked file: " + file);
  if (before.size > max) throw new Error("File exceeds size limit: " + file);
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.ino !== before.ino || st.dev !== before.dev || st.nlink > 1) throw new Error("File changed while opening: " + file);
    const buf = fs.readFileSync(fd);
    const after = fs.fstatSync(fd);
    const last = fs.lstatSync(file);
    if (buf.length > max || st.size !== after.size || st.mtimeMs !== after.mtimeMs || st.ctimeMs !== after.ctimeMs ||
        last.isSymbolicLink() || last.ino !== st.ino || last.dev !== st.dev)
      throw new Error("File changed while reading: " + file);
    return buf;
  } finally { fs.closeSync(fd); }
}

export function readSource(root, rel, memo = null) {
  const file = sourcePath(root, rel, memo);
  const buf = readBounded(file);
  const real = fs.realpathSync.native(file);
  if (norm(real) !== norm(file) || !within(root, real)) throw new Error("Source path changed or escapes project root: " + rel);
  return buf;
}

export function atomicWrite(file, data) {
  noLinks(file);
  const existing = lstat(file);
  if (existing && (!existing.isFile() || existing.nlink > 1)) throw new Error("Refusing unsafe output file: " + file);
  const dir = path.dirname(file);
  const temp = path.join(dir, ".project-cache-" + randomBytes(8).toString("hex") + ".tmp");
  let fd;
  let created = false;
  try {
    fd = fs.openSync(temp, "wx", 0o600);
    created = true;
    fs.writeFileSync(fd, data, "utf8");
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    noLinks(file);
    fs.renameSync(temp, file);
    created = false;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (created) {
      try { fs.unlinkSync(temp); } catch (e) { if (e.code !== "ENOENT") throw e; }
    }
  }
}
