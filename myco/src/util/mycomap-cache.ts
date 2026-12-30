// mycomap-cache.ts — Myco never indexes or searches the companion apps' generated caches
// or Lookup cache's durable R&D storage. Ignore files, git tracking and command
// options cannot lift this exclusion.

import { promises as fs, realpathSync } from "node:fs";
import * as path from "node:path";
import { isProjectCacheLocation } from "./project-cache.ts";

export const MYCOMAP_CACHE_DIR = ".mycomap";
export const MYCOMAP_CACHE_ERROR = "MYCO-MYCOMAP-CACHE: .mycomap cache paths are always excluded";

/** Generated caches and private durable R&D storage, always excluded. */
export const EXCLUDED_APP_DIRS: readonly string[] = [".myco-hub", ".myco-records", ".myco-diagnostics", ".myco-space", ".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending", ".project-cache", ".project-cache-config", ".project-cache-config.json", ".project-cache.json", ".project-cache-owner", ".project-cache-lock", ".project-cache-key"];

export function isMycomapCacheSegment(segment: string): boolean {
  if (segment.startsWith(".project-cache-") && /^\.project-cache-[a-f0-9]{16}\.tmp$/i.test(segment)) return true;
  if (segment.charCodeAt(0) !== 46) return false;
  for (const dir of EXCLUDED_APP_DIRS) {
    if (segment === dir) return true;
    if (segment.length < dir.length || segment.slice(0, dir.length).toLowerCase() !== dir) continue;
    // Windows is case-insensitive and ignores trailing dots and spaces.
    let match = true;
    for (let i = dir.length; i < segment.length; i++) {
      const c = segment.charCodeAt(i);
      if (c === 58) break; // Windows alternate data stream
      if (c !== 46 && c !== 32) { match = false; break; }
    }
    if (match) return true;
  }
  return false;
}

/** True when any segment names a mycomap cache, with either Windows or POSIX separators. */
export function isMycomapCachePath(p: string): boolean {
  let start = 0;
  for (let i = 0; i <= p.length; i++) {
    const c = i === p.length ? 47 : p.charCodeAt(i);
    if (c === 47 || c === 92) {
      if (i > start && p.charCodeAt(start) === 46) {
        if (isMycomapCacheSegment(p.slice(start, i))) return true;
      }
      start = i + 1;
    }
  }
  return false;
}

/** Check a root or direct target both as given and at its physical location. */
export async function isMycomapCacheLocation(p: string): Promise<boolean> {
  if (isProjectCacheLocation(p)) return true;
  const abs = path.resolve(p);
  if (isMycomapCachePath(p) || isMycomapCachePath(abs)) return true;
  let current = abs;
  const tail: string[] = [];
  for (;;) {
    try {
      const real = await fs.realpath(current);
      return isMycomapCachePath(path.join(real, ...tail));
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return false;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

export async function assertNotMycomapCacheLocation(p: string): Promise<void> {
  if (await isMycomapCacheLocation(p)) throw new Error(MYCOMAP_CACHE_ERROR);
}

/** Git pathspecs that keep .mycomap out of git grep, log and diff. */
export const MYCOMAP_GIT_EXCLUDES: readonly string[] = EXCLUDED_APP_DIRS.flatMap((dir) => [
  `:(exclude,glob,icase)${dir}`,
  `:(exclude,glob,icase)${dir}/**`,
  `:(exclude,glob,icase)**/${dir}`,
  `:(exclude,glob,icase)**/${dir}/**`,
]);

/** True only when the physical target is inside a mycomap cache. */
export async function resolvesIntoMycomapCache(p: string): Promise<boolean> {
  let real: string;
  try { real = await fs.realpath(p); }
  catch { return false; }
  return isMycomapCachePath(real) || isProjectCacheLocation(real);
}

/** Synchronous form for the synchronous pinned-commit reader. */
export function isMycomapCacheLocationSync(p: string): boolean {
  if (isProjectCacheLocation(p)) return true;
  const abs = path.resolve(p);
  if (isMycomapCachePath(p) || isMycomapCachePath(abs)) return true;
  let current = abs;
  const tail: string[] = [];
  for (;;) {
    try {
      return isMycomapCachePath(path.join(realpathSync(current), ...tail));
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return false;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}
