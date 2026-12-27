import fs from "node:fs";
import path from "node:path";
import { sha, walk, readSafe, blocked, isPrivate, redact, loadSealed, saveSealed, ensureDir, assertNoLinks } from "./files.mjs";
import { tokens, queryTerms, frequencies, top, slug, clip, rdId } from "./text.mjs";

const VERSION = 3;
const CATALOGUE = ["AI_INDEX.md", "KB-CATEGORY-INDEX.md", "tools/kb-subjects.mjs", "private/KB-CATEGORY-INDEX.md"];
const HISTORICAL = new Set(["archive", "evidence", "transcripts", "template", "ai-reviews", "external-sources", "assets", "build"]);

export function isRecord(rel) {
  const parts = rel.split("/");
  const base = parts[parts.length - 1];
  if (!/\.md$/i.test(base)) return false;
  if (parts.slice(0, -1).some((p) => HISTORICAL.has(p.toLowerCase()))) return false;
  if (/^_?rd[-_ ]?\d+/i.test(base)) return true;
  const dir = parts.slice(0, -1).join("/").toLowerCase();
  if (/(?:^|\/)(?:rd-legacy|rd-absorbed)(?:\/|$)/.test(dir) && /(?:^|[-_])rd[-_]\d+/i.test(base)) return true;
  if (/^(?:private\/)?papers$/i.test(dir) && /(?:^|[-_])rd[-_]\d+/i.test(base)) return true;
  return false;
}

function optionalRead(root, rel, memo) {
  try { return readSafe(root, rel, memo); }
  catch (e) {
    if (e.code === "ENOENT" || e.code === "ENOTDIR") return null;
    return null;
  }
}

function quoted(s) {
  return [...s.matchAll(/"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g)].map((m) => m[1] ?? m[2]);
}

export function parseCatalogue(contents) {
  const types = Object.create(null);
  const aliases = Object.create(null);
  const mappings = Object.create(null);
  const add = (key, name = key) => {
    key = slug(key);
    if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(key)) return null;
    if (!types[key]) types[key] = { name, terms: [], origin: "catalogue" };
    return types[key];
  };
  const ai = contents["AI_INDEX.md"] || "";
  const section = ai.match(/<!-- SUBJECT-CATEGORIES-BEGIN -->([\s\S]*?)<!-- SUBJECT-CATEGORIES-END -->/);
  if (section) {
    for (const m of section[1].matchAll(/^\s*-\s+\x60([^\x60]+)\x60\s+[—–-]\s+\[([^\]]+)\]/gm)) add(m[1], m[2]);
  }
  const catalogue = contents["tools/kb-subjects.mjs"] || "";
  for (const line of catalogue.split(/\r?\n/)) {
    let m = line.match(/^\s*\{\s*key:\s*["']([^"']+)["']\s*,\s*name:\s*["']([^"']+)["']/);
    if (m) {
      const t = add(m[1], m[2]);
      const terms = line.match(/\bterms:\s*\[([^\]]*)\]/);
      if (t && terms) t.terms.push(...quoted(terms[1]));
      continue;
    }
    m = line.match(/^\s*\[\s*['"]([a-z0-9-]+)['"]\s*,\s*['"]([^'"]+)['"]\s*,\s*\[([^\]]*)\]/);
    if (m) {
      const t = add(m[1], m[2]);
      if (t) t.terms.push(...quoted(m[3]));
    }
    if (/\balias(?:es)?\b/i.test(line)) {
      for (const pair of line.matchAll(/\[\s*['"]([^'"]+)['"]\s*,\s*['"]([a-z0-9-]+)['"]\s*\]/g)) {
        aliases[slug(pair[1])] = pair[2];
      }
      const single = line.match(/for\s*\(const alias of \[([^\]]+)\]\)\s*aliases\.set\(alias,\s*['"]([^'"]+)['"]\)/);
      if (single) for (const a of quoted(single[1])) aliases[slug(a)] = single[2];
    }
  }
  for (const name of ["KB-CATEGORY-INDEX.md", "private/KB-CATEGORY-INDEX.md"]) {
    const content = contents[name];
    if (!content) continue;
    let current = null;
    for (const line of content.split(/\r?\n/)) {
      const h = line.match(/^#{2,4}\s+(.+?)\s*<a\s+id=["']([^"']+)["']/);
      if (h) { current = slug(h[2]); add(current, h[1].trim()); continue; }
      if (/^#{1,4}\s/.test(line)) { current = null; continue; }
      if (!current) continue;
      const l = line.match(/^\s*[-*]\s+\[.*?\]\(([^)]+)\)/);
      if (l) {
        let target = l[1].split("#")[0];
        try { target = decodeURIComponent(target); } catch { continue; }
        if (name.startsWith("private/") && !target.startsWith("../")) target = "private/" + target;
        target = path.posix.normalize(target);
        if (!target.startsWith("../") && !blocked(target)) {
          if (!mappings[target]) mappings[target] = [];
          if (!mappings[target].includes(current)) mappings[target].push(current);
        }
      }
    }
  }
  for (const [key, t] of Object.entries(types)) {
    aliases[key] = key;
    const n = slug(t.name);
    if (!aliases[n]) aliases[n] = key;
  }
  const convenience = {
    cryptography: "crypto", cryptographic: "crypto", "memory-security": "memory-safety",
    k3: "kleene-k3", performance: "perf", testing: "evaluation"
  };
  for (const [a, k] of Object.entries(convenience)) if (types[k] && !aliases[a]) aliases[a] = k;
  return { types, aliases, mappings };
}

function canonical(tag, cat) {
  const s = slug(tag);
  return cat.aliases[s] || s;
}

function extractLinks(text, rel, root, fileSet) {
  const links = [];
  const add = (target) => {
    if (links.length >= 8 || links.includes(target) || target === rel) return;
    if (!target || blocked(target)) return;
    if (fileSet.has(target)) links.push(target);
  };
  const head = text.slice(0, 32000);
  for (const m of head.matchAll(/\[[^\]\n]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    let t = m[1];
    if (/^(?:[a-z][a-z0-9+.-]*:|\/|#)/i.test(t)) continue;
    t = t.split("#")[0];
    try { t = decodeURIComponent(t); } catch { continue; }
    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(rel), t));
    if (!resolved.startsWith("../")) add(resolved);
    if (links.length >= 8) break;
  }
  return links;
}

export function extractSummary(text) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let fence = false;
  const paragraphs = [];
  let section = "";
  let buf = [];
  let skipped = false;
  const flush = () => {
    if (buf.length && !skipped) paragraphs.push({ section, text: buf.join(" ") });
    buf = [];
  };
  for (const line of lines.slice(0, 400)) {
    if (/^\s*(?:\x60{3}|~~~)/.test(line)) { flush(); fence = !fence; continue; }
    if (fence) continue;
    const h = line.match(/^#{1,6}\s+(.+)/);
    if (h) {
      flush(); section = h[1];
      skipped = /custody|provenance|key frames|visual coverage|references|source preservation|number allocation/i.test(section);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    const plain = line.replace(/^\s*>\s?/, "").replace(/^\s*[-*]\s+/, "").trim();
    if (/^(?:<!--|---|\||\*\*Subject tag)/i.test(plain)) { flush(); continue; }
    if (/^(?:\*\*)?(?:date|state|status|scope|source|source \(of record\)|from|owner intake batch|number allocation|channel|transcript|original video|subject tag|screen outcome|candidate links|depth|mode|trigger|recorded operation|provenance|sha-256)(?:\*\*)?\s*:/i.test(plain)) { flush(); continue; }
    if (/SUPPLIED CAPTION-TEXT|SHA-256\s*[:=]/i.test(plain)) { flush(); continue; }
    buf.push(plain);
  }
  flush();
  const good = (p) => p.text.length >= 40 && /[.!?]/.test(p.text);
  const preferred = paragraphs.find((p) => /summary|decision|abstract|findings?|conclusion|digest|what the source says|^result/i.test(p.section) && good(p));
  const chosen = preferred || paragraphs.find(good) || paragraphs.find((p) => p.text.length >= 30) || paragraphs[0];
  if (!chosen) return "";
  const cleaned = chosen.text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*/g, "");
  return clip(redact(cleaned), 260);
}

function makeRecord(root, rel, buf, cat, fileSet) {
  const text = buf.toString("utf8").replace(/^\uFEFF/, "");
  const base = path.posix.basename(rel);
  const id = rdId(base);
  const titleMatch = text.slice(0, 8000).match(/^#\s+(.+)$/m);
  const title = clip(redact(titleMatch ? titleMatch[1].trim() : base.replace(/\.md$/i, "")), 160);
  const header = text.slice(0, 16000).split(/^##\s/m)[0];
  const tagMatch = header.match(/^\*\*Subject tags:\*\*\s*(.+)$/mi);
  let types = [];
  let basis = "metadata";
  if (tagMatch) {
    types = tagMatch[1].replace(/\x60/g, "").split(",").map((x) => canonical(x.trim(), cat))
      .filter((x) => /^[a-z0-9][a-z0-9-]{0,79}$/.test(x));
  }
  if (!types.length && cat.mappings[rel]) { types = [...cat.mappings[rel]]; basis = "category-index"; }
  if (!types.length) {
    const titleTokens = new Set(tokens(title + " " + base));
    const scores = [];
    for (const [key, t] of Object.entries(cat.types)) {
      if (["analogue-photonics", "photonic-computing", "quantum-photonics"].includes(key) || key.startsWith("logic-")) continue;
      let score = 0;
      for (const term of [key, ...t.terms]) {
        const ts = tokens(term);
        if (ts.length && ts.every((x) => titleTokens.has(x))) score++;
      }
      if (score) scores.push([key, score]);
    }
    types = scores.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3).map((x) => x[0]);
    basis = "inferred";
  }
  if (!types.length) { types = ["unclassified"]; basis = "unclassified"; }
  types = [...new Set(types)].sort();
  const summary = extractSummary(text);
  const freq = frequencies(text.slice(0, 32000));
  for (const t of tokens(title)) if (t.length > 2) freq.set(t, (freq.get(t) || 0) + 8);
  const keywords = top(freq, 12);
  // Store a bounded vocabulary so cached keyword searches cover more than the short summary.
  const vocabulary = [...new Set(tokens(text.slice(0, 32000)))].filter((t) => t.length > 1);
  const related = [...new Set([...text.slice(0, 32000).matchAll(/\bRD[-_](\d{3,8})\b/gi)].map((m) => "RD-" + m[1].padStart(4, "0")))]
    .filter((x) => x !== id).slice(0, 8);
  return {
    id: id || base, path: rel, sha256: sha(buf), title, summary, types, basis,
    keywords, vocabulary: vocabulary.join(" "), links: extractLinks(text, rel, root, fileSet),
    related, private: isPrivate(rel)
  };
}

function catalogueState(root, publicOnly, memo) {
  const contents = {};
  const hashes = {};
  for (const rel of CATALOGUE) {
    if (publicOnly && isPrivate(rel)) continue;
    const b = optionalRead(root, rel, memo);
    hashes[rel] = b ? sha(b) : null;
    if (b) contents[rel] = b.toString("utf8");
  }
  return { contents, hashes };
}

function inventory(root, publicOnly) {
  return walk(root, {
    excludePrivate: publicOnly,
    accept: isRecord,
    skipDir: (_r, name) => HISTORICAL.has(name.toLowerCase())
  });
}

function typeFile(dir, key) {
  // Hash suffix prevents collisions on case-insensitive filesystems and reserved Windows names.
  return path.join(dir, "cache", "types", key.replace(/[^a-z0-9-]/g, "_") + "-" + sha(key).slice(0, 8) + ".json");
}

function newest(a, b) {
  const n = (r) => Number((r.id.match(/\d+/) || [0])[0]);
  return n(b) - n(a) || a.path.localeCompare(b.path);
}

const GENERIC_TITLES = new Set("intake explained minute single split code codex caption transcript private public part chapter guide overview introduction understanding how why galerina finding report research study analysis note design result review corpus transcript index draft proposal spec specification system model using based new old final update record data project implementation approach method plan".split(" "));

function deriveTopics(records, cat) {
  const counts = new Map();
  for (const r of records) {
    for (const t of new Set(tokens(r.title.replace(/^RD[-_ ]?\d+/i, "")))) {
      if (t.length < 4 || /^\d/.test(t) || GENERIC_TITLES.has(t)) continue;
      counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  const known = new Set();
  for (const [k, t] of Object.entries(cat.types)) {
    for (const x of tokens(k + " " + t.name)) known.add(x);
  }
  for (const a of Object.keys(cat.aliases)) known.add(singularAlias(a));
  const derived = [];
  for (const [term, count] of [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    if (count < 3) break;
    if (known.has(term) || frequencies(term).size === 0 || !/^[a-z][a-z0-9-]*$/.test(term)) continue;
    derived.push({ key: term, count });
    if (derived.length >= 12) break;
  }
  // Preserve recurring thermal research even when it is outside the most frequent titles.
  for (const term of ["thermal", "temperature"]) {
    if ((counts.get(term) || 0) >= 2 && !known.has(term) && !derived.some((d) => d.key === term))
      derived.push({ key: term, count: counts.get(term) });
  }
  return derived;
}
function singularAlias(a) { return tokens(a).join("-"); }

export class Index {
  constructor(root, dir, publicOnly = false) {
    this.root = root; this.dir = dir; this.publicOnly = publicOnly;
    this.memo = new Map();
  }
  manifestPath() { return path.join(this.dir, "cache", "manifest.json"); }
  loadManifest() {
    const m = loadSealed(this.manifestPath());
    if (!m || m.version !== VERSION || m.root !== this.root || m.publicOnly !== this.publicOnly) return null;
    return m;
  }

  snapshot() {
    const cat = catalogueState(this.root, this.publicOnly, this.memo);
    const inv = inventory(this.root, this.publicOnly);
    const files = Object.create(null);
    const buffers = new Map();
    let skipped = inv.skipped.links + inv.skipped.errors;
    for (const rel of inv.files) {
      try {
        const b = readSafe(this.root, rel, this.memo);
        files[rel] = sha(b);
        buffers.set(rel, b);
      } catch { skipped++; }
    }
    return { cat, files, buffers, skipped };
  }

  check(type = null) {
    const m = this.loadManifest();
    const snap = this.snapshot();
    const changed = new Set();
    if (!m) return { fresh: false, missing: true, changed: [], affected: [], snap, manifest: null };
    const catalogueChanged = JSON.stringify(m.catalogue) !== JSON.stringify(snap.cat.hashes);
    for (const p of new Set([...Object.keys(m.files), ...Object.keys(snap.files)])) {
      if (m.files[p]?.sha256 !== snap.files[p] || !m.files[p] || !snap.files[p]) changed.add(p);
    }
    const affected = new Set();
    for (const p of changed) for (const t of m.files[p]?.types || []) affected.add(t);
    const corrupt = [];
    const keys = type ? [type] : Object.keys(m.types);
    for (const k of keys) {
      if (!m.types[k]) continue;
      const t = loadSealed(typeFile(this.dir, k));
      if (!t || t.generation !== m.generation || t.key !== k) corrupt.push(k);
    }
    const records = loadSealed(path.join(this.dir, "cache", "records.json"));
    const recordsBad = !records || records.generation !== m.generation;
    return {
      fresh: !catalogueChanged && changed.size === 0 && corrupt.length === 0 && !recordsBad,
      catalogueChanged, changed: [...changed], affected: [...affected], corrupt, snap, manifest: m, records
    };
  }

  refresh(force = false) {
    const state = this.check();
    if (state.fresh && !force) return { records: Object.keys(state.manifest.files).length, types: Object.keys(state.manifest.types).length, updated: 0, reused: Object.keys(state.manifest.files).length, skipped: state.snap.skipped };
    const { snap } = state;
    const cat = parseCatalogue(snap.cat.contents);
    const old = state.records?.records || {};
    const changed = new Set(state.changed || []);
    const records = Object.create(null);
    let updated = 0, reused = 0;
    // Link targets are collected without reading their contents.
    const all = walk(this.root, {
      excludePrivate: this.publicOnly,
      accept: (r) => /\.(?:md|txt)$/i.test(r)
    });
    const fileSet = new Set(all.files);
    for (const [rel, hash] of Object.entries(snap.files)) {
      const prev = old[rel];
      if (!force && prev && prev.sha256 === hash && !changed.has(rel) && !state.catalogueChanged) {
        records[rel] = { ...prev, links: prev.links.filter((l) => fileSet.has(l)) };
        // Refresh links when a previously missing target may now exist.
        if (state.manifest && state.changed.length) {
          const freshLinks = extractLinks(snap.buffers.get(rel).toString("utf8"), rel, this.root, fileSet);
          records[rel].links = freshLinks;
        }
        reused++;
      } else {
        records[rel] = makeRecord(this.root, rel, snap.buffers.get(rel), cat, fileSet);
        updated++;
      }
    }

    const list = Object.values(records);
    const derived = deriveTopics(list, cat);
    const groups = new Map();
    const add = (key, r) => {
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(r);
    };
    for (const r of list) {
      for (const t of r.types) add(t, r);
      const title = new Set(tokens(r.title));
      for (const d of derived) if (title.has(d.key) && !r.types.includes(d.key)) add(d.key, r);
    }
    const generation = sha(JSON.stringify({
      version: VERSION, root: this.root, publicOnly: this.publicOnly,
      catalogue: snap.cat.hashes, files: snap.files
    }));
    const documentFrequency = new Map();
    for (const r of list) for (const k of r.keywords) documentFrequency.set(k, (documentFrequency.get(k) || 0) + 1);
    const types = Object.create(null);
    for (const [key, group] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
      const relevanceTerms = new Set(queryTerms([key, cat.types[key]?.name || "", ...(cat.types[key]?.terms || [])].join(" ")));
      const relevance = new Map(group.map((r) => {
        const title = new Set(tokens(r.title));
        let score = 0;
        for (const term of relevanceTerms) if (title.has(term)) score += 3;
        for (const term of queryTerms(key)) if (title.has(term)) score += 5;
        return [r.path, score];
      }));
      group.sort((a, b) => (relevance.get(b.path) - relevance.get(a.path)) || newest(a, b));
      const freq = new Map();
      for (const r of group) for (const k of r.keywords) {
        const weight = Math.log(1 + list.length / (1 + (documentFrequency.get(k) || 0)));
        freq.set(k, (freq.get(k) || 0) + weight);
      }
      const definition = cat.types[key];
      const isDerived = !definition && derived.some((d) => d.key === key) && !group.some((r) => r.types.includes(key));
      const summary = group.slice(0, 3).map((r) => r.id + ": " + clip(r.summary || r.title, 150)).join(" | ");
      const keywords = [...new Set([
        ...queryTerms(key),
        ...(definition ? definition.terms.flatMap((t) => queryTerms(t)).slice(0, 8) : []),
        ...top(freq, 10)
      ])].slice(0, 18);
      const meta = {
        key, name: definition?.name || key, origin: isDerived ? "derived-from-titles" : key === "unclassified" ? "unclassified" : "subject",
        count: group.length, summary, keywords
      };
      types[key] = meta;
      const file = typeFile(this.dir, key);
      const previous = !force ? loadSealed(file) : null;
      const data = {
        key, generation, ...meta,
        catalogue: snap.cat.hashes,
        sources: group.map((r) => ({ path: r.path, sha256: r.sha256 })),
        records: group.map((r) => r.path)
      };
      if (!previous || JSON.stringify(previous) !== JSON.stringify(data)) saveSealed(file, data);
    }
    const files = Object.create(null);
    for (const r of list) files[r.path] = { sha256: r.sha256, types: [...r.types] };
    for (const [key, group] of groups) {
      if (types[key].origin === "derived-from-titles") for (const r of group) files[r.path].types.push(key);
    }
    saveSealed(path.join(this.dir, "cache", "records.json"), { generation, records });
    const manifest = {
      version: VERSION, generation, root: this.root, publicOnly: this.publicOnly,
      catalogue: snap.cat.hashes, aliases: cat.aliases, catalogueTypes: cat.types,
      files, types, skipped: snap.skipped
    };
    saveSealed(this.manifestPath(), manifest);
    // Remove only obsolete generated type caches.
    const typeDir = path.join(this.dir, "cache", "types");
    ensureDir(typeDir);
    const keep = new Set(Object.keys(types).map((k) => path.basename(typeFile(this.dir, k))));
    for (const name of fs.readdirSync(typeDir)) {
      if (!keep.has(name) && /^[a-z0-9-]+-[a-f0-9]{8}\.json$/.test(name)) {
        const p = path.join(typeDir, name);
        assertNoLinks(p);
        fs.unlinkSync(p);
      }
    }
    return { records: list.length, types: Object.keys(types).length, updated, reused, skipped: snap.skipped };
  }

  ensure(noRefresh = false) {
    const state = this.check();
    if (state.fresh) return { ...state, refreshed: false };
    if (noRefresh) {
      const detail = state.missing ? "index missing" : [
        state.changed.length + " changed, added or removed source file(s)",
        state.catalogueChanged ? "catalogue changed" : "",
        state.affected.length ? "affected types: " + state.affected.slice(0, 8).join(", ") : ""
      ].filter(Boolean).join("; ");
      throw new Error("Stale cache: " + detail + ". Run index to refresh.");
    }
    this.refresh();
    const m = this.loadManifest();
    const records = loadSealed(path.join(this.dir, "cache", "records.json"));
    if (!m || !records || records.generation !== m.generation) throw new Error("Unable to read refreshed cache");
    return { fresh: true, manifest: m, records, refreshed: true, changed: state.changed || [] };
  }

  resolveType(m, input) {
    const s = slug(input);
    if (Object.hasOwn(m.types, s)) return s;
    const a = Object.hasOwn(m.aliases, s) ? m.aliases[s] : null;
    if (a && Object.hasOwn(m.types, a)) return a;
    return null;
  }

  getType(state, key) {
    const t = loadSealed(typeFile(this.dir, key));
    if (!t || t.generation !== state.manifest.generation) throw new Error("Type cache is stale or corrupt; run index");
    const records = t.sources.map((s) => {
      const r = state.records.records[s.path];
      if (!r || r.sha256 !== s.sha256) throw new Error("Type cache does not match source records; run index --force");
      return r;
    });
    return { ...t, entries: records };
  }

  lookup(query, opts = {}) {
    const state = this.ensure(opts.noRefresh);
    const m = state.manifest;
    const q = query.join(" ").trim();
    let type = null;
    if (opts.type) {
      type = this.resolveType(m, opts.type);
      if (!type) {
        if (opts.noFallback) return { mode: "none", results: [], total: 0, message: "Unknown type. Run search for a full keyword search." };
        return this.fallback(query, opts, "Unknown type");
      }
    } else type = this.resolveType(m, q);

    let pool;
    let selected = null;
    if (type) {
      selected = this.getType(state, type);
      pool = selected.entries;
    } else pool = Object.values(state.records.records);

    const exactId = /^rd[-_ ]?\d+$/i.test(q) ? rdId(q) : null;
    let results;
    let clear = true;
    if (type && (!opts.type || !q || this.resolveType(m, q) === type)) {
      results = pool.map((r) => ({ ...publicRecord(r), score: 0 }));
    } else if (exactId) {
      results = pool.filter((r) => r.id === exactId).map((r) => ({ ...publicRecord(r), score: 100 }));
      clear = results.length > 0;
    } else {
      const terms = queryTerms(query);
      if (!terms.length) throw new Error("Provide a type, RD number or keyword");
      const ranked = rank(pool, terms, true);
      results = ranked;
      clear = ranked.length > 0 && ranked[0].matched.length === terms.length;
      // A single keyword is clear when it occurs in a title or the record's main keywords.
      if (clear && !ranked.some((r) => r.primary === terms.length)) clear = false;
    }
    if (!clear && !opts.noFallback) return this.fallback(query, opts, "No clear cached match");
    const limit = opts.limit || 8;
    const out = {
      mode: "cache", type, total: results.length, refreshed: state.refreshed,
      results: results.slice(0, limit)
    };
    if (selected) out.summary = { name: selected.name, text: selected.summary, keywords: selected.keywords, origin: selected.origin };
    if (!clear) out.message = "No clear cached match. Run search for a full keyword search.";
    return out;
  }

  fallback(query, opts, reason) {
    const result = this.search(query, opts);
    return { ...result, mode: "full-fallback", message: reason + "; searched the full knowledge base." };
  }

  search(query, opts = {}) {
    const terms = queryTerms(query);
    if (!terms.length) throw new Error("Provide at least one keyword");
    const inv = walk(this.root, { excludePrivate: this.publicOnly, accept: (r) => /\.(?:md|markdown|txt)$/i.test(r) });
    const counts = Object.fromEntries(terms.map((t) => [t, 0]));
    const stems = terms.map((term) => term.length > 3 && term.endsWith("y") ? [term, term.slice(0, -1) + "ies"] : [term]);
    const hits = [];
    let searched = 0, skipped = inv.skipped.links + inv.skipped.errors;
    const memo = new Map();
    for (const rel of inv.files) {
      let buf;
      try { buf = readSafe(this.root, rel, memo); }
      catch { skipped++; continue; }
      searched++;
      const text = buf.toString("utf8");
      const lower = text.toLowerCase();
      const relLower = rel.toLowerCase();
      const matched = terms.filter((term, i) => {
        const stem = stems[i];
        return containsTerm(lower, term, stem, text) || containsTerm(relLower, term, stem);
      });
      for (const term of matched) counts[term]++;
      if (!matched.length) continue;
      const titleMatch = text.slice(0, 8000).match(/^#\s+(.+)$/m);
      const title = clip(redact(titleMatch ? titleMatch[1] : path.posix.basename(rel)), 160);
      const primary = new Set(tokens(title + " " + rel));
      const p = terms.filter((term) => primary.has(term)).length;
      let score = matched.length * 20 + p * 8;
      if (isRecord(rel)) score += 6;
      if (rel.split("/").some((x) => HISTORICAL.has(x.toLowerCase()))) score -= 12;
      hits.push({ id: isRecord(rel) ? rdId(path.posix.basename(rel)) : null, path: rel, title, score, matched, private: isPrivate(rel) });
    }
    hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
    const limit = opts.limit || 8;
    const results = hits.slice(0, limit).map((h) => {
      try {
        const buf = readSafe(this.root, h.path, new Map());
        const text = buf.toString("utf8");
        const lines = text.split(/\r?\n/);
        const line = lines.find((l) => {
          const ts = new Set(tokens(l));
          return terms.some((t) => ts.has(t)) && !/^#\s/.test(l);
        });
        return { ...h, sha256: sha(buf), summary: clip(redact(line || extractSummary(text)), 220), links: [] };
      } catch { return { ...h, summary: "", links: [] }; }
    });
    return { mode: "full", terms, counts, searched, skipped, total: hits.length, results };
  }
}

export function publicRecord(r) {
  const { vocabulary, ...rest } = r;
  return rest;
}

function rank(pool, terms, cached = false) {
  const out = [];
  for (const r of pool) {
    const primary = new Set(tokens([r.id, r.title, r.keywords.join(" "), r.types.join(" ")].join(" ")));
    const all = cached ? new Set([...primary, ...r.vocabulary.split(" ")]) : primary;
    const matched = terms.filter((t) => all.has(t));
    if (!matched.length) continue;
    const p = terms.filter((t) => primary.has(t)).length;
    const title = new Set(tokens(r.title));
    const score = matched.length * 20 + p * 5 + terms.filter((t) => title.has(t)).length * 5;
    out.push({ ...publicRecord(r), score, matched, primary: p });
  }
  return out.sort((a, b) => b.score - a.score || newest(a, b));
}

function containsTerm(text, term, variants, original = null) {
  for (const v of variants) {
    let pos = text.indexOf(v);
    while (pos !== -1) {
      const before = pos > 0 ? text[pos - 1] : "";
      let end = pos + v.length;
      let after = text.slice(end, end + 2);
      const camelBefore = original && original.length === text.length && pos > 0 && /[a-z0-9]/.test(original[pos - 1]) && /[A-Z]/.test(original[pos]);
      const boundaryBefore = !before || !/[\p{L}\p{N}]/u.test(before) || camelBefore;
      if (boundaryBefore) {
        const boundary = (c) => !c || !/[\p{L}\p{N}]/u.test(c[0]);
        if (boundary(after)) return true;
        if (original && original.length === text.length && /[A-Z]/.test(original[end] || "") && /[a-z0-9]/.test(original[end - 1] || "")) return true;
        if (v === term) {
          if (after[0] === "s" && boundary(after.slice(1))) return true;
          if (after === "es" && boundary(text[end + 2] || "")) return true;
        }
      }
      pos = text.indexOf(v, pos + Math.max(1, v.length));
    }
  }
  return false;
}
