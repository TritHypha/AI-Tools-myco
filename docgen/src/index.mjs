// index.mjs — safe scanning, incremental cache, relations, and rendering.
import fs from "node:fs";
import * as path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { LANG, cmp, sorted, uniq, clip, extract, hasPrivateKey } from "./extract.mjs";
import { isProjectCacheName, isProjectCacheLocation, excludedLocations, within } from "../../project-cache/src/exclusions.mjs";

export const CACHE_DIR = ".docgen";
export const VERSION = 1;
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
const OWNER = "docgen-owned-cache-v1\n";
const IGNORE = "*\n";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const json = (v) => JSON.stringify(v, null, 2) + "\n";
const P = path.posix;

const SKIP_DIRS = new Set([
  ".git", ".hg", ".svn", ".myco", ".mycomap", CACHE_DIR, ".lookup-cache", ".lookupcache", ".lookup-cache-pending",
  ".codebase-memory", ".worktrees", ".next", ".nuxt", ".cache", ".turbo", ".venv", "venv",
  "__pycache__", "node_modules", "dist", "build", "out", "target", "coverage",
  "keys", "gdpr-agent", ".ssh", ".gnupg", ".aws", "secrets", "wallets",
]);

export function sensitive(rel) {
  const parts = rel.replace(/\\/g, "/").split("/").filter(Boolean).map((s) => s.toLowerCase().replace(/[. ]+$/, ""));
  for (const s of parts) {
    const cacheName = s.split(":")[0].replace(/[. ]+$/, "");
    if ([".mycomap", CACHE_DIR, ".lookup-cache", ".lookupcache", ".lookup-cache-pending"].includes(cacheName) || isProjectCacheName(cacheName)) return true;
    if (["keys", "gdpr-agent", ".ssh", ".gnupg", ".aws", ".myco", ".mycomap", CACHE_DIR, ".lookup-cache", ".lookupcache"].includes(s)) return true;
    if (s.startsWith(".env") || s.endsWith(".env") || s === ".cookie" || s === "bitcoin.conf" || s === "receiving.local") return true;
    if (/wallet|seed[-_. ]?phrase|private[-_. ]?key/.test(s)) return true;
    if (/^id_(rsa|ed25519|ecdsa|dsa)(\.|$)/.test(s)) return true;
    if (/\.(pem|key|p12|pfx|jks|keystore|kdbx)$/.test(s)) return true;
    if (/^(credentials|secrets?)(\.|$)/.test(s)) return true;
  }
  return false;
}

function lstat(p) {
  try { return fs.lstatSync(p); }
  catch (e) { if (e.code === "ENOENT") return null; throw e; }
}

export function inside(root, p) {
  const rel = path.relative(root, p);
  return rel === "" || (rel !== ".." && !rel.startsWith(".." + path.sep) && !path.isAbsolute(rel));
}

function samePath(a, b) {
  return process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

function safeRel(rel) {
  return typeof rel === "string" && rel.length > 0 && !rel.includes("\\") && !rel.includes("\0") &&
    !P.isAbsolute(rel) && !/^[A-Za-z]:/.test(rel) &&
    rel.split("/").every((s) => s && s !== "." && s !== "..");
}

function assertNoLinks(abs) {
  const resolved = path.resolve(abs);
  const root = path.parse(resolved).root;
  let cur = root;
  for (const part of resolved.slice(root.length).split(path.sep).filter(Boolean)) {
    cur = path.join(cur, part);
    const st = lstat(cur);
    if (!st) break;
    if (st.isSymbolicLink()) throw new Error("refusing symbolic link or junction: " + cur);
  }
}

function canonicalFuture(abs) {
  const resolved = path.resolve(abs);
  let cur = resolved;
  const rest = [];
  while (!lstat(cur)) {
    const parent = path.dirname(cur);
    if (parent === cur) break;
    rest.unshift(path.basename(cur));
    cur = parent;
  }
  return path.join(fs.realpathSync.native(cur), ...rest);
}

export function locate(rootArg = ".", outArg) {
  const root = fs.realpathSync.native(path.resolve(rootArg));
  if (!fs.statSync(root).isDirectory()) throw new Error("project root is not a directory");
  if (sensitive(root.split(path.sep).join("/")) || isProjectCacheLocation(root)) throw new Error("refusing to index a sensitive or excluded directory");
  let out;
  if (outArg) {
    const requestedOut = path.resolve(outArg);
    if (lstat(requestedOut)?.isSymbolicLink()) throw new Error("refusing symbolic link output directory");
    out = canonicalFuture(requestedOut);
  } else out = path.join(root, CACHE_DIR);
  if (inside(out, root)) throw new Error("output directory must not be the project root or one of its parents");
  if (inside(root, out)) {
    const parts = path.relative(root, out).split(path.sep).map((s) => s.toLowerCase());
    if (parts.some((s) => [".git", ".myco", ".mycomap", ".lookup-cache", ".lookupcache", ".lookup-cache-pending", "keys", "gdpr-agent", ".ssh", ".gnupg"].includes(s))) {
      throw new Error("refusing output inside a protected directory");
    }
  }
  const outputParts = out.split(path.sep).map((s) => s.toLowerCase().split(":")[0].replace(/[. ]+$/, ""));
  if (outputParts.some((s) => [".myco", ".mycomap", ".lookup-cache", ".lookupcache", ".lookup-cache-pending"].includes(s))) {
    throw new Error("refusing output inside another app's storage directory");
  }
  if (isProjectCacheLocation(out)) throw new Error("refusing output inside project-cache storage");
  assertNoLinks(out);
  return { root, out };
}

function readRegular(abs, root, max = MAX_FILE_BYTES) {
  const before = fs.lstatSync(abs);
  if (!before.isFile() || before.isSymbolicLink()) throw new Error("not a regular file");
  if (before.nlink > 1) throw new Error("hard-linked file");
  if (before.size > max) throw new Error("file too large");
  if (!inside(root, fs.realpathSync.native(abs))) throw new Error("file escapes root");
  const fd = fs.openSync(abs, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0));
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.ino !== before.ino || st.dev !== before.dev || st.size > max) throw new Error("file changed while opening");
    const buf = fs.readFileSync(fd);
    if (buf.length > max) throw new Error("file too large");
    return buf;
  } finally { fs.closeSync(fd); }
}

function scan(loc, previous = {}) {
  const { root, out } = loc;
  const projectCaches = excludedLocations();
  const files = new Map();
  const present = new Map();
  const skipped = [];
  const walk = (dir, relDir) => {
    const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => cmp(a.name, b.name));
    for (const e of entries) {
      const rel = relDir ? relDir + "/" + e.name : e.name;
      const abs = path.join(dir, e.name);
      if (samePath(abs, out)) { present.set(rel, "excluded"); continue; }
      if (e.isSymbolicLink()) { present.set(rel, "excluded"); skipped.push({ path: rel, reason: "symbolic link" }); continue; }
      if (sensitive(rel) || projectCaches.some((c) => within(c, abs))) { present.set(rel, "excluded"); continue; }
      if (e.isDirectory()) {
        const lower = e.name.toLowerCase().replace(/[. ]+$/, "");
        if (SKIP_DIRS.has(lower)) { present.set(rel, "excluded"); continue; }
        present.set(rel, "directory");
        walk(abs, rel);
        continue;
      }
      if (!e.isFile()) { present.set(rel, "excluded"); continue; }
      present.set(rel, "file");
      if (!LANG.has(P.extname(e.name).toLowerCase())) continue;
      let buf;
      try { buf = readRegular(abs, root); }
      catch (err) {
        present.set(rel, "excluded");
        skipped.push({ path: rel, reason: err.code || err.message });
        continue;
      }
      const h = hash(buf);
      const old = Object.hasOwn(previous, rel) ? previous[rel] : null;
      if (old && old.hash === h) {
        files.set(rel, { hash: h, data: old.data, reused: true });
        continue;
      }
      let content;
      try { content = new TextDecoder("utf-8", { fatal: true }).decode(buf); }
      catch { present.set(rel, "excluded"); skipped.push({ path: rel, reason: "invalid UTF-8" }); continue; }
      if (content.includes("\0") || hasPrivateKey(content)) {
        present.set(rel, "excluded");
        skipped.push({ path: rel, reason: content.includes("\0") ? "binary" : "private key content" });
        continue;
      }
      files.set(rel, { hash: h, data: extract(rel, content), reused: false });
    }
  };
  walk(root, "");
  return { files, present, skipped };
}

function normalizeLocal(base, spec) {
  const joined = P.normalize(P.join(base, spec));
  if (joined === ".." || joined.startsWith("../") || P.isAbsolute(joined)) return null;
  return joined === "." ? "" : joined.replace(/\/$/, "");
}

function resolver(files) {
  const first = (list) => list.find((p) => p !== null && files.has(p)) || null;
  const withExt = (base, exts) => {
    if (base === null) return null;
    const list = [base];
    for (const e of exts) list.push(base + e);
    for (const e of exts) for (const n of ["index", "mod", "__init__"]) list.push(P.join(base || ".", n + e));
    const direct = first(list);
    if (direct) return direct;
    const m = /^(.*)\.(m?js|cjs|jsx)$/.exec(base);
    if (m) {
      const alternatives = m[2] === "mjs" ? [".mts"] : m[2] === "cjs" ? [".cts"] : [".ts", ".tsx"];
      return first(alternatives.map((e) => m[1] + e));
    }
    return null;
  };
  const jsExt = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];
  const parent = (p) => (!p || P.dirname(p) === "." ? "" : P.dirname(p));
  return (d, imp) => {
    const spec = imp.spec;
    const dir = parent(d.path);
    if (d.language === "python") {
      const dots = /^\.+/.exec(spec)?.[0] || "";
      const rest = spec.slice(dots.length).replace(/\./g, "/");
      let bases = [];
      if (dots) {
        let b = dir;
        for (let i = 1; i < dots.length; i++) {
          if (!b) return [];
          b = parent(b);
        }
        bases = [P.join(b, rest)];
      } else bases = [rest, P.join("src", rest), P.join(dir, rest)];
      for (const b of bases) {
        const n = normalizeLocal("", b);
        if (n === null) continue;
        const result = [];
        for (const name of imp.names || []) {
          if (name === "*") continue;
          const sub = first([P.join(n, name + ".py"), P.join(n, name, "__init__.py"), P.join(n, name + ".pyi")]);
          if (sub) result.push(sub);
        }
        const main = n ? first([n + ".py", n + ".pyi", P.join(n, "__init__.py")]) : first(["__init__.py"]);
        if (main && !result.length) result.push(main);
        if (result.length) return sorted(result);
      }
      return [];
    }
    if (d.language === "rust") {
      const stem = P.basename(d.path).replace(/\.rs$/i, "");
      const moduleDir = ["lib", "main", "mod", "build"].includes(stem) ? dir : P.join(dir, stem);
      const rustFile = (b) => first([b + ".rs", P.join(b, "mod.rs")]);
      if (spec.startsWith("mod:")) {
        const r = rustFile(P.join(moduleDir, spec.slice(4)));
        return r ? [r] : [];
      }
      const parts = spec.replace(/^::/, "").split("::");
      let b = null;
      if (parts[0] === "crate") {
        const idx = ("/" + d.path).lastIndexOf("/src/");
        b = idx >= 0 ? d.path.slice(0, idx + 3) : "src";
        parts.shift();
      } else if (parts[0] === "self") { b = moduleDir; parts.shift(); }
      else if (parts[0] === "super") {
        b = parent(moduleDir);
        parts.shift();
        while (parts[0] === "super") { b = parent(b); parts.shift(); }
      } else {
        if (!rustFile(P.join(moduleDir, parts[0]))) return [];
        b = moduleDir;
      }
      let found = null;
      for (const part of parts) {
        const name = part.replace(/\{.*$/, "").trim();
        if (!/^\w+$/.test(name)) break;
        b = P.join(b, name);
        const r = rustFile(b);
        if (r) found = r;
      }
      return found ? [found] : [];
    }
    const exts = d.language === "fungi" ? [".fungi", ".gate"] : jsExt;
    if (spec.startsWith("./") || spec.startsWith("../")) {
      const r = withExt(normalizeLocal(dir, spec), exts);
      return r ? [r] : [];
    }
    if (d.language === "fungi") {
      for (const c of [normalizeLocal(dir, spec), normalizeLocal("", spec)]) {
        const r = withExt(c, exts);
        if (r) return [r];
      }
    }
    return [];
  };
}

function decode(s) {
  try { return decodeURIComponent(s); } catch { return null; }
}

function checkLink(d, link, scanned) {
  const target = link.target;
  const result = (status, extra = {}) => ({ target, line: link.line, status, ...extra });
  if (link.missingReference) return result("broken", { reason: "undefined reference" });
  if (/^\/[a-z]:[\\/]/i.test(target)) return result("unchecked", { reason: "absolute path" });
  if (/^(?:[a-z][a-z0-9+.-]*:)/i.test(target)) {
    if (/^file:/i.test(target) || /^[a-z]:[\\/]/i.test(target)) return result("unchecked", { reason: "absolute path" });
    return result("external");
  }
  if (target.startsWith("//")) return result("external");
  const hashAt = target.indexOf("#");
  let rawPath = hashAt >= 0 ? target.slice(0, hashAt) : target;
  const fragment = hashAt >= 0 ? decode(target.slice(hashAt + 1)) : "";
  rawPath = rawPath.split("?")[0];
  const decoded = decode(rawPath);
  if (decoded === null || fragment === null) return result("broken", { reason: "invalid URL encoding" });
  let dest;
  if (!decoded) dest = d.path;
  else {
    const normalized = decoded.replace(/\\/g, "/");
    const dir = P.dirname(d.path) === "." ? "" : P.dirname(d.path);
    dest = normalized.startsWith("/") ? normalizeLocal("", normalized.slice(1)) : normalizeLocal(dir, normalized);
  }
  if (dest === null) return result("unchecked", { reason: "outside project root" });
  if (!dest) return result("ok", { resolved: "" });
  const parts = dest.split("/");
  for (let i = 1; i <= parts.length; i++) {
    if (scanned.present.get(parts.slice(0, i).join("/")) === "excluded") return result("unchecked", { reason: "excluded or symbolic link" });
  }
  if (!scanned.present.has(dest)) return result("broken", { reason: "missing target", resolved: dest });
  const doc = scanned.files.get(dest)?.data;
  if (fragment && doc?.language === "markdown" && !doc.anchors.includes(fragment)) {
    return result("broken", { reason: "missing anchor", resolved: dest });
  }
  return result("ok", { resolved: dest });
}

function stem(p) {
  return P.basename(p).replace(/\.[^.]+$/, "").toLowerCase();
}
function testStem(p) {
  return stem(p).replace(/\.(test|spec)$/, "").replace(/^test[_-]/, "").replace(/[_-]tests?$/, "");
}

function relate(scanned, previous, fresh) {
  const { files } = scanned;
  const resolve = resolver(files);
  const rel = new Map();
  for (const p of files.keys()) {
    rel.set(p, { dependencies: [], imports: [], usedBy: [], tests: [], documentedBy: [], documents: [], links: [], staleDocs: [] });
  }
  const basename = new Map();
  for (const p of files.keys()) {
    const b = P.basename(p);
    if (!basename.has(b)) basename.set(b, []);
    basename.get(b).push(p);
  }
  const mention = (d, value) => {
    const dir = P.dirname(d.path) === "." ? "" : P.dirname(d.path);
    for (const c of [normalizeLocal(dir, value), normalizeLocal("", value)]) if (c && files.has(c)) return c;
    if (!value.includes("/")) {
      const matches = basename.get(value) || [];
      if (matches.length === 1) return matches[0];
    }
    return null;
  };

  const baselines = Object.create(null);
  for (const [p, f] of files) {
    const d = f.data, r = rel.get(p);
    for (const imp of d.imports) {
      const targets = resolve(d, imp);
      const local = imp.spec.startsWith(".") || imp.spec.startsWith("mod:") ||
        (d.language === "rust" && /^(crate|self|super)::/.test(imp.spec));
      r.imports.push({ ...imp, targets, status: targets.length ? "local" : local ? "unresolved" : "external" });
      for (const t of targets) if (t !== p) {
        r.dependencies.push(t);
        rel.get(t).usedBy.push(p);
        if (d.isTest) rel.get(t).tests.push(p);
      }
    }
    if (d.isTest) {
      for (const ref of d.references || []) {
        const t = mention(d, ref);
        if (t && t !== p) rel.get(t).tests.push(p);
      }
    }
    if (d.language === "markdown") {
      r.links = d.links.map((l) => checkLink(d, l, scanned));
      for (const l of r.links) if (l.status === "ok" && l.resolved && files.has(l.resolved) && l.resolved !== p) r.documents.push(l.resolved);
      for (const m of d.mentions) {
        const t = mention(d, m);
        if (t && t !== p) r.documents.push(t);
      }
      r.documents = sorted(r.documents);
      const old = !fresh && Object.hasOwn(previous, p) ? previous[p] : null;
      const keep = old && old.hash === f.hash && old.baseline;
      const baseline = {};
      for (const t of r.documents) {
        const target = files.get(t);
        if (target.data.language === "markdown") continue;
        baseline[t] = keep && Object.hasOwn(old.baseline, t) ? old.baseline[t] : target.hash;
        if (baseline[t] !== target.hash) r.staleDocs.push(t);
      }
      baselines[p] = baseline;
      for (const t of r.documents) rel.get(t).documentedBy.push(p);
    }
  }

  const sources = new Map();
  for (const [p, f] of files) {
    if (f.data.isTest || f.data.language === "markdown") continue;
    const s = stem(p);
    if (!sources.has(s)) sources.set(s, []);
    sources.get(s).push(p);
  }
  for (const [p, f] of files) {
    if (!f.data.isTest) continue;
    const matches = sources.get(testStem(p)) || [];
    if (matches.length === 1) rel.get(matches[0]).tests.push(p);
  }
  for (const r of rel.values()) {
    for (const k of ["dependencies", "usedBy", "tests", "documentedBy", "documents", "staleDocs"]) r[k] = sorted(r[k]);
  }
  return { rel, baselines };
}
const TICK = String.fromCharCode(96);
const c = (s) => {
  const t = String(s ?? "").replace(/\r?\n/g, " ");
  return t.includes(TICK) ? "<code>" + t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</code>" : TICK + t + TICK;
};
const plain = (s) => String(s ?? "").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function pageName(kind, p) {
  const parts = p.split("/").map((s) => s.replace(/[^A-Za-z0-9._-]/g, "_"));
  const last = parts.pop();
  // Keep paths short enough for Windows; the hash prevents sanitization and case collisions.
  const prefix = parts.slice(-3).map((s) => s.slice(0, 40).replace(/[. ]+$/, "_"));
  return [kind, ...prefix, last.slice(0, 80) + "-" + hash(p).slice(0, 12) + ".md"].join("/");
}
const filePage = (p) => pageName("files", p);
const modulePage = (p) => pageName("modules", p || "(root)");

function link(from, to, label) {
  const relative = P.relative(P.dirname(from), to).split("/").map((s) => encodeURIComponent(s)).join("/");
  return "[" + plain(label).replace(/[\[\]]/g, "\\$&") + "](" + relative + ")";
}

function section(out, title, items, limit = 40) {
  if (!items.length) return;
  out.push("", "## " + title, "");
  out.push(...items.slice(0, limit));
  if (items.length > limit) out.push("- … " + (items.length - limit) + " more (see index.json)");
}

export function functionLine(f) {
  return c(f.name + "(" + f.inputs.join(", ") + ")" + (f.output ? " -> " + f.output : ""));
}

function renderFile(f, r) {
  const d = f.data, page = filePage(d.path);
  const dir = P.dirname(d.path) === "." ? "" : P.dirname(d.path);
  const out = [
    "# " + plain(d.path), "",
    "> Generated by docgen from source. Mechanical extraction; not a verification of behavior.", "",
    "- Language: " + d.language,
    "- Lines: " + d.lines,
    "- Source SHA-256: " + f.hash,
    "- Module: " + link(page, modulePage(dir), dir || "(root)"),
  ];
  if (d.summary) out.push("", plain(d.summary));
  const fl = (p) => "- " + link(page, filePage(p), p);
  section(out, "Functions", d.functions.map((fn) => {
    let s = "- L" + fn.line + " " + functionLine(fn);
    if (fn.exported) s += " [exported]";
    if (fn.doc) s += " — " + plain(fn.doc);
    if (fn.intent) s += " Intent: " + plain(fn.intent);
    if (fn.effects) s += " Effects: " + c(fn.effects);
    return s;
  }), 80);
  section(out, "Types and modules", d.types.map((t) => "- L" + t.line + " " + t.kind + " " + c(t.name) + (t.exported ? " [exported]" : "") + (t.doc ? " — " + plain(t.doc) : "")));
  section(out, "Exports", d.exports.map((e) => "- " + c(e)), 80);
  section(out, "Imports", r.imports.map((i) => "- L" + i.line + " " + c(i.spec) + " — " +
    (i.targets.length ? i.targets.map((t) => link(page, filePage(t), t)).join(", ") : i.status)));
  section(out, "Used by", r.usedBy.map(fl));
  section(out, "Tests", [...d.tests.map((t) => "- L" + t.line + " " + c(t.name)), ...r.tests.map(fl)]);
  section(out, "Existing documentation", r.documentedBy.map(fl));
  section(out, "Headings", d.headings.map((h) => "- L" + h.line + " " + plain(h.title)), 60);
  section(out, "Documents and links to", r.documents.map(fl));
  section(out, "Potentially stale documentation", r.staleDocs.map((p) => "- Linked source changed since this document was recorded: " + c(p)));
  section(out, "Link problems", r.links.filter((l) => l.status === "broken" || l.status === "unchecked").map((l) => "- L" + l.line + " " + l.status + ": " + c(l.target) + " (" + l.reason + ")"));
  section(out, "R&D references", d.rd.map((x) => "- " + x));
  section(out, "Comments", d.comments.slice(0, 10).map((x) => "- L" + x.line + " " + plain(x.text)), 10);
  return out.join("\n") + "\n";
}

function renderAll(scanned, relations, previous, force) {
  const pages = new Map();
  const signatures = Object.create(null);
  const modules = new Map([["", []]]);
  for (const [p, f] of scanned.files) {
    const r = relations.rel.get(p);
    const sig = hash(JSON.stringify([f.hash, r]));
    signatures[p] = sig;
    const old = Object.hasOwn(previous, p) ? previous[p] : null;
    pages.set(filePage(p), { render: () => renderFile(f, r), unchanged: !force && old?.signature === sig });
    const dir = P.dirname(p) === "." ? "" : P.dirname(p);
    if (!modules.has(dir)) modules.set(dir, []);
    modules.get(dir).push(p);
  }
  const moduleNames = [...modules.keys()].sort(cmp);
  for (const dir of moduleNames) {
    const list = modules.get(dir).sort(cmp);
    const page = modulePage(dir);
    const set = new Set(list);
    const deps = [], used = [], tests = [], rd = [];
    for (const p of list) {
      const r = relations.rel.get(p);
      deps.push(...r.dependencies.filter((x) => !set.has(x)));
      used.push(...r.usedBy.filter((x) => !set.has(x)));
      tests.push(...r.tests);
      rd.push(...scanned.files.get(p).data.rd);
    }
    const out = ["# Module " + plain(dir || "(root)"), "", "> Generated by docgen. Mechanical extraction.", ""];
    const fl = (p) => "- " + link(page, filePage(p), p);
    section(out, "Files", list.map((p) => {
      const d = scanned.files.get(p).data;
      return fl(p) + " — " + d.language + (d.summary ? ": " + plain(clip(d.summary, 140)) : "");
    }), 200);
    section(out, "Dependencies", sorted(deps).map(fl));
    section(out, "Used by", sorted(used).map(fl));
    section(out, "Tests", sorted(tests).map(fl));
    section(out, "R&D references", sorted(rd).map((x) => "- " + x));
    pages.set(page, { render: () => out.join("\n") + "\n", signature: hash(JSON.stringify(out)) });
  }
  const index = ["# Documentation index", "", "> Generated by docgen. Existing documentation remains in its original location.", ""];
  section(index, "Modules", moduleNames.map((m) => "- " + link("INDEX.md", modulePage(m), m || "(root)") + " (" + modules.get(m).length + " files)"), Infinity);
  const docs = [...scanned.files.keys()].filter((p) => scanned.files.get(p).data.language === "markdown").sort(cmp);
  section(index, "Existing documentation", docs.map((p) => {
    const d = scanned.files.get(p).data;
    return "- " + link("INDEX.md", filePage(p), p) + (d.headings.length ? " — " + plain(d.headings[0].title) : "");
  }), Infinity);
  pages.set("INDEX.md", { render: () => index.join("\n") + "\n", signature: hash(JSON.stringify(index)) });
  return { pages, signatures };
}

function outputPath(out, rel) {
  if (!safeRel(rel)) throw new Error("unsafe cache path");
  const abs = path.join(out, ...rel.split("/"));
  if (!inside(out, abs) || samePath(abs, out)) throw new Error("unsafe cache path");
  assertNoLinks(abs);
  const st = lstat(abs);
  if (st && (!st.isFile() || st.nlink > 1)) throw new Error("refusing non-regular or hard-linked cache file: " + rel);
  return abs;
}

function readOutput(out, rel) {
  const abs = outputPath(out, rel);
  if (!lstat(abs)) return null;
  return fs.readFileSync(abs, "utf8");
}

function managed(rel) {
  return rel === "INDEX.md" || (/^(files|modules)\//.test(rel) && rel.endsWith(".md") && safeRel(rel));
}

function rootId(root) {
  return hash(process.platform === "win32" ? root.toLowerCase() : root);
}

export function load(loc) {
  const { out, root } = loc;
  const st = lstat(out);
  if (!st) return null;
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error("output path is not a safe directory");
  const owner = readOutput(out, ".docgen-owner");
  if (owner === null) {
    if (fs.readdirSync(out).some((name) => name !== ".lock")) throw new Error("refusing to use a non-empty directory not owned by docgen: " + out);
    return null;
  }
  if (owner !== OWNER) throw new Error("invalid docgen ownership marker");
  const raw = readOutput(out, "index.json");
  const journalRaw = readOutput(out, "journal.json");
  let index = null, journal = null;
  try {
    if (raw !== null) index = JSON.parse(raw);
    if (journalRaw !== null) journal = JSON.parse(journalRaw);
  } catch { throw new Error("docgen cache is corrupt; use a new separate output directory"); }
  const validHash = (h) => typeof h === "string" && /^[a-f0-9]{64}$/.test(h);
  if (index) {
    if (!index.files || typeof index.files !== "object" || Array.isArray(index.files)) throw new Error("invalid docgen index");
    if (!index.generated || typeof index.generated !== "object" || Array.isArray(index.generated)) throw new Error("invalid docgen manifest");
    for (const [p, h] of Object.entries(index.generated)) if (!managed(p) || !validHash(h)) throw new Error("invalid docgen manifest entry");
    if (index.rootId !== rootId(root)) throw new Error("docgen output belongs to a different project");
    for (const [p, f] of Object.entries(index.files)) {
      if (!safeRel(p) || !f || !f.data || f.data.path !== p) throw new Error("invalid source entry in docgen index");
    }
  }
  if (journal) {
    if (!journal.allowed || typeof journal.allowed !== "object") throw new Error("invalid docgen journal");
    for (const [p, hs] of Object.entries(journal.allowed)) {
      if (!managed(p) || !Array.isArray(hs) || hs.some((h) => !validHash(h))) throw new Error("invalid docgen journal entry");
    }
  }
  return { index, journal };
}

function atomicWrite(out, rel, content) {
  const abs = outputPath(out, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  outputPath(out, rel);
  const tempAbs = outputPath(out, rel + ".tmp-" + randomBytes(6).toString("hex"));
  try {
    fs.writeFileSync(tempAbs, content, { encoding: "utf8", flag: "wx" });
    fs.renameSync(tempAbs, abs);
  } catch (e) {
    try { fs.unlinkSync(tempAbs); } catch {}
    throw e;
  }
}

function previousFiles(loaded) {
  if (!loaded?.index || loaded.index.version !== VERSION) return {};
  return loaded.index.files;
}

export function build(rootArg = ".", options = {}) {
  const loc = locate(rootArg, options.out);
  const { out } = loc;
  load(loc);
  fs.mkdirSync(out, { recursive: true });
  assertNoLinks(out);
  const lock = outputPath(out, ".lock");
  let fd;
  try { fd = fs.openSync(lock, "wx"); }
  catch (e) {
    if (e.code === "EEXIST") throw new Error("docgen output is locked; if no docgen process is running, remove " + lock);
    throw e;
  }
  try {
    fs.writeSync(fd, String(process.pid) + "\n");
    return buildLocked(loc, options);
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lock);
  }
}

function buildLocked(loc, options) {
  const { out } = loc;
  let loaded = load(loc);
  if (!lstat(path.join(out, ".docgen-owner"))) {
    atomicWrite(out, ".docgen-owner", OWNER);
    atomicWrite(out, ".gitignore", IGNORE);
    loaded = load(loc);
  }
  const ignore = readOutput(out, ".gitignore");
  if (ignore !== null && ignore !== IGNORE) throw new Error("docgen self-ignore file was modified; refusing to overwrite it");

  const previous = previousFiles(loaded);
  const scanned = scan(loc, previous);
  const relations = relate(scanned, previous, !!options.ackDocs);
  const { pages, signatures } = renderAll(scanned, relations, previous, !!options.rebuild);
  const oldManifest = loaded?.index?.generated || {};
  const aggregate = Object.create(null);
  const oldAggregate = loaded?.index?.aggregate || {};
  for (const [p, page] of pages) {
    if (page.signature) {
      aggregate[p] = page.signature;
      page.unchanged = !options.rebuild && Object.hasOwn(oldAggregate, p) && oldAggregate[p] === page.signature;
    }
  }
  const allowed = new Map();
  const allow = (p, h) => {
    if (!allowed.has(p)) allowed.set(p, new Set());
    allowed.get(p).add(h);
  };
  for (const [p, h] of Object.entries(oldManifest)) allow(p, h);
  if (loaded?.journal) for (const [p, hs] of Object.entries(loaded.journal.allowed)) for (const h of hs) allow(p, h);

  const generated = Object.create(null);
  const writes = [], deletes = [], conflicts = [];
  let rendered = 0;
  for (const p of [...pages.keys()].sort(cmp)) {
    const page = pages.get(p);
    const existing = readOutput(out, p);
    const existingHash = existing === null ? null : hash(existing);
    if (existing !== null && !allowed.get(p)?.has(existingHash)) {
      conflicts.push(p);
      if (Object.hasOwn(oldManifest, p)) generated[p] = oldManifest[p];
      continue;
    }
    if (page.unchanged && existing !== null && oldManifest[p] === existingHash) {
      generated[p] = existingHash;
      continue;
    }
    const content = page.render();
    rendered++;
    generated[p] = hash(content);
    if (existing !== content) writes.push([p, content]);
  }
  for (const p of [...allowed.keys()].sort(cmp)) {
    if (pages.has(p)) continue;
    const existing = readOutput(out, p);
    if (existing === null) continue;
    if (!allowed.get(p).has(hash(existing))) {
      conflicts.push(p);
      if (Object.hasOwn(oldManifest, p)) generated[p] = oldManifest[p];
    } else deletes.push(p);
  }

  const files = Object.create(null);
  for (const p of [...scanned.files.keys()].sort(cmp)) {
    const f = scanned.files.get(p);
    files[p] = { hash: f.hash, data: f.data, signature: signatures[p] };
    if (Object.hasOwn(relations.baselines, p)) files[p].baseline = relations.baselines[p];
    files[p].relations = relations.rel.get(p);
  }
  const sortedGenerated = Object.fromEntries(Object.entries(generated).sort(([a], [b]) => cmp(a, b)));
  const issues = collectIssues(scanned, relations);
  const index = { version: VERSION, rootId: rootId(loc.root), files, generated: sortedGenerated, issues, skipped: scanned.skipped, aggregate: Object.fromEntries(Object.entries(aggregate).sort(([a], [b]) => cmp(a, b))) };
  const indexText = json(index);
  const oldIndex = readOutput(out, "index.json");

  if (writes.length || deletes.length) {
    const journal = { allowed: Object.create(null) };
    for (const p of [...writes.map(([p]) => p), ...deletes]) {
      journal.allowed[p] = sorted([...(allowed.get(p) || []), ...(generated[p] ? [generated[p]] : [])]);
    }
    atomicWrite(out, "journal.json", json(journal));
  }
  if (ignore === null) atomicWrite(out, ".gitignore", IGNORE);
  for (const [p, content] of writes) {
    const current = readOutput(out, p);
    if (current !== null && !allowed.get(p)?.has(hash(current))) throw new Error("output changed during build: " + p);
    atomicWrite(out, p, content);
  }
  for (const p of deletes) {
    const current = readOutput(out, p);
    if (current === null) continue;
    if (!allowed.get(p).has(hash(current))) throw new Error("output changed during build: " + p);
    fs.unlinkSync(outputPath(out, p));
  }
  if (oldIndex !== indexText) atomicWrite(out, "index.json", indexText);
  if (lstat(path.join(out, "journal.json"))) fs.unlinkSync(outputPath(out, "journal.json"));

  const added = [...scanned.files.keys()].filter((p) => !Object.hasOwn(previous, p));
  const changed = [...scanned.files.keys()].filter((p) => Object.hasOwn(previous, p) && previous[p].hash !== scanned.files.get(p).hash);
  const deleted = Object.keys(previous).filter((p) => !scanned.files.has(p)).sort(cmp);
  return {
    out, files: scanned.files.size, parsed: [...scanned.files.values()].filter((f) => !f.reused).length,
    reused: [...scanned.files.values()].filter((f) => f.reused).length,
    added: added.length, changed: changed.length, deleted: deleted.length, deletedFiles: deleted,
    rendered, written: writes.length, removed: deletes.length, conflicts: sorted(conflicts),
    skipped: scanned.skipped.length, broken: issues.filter((i) => i.type === "broken-link").length,
    staleDocs: issues.filter((i) => i.type === "stale-doc").length,
  };
}

function collectIssues(scanned, relations) {
  const issues = [];
  for (const [p, r] of relations.rel) {
    for (const l of r.links) {
      if (l.status === "broken") issues.push({ type: "broken-link", path: p, line: l.line, target: l.target, reason: l.reason });
      else if (l.status === "unchecked") issues.push({ type: "unchecked-link", path: p, line: l.line, target: l.target, reason: l.reason });
    }
    for (const t of r.staleDocs) issues.push({ type: "stale-doc", path: p, target: t, reason: "linked source changed" });
    for (const i of r.imports) if (i.status === "unresolved") issues.push({ type: "unresolved-import", path: p, line: i.line, target: i.spec, reason: "local import not found" });
  }
  return issues.sort((a, b) => cmp(a.path, b.path) || (a.line || 0) - (b.line || 0) || cmp(a.type, b.type) || cmp(a.target, b.target));
}

// Check existence only for absolute file links under caller-selected local roots.
// Never use a directory named by a document as permission to inspect it.
function localLinks(issues, roots) {
  const allowed = roots.map(dir => {
    if (!path.isAbsolute(dir) || /^[\\/]{2}/.test(dir)) throw Error("Choose an absolute local link directory");
    const root = path.resolve(dir);
    if (root === path.parse(root).root || sensitive(root)) throw Error("Choose a narrower local link directory");
    assertNoLinks(root);
    if (!lstat(root)?.isDirectory()) throw Error("Missing local link directory");
    return root;
  });
  let checked = 0;
  const remaining = issues.filter(issue => {
    if (issue.type !== "unchecked-link" || issue.reason !== "absolute path") return true;
    const raw = issue.target;
    if (/[?#]/.test(raw) || (/^file:/i.test(raw) && !/^file:\/\/\/[^/]/i.test(raw))) return true;
    let local = decode(raw.replace(/^file:\/\//i, ""));
    if (!local || /[\0-\x1f]/.test(local)) return true;
    local = local.replace(/\\/g, "/").replace(/^\/([a-z]:\/)/i, "$1");
    if (!path.isAbsolute(local) || local.startsWith("//") ||
        (process.platform === "win32" && !/^[a-z]:\//i.test(local))) return true;
    const parts = local.slice(path.parse(local).root.length).split("/");
    if (parts.some(p => !p || /[. ]$|:/.test(p) || SKIP_DIRS.has(p.toLowerCase()) ||
        /^(aux|nul|con|prn|com\d|lpt\d)(\.|$)/i.test(p)) || sensitive(local)) return true;
    if (!allowed.some(dir => inside(dir,local)) || isProjectCacheLocation(local)) return true;
    try {
      assertNoLinks(local);
      const stat = lstat(local);
      if (stat && (!stat.isFile() || stat.nlink !== 1)) return true;
      checked++;
      if (stat) return false;
      issue.type = "broken-link";
      issue.reason = "missing local target";
    } catch {
      issue.reason = "excluded or inaccessible local target";
    }
    return true;
  });
  return {issues:remaining,checkedLocalLinks:checked};
}

// Read-only freshness and link check.
export function check(rootArg = ".", options = {}) {
  const loc = locate(rootArg, options.out);
  const loaded = load(loc);
  const previous = previousFiles(loaded);
  const scanned = scan(loc, previous);
  const relations = relate(scanned, previous, false);
  const issues = [];
  if (!loaded?.index) issues.push({ type: "missing-index", path: "", reason: "run docgen build" });
  else if (loaded.index.version !== VERSION) issues.push({ type: "stale-index", path: "", reason: "docgen version changed" });
  if (loaded?.journal) issues.push({ type: "interrupted-build", path: "", reason: "run docgen build to recover" });
  if (loaded?.index) {
    for (const [p, f] of scanned.files) {
      if (!Object.hasOwn(previous, p)) issues.push({ type: "added", path: p, reason: "not indexed" });
      else if (previous[p].hash !== f.hash) issues.push({ type: "changed", path: p, reason: "source changed since generation" });
    }
    for (const p of Object.keys(previous).sort(cmp)) if (!scanned.files.has(p)) issues.push({ type: "deleted", path: p, reason: "source deleted or excluded" });
    for (const [p, h] of Object.entries(loaded.index.generated)) {
      const content = readOutput(loc.out, p);
      if (content === null) issues.push({ type: "missing-output", path: p, reason: "generated page missing" });
      else if (hash(content) !== h) issues.push({ type: "modified-output", path: p, reason: "generated page modified" });
    }
    if (readOutput(loc.out, ".gitignore") !== IGNORE) issues.push({ type: "missing-ignore", path: ".gitignore", reason: "cache is not self-ignoring" });
  }
  issues.push(...collectIssues(scanned, relations));
  if (options.linkRoots?.length) return {out:loc.out,files:scanned.files.size,...localLinks(issues,options.linkRoots)};
  return { out: loc.out, files: scanned.files.size, issues };
}

function words(s) {
  return String(s).replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
}

export function search(index, query, options = {}) {
  const terms = uniq(String(query).toLowerCase().split(/\s+/).filter(Boolean));
  if (!terms.length) throw new Error("search query is empty");
  const results = [];
  for (const [p, f] of Object.entries(index.files)) {
    const d = f.data;
    if (options.docs && d.language !== "markdown") continue;
    if (options.lang && d.language !== options.lang) continue;
    const symbols = [...d.functions, ...d.types];
    const fields = [
      [p.toLowerCase(), 8],
      [symbols.map((s) => s.name).join(" ").toLowerCase(), 7],
      [d.headings.map((h) => h.title).join(" ").toLowerCase(), 6],
      [d.rd.join(" ").toLowerCase(), 8],
      [d.exports.join(" ").toLowerCase(), 5],
      [d.summary.toLowerCase(), 4],
      [[...symbols.map((s) => s.doc + " " + (s.intent || "")), ...d.comments.map((x) => x.text)].join(" ").toLowerCase(), 2],
      [[...d.imports.map((i) => i.spec), ...d.tests.map((t) => t.name)].join(" ").toLowerCase(), 1],
    ];
    let score = 0, matched = 0;
    for (const term of terms) {
      let best = 0;
      for (const [field, weight] of fields) {
        if (field.includes(term)) best = Math.max(best, weight);
        else if (words(field).includes(term)) best = Math.max(best, weight - 1);
      }
      if (symbols.some((s) => s.name.toLowerCase() === term)) best += 10;
      if (best) matched++;
      score += best;
    }
    if (!matched) continue;
    if (matched === terms.length) score += 12;
    if (/(^|\/)(archive|archives|archived|old)(\/|$)/i.test(p)) score -= 5;
    const hit = symbols.find((s) => terms.some((t) => s.name.toLowerCase().includes(t)));
    const heading = d.headings.find((h) => terms.some((t) => h.title.toLowerCase().includes(t)));
    let detail = d.summary;
    let line = 1;
    if (hit) { detail = functionLine(hit) + (hit.doc ? " — " + hit.doc : ""); line = hit.line; }
    else if (heading) { detail = heading.title; line = heading.line; }
    results.push({ path: p, score, line, language: d.language, detail: clip(detail, 160) });
  }
  results.sort((a, b) => b.score - a.score || cmp(a.path, b.path));
  return results;
}

export function show(index, target) {
  const t = target.replace(/\\/g, "/").replace(/^\.\//, "");
  const files = index.files;
  if (Object.hasOwn(files, t)) return { kind: "file", file: files[t] };
  const dir = t.replace(/\/$/, "");
  const moduleFiles = Object.keys(files).filter((p) => (P.dirname(p) === "." ? "" : P.dirname(p)) === dir);
  if (moduleFiles.length) return { kind: "module", path: dir, files: moduleFiles.map((p) => files[p]) };
  const suffix = Object.keys(files).filter((p) => p.endsWith("/" + t) || p.toLowerCase() === t.toLowerCase());
  if (suffix.length === 1) return { kind: "file", file: files[suffix[0]] };
  const symbols = [];
  for (const f of Object.values(files)) {
    for (const s of [...f.data.functions, ...f.data.types]) if (s.name === t) symbols.push({ path: f.data.path, symbol: s, file: f });
  }
  if (symbols.length === 1 && !suffix.length) return { kind: "symbol", ...symbols[0] };
  const candidates = sorted([...suffix, ...symbols.map((s) => s.path)]);
  if (candidates.length) return { kind: "ambiguous", candidates };
  if (/^RD[-_]?\d+$/i.test(t)) {
    const rd = "RD-" + t.replace(/\D/g, "");
    const matches = Object.values(files).filter((f) => f.data.rd.includes(rd));
    if (matches.length) return { kind: "rd", rd, files: matches };
  }
  return { kind: "missing" };
}

export { filePage };
