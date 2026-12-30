// cli.mjs — compact command-line interface.
import fs from "node:fs";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { build, check, locate, load, search, show, filePage, functionLine, sensitive } from "./index.mjs";
import { clip, cmp } from "./extract.mjs";

export const HELP = [
  "docgen — deterministic, offline documentation generator",
  "",
  "Usage:",
  "  docgen build [root]                      Generate or incrementally update documentation",
  "  docgen search <query> [root]             Search code and existing documentation",
  "  docgen show <file|module|symbol> [root]  Show a compact description",
  "  docgen docs [root]                       List existing Markdown documentation",
  "  docgen check [root]                      Read-only check for stale docs and broken links",
  "",
  "Options:",
  "  --root <dir>       Project root (default: current directory)",
  "  --out <dir>        Separate output directory (default: <root>/.docgen)",
  "  --link-root <dir>  Check absolute file links under this local directory (check only, repeatable)",
  "  --limit <n>        Maximum results (default: 10, maximum: 100)",
  "  --docs             Search existing Markdown documentation only",
  "  --lang <language>  Filter search by language",
  "  --full             Show the complete generated page",
  "  --cached           Read cache without refreshing (may be stale)",
  "  --rebuild          Re-render all generated pages",
  "  --ack-docs         Reset stale warnings for existing documentation",
  "  --json             Print JSON",
  "  --help             Show this help",
  "",
  "Exit codes: 0 success, 1 findings or not found, 2 error.",
].join("\n");

function parse(args) {
  const positional = [], opts = {};
  const values = new Set(["root", "out", "limit", "lang", "link-root"]);
  const flags = new Set(["docs", "full", "cached", "rebuild", "ack-docs", "json", "help"]);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") { positional.push(...args.slice(i + 1)); break; }
    if (a === "-h") { opts.help = true; continue; }
    if (a.startsWith("--")) {
      const eq = a.indexOf("=");
      const key = a.slice(2, eq < 0 ? undefined : eq);
      if (values.has(key)) {
        const value = eq < 0 ? args[++i] : a.slice(eq + 1);
        if (value === undefined || value === "") throw new Error("missing value for --" + key);
        if (key === "link-root") (opts.linkRoots ??= []).push(value);
        else opts[key] = value;
      } else if (flags.has(key) && eq < 0) opts[key] = true;
      else throw new Error("unknown option: " + a);
    } else positional.push(a);
  }
  return { positional, opts };
}

const list = (name, xs, n = 6) => xs.length ? name + ": " + xs.slice(0, n).join(", ") + (xs.length > n ? " (+" + (xs.length - n) + " more)" : "") : null;

export function main(args, io = { out: (s) => process.stdout.write(s + "\n"), err: (s) => process.stderr.write(s + "\n") }) {
  try {
    const { positional, opts } = parse(args);
    let command = positional.shift();
    if (!command || opts.help || command === "help") { io.out(HELP); return 0; }
    if (command === "index") command = "build";
    if (!["build", "search", "show", "docs", "check"].includes(command)) throw new Error("unknown command: " + command);
    const needsArg = command === "search" || command === "show";
    const arg = needsArg ? positional.shift() : undefined;
    if (needsArg && (arg === undefined || arg === "")) throw new Error(command + " requires an argument");
    if (positional.length > 1) throw new Error("too many arguments; quote multi-word queries");
    if (positional.length && opts.root) throw new Error("specify the project root only once");
    const root = positional[0] || opts.root || ".";
    const limit = opts.limit === undefined ? 10 : Number(opts.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("--limit must be an integer from 1 to 100");
    if ((opts.rebuild || opts["ack-docs"]) && command !== "build") throw new Error("--rebuild and --ack-docs are only valid with build");
    if (opts.linkRoots && command !== "check") throw Error("--link-root is only valid with check");
    const options = { out: opts.out, linkRoots:opts.linkRoots, rebuild: !!opts.rebuild, ackDocs: !!opts["ack-docs"] };
    const printJSON = (v) => io.out(JSON.stringify(v, null, 2));

    if (command === "build") {
      const r = build(root, options);
      if (opts.json) printJSON(r);
      else {
        io.out("docgen: " + r.files + " files; parsed " + r.parsed + ", reused " + r.reused + "; added " + r.added + ", changed " + r.changed + ", deleted " + r.deleted);
        io.out("pages: " + r.written + " written, " + r.removed + " removed; broken links " + r.broken + "; stale docs " + r.staleDocs + "; skipped " + r.skipped);
        io.out("output: " + r.out);
        for (const p of r.conflicts.slice(0, limit)) io.err("conflict: preserved modified or unowned file " + p);
      }
      return r.conflicts.length ? 2 : 0;
    }

    if (command === "check") {
      const r = check(root, options);
      const actionable = r.issues.filter((i) => i.type !== "unchecked-link");
      if (opts.json) printJSON(r);
      else {
        io.out("docgen check: " + r.files + " files; " + actionable.length + " issues; " + (r.issues.length - actionable.length) + " unchecked links");
        if (opts.linkRoots) io.out(r.checkedLocalLinks+" local file links checked");
        const ordered = [...actionable, ...r.issues.filter((i) => i.type === "unchecked-link")];
        for (const i of ordered.slice(0, limit)) {
          io.out(i.type + " " + (i.path || ".") + (i.line ? ":" + i.line : "") + (i.target ? " -> " + clip(i.target, 160) : "") + " (" + i.reason + ")");
        }
        if (ordered.length > limit) io.out("… " + (ordered.length - limit) + " more; use --limit or --json");
      }
      return actionable.length ? 1 : 0;
    }

    let refreshed = null;
    if (!opts.cached) {
      refreshed = build(root, options);
      if (refreshed.conflicts.length) {
        for (const p of refreshed.conflicts.slice(0, limit)) io.err("conflict: preserved modified or unowned file " + p);
      }
    }
    const loc = locate(root, options.out);
    const loaded = load(loc);
    if (!loaded?.index) throw new Error("no docgen index; run docgen build");
    const index = { ...loaded.index, files: Object.fromEntries(Object.entries(loaded.index.files).filter(([p]) => !sensitive(p))) };
    if (opts.cached) io.err("note: using cached documentation without checking freshness");

    if (command === "search") {
      const results = search(index, arg, { docs: !!opts.docs, lang: opts.lang });
      if (opts.json) printJSON({ total: results.length, results: results.slice(0, limit) });
      else {
        if (!results.length) io.out("no matches");
        for (const r of results.slice(0, limit)) io.out(r.path + ":" + r.line + (r.detail ? " — " + r.detail : ""));
        if (results.length > limit) io.out("… " + (results.length - limit) + " more");
      }
      return refreshed?.conflicts.length ? 2 : results.length ? 0 : 1;
    }

    if (command === "docs") {
      const docs = Object.values(index.files).filter((f) => f.data.language === "markdown")
        .map((f) => ({ path: f.data.path, title: f.data.headings[0]?.title || "", summary: f.data.summary, links: f.data.links.length, rd: f.data.rd }))
        .sort((a, b) => cmp(a.path, b.path));
      if (opts.json) printJSON({ total: docs.length, docs: docs.slice(0, limit) });
      else {
        if (!docs.length) io.out("no Markdown documentation");
        for (const d of docs.slice(0, limit)) io.out(d.path + " — " + clip(d.title || d.summary || "(untitled)", 120) + (d.rd.length ? " [" + d.rd.slice(0, 4).join(", ") + "]" : ""));
        if (docs.length > limit) io.out("… " + (docs.length - limit) + " more; use --limit");
      }
      return refreshed?.conflicts.length ? 2 : 0;
    }

    const r = show(index, arg);
    if (r.kind === "missing") { io.err("not found: " + arg); return 1; }
    if (r.kind === "ambiguous") {
      if (opts.json) printJSON(r);
      else {
        io.out("ambiguous: " + arg);
        for (const p of r.candidates.slice(0, limit)) io.out("- " + p);
        if (r.candidates.length > limit) io.out("… " + (r.candidates.length - limit) + " more");
      }
      return 1;
    }
    if (opts.json) {
      printJSON(r);
      return refreshed?.conflicts.length ? 2 : 0;
    }
    if (r.kind === "module" || r.kind === "rd") {
      io.out((r.kind === "module" ? "module " + (r.path || "(root)") : r.rd) + " — " + r.files.length + " files");
      for (const f of r.files.slice(0, limit)) io.out("- " + f.data.path + (f.data.summary ? " — " + clip(f.data.summary, 120) : ""));
      if (r.files.length > limit) io.out("… " + (r.files.length - limit) + " more");
    } else if (r.kind === "symbol") {
      const s = r.symbol, f = r.file;
      io.out(r.path + ":" + s.line + " — " + s.kind + (s.exported ? " [exported]" : ""));
      if (s.inputs) {
        io.out(functionLine(s));
        io.out("inputs: " + (s.inputs.length ? s.inputs.join("; ") : "none"));
        io.out("output: " + (s.output || "not declared"));
      } else io.out(s.name);
      if (s.doc) io.out(s.doc);
      if (s.intent) io.out("intent: " + s.intent);
      if (s.effects) io.out("effects: " + s.effects);
      for (const x of [list("tests", f.relations.tests), list("docs", f.relations.documentedBy), list("R&D", f.data.rd)]) if (x) io.out(x);
    } else {
      const f = r.file, d = f.data, rel = f.relations;
      const page = filePage(d.path);
      if (opts.full) {
        let cur = loc.out;
        for (const part of page.split("/")) {
          cur = path.join(cur, part);
          if (fs.lstatSync(cur).isSymbolicLink()) throw new Error("refusing symbolic link in generated output");
        }
        const content = fs.readFileSync(cur, "utf8");
        const digest = createHash("sha256").update(content).digest("hex");
        if (index.generated[page] !== digest) throw new Error("generated page was modified; refusing to display it");
        io.out(content.trimEnd());
      } else {
        io.out(d.path + " — " + d.language + ", " + d.lines + " lines");
        if (d.summary) io.out(d.summary);
        for (const fn of d.functions.slice(0, limit)) io.out("- L" + fn.line + " " + clip(functionLine(fn), 220) + (fn.doc ? " — " + clip(fn.doc, 100) : ""));
        if (d.functions.length > limit) io.out("… " + (d.functions.length - limit) + " more functions; use --full");
        for (const x of [
          list("types", d.types.map((t) => t.name)),
          list("exports", d.exports, 10),
          list("depends on", [...new Set(rel.imports.map((i) => i.targets.length ? i.targets.join(", ") : i.spec))]),
          list("used by", rel.usedBy),
          list("tests", [...d.tests.map((t) => t.name), ...rel.tests]),
          list("docs", rel.documentedBy),
          list("headings", d.headings.map((h) => h.title)),
          list("links to", rel.documents),
          list("R&D", d.rd),
          list("stale links", rel.staleDocs),
          list("broken links", rel.links.filter((l) => l.status === "broken").map((l) => l.target)),
        ]) if (x) io.out(x);
      }
    }
    return refreshed?.conflicts.length ? 2 : 0;
  } catch (e) {
    io.err("docgen: " + e.message);
    return 2;
  }
}
