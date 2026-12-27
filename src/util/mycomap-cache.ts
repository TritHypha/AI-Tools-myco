// mycomap-cache.ts — mycomap stores all of its generated cache in <project>/.mycomap/.
// Myco never indexes or searches that cache. Ignore files, git tracking and command
// options cannot lift this exclusion.

import { promises as fs, realpathSync } from "node:fs";
import * as path from "node:path";

export const MYCOMAP_CACHE_DIR = ".mycomap";
export const MYCOMAP_CACHE_ERROR = "MYCO-MYCOMAP-CACHE: .mycomap cache paths are always excluded";

export function isMycomapCacheSegment(segment: string): boolean {
  if (segment.length < MYCOMAP_CACHE_DIR.length || segment.charCodeAt(0) !== 46) return false;
  if (segment === MYCOMAP_CACHE_DIR) return true;
  if (segment.slice(0, MYCOMAP_CACHE_DIR.length).toLowerCase() !== MYCOMAP_CACHE_DIR) return false;
  // Windows is case-insensitive and ignores trailing dots and spaces.
  for (let i = MYCOMAP_CACHE_DIR.length; i < segment.length; i++) {
    const c = segment.charCodeAt(i);
    if (c === 58) return true; // Windows alternate data stream
    if (c !== 46 && c !== 32) return false;
  }
  return true;
}

/** True when any segment names a mycomap cache, with either Windows or POSIX separators. */
export function isMycomapCachePath(p: string): boolean {
  let start = 0;
  for (let i = 0; i <= p.length; i++) {
    const c = i === p.length ? 47 : p.charCodeAt(i);
    if (c === 47 || c === 92) {
      if (i - start >= MYCOMAP_CACHE_DIR.length && p.charCodeAt(start) === 46) {
        if (isMycomapCacheSegment(p.slice(start, i))) return true;
      }
      start = i + 1;
    }
  }
  return false;
}

/** Check a root or direct target both as given and at its physical location. */
export async function isMycomapCacheLocation(p: string): Promise<boolean> {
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
export const MYCOMAP_GIT_EXCLUDES: readonly string[] = [
  ":(exclude,glob,icase).mycomap",
  ":(exclude,glob,icase).mycomap/**",
  ":(exclude,glob,icase)**/.mycomap",
  ":(exclude,glob,icase)**/.mycomap/**",
];

/** True only when the physical target is inside a mycomap cache. */
export async function resolvesIntoMycomapCache(p: string): Promise<boolean> {
  try {
    return isMycomapCachePath(await fs.realpath(p));
  } catch {
    return false;
  }
}

/** Synchronous form for the synchronous pinned-commit reader. */
export function isMycomapCacheLocationSync(p: string): boolean {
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
