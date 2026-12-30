// security.mjs — Zero-trust path hygiene, secret exclusions, symlink containment,
// gitignore matching, and reversible collision-free target tokens.

import { promises as fs } from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { isProjectCacheName } from "../../project-cache/src/exclusions.mjs";

export const DEFAULT_MAX_FILE_BYTES = 1024 * 1024; // 1 MiB

// Directories never descended into (both performance and safety).
export const SKIP_FILES = new Set([
  ".git",
  ".ds_store",
  "thumbs.db",
]);

export const SKIP_DIRS = new Set([
  ".git",
  ".myco",
  ".myco-hub", ".myco-records",
  ".mycomap",
  ".project-cache",
  ".project-cache-config",
  ".docgen",
  ".lookup-cache",
  ".lookupcache",
  ".lookup-cache-pending",
  ".codebase-memory",
  ".worktrees",
  ".next",
  ".nuxt",
  ".cache",
  ".turbo",
  ".venv",
  "venv",
  "__pycache__",
  "node_modules",
  "dist",
  "build",
  "out",
  "target",
  "coverage",
  "keys",
  "gdpr-agent",
  "backups",
]);

// Binary extensions skipped without reading content.
export const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".svgz",
  ".pdf", ".zip", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".7z", ".rar", ".zst",
  ".exe", ".dll", ".so", ".dylib", ".bin", ".obj", ".o", ".a", ".lib", ".pdb",
  ".wasm", ".pyc", ".pyo", ".class", ".jar", ".war",
  ".mp3", ".mp4", ".wav", ".ogg", ".flac", ".avi", ".mov", ".mkv", ".webm",
  ".ttf", ".otf", ".woff", ".woff2", ".eot",
  ".sqlite", ".sqlite3", ".db", ".db-wal", ".db-shm", ".ldb",
  ".pt", ".pth", ".onnx", ".safetensors", ".gguf",
  ".lnk", ".dat",
]);

// Secret / sensitive path patterns — NEVER read, NEVER hash, NEVER index.
const SECRET_BASENAME_PATTERNS = [
  /^\.env(\..*)?$/i,
  /\.env$/i,
  /^\.cookie$/i,
  /^bitcoin\.conf$/i,
  /^receiving\.local$/i,
  /^wallet\.dat$/i,
  /wallet.*\.(json|dat|bak|key)$/i,
  /seed[-_.]?phrase/i,
  /private[-_.]?key/i,
  /id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/i,
  /\.(pem|key|p12|pfx|jks|keystore|kdbx)$/i,
  /^credentials(\.json)?$/i,
  /^secrets?\.(json|ya?ml|toml|txt|env)$/i,
];

const SECRET_DIR_SEGMENTS = new Set([
  "keys",
  "gdpr-agent",
  ".ssh",
  ".gnupg",
]);

export function toPosix(relPath) {
  return relPath.replace(/\\/g, "/").replace(/^\.\//, "");
}

/**
 * Returns a skip reason if the relative path is secret/off-limits, or null if allowed.
 */
export function secretSkipReason(relPath) {
  const posix = toPosix(relPath);
  const parts = posix.split("/");
  for (let i = 0; i < parts.length - 1; i++) {
    if (SECRET_DIR_SEGMENTS.has(parts[i].toLowerCase())) {
      return "secret-directory";
    }
  }
  const base = parts[parts.length - 1] || "";
  if (posix === ".myco/index.json" || posix.endsWith("/.myco/index.json")) {
    return "off-limits-myco-index";
  }
  for (const re of SECRET_BASENAME_PATTERNS) {
    if (re.test(base)) return "secret-file";
  }
  return null;
}

export function isBinaryExtension(relPath) {
  const ext = path.extname(relPath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

export function looksBinaryBuffer(buf) {
  const len = Math.min(buf.length, 4096);
  for (let i = 0; i < len; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

/**
 * Verify that candidatePath resolves inside rootReal (blocks symlink escapes).
 */
export async function isInsideRoot(rootReal, candidatePath) {
  try {
    const resolved = await fs.realpath(candidatePath);
    const rel = path.relative(rootReal, resolved);
    if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
      return { ok: true, resolved };
    }
    return { ok: false, reason: "symlink-outside-root" };
  } catch {
    return { ok: false, reason: "unreadable-path" };
  }
}

/**
 * Lightweight .gitignore matcher for root-level ignore rules.
 */
export function compileGitignoreRules(content) {
  const rules = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const negated = line.startsWith("!");
    let pat = negated ? line.slice(1) : line;
    const dirOnly = pat.endsWith("/");
    if (dirOnly) pat = pat.slice(0, -1);
    const anchored = pat.startsWith("/");
    if (anchored) pat = pat.slice(1);
    const hasSlash = pat.includes("/");
    const escaped = pat
      .replace(/[.+^$()|[\]\\]/g, "\\$&")
      .replace(/\*\*/g, "<<<GLOBSTAR>>>")
      .replace(/\*/g, "[^/]*")
      .replace(/\?/g, "[^/]")
      .replace(/<<<GLOBSTAR>>>/g, ".*");
    const re = anchored || hasSlash
      ? new RegExp("^" + escaped + "(/.*)?$")
      : new RegExp("(^|/)" + escaped + "(/.*)?$");
    rules.push({ negated, dirOnly, re });
  }
  return function decide(relPosix, isDir = false) {
    let decision;
    for (const r of rules) {
      if (r.re.test(relPosix)) decision = !r.negated;
    }
    return decision;
  };
}

export function compileGitignore(content) {
  const decide = compileGitignoreRules(content);
  return (relPosix, isDir = false) => decide(relPosix, isDir) === true;
}

const GENERATED_DIRS = new Set([".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending"]);

export function isCachePath(relPath) {
  return toPosix(String(relPath)).split("/").some((part) => {
    const n = part.toLowerCase().split(":")[0].replace(/[. ]+$/, "");
    return GENERATED_DIRS.has(n) || isProjectCacheName(n);
  });
}

/**
 * Reversible, collision-free folder token (matching Myco's encodeToken discipline).
 */
const TOKEN_KEEP = /^[a-z0-9._-]$/;
const MAX_TOKEN = 160;

export function encodeToken(raw) {
  let out = "";
  for (const byte of Buffer.from(raw, "utf8")) {
    const ch = String.fromCharCode(byte);
    out += byte < 0x80 && TOKEN_KEEP.test(ch)
      ? ch
      : "%" + byte.toString(16).toUpperCase().padStart(2, "0");
  }
  if (out === "") return "%00empty";
  if (/^\.+$/.test(out)) out = out.replace(/\./g, "%2E");
  if (out.endsWith(".")) out = out.slice(0, -1) + "%2E";
  if (out.length > MAX_TOKEN) {
    let cut = MAX_TOKEN - 18;
    const pct = out.lastIndexOf("%", cut);
    if (pct > cut - 3) cut = pct;
    const h = createHash("sha256").update(raw, "utf8").digest("hex").slice(0, 16);
    out = out.slice(0, cut) + "~" + h;
  }
  return out;
}

export function sha256Hex(bufOrStr) {
  return createHash("sha256").update(bufOrStr).digest("hex");
}
