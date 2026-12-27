// Exclude project-cache locations, including custom locations saved by project-cache.
// Kept independent so Myco can still run when installed without companion apps.
import fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const configDir = path.join(repo, ".project-cache-config");
const configFile = path.join(configDir, ".project-cache-config.json");
const parent = path.dirname(repo);
const base = path.basename(parent).toLowerCase() === "subprojects"
  ? path.dirname(parent) : path.join(os.homedir(), "Documents", "GitHub");
const defaultCache = path.join(base, ".project-cache");

const norm = (p: string): string => process.platform === "win32" ? path.resolve(p).toLowerCase() : path.resolve(p);
function within(root: string, p: string): boolean {
  const rel = path.relative(norm(root), norm(p));
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

let cached: { key: string; locations: string[] } | undefined;

export function projectCacheLocations(): string[] {
  let st: fs.Stats | undefined;
  try { st = fs.lstatSync(configFile); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
  const key = st ? [st.ino, st.size, st.mtimeMs, st.ctimeMs].join(":") : "missing";
  if (cached && cached.key === key) return cached.locations;
  const locations = [defaultCache, configDir];
  if (st) {
    const dir = fs.lstatSync(configDir);
    if (dir.isSymbolicLink() || !dir.isDirectory() || st.isSymbolicLink() || !st.isFile() || st.nlink > 1 || st.size > 1024 * 1024)
      throw new Error("PROJECT-CACHE-CONFIG: unsafe configuration file");
    let c: any;
    try { c = JSON.parse(fs.readFileSync(configFile, "utf8")); }
    catch { throw new Error("PROJECT-CACHE-CONFIG: malformed configuration; refusing to continue"); }
    const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
    const abs = (v: unknown): v is string => typeof v === "string" && path.isAbsolute(v) && !v.includes("\0");
    if (!obj(c) || c["version"] !== 1 || Object.keys(c).some((k) => !["version", "cacheDir", "projects", "excluded"].includes(k)) ||
        !(c["cacheDir"] === null || abs(c["cacheDir"])) || !obj(c["projects"]) || !Array.isArray(c["excluded"]) || !c["excluded"].every(abs) ||
        Object.entries(c["projects"]).some(([k, v]) => !["Galerina", "SLIDE", "lyth-weaver"].includes(k) || !abs(v)))
      throw new Error("PROJECT-CACHE-CONFIG: invalid configuration; refusing to continue");
    if (abs(c["cacheDir"])) locations.push(c["cacheDir"]);
    locations.push(...(c["excluded"] as string[]));
  }
  const unique = [...new Set(locations.map(norm))];
  cached = { key, locations: unique };
  return unique;
}

export function isConfiguredProjectCache(p: string, locations: readonly string[] = projectCacheLocations()): boolean {
  return locations.some((l) => within(l, p));
}

export function isProjectCacheLocation(p: string): boolean {
  const locations = projectCacheLocations();
  const abs = path.resolve(p);
  if (isConfiguredProjectCache(abs, locations)) return true;
  let current = abs;
  const tail: string[] = [];
  for (;;) {
    try { return isConfiguredProjectCache(path.join(fs.realpathSync(current), ...tail), locations); }
    catch {
      const up = path.dirname(current);
      if (up === current) return false;
      tail.unshift(path.basename(current));
      current = up;
    }
  }
}
