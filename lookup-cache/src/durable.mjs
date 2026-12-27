import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CACHE_DIR, DURABLE_DIR, sha, assertNoLinks, ensureDir, atomicWrite, loadSealed, saveSealed, inside } from "./files.mjs";

export const DURABLE_FOLDERS = ["pending", "recorded", "batches", "drafts"];
const OWNER = ".lookup-cache-pending-owner";

export function durableHome(home) {
  return path.join(path.dirname(path.resolve(home)), DURABLE_DIR);
}

export function prepareDurable(home, root) {
  const durable = durableHome(home);
  assertNoLinks(durable);
  if (inside(root, durable) || inside(durable, root)) throw new Error("Durable storage must be separate from source repositories");
  const parts = durable.split(path.sep).slice(0, -1).map((p) => p.toLowerCase().replace(/[. ]+$/, ""));
  if (parts.some((p) => [CACHE_DIR, ".myco", ".mycomap", ".docgen", ".lookupcache"].includes(p)))
    throw new Error("Durable storage must not be inside a cache directory");
  if (fs.existsSync(durable)) {
    const names = fs.readdirSync(durable);
    if (names.length && !names.includes(OWNER)) throw new Error("Refusing to use an existing durable directory not owned by Lookup cache");
  }
  ensureDir(durable);
  const marker = path.join(durable, OWNER);
  assertNoLinks(marker);
  if (!fs.existsSync(marker)) atomicWrite(marker, "Lookup cache durable R&D data. Do not delete when clearing caches.\n");
  for (const name of [".gitignore", ".mycoignore"]) {
    const p = path.join(durable, name);
    assertNoLinks(p);
    if (!fs.existsSync(p) || fs.readFileSync(p, "utf8") !== "*\n") atomicWrite(p, "*\n");
  }
  return durable;
}

function exists(p) {
  assertNoLinks(p);
  try { fs.lstatSync(p); return true; }
  catch (e) { if (e.code === "ENOENT") return false; throw e; }
}

function readBytes(p) {
  assertNoLinks(p);
  const st = fs.lstatSync(p);
  if (!st.isFile() || st.isSymbolicLink() || st.nlink > 1) throw new Error("Unsafe migration file: " + path.basename(p));
  return fs.readFileSync(p);
}

function writeBytes(p, data) {
  ensureDir(path.dirname(p));
  assertNoLinks(p);
  const tmp = p + "." + crypto.randomBytes(8).toString("hex") + ".tmp";
  let fd;
  try {
    fd = fs.openSync(tmp, "wx", 0o600);
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd); fd = undefined;
    if (exists(p)) throw new Error("Migration destination appeared; nothing was overwritten: " + path.basename(p));
    fs.renameSync(tmp, p);
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== "ENOENT") throw e; }
  }
}

function listFiles(dir, prefix = "") {
  if (!exists(dir)) return [];
  if (!fs.lstatSync(dir).isDirectory()) throw new Error("Expected a storage directory: " + path.basename(dir));
  const out = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const p = path.join(dir, name);
    assertNoLinks(p);
    const st = fs.lstatSync(p);
    const rel = prefix ? prefix + "/" + name : name;
    if (st.isDirectory()) out.push(...listFiles(p, rel));
    else if (st.isFile()) out.push(rel);
    else throw new Error("Unsafe migration entry: " + rel);
  }
  return out;
}

const join = (base, rel) => path.join(base, ...rel.split("/"));

function collectDurable(source) {
  if (!exists(source)) return [];
  if (!fs.lstatSync(source).isDirectory()) throw new Error("Invalid knowledge-base storage directory");
  const files = [];
  for (const name of fs.readdirSync(source).sort()) {
    const p = path.join(source, name);
    if (name === "cache" || name === ".lock") continue;
    if (name === "settings.json") {
      const data = readBytes(p);
      const settings = JSON.parse(data.toString("utf8"));
      if (!settings || typeof settings.publicOnly !== "boolean") throw new Error("Invalid storage settings");
      files.push({ rel: name, data });
    } else if (DURABLE_FOLDERS.includes(name)) {
      for (const child of listFiles(p, name)) {
        const full = join(source, child);
        const data = readBytes(full);
        if (name !== "drafts" && /^[a-f0-9]{64}\.json$/.test(path.basename(child))) {
          const value = loadSealed(full);
          if (!value || value.id + ".json" !== path.basename(child))
            throw new Error("Durable queue data is missing or corrupt: " + child + ". No data was discarded.");
        }
        files.push({ rel: child, data });
      }
    } else {
      throw new Error("Unknown Lookup cache storage entry: " + name + ". No data was discarded.");
    }
  }
  return files;
}

// Copy and verify before removing anything. A durable ledger prevents a repeated
// import from resurrecting findings that were acknowledged after the first import.
function transfer(source, target, { remove, sourceKey, filtered = false }) {
  const files = filtered ? collectFiltered(source) : collectDurable(source);
  const ledgerFile = path.join(target, "migrations.json");
  const ledger = exists(ledgerFile) ? loadSealed(ledgerFile) : { imported: {} };
  if (!ledger || !ledger.imported || typeof ledger.imported !== "object") throw new Error("Migration ledger is corrupt. No data was discarded.");

  const plan = [];
  for (const f of files) {
    const key = sha(sourceKey + "\0" + f.rel + "\0" + sha(f.data));
    if (ledger.imported[key]) {
      // A previous local move may have stopped after recording completion.
      if (remove) plan.push({ ...f, key, skip: true });
      continue;
    }
    const dest = join(target, f.rel);
    let skip = false;
    if (exists(dest)) {
      if (!readBytes(dest).equals(f.data))
        throw new Error("Migration conflict: " + f.rel + ". Both copies were retained.");
    } else if (f.rel.startsWith("pending/") && exists(join(target, "recorded/" + f.rel.slice(8)))) {
      const recorded = loadSealed(join(target, "recorded/" + f.rel.slice(8)));
      const pending = JSON.parse(f.data.toString("utf8")).data;
      if (!recorded || !pending || recorded.id !== pending.id || JSON.stringify(recorded.entry) !== JSON.stringify(pending.entry))
        throw new Error("Migration conflict: " + f.rel + ". Both copies were retained.");
      skip = true;
    }
    plan.push({ ...f, key, skip });
  }

  let copied = 0;
  for (const f of plan) {
    const dest = join(target, f.rel);
    if (!f.skip && !exists(dest)) {
      writeBytes(dest, f.data);
      copied++;
    }
    if (!f.skip && !readBytes(dest).equals(f.data)) throw new Error("Migration verification failed: " + f.rel);
  }
  if (plan.some((f) => !ledger.imported[f.key])) {
    for (const f of plan) ledger.imported[f.key] = true;
    saveSealed(ledgerFile, ledger);
  }
  if (remove) {
    for (const f of plan) {
      const old = join(source, f.rel);
      if (!readBytes(old).equals(f.data)) throw new Error("Legacy data changed during migration: " + f.rel);
      // Keep a verified backup in durable storage before removing the legacy copy.
      const backup = join(target, "migration-backups/" + sha(f.data) + "-" + path.basename(f.rel));
      if (!exists(backup)) writeBytes(backup, f.data);
      if (!readBytes(backup).equals(f.data)) throw new Error("Migration backup verification failed: " + f.rel);
      fs.unlinkSync(old);
    }
    for (const name of DURABLE_FOLDERS) {
      const p = path.join(source, name);
      if (exists(p) && fs.lstatSync(p).isDirectory() && fs.readdirSync(p).length === 0) fs.rmdirSync(p);
    }
  }
  return copied;
}

export function migrateLegacy(legacy, target) {
  if (!exists(legacy)) return 0;
  const hasLegacy = fs.readdirSync(legacy).some((n) => n !== "cache" && n !== ".lock");
  if (!hasLegacy) return 0;
  return transfer(legacy, target, { remove: true, sourceKey: "local:" + path.resolve(legacy) });
}

export function importStorage(from, home, id, target) {
  const sourceHome = path.resolve(from);
  if (path.basename(sourceHome).toLowerCase() !== CACHE_DIR) throw new Error("--from must name a .lookup-cache directory");
  assertNoLinks(sourceHome);
  if (!exists(sourceHome) || !fs.lstatSync(sourceHome).isDirectory()) throw new Error("Source storage does not exist");
  if (!exists(path.join(sourceHome, ".lookup-cache-owner"))) throw new Error("Source storage is not owned by Lookup cache");
  const source = path.join(sourceHome, id);
  const destination = path.join(home, id);
  if (path.resolve(sourceHome) === path.resolve(home) ||
      (process.platform === "win32" && path.resolve(sourceHome).toLowerCase() === path.resolve(home).toLowerCase()))
    return { durable: 0, cache: 0 };

  const otherDurable = path.join(durableHome(sourceHome), id);
  for (const d of [source, otherDurable]) {
    if (exists(path.join(d, ".lock"))) throw new Error("Source storage is locked by another process");
  }
  if (!exists(source) && !exists(otherDurable)) throw new Error("Source storage has no data for this knowledge base");

  // Validate cache files before copying. The source is never modified.
  const cacheSource = path.join(source, "cache");
  const cacheTarget = path.join(destination, "cache");
  const cacheFiles = listFiles(cacheSource).map((rel) => ({ rel, data: readBytes(join(cacheSource, rel)) }));

  let durable = 0;
  if (exists(otherDurable)) {
    // The ledger is local bookkeeping; transfer only the actual durable folders.
    durable += transferFiltered(otherDurable, target, "import:" + otherDurable);
  }
  durable += transfer(source, target, { remove: false, sourceKey: "import:" + source });

  let cache = 0;
  const existingCache = listFiles(cacheTarget);
  if (existingCache.length === 0) {
    for (const f of cacheFiles) {
      const dest = join(cacheTarget, f.rel);
      writeBytes(dest, f.data);
      if (!readBytes(dest).equals(f.data)) throw new Error("Cache migration verification failed: " + f.rel);
      cache++;
    }
  }
  return { durable, cache };
}

function collectFiltered(source) {
  const files = [];
  for (const name of [...DURABLE_FOLDERS, "settings.json"]) {
    const p = path.join(source, name);
    if (!exists(p)) continue;
    const rels = name === "settings.json" ? [name] : listFiles(p, name);
    for (const rel of rels) {
      const full = join(source, rel);
      const data = readBytes(full);
      if (name === "settings.json") {
        const settings = JSON.parse(data.toString("utf8"));
        if (!settings || typeof settings.publicOnly !== "boolean") throw new Error("Invalid storage settings");
      } else if (name !== "drafts" && /^[a-f0-9]{64}\.json$/.test(path.basename(rel))) {
        const value = loadSealed(full);
        if (!value || value.id + ".json" !== path.basename(rel))
          throw new Error("Durable queue data is missing or corrupt: " + rel + ". No data was discarded.");
      }
      files.push({ rel, data });
    }
  }
  return files;
}

function transferFiltered(source, target, sourceKey) {
  return transfer(source, target, { remove: false, sourceKey, filtered: true });
}
