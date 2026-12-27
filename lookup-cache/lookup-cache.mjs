#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CACHE_DIR, sha, normPath, rootOf, prepareStorage, withLock, readJson, atomicWrite } from "./src/files.mjs";
import { Index } from "./src/index.mjs";
import { Queue } from "./src/queue.mjs";
import { prepareDurable, migrateLegacy, importStorage } from "./src/durable.mjs";
import { clip } from "./src/text.mjs";

const app = path.dirname(fileURLToPath(import.meta.url));
const HELP = [
"Lookup cache — compact, verified lookup for knowledge-base R&D",
"",
"Usage: lookup-cache <command> [arguments] [options]",
"",
"  index                         Build or incrementally refresh the index",
"  types [keywords...]           List R&D types, or filter types by keyword",
"  lookup <type|RD|keywords...>  Read a cached type; full search if unclear",
"  search <keywords...>          Search all eligible knowledge-base text files",
"  queue [options]               Durably queue one finished finding",
"  pending                       List pending findings",
"  export                        Write one combined draft receipt; keep entries",
"  ack <batch>                   Mark an exported batch recorded after manual review",
"  status                        Check whether the cache is current",
"  migrate --from <dir>          Copy cache and durable data from another .lookup-cache",
"",
"Options:",
"  --kb <dir>          Knowledge base (or LOOKUP_CACHE_KB)",
"  --home <dir>        Cache directory named .lookup-cache (or LOOKUP_CACHE_HOME)",
"                      Durable R&D data is in sibling .lookup-cache-pending",
"  --from <dir>        Source .lookup-cache directory for migrate; left unchanged",
"  --public-only       Exclude private records; remember this choice for this KB",
"  --include-private   Include private records again and remember this choice",
"  --limit <n>         Maximum displayed results (default 8)",
"  --json              Print JSON",
"  --details           Show source hashes and links to existing documents and R&D",
"  --type <type>       Restrict lookup, or set the type of a queued finding",
"  --no-refresh        Fail instead of refreshing a stale cache",
"  --no-fallback       Do not run a full search when a cached match is unclear",
"  --force             Rebuild all cached records during index",
"",
"Queue options:",
"  --input <file.json> Read one finding or an array of findings from JSON",
"  --slice <id> --rd <RD-number|NEW> --type <type>",
"  --finding <text> --tests <text> --commit <hash>",
"  --maths <text>      Optional maths check",
"  --k3 <-1|0|+1>      Optional tri-state result",
"  --source <path>     Additional KB-relative source; repeatable",
"",
"Export options:",
"  --out <file.md>     Output inside this KB's durable Lookup cache storage",
"  --partial           Allow a draft with fewer than 3 findings",
"  --all               Export all pending findings instead of the first 5",
"  --allow-stale       Export changed sources with a visible warning",
"",
"Examples:",
"  lookup-cache index --kb <KB_ROOT>",
"  lookup-cache types",
"  lookup-cache lookup cryptography",
"  lookup-cache lookup memory encryption",
"  lookup-cache search thermal",
"  lookup-cache queue --input finding.json",
"  lookup-cache pending",
"  lookup-cache export",
].join("\n");

const BOOL = new Set(["--public-only", "--include-private", "--json", "--details", "--no-refresh", "--no-fallback", "--force", "--partial", "--all", "--allow-stale", "--help"]);
const VAL = new Set(["--kb", "--home", "--limit", "--type", "--input", "--slice", "--rd", "--finding", "--tests", "--commit", "--maths", "--k3", "--source", "--out", "--from"]);

function parse(argv) {
  const args = [], opts = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--") { args.push(...argv.slice(i + 1)); break; }
    if (a === "-h") { opts.help = true; continue; }
    if (!a.startsWith("--")) { args.push(a); continue; }
    const eq = a.indexOf("=");
    const k = eq < 0 ? a.slice(2) : a.slice(2, eq);
    if (BOOL.has("--" + k)) {
      if (eq >= 0) throw new Error("--" + k + " does not take a value");
      opts[k] = true;
    } else if (VAL.has("--" + k)) {
      const v = eq < 0 ? argv[++i] : a.slice(eq + 1);
      if (v === undefined || (eq < 0 && v.startsWith("--"))) throw new Error("Missing value for --" + k);
      if (k === "source") (opts.source ||= []).push(v);
      else {
        if (Object.hasOwn(opts, k)) throw new Error("Repeated option --" + k);
        opts[k] = v;
      }
    } else throw new Error("Unknown option --" + k);
  }
  return { args, opts };
}

function defaultKb() {
  if (process.env.LOOKUP_CACHE_KB) return process.env.LOOKUP_CACHE_KB;
  const candidates = [process.cwd(), path.resolve(app, "..", "..", "ZTF-Knowledge-Bases"), path.resolve(app, "..", "ZTF-Knowledge-Bases"), path.resolve(app, "..", "..", "..", "ZTF-Knowledge-Bases")];
  for (const c of candidates) {
    try { if (fs.statSync(path.join(c, "AI_INDEX.md")).isFile()) return c; } catch {}
  }
  throw new Error("Knowledge base not found; pass --kb <dir> or set LOOKUP_CACHE_KB");
}

function print(data, opts, render) {
  if (opts.json) console.log(JSON.stringify(data, null, 2));
  else {
    const lines = render(data);
    console.log(lines.filter((x) => x !== undefined && x !== null).join("\n"));
  }
}

function renderResults(d, opts) {
  const lines = [];
  if (d.message) lines.push(d.message);
  if (d.refreshed) lines.push("Cache refreshed because it was missing or changed.");
  lines.push((d.type ? d.type + " · " : "") + d.mode + " · " + d.total + " match(es) · showing " + d.results.length);
  if (d.summary) {
    lines.push(clip(d.summary.text, 500));
    lines.push("Keywords: " + d.summary.keywords.join(", "));
  }
  if (d.counts) lines.push("Keywords: " + Object.entries(d.counts).map(([k, v]) => k + "=" + v).join(", ") + " · " + d.searched + " files searched");
  for (const r of d.results) {
    lines.push("- " + (r.id ? r.id + " " : "") + clip(r.title.replace(/^RD[-_ ]?\d+\s*[—–:-]\s*/i, ""), 110) + (r.private ? " [private]" : ""));
    lines.push("  " + r.path);
    if (r.summary && !d.summary) lines.push("  " + clip(r.summary, 160));
    if (opts.details) {
      if (d.summary && r.summary) lines.push("  " + clip(r.summary, 260));
      if (r.sha256) lines.push("  SHA-256: " + r.sha256);
      if (r.links?.length) lines.push("  Links: " + r.links.join(", "));
      if (r.related?.length) lines.push("  Related: " + r.related.join(", "));
    }
  }
  if (d.total > d.results.length) lines.push("Use --limit <n> to show more.");
  return lines;
}

function main() {
  const { args, opts } = parse(process.argv.slice(2));
  let command = args.shift();
  if (!command || command === "help" || opts.help) { console.log(HELP); return; }
  if (command === "refresh") command = "index";
  const commands = ["index", "types", "lookup", "search", "queue", "pending", "export", "ack", "status", "migrate"];
  if (!commands.includes(command)) throw new Error("Unknown command: " + command + ". Run --help.");
  const limit = opts.limit === undefined ? 8 : Number(opts.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("--limit must be an integer from 1 to 1000");
  if (opts["public-only"] && opts["include-private"]) throw new Error("Choose either --public-only or --include-private");

  const root = rootOf(opts.kb || defaultKb());
  const home = path.resolve(opts.home || process.env.LOOKUP_CACHE_HOME || path.join(app, CACHE_DIR));
  prepareStorage(home, [root]);
  const id = sha(normPath(root)).slice(0, 16);
  const dir = path.join(home, id);
  const durable = path.join(prepareDurable(home, root), id);

  for (const other of fs.readdirSync(home)) {
    if (other === id || !/^[a-f0-9]{16}$/.test(other)) continue;
    const legacy = path.join(home, other);
    if (fs.lstatSync(legacy).isSymbolicLink()) throw new Error("Storage path contains a link");
    if (!fs.lstatSync(legacy).isDirectory()) continue;
    if (fs.readdirSync(legacy).some((n) => n !== "cache" && n !== ".lock")) {
      const otherDurable = path.join(path.dirname(durable), other);
      withLock(otherDurable, () => withLock(legacy, () => migrateLegacy(legacy, otherDurable)));
    }
  }

  withLock(durable, () => withLock(dir, () => {
    migrateLegacy(dir, durable);
    if (command === "migrate") {
      if (args.length || !opts.from) throw new Error("Use migrate --from <existing .lookup-cache directory>");
      const d = importStorage(opts.from, home, id, durable);
      const sourceHome = path.resolve(opts.from);
      const sourceDurable = path.join(path.dirname(sourceHome), ".lookup-cache-pending");
      const others = new Set();
      for (const base of [sourceHome, sourceDurable]) {
        if (!fs.existsSync(base)) continue;
        for (const n of fs.readdirSync(base)) if (/^[a-f0-9]{16}$/.test(n) && n !== id) others.add(n);
      }
      for (const other of [...others].sort()) {
        const otherDir = path.join(home, other);
        const otherDurable = path.join(path.dirname(durable), other);
        withLock(otherDurable, () => withLock(otherDir, () => {
          const extra = importStorage(opts.from, home, other, otherDurable);
          d.durable += extra.durable;
          d.cache += extra.cache;
        }));
      }
      print({ ...d, durableStorage: durable }, opts, (x) => [
        "Imported " + x.durable + " durable file(s) and " + x.cache + " cache file(s); source retained",
        "Durable storage: " + x.durableStorage
      ]);
      return;
    }
    const settingsFile = path.join(durable, "settings.json");
    const settings = readJson(settingsFile, { publicOnly: false });
    if (typeof settings.publicOnly !== "boolean") throw new Error("Invalid storage settings");
    let publicOnly = settings.publicOnly;
    if (opts["public-only"]) publicOnly = true;
    if (opts["include-private"]) publicOnly = false;
    if (publicOnly !== settings.publicOnly) atomicWrite(settingsFile, JSON.stringify({ publicOnly }) + "\n");

    const index = new Index(root, dir, publicOnly);
    const queue = new Queue(index, durable);
    const options = { limit, type: opts.type, noRefresh: opts["no-refresh"], noFallback: opts["no-fallback"] };

    if (command === "index") {
      if (args.length) throw new Error("index takes no positional arguments");
      const d = index.refresh(Boolean(opts.force));
      print(d, opts, (x) => ["Indexed " + x.records + " R&D files · " + x.types + " types · " + x.updated + " updated · " + x.reused + " reused · " + x.skipped + " skipped"]);
    } else if (command === "status") {
      const s = index.check();
      const d = { fresh: s.fresh, missing: Boolean(s.missing), changed: s.changed.length, affected: s.affected, catalogueChanged: Boolean(s.catalogueChanged), corrupt: s.corrupt || [], pending: queue.entries().length, publicOnly };
      print(d, opts, (x) => [(x.fresh ? "Cache current" : x.missing ? "Cache missing" : "Cache stale") + " · " + x.changed + " changed file(s) · " + x.pending + " pending · " + (x.publicOnly ? "public only" : "public and private")]);
      if (!s.fresh) process.exitCode = 2;
    } else if (command === "types") {
      const s = index.ensure(opts["no-refresh"]);
      let list = Object.values(s.manifest.types);
      if (args.length) {
        const words = args.join(" ").toLowerCase().split(/\s+/).filter(Boolean);
        list = list.filter((t) => words.some((w) => (t.key + " " + t.name + " " + t.keywords.join(" ")).toLowerCase().includes(w)));
      }
      list.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
      const shown = opts.limit === undefined ? list : list.slice(0, limit);
      const d = { total: list.length, types: shown.map(({ key, name, count, keywords, origin }) => ({ key, name, count, keywords, origin })) };
      print(d, opts, (x) => [
        x.total + " type(s)" + (s.refreshed ? " · cache refreshed" : ""),
        ...x.types.map((t) => t.key + " (" + t.count + ")" + (t.origin === "derived-from-titles" ? " [derived]" : "") + " — " + t.keywords.slice(0, 5).join(", "))
      ]);
    } else if (command === "lookup" || command === "search") {
      if (!args.length && !(command === "lookup" && opts.type)) throw new Error("Provide a type, RD number or keyword");
      if (command === "search" && opts.type) throw new Error("search covers the full knowledge base; use lookup --type to restrict results");
      const d = command === "lookup" ? index.lookup(args, options) : index.search(args, options);
      print(d, opts, (x) => renderResults(x, opts));
    } else if (command === "queue") {
      if (args.length) throw new Error("Use queue options or --input <file.json>");
      let inputs;
      const fields = ["slice", "rd", "type", "finding", "tests", "commit", "maths", "k3"];
      if (opts.input) {
        if (fields.some((f) => opts[f] !== undefined) || opts.source) throw new Error("Do not combine --input with individual finding options");
        const p = path.resolve(opts.input);
        const st = fs.lstatSync(p);
        if (!st.isFile() || st.isSymbolicLink() || st.size > 2 * 1024 * 1024) throw new Error("Input must be a regular JSON file no larger than 2 MiB");
        const base = path.basename(p).toLowerCase();
        if (base.startsWith(".env") || !base.endsWith(".json")) throw new Error("Input must be a .json file");
        inputs = JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
        if (!Array.isArray(inputs)) inputs = [inputs];
      } else {
        const e = {};
        for (const f of fields) if (opts[f] !== undefined) e[f] = opts[f];
        if (opts.source) e.sources = opts.source;
        inputs = [e];
      }
      const results = [];
      for (const input of inputs) {
        try { results.push(queue.add(input)); }
        catch (e) {
          if (results.length) throw new Error(e.message + " Earlier entries in this input remain queued: " + results.length + ".");
          throw e;
        }
      }
      const count = queue.entries().length;
      print({ results, pending: count }, opts, (x) => [
        ...x.results.map((r) => r.status + " " + r.id.slice(0, 12) + (r.knownType === false ? " · unknown type; full keyword search required" : "")),
        count + " pending" + (count >= 3 ? " · ready for a combined draft" : "")
      ]);
    } else if (command === "pending") {
      const entries = queue.entries();
      const shown = opts.limit === undefined ? entries : entries.slice(0, limit);
      const d = { total: entries.length, entries: shown };
      print(d, opts, (x) => [
        x.total + " pending" + (x.total >= 3 ? " · ready for a combined draft" : ""),
        ...x.entries.map((e) => "- " + e.id.slice(0, 12) + " · " + e.entry.slice + " · " + e.entry.rd + " · " + e.type + " · " + clip(e.entry.finding, 120))
      ]);
    } else if (command === "export") {
      if (args.length) throw new Error("export takes no positional arguments");
      const d = queue.export({ out: opts.out, partial: opts.partial, all: opts.all, allowStale: opts["allow-stale"] });
      print(d, opts, (x) => ["Draft batch " + x.batch + " · " + x.exported + " finding(s) · " + x.pending + " still pending", x.file]);
    } else if (command === "ack") {
      if (args.length !== 1) throw new Error("ack requires one batch identifier");
      const d = queue.ack(args[0]);
      print(d, opts, (x) => ["Acknowledged " + x.acknowledged + " · " + x.pending + " pending · acknowledged entries retained in recorded/"]);
    }
  }));
}

try { main(); }
catch (e) {
  console.error("lookup-cache: " + e.message);
  process.exitCode = 1;
}
