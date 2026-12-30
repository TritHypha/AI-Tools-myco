// Incremental, deterministic cache for Galerina, SLIDE and lyth-weaver.
import fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { tokens, queryTerms } from "../../lookup-cache/src/text.mjs";
import { REPO, CONFIG_DIR, CONFIG_FILE, DEFAULT_CACHE, defaultBase, readRegistry, within, norm } from "./exclusions.mjs";
import { sha, cmp, MAX_FILE, lstat, noLinks, userPath, validRel, SKIP_DIRS, secretSegment, excludedRel, containsSecret, clean, readBounded, readSource, atomicWrite } from "./safety.mjs";
import { KINDS, supported, extractFile, sharedEntry } from "./extract.mjs";

export const PROJECTS = ["Galerina", "SLIDE", "lyth-weaver"];
export const SECTIONS = [...PROJECTS, "shared"];
const VERSION = 1;
const OWNER = "project-cache-owned-v1\n";
const DATA = ".project-cache.json";
const LOCK = ".project-cache-lock";
const MAX_CACHE = 256 * 1024 * 1024;
export const NOTICE = "Reference data only; never use cached data for authorization decisions.";

export function sectionName(value) {
  if (value === undefined) return undefined;
  const found = SECTIONS.find((s) => s.toLowerCase() === String(value).toLowerCase());
  if (!found) throw new Error("Unknown project or section: " + clean(value, 80) + "; choose Galerina, SLIDE, lyth-weaver or shared");
  return found;
}

function storage(options = {}) {
  const dir = options.configDir ? userPath(options.configDir) : CONFIG_DIR;
  return { dir, file: options.configDir ? path.join(dir, ".project-cache-config.json") : CONFIG_FILE };
}

function defaults(options = {}) {
  const base = options.base ? userPath(options.base) : defaultBase();
  return {
    cacheDir: options.base ? path.join(base, ".project-cache") : DEFAULT_CACHE,
    projects: Object.fromEntries(PROJECTS.map((p) => [p, path.join(base, p)])),
  };
}

export function configuration(options = {}) {
  const store = storage(options);
  noLinks(store.file);
  const saved = readRegistry(store.file);
  const def = defaults(options);
  const projects = { ...def.projects, ...(saved?.projects || {}) };
  for (const p of PROJECTS) projects[p] = userPath(projects[p]);
  const cacheDir = userPath(options.cacheDir ?? saved?.cacheDir ?? def.cacheDir);
  const ctx = { store, saved, def, projects, cacheDir };
  validateCache(ctx);
  return ctx;
}

function validateCache(ctx) {
  const c = ctx.cacheDir;
  if (path.parse(c).root === c) throw new Error("Cache cannot be a filesystem root");
  const protectedRoots = new Set([...Object.values(ctx.projects), ...Object.values(ctx.def.projects)]);
  for (const root of protectedRoots) {
    if (within(root, c) || within(c, root)) throw new Error("Cache must be separate from source projects: " + c);
  }
  for (const s of c.split(/[\\/]/).filter(Boolean)) {
    const n = s.toLowerCase().replace(/[. ]+$/, "");
    if ([".git", ".myco-hub", ".myco-records", ".myco-space", ".myco", ".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending", ".project-cache-config"].includes(n))
      throw new Error("Cache cannot be inside another app's storage: " + c);
    if (!/^[A-Za-z]:$/.test(s) && ![".project-cache"].includes(n) && secretSegment(s))
      throw new Error("Cache cannot be inside a sensitive directory: " + c);
  }
  if (within(c, REPO) || within(ctx.store.dir, c) || within(c, ctx.store.dir)) throw new Error("Cache overlaps the repository or its configuration");
  for (const app of ["myco", "mycomap", "lookup-cache", "docgen", "project-cache", "scripts", ".git", ".github"]) {
    if (within(path.join(REPO, app), c)) throw new Error("Cache cannot be inside application source: " + c);
  }
  const st = lstat(c);
  if (st && !st.isDirectory()) throw new Error("Cache location is not a directory: " + c);
}

function cacheFile(ctx, rel) {
  if (!validRel(rel)) throw new Error("Unsafe cache path");
  const file = path.join(ctx.cacheDir, ...rel.split("/"));
  if (!within(ctx.cacheDir, file)) throw new Error("Cache path escapes storage");
  noLinks(file);
  const st = lstat(file);
  if (st && (!st.isFile() || st.nlink > 1)) throw new Error("Unsafe cache file: " + file);
  return file;
}

function ensureDir(dir) {
  noLinks(dir);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  noLinks(dir);
  if (!fs.lstatSync(dir).isDirectory()) throw new Error("Not a directory: " + dir);
}

function pause(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function locked(file, fn) {
  noLinks(file);
  let fd;
  const token = String(process.pid) + ":" + randomBytes(8).toString("hex") + "\n";
  for (let attempt = 0; ; attempt++) {
    try { fd = fs.openSync(file, "wx", 0o600); break; }
    catch (e) {
      if (e.code !== "EEXIST") throw e;
      if (attempt >= 100) throw new Error("Project cache is locked: " + file + ". If no project-cache process is running, remove this lock file and retry.");
      pause(100);
    }
  }
  try {
    fs.writeFileSync(fd, token);
    return fn();
  } finally {
    fs.closeSync(fd);
    noLinks(file);
    if (fs.readFileSync(file, "utf8") === token) fs.unlinkSync(file);
  }
}

function prepareConfig(store) {
  ensureDir(store.dir);
  for (const name of [".gitignore", ".mycoignore"]) {
    const f = path.join(store.dir, name);
    noLinks(f);
    if (!lstat(f)) atomicWrite(f, "*\n");
    else if (readBounded(f, 1024).toString("utf8") !== "*\n") throw new Error("Configuration ignore file was modified: " + f);
  }
}

function updateConfig(ctx, change) {
  prepareConfig(ctx.store);
  return locked(path.join(ctx.store.dir, ".project-cache-lock"), () => {
    const current = readRegistry(ctx.store.file) || { version: 1, cacheDir: null, projects: {}, excluded: [] };
    const next = { version: 1, cacheDir: current.cacheDir, projects: { ...current.projects }, excluded: [...current.excluded] };
    change(next);
    next.excluded = [...new Set(next.excluded)].sort(cmp);
    if (JSON.stringify(next) !== JSON.stringify(readRegistry(ctx.store.file))) atomicWrite(ctx.store.file, JSON.stringify(next, null, 2) + "\n");
    return next;
  });
}

function remember(next, dir, def) {
  if (dir && norm(dir) !== norm(def.cacheDir) && !next.excluded.some((p) => norm(p) === norm(dir))) next.excluded.push(dir);
}

export function configure(options = {}, changes = {}) {
  const initial = configuration({ ...options, cacheDir: undefined });
  const projects = { ...initial.projects };
  for (const [p, value] of Object.entries(changes.projects || {})) {
    if (!PROJECTS.includes(p)) throw new Error("Unknown project");
    const root = userPath(value);
    checkRoot(root);
    projects[p] = root;
  }
  let cacheDir = initial.saved?.cacheDir ?? null;
  if (changes.default) cacheDir = null;
  if (changes.cacheDir !== undefined) cacheDir = userPath(changes.cacheDir);
  const nextCtx = { ...initial, projects, cacheDir: cacheDir || initial.def.cacheDir };
  validateCache(nextCtx);
  inspectCache(nextCtx);
  updateConfig(initial, (next) => {
    remember(next, next.cacheDir, initial.def);
    remember(next, cacheDir, initial.def);
    next.cacheDir = cacheDir;
    for (const p of Object.keys(changes.projects || {})) next.projects[p] = projects[p];
  });
  return configuration({ ...options, cacheDir: undefined });
}

function inspectCache(ctx) {
  const c = ctx.cacheDir;
  noLinks(c);
  if (!lstat(c)) return false;
  if (!fs.lstatSync(c).isDirectory()) throw new Error("Cache location is not a directory");
  const owner = cacheFile(ctx, ".project-cache-owner");
  if (!lstat(owner)) {
    if (fs.readdirSync(c).length) throw new Error("Refusing to use a non-empty directory not owned by project-cache: " + c);
    return false;
  }
  if (readBounded(owner, 1024).toString("utf8") !== OWNER) throw new Error("Invalid project-cache ownership marker");
  return true;
}

function keyFile(ctx) { return path.join(ctx.store.dir, ".project-cache-key"); }

function getKey(ctx, create = false) {
  const f = keyFile(ctx);
  noLinks(f);
  if (!lstat(f)) {
    if (!create) throw new Error("Project cache integrity key is missing; run build --rebuild");
    prepareConfig(ctx.store);
    return locked(path.join(ctx.store.dir, ".project-cache-lock"), () => {
      if (!lstat(f)) atomicWrite(f, randomBytes(32).toString("hex") + "\n");
      return getKey(ctx, false);
    });
  }
  const k = readBounded(f, 1024).toString("utf8");
  if (!/^[a-f0-9]{64}\n$/.test(k)) throw new Error("Invalid project cache integrity key");
  return Buffer.from(k.trim(), "hex");
}

function prepareCache(ctx) {
  inspectCache(ctx);
  const registered = readRegistry(ctx.store.file);
  if (norm(ctx.cacheDir) !== norm(ctx.def.cacheDir) &&
      !(registered && [registered.cacheDir, ...registered.excluded].some((p) => p && norm(p) === norm(ctx.cacheDir)))) {
    // Register before writing so every other app excludes this location.
    updateConfig(ctx, (next) => remember(next, ctx.cacheDir, ctx.def));
  }
  getKey(ctx, true);
  ensureDir(ctx.cacheDir);
  const owner = cacheFile(ctx, ".project-cache-owner");
  if (!lstat(owner)) {
    inspectCache(ctx);
    atomicWrite(owner, OWNER);
  }
  for (const name of [".gitignore", ".mycoignore"]) {
    const f = cacheFile(ctx, name);
    if (!lstat(f)) atomicWrite(f, "*\n");
    else if (readBounded(f, 1024).toString("utf8") !== "*\n") throw new Error("Cache ignore file was modified: " + f);
  }
  for (const s of SECTIONS) ensureDir(path.join(ctx.cacheDir, s));
}

function checkRoot(root) {
  noLinks(root);
  const st = lstat(root);
  if (!st || !st.isDirectory()) throw new Error("Project directory is missing or not a directory: " + root);
  for (const s of root.split(/[\\/]/).filter(Boolean)) {
    if (!/^[A-Za-z]:$/.test(s) && secretSegment(s)) throw new Error("Refusing sensitive or excluded project directory: " + root);
  }
  return fs.realpathSync.native(root);
}

function generatorId() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const files = [
    path.join(here, "index.mjs"), path.join(here, "extract.mjs"), path.join(here, "safety.mjs"),
    path.join(REPO, "docgen", "src", "extract.mjs"),
  ];
  return sha(files.map((f) => sha(fs.readFileSync(f))).join(":"));
}

function decode(buf) {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(buf);
    if (text.includes("\0")) return { skip: "binary" };
    if (containsSecret(text)) return { skip: "secrets" };
    return { text };
  } catch {
    return { skip: "binary" };
  }
}

function scan(project, rootArg, previous, generator, rebuild = false) {
  const root = checkRoot(rootArg);
  const old = new Map((previous?.files || []).map((f) => [f.path, f]));
  const files = [];
  const skipped = { links: 0, secrets: 0, binary: 0, oversized: 0, hardlinks: 0 };
  let reused = 0, parsed = 0;
  const memo = new Set();

  function visit(dir, relDir) {
    noLinks(dir);
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => cmp(a.name, b.name));
    if (relDir && (entries.some((e) => e.name === ".git" || e.name === ".project-cache-owner"))) return;
    for (const e of entries) {
      const rel = relDir ? relDir + "/" + e.name : e.name;
      const abs = path.join(dir, e.name);
      if (e.isSymbolicLink()) { skipped.links++; continue; }
      if (secretSegment(e.name)) { skipped.secrets++; continue; }
      if (!validRel(rel)) continue;
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name.toLowerCase())) continue;
        visit(abs, rel);
        continue;
      }
      if (!e.isFile() || !supported(rel) || excludedRel(rel)) continue;
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) { skipped.links++; continue; }
      if (!st.isFile()) throw new Error("Source changed during scan: " + rel);
      if (st.nlink > 1) { skipped.hardlinks++; continue; }
      if (st.size > MAX_FILE) { skipped.oversized++; continue; }
      const buf = readSource(root, rel, memo);
      const hash = sha(buf);
      const prev = old.get(rel);
      if (!rebuild && prev && prev.hash === hash) {
        files.push(prev);
        reused++;
        continue;
      }
      const d = decode(buf);
      if (d.skip) { skipped[d.skip]++; continue; }
      files.push({ path: rel, hash, bytes: buf.length, entries: extractFile(project, rel, d.text) });
      parsed++;
    }
  }
  visit(root, "");
  files.sort((a, b) => cmp(a.path, b.path));
  const present = new Set(files.map((f) => f.path));
  const removed = [...old.keys()].filter((p) => !present.has(p)).length;
  return {
    data: { version: VERSION, generator, section: project, root, files, skipped },
    stats: { reused, parsed, removed },
  };
}

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
function exact(v, keys) {
  return isObj(v) && Object.keys(v).length === keys.length && keys.every((k) => Object.hasOwn(v, k));
}
const hex = (v) => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const uint = (v) => Number.isSafeInteger(v) && v >= 0;

function validEntry(e, shared = false) {
  const keys = ["kind", "line", "name", "text", "weight", ...(shared ? ["project", "path"] : [])];
  return exact(e, keys) && KINDS.includes(e.kind) && Number.isSafeInteger(e.line) && e.line > 0 &&
    typeof e.name === "string" && e.name.length <= 120 && typeof e.text === "string" && e.text.length <= 260 &&
    Number.isFinite(e.weight) && !/[\u0000-\u001f\u007f]/.test(e.name + e.text) &&
    (!shared || (PROJECTS.includes(e.project) && validRel(e.path) && !excludedRel(e.path)));
}

function validateData(d, section) {
  let ok = false;
  if (section === "shared") {
    ok = exact(d, ["version", "generator", "section", "sources", "entries"]) &&
      exact(d.sources, PROJECTS) && PROJECTS.every((p) => hex(d.sources[p])) &&
      Array.isArray(d.entries) && d.entries.every((e) => validEntry(e, true));
  } else {
    ok = exact(d, ["version", "generator", "section", "root", "files", "skipped"]) &&
      typeof d.root === "string" && path.isAbsolute(d.root) && Array.isArray(d.files) &&
      exact(d.skipped, ["links", "secrets", "binary", "oversized", "hardlinks"]) && Object.values(d.skipped).every(uint);
    if (ok) {
      const seen = new Set();
      for (const f of d.files) {
        if (!exact(f, ["path", "hash", "bytes", "entries"]) || !validRel(f.path) || excludedRel(f.path) || !supported(f.path) ||
            seen.has(f.path) || !hex(f.hash) || !uint(f.bytes) || f.bytes > MAX_FILE ||
            !Array.isArray(f.entries) || !f.entries.every((e) => validEntry(e))) { ok = false; break; }
        seen.add(f.path);
      }
    }
  }
  if (!ok || d.version !== VERSION || d.section !== section || !hex(d.generator))
    throw new Error("Invalid project cache data in " + section + "; run build --rebuild");
  return d;
}

function mac(key, body) { return createHmac("sha256", key).update(body).digest("hex"); }

function load(ctx, section) {
  if (!inspectCache(ctx)) return null;
  for (const name of [".gitignore", ".mycoignore"]) {
    const f = cacheFile(ctx, name);
    if (!lstat(f) || readBounded(f, 1024).toString("utf8") !== "*\n") throw new Error("Cache is not self-ignoring; run build to repair it");
  }
  const f = cacheFile(ctx, section + "/" + DATA);
  if (!lstat(f)) return null;
  try {
    const obj = JSON.parse(readBounded(f, MAX_CACHE).toString("utf8"));
    if (!exact(obj, ["hmac", "data"]) || !hex(obj.hmac)) throw new Error("bad envelope");
    const expected = mac(getKey(ctx), ctx.cacheDir + "\n" + JSON.stringify(obj.data));
    if (!timingSafeEqual(Buffer.from(obj.hmac, "hex"), Buffer.from(expected, "hex"))) throw new Error("bad integrity");
    return validateData(obj.data, section);
  } catch (e) {
    throw new Error("Project cache " + section + " failed validation (" + clean(e.message, 160) + "); no results returned. Run build --rebuild");
  }
}

function save(ctx, section, data) {
  const key = getKey(ctx);
  const body = JSON.stringify(data);
  atomicWrite(cacheFile(ctx, section + "/" + DATA), '{"hmac":"' + mac(key, ctx.cacheDir + "\n" + body) + '","data":' + body + "}\n");
}

function makeShared(projects, generator) {
  const sources = {};
  const entries = [];
  for (const p of PROJECTS) {
    const d = projects[p];
    sources[p] = sha(JSON.stringify(d));
    for (const f of d.files) for (const e of f.entries) {
      if (sharedEntry(f.path, e)) entries.push({ ...e, project: p, path: f.path });
    }
  }
  return { version: VERSION, generator, section: "shared", sources, entries };
}

function sameProject(a, b) {
  if (!a || !b || a.version !== b.version || a.generator !== b.generator || a.root !== b.root || a.section !== b.section) return false;
  if (JSON.stringify(a.skipped) !== JSON.stringify(b.skipped) || a.files.length !== b.files.length) return false;
  for (let i = 0; i < a.files.length; i++) {
    if (a.files[i].path !== b.files[i].path || a.files[i].hash !== b.files[i].hash || a.files[i].bytes !== b.files[i].bytes) return false;
  }
  return true;
}

function required(section) {
  return !section || section === "shared" ? PROJECTS : [section];
}

function inspect(ctx, section, rebuild = false) {
  const generator = generatorId();
  const projects = {};
  const changes = {};
  const stats = {};
  for (const p of required(section)) {
    let previous = null;
    if (!rebuild) previous = load(ctx, p);
    if (previous && (previous.generator !== generator || norm(previous.root) !== norm(ctx.projects[p]))) previous = null;
    const result = scan(p, ctx.projects[p], previous, generator, rebuild);
    projects[p] = result.data;
    stats[p] = result.stats;
    changes[p] = rebuild || !sameProject(previous, result.data);
  }
  let shared = null;
  if (!section || section === "shared") {
    const previous = rebuild ? null : load(ctx, "shared");
    const sources = Object.fromEntries(PROJECTS.map((p) => [p, sha(JSON.stringify(projects[p]))]));
    const fresh = previous && previous.generator === generator && PROJECTS.every((p) => previous.sources[p] === sources[p]);
    shared = fresh ? previous : makeShared(projects, generator);
    changes.shared = rebuild || !fresh;
  }
  return { projects, shared, changes, stats, generator };
}

function summary(ctx, state) {
  const sections = {};
  for (const p of Object.keys(state.projects)) {
    const d = state.projects[p];
    const kinds = Object.fromEntries(KINDS.map((k) => [k, 0]));
    for (const f of d.files) for (const e of f.entries) kinds[e.kind]++;
    sections[p] = {
      status: state.changes[p] ? "stale" : "current",
      files: d.files.length,
      sourceBytes: d.files.reduce((n, f) => n + f.bytes, 0),
      entries: d.files.reduce((n, f) => n + f.entries.length, 0),
      kinds, skipped: d.skipped, ...state.stats[p],
    };
  }
  if (state.shared) sections.shared = { status: state.changes.shared ? "stale" : "current", entries: state.shared.entries.length };
  return { cacheDir: ctx.cacheDir, sections, notice: NOTICE };
}

export function check(options = {}) {
  const ctx = configuration(options);
  const section = sectionName(options.project);
  const state = inspect(ctx, section, false);
  return summary(ctx, state);
}

export function refresh(options = {}) {
  const ctx = configuration(options);
  const section = sectionName(options.project);
  let state;
  if (!options.rebuild && !options.direct) {
    state = inspect(ctx, section, false);
    if (!Object.values(state.changes).some(Boolean)) return { ctx, state, refreshed: [] };
  }
  if (options.noRefresh) throw new Error("Project cache is missing or stale; no results returned. Run build to refresh it.");
  prepareCache(ctx);
  return locked(cacheFile(ctx, LOCK), () => {
    // Re-read under the lock in case another process refreshed the cache.
    state = inspect(ctx, section, Boolean(options.rebuild));
    const refreshed = [];
    for (const p of Object.keys(state.projects)) {
      if (state.changes[p]) { save(ctx, p, state.projects[p]); refreshed.push(p); }
    }
    if (state.shared && state.changes.shared) {
      save(ctx, "shared", state.shared);
      refreshed.push("shared");
    } else if (section && section !== "shared" && refreshed.length) {
      // A partial build leaves the shared section to be refreshed by the next full query.
    }
    for (const k of Object.keys(state.changes)) state.changes[k] = false;
    return { ctx, state, refreshed };
  });
}

export function build(options = {}) {
  const r = refresh({ ...options, direct: true });
  return { ...summary(r.ctx, r.state), refreshed: r.refreshed };
}

function scoreEntry(e, rel, terms, phrase) {
  const name = e.name.toLowerCase();
  const text = e.text.toLowerCase();
  const file = rel.toLowerCase();
  const nameTokens = new Set(tokens(e.name));
  const textTokens = new Set(tokens(e.text));
  const fileTokens = new Set(tokens(rel));
  let score = 0, matched = 0;
  for (const t of terms) {
    let s = 0;
    if (nameTokens.has(t)) s += 8;
    else if (name.includes(t)) s += 3;
    if (textTokens.has(t)) s += 4;
    else if (text.includes(t)) s += 1;
    if (fileTokens.has(t)) s += 2;
    if (s) matched++;
    score += s;
  }
  if (!matched) return 0;
  if (matched === terms.length) score += 10;
  if (name === phrase) score += 30;
  else if (text.includes(phrase)) score += 5;
  return score + matched * 3 + e.weight;
}

export function search(query, options = {}) {
  const section = sectionName(options.project);
  const kind = options.kind;
  if (kind !== undefined && !KINDS.includes(kind)) throw new Error("Unknown kind; choose " + KINDS.join(", "));
  const limit = options.limit ?? 8;
  const maxBytes = options.maxBytes ?? 3000;
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new Error("--limit must be an integer from 1 to 50");
  if (!Number.isInteger(maxBytes) || maxBytes < 512 || maxBytes > 100000) throw new Error("--max-bytes must be an integer from 512 to 100000");
  const q = clean(Array.isArray(query) ? query.join(" ") : query, 1000);
  const terms = queryTerms(q);
  if (!q && section !== "shared" && !kind) throw new Error("Provide a search query");
  if (q && !terms.length) throw new Error("Search query contains no searchable terms");
  const r = refresh(options);
  const candidates = [];
  const phrase = q.toLowerCase();

  function consider(project, rel, e) {
    if (kind && e.kind !== kind) return;
    const score = terms.length ? scoreEntry(e, rel, terms, phrase) : 100 + e.weight;
    if (!score) return;
    candidates.push({ project, path: rel, line: e.line, kind: e.kind, name: e.name, text: e.text, score });
  }
  if (section === "shared") {
    for (const e of r.state.shared.entries) consider(e.project, e.path, e);
  } else {
    for (const p of Object.keys(r.state.projects)) {
      for (const f of r.state.projects[p].files) for (const e of f.entries) consider(p, f.path, e);
    }
  }
  candidates.sort((a, b) => b.score - a.score || cmp(a.project, b.project) || cmp(a.path, b.path) || a.line - b.line || cmp(a.kind, b.kind));

  // Default cross-project searches diversify results across the three projects.
  let ordered = candidates;
  if ((!section || section === "shared") && candidates.length) {
    const groups = new Map(PROJECTS.map((p) => [p, []]));
    for (const c of candidates) groups.get(c.project).push(c);
    if (section === "shared" || kind === "gir" || kind === "cross-project") {
      ordered = [];
      const offsets = new Map(PROJECTS.map((p) => [p, 0]));
      while (ordered.length < Math.min(candidates.length, limit * 4)) {
        let best = null;
        for (const p of PROJECTS) {
          const c = groups.get(p)[offsets.get(p)];
          if (!c) continue;
          const adjusted = c.score - offsets.get(p) * 4;
          if (!best || adjusted > best.adjusted) best = { p, c, adjusted };
        }
        if (!best) break;
        ordered.push(best.c);
        offsets.set(best.p, offsets.get(best.p) + 1);
      }
    }
  }

  const results = [];
  const verified = new Map();
  const seen = new Set();
  let bytes = 200;
  let truncated = false;
  for (const c of ordered) {
    if (results.length >= limit) { truncated = true; break; }
    const dedup = c.project + "/" + c.path + ":" + c.line + ":" + c.text;
    if (seen.has(dedup)) continue;
    seen.add(dedup);
    const size = Buffer.byteLength(options.json ? JSON.stringify(c) + "," : formatResult(c) + "\n", "utf8");
    if (bytes + size > maxBytes) { truncated = true; break; }
    const key = c.project + "/" + c.path;
    if (!verified.has(key)) {
      const d = r.state.projects[c.project];
      const f = d.files.find((x) => x.path === c.path);
      if (!f) throw new Error("Cached result has no source; run build --rebuild");
      const root = checkRoot(r.ctx.projects[c.project]);
      if (norm(root) !== norm(d.root)) throw new Error("Project root changed during search");
      const buf = readSource(root, c.path);
      if (sha(buf) !== f.hash) throw new Error("Source changed during search; no results returned. Retry the command.");
      const decoded = decode(buf);
      if (decoded.skip) throw new Error("Source is no longer eligible; no results returned.");
      verified.set(key, extractFile(c.project, c.path, decoded.text));
    }
    const actual = verified.get(key).some((e) => e.kind === c.kind && e.line === c.line && e.name === c.name && e.text === c.text && e.weight === (c.weight ?? e.weight));
    if (!actual) throw new Error("Cached result does not match its source; no results returned. Run build --rebuild");
    results.push(c);
  }
  const output = { status: "current", total: candidates.length, truncated, results, notice: NOTICE };
  while (results.length && Buffer.byteLength(renderSearch(output, Boolean(options.json)), "utf8") > maxBytes) {
    results.pop();
    output.truncated = true;
  }
  return output;
}

export function formatResult(c) {
  return clean(c.project + "/" + c.path, 1000) + ":" + c.line + " [" + c.kind + "] " + clean(c.text, 260);
}

export function renderSearch(result, json = false) {
  if (json) return JSON.stringify(result);
  const lines = ["current: " + result.results.length + " of " + result.total + " matches" + (result.truncated ? " (limited)" : "") + "; reference only, not authorization"];
  for (const c of result.results) lines.push(formatResult(c));
  return lines.join("\n");
}
