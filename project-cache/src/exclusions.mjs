// Shared exclusion registry. Other apps read this to skip every current and previous project-cache location.
import fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { fileURLToPath } from "node:url";

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const CONFIG_DIR = path.join(REPO, ".project-cache-config");
export const CONFIG_FILE = path.join(CONFIG_DIR, ".project-cache-config.json");
export const CACHE_NAMES = [".project-cache", ".project-cache-config", ".project-cache-config.json", ".project-cache.json", ".project-cache-owner", ".project-cache-lock", ".project-cache-key"];

export function defaultBase(repo = REPO) {
  const parent = path.dirname(repo);
  return path.basename(parent).toLowerCase() === "subprojects"
    ? path.dirname(parent)
    : path.join(os.homedir(), "Documents", "GitHub");
}
export const DEFAULT_CACHE = path.join(defaultBase(), ".project-cache");

export function isProjectCacheName(segment) {
  const s = String(segment);
  if (s.charCodeAt(0) !== 46) return false;
  const n = s.toLowerCase().split(":")[0].replace(/[. ]+$/, "");
  return n === ".myco-hub" || n === ".myco-records" || n === ".myco-diagnostics" || n === ".myco-space" || CACHE_NAMES.includes(n) || /^\.project-cache-[a-f0-9]{16}\.tmp$/.test(n);
}

export function norm(p) {
  const a = path.resolve(p);
  return process.platform === "win32" ? a.toLowerCase() : a;
}
export function within(root, p) {
  const rel = path.relative(norm(root), norm(p));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

export function readRegistry(file = CONFIG_FILE) {
  let st;
  try { st = fs.lstatSync(file); }
  catch (e) {
    if (e.code === "ENOENT") return null;
    throw e;
  }
  const dir = fs.lstatSync(path.dirname(file));
  if (dir.isSymbolicLink() || !dir.isDirectory() || st.isSymbolicLink() || !st.isFile() || st.nlink > 1 || st.size > 1024 * 1024)
    throw new Error("PROJECT-CACHE-CONFIG: unsafe configuration file");
  let c;
  try { c = JSON.parse(fs.readFileSync(file, "utf8")); }
  catch { throw new Error("PROJECT-CACHE-CONFIG: malformed configuration; refusing to continue"); }
  const obj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const abs = (v) => typeof v === "string" && path.isAbsolute(v) && !v.includes("\0");
  if (!obj(c) || c.version !== 1 || Object.keys(c).some((k) => !["version", "cacheDir", "projects", "excluded"].includes(k)) ||
      !(c.cacheDir === null || abs(c.cacheDir)) || !obj(c.projects) || !Array.isArray(c.excluded) || !c.excluded.every(abs) ||
      Object.entries(c.projects).some(([k, v]) => !["Galerina", "SLIDE", "lyth-weaver"].includes(k) || !abs(v)))
    throw new Error("PROJECT-CACHE-CONFIG: invalid configuration; refusing to continue");
  return c;
}

let cached = null;
export function excludedLocations() {
  // Revalidate on every call so a long-running process sees configuration changes.
  let key = "missing";
  try {
    const st = fs.lstatSync(CONFIG_FILE);
    key = [st.ino, st.size, st.mtimeMs, st.ctimeMs].join(":");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  if (cached && cached.key === key) return cached.locations;
  const c = readRegistry();
  const list = [DEFAULT_CACHE, CONFIG_DIR];
  if (c) {
    if (c.cacheDir) list.push(c.cacheDir);
    list.push(...c.excluded);
  }
  const locations = [...new Set(list.map(norm))];
  cached = { key, locations };
  return locations;
}

export function isProjectCacheLocation(p) {
  const abs = path.resolve(p);
  const locations = excludedLocations();
  const match = (x) => x.split(/[\\/]/).some(isProjectCacheName) || locations.some((l) => within(l, x));
  if (match(abs)) return true;
  let current = abs;
  const tail = [];
  for (;;) {
    try {
      const real = fs.realpathSync(current);
      return match(path.join(real, ...tail));
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return false;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

// Fast lexical check for a child discovered while walking an already checked root.
export function isConfiguredCacheChild(abs) {
  return excludedLocations().some((l) => within(l, abs));
}
