import fs from "node:fs";
import path from "node:path";
import { sha, readSafe, saveSealed, loadSealed, ensureDir, assertNoLinks, inside, hasSecret, blocked } from "./files.mjs";
import { cell, rdId, slug } from "./text.mjs";

const FIELDS = ["slice", "rd", "type", "finding", "tests", "commit", "maths", "k3", "sources"];

function clean(value, name, required = false, max = 12000) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error("Missing " + name);
    return "";
  }
  if (typeof value !== "string" && typeof value !== "number") throw new Error(name + " must be text");
  const s = String(value).replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (required && !s) throw new Error("Missing " + name);
  if (s.length > max) throw new Error(name + " is too long");
  if (s.includes("\0")) throw new Error(name + " contains a null character");
  if (hasSecret(s)) throw new Error(name + " appears to contain a secret; nothing was queued");
  return s;
}

export function normalize(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Queue input must be a JSON object");
  for (const k of Object.keys(input)) if (!FIELDS.includes(k)) throw new Error("Unknown queue field: " + k);
  const e = {
    slice: clean(input.slice, "slice", true, 160),
    rd: clean(input.rd, "rd", true, 40),
    type: slug(clean(input.type, "type", true, 100)),
    finding: clean(input.finding, "finding", true),
    tests: clean(input.tests, "tests", true),
    commit: clean(input.commit, "commit", true, 64).toLowerCase(),
    maths: clean(input.maths, "maths"),
    k3: clean(input.k3, "k3", false, 2000),
    sources: []
  };
  if (/^new$/i.test(e.rd)) e.rd = "NEW";
  else {
    if (!/^RD[-_ ]?\d{1,8}$/i.test(e.rd)) throw new Error("rd must be an existing RD number or NEW");
    e.rd = rdId(e.rd);
  }
  if (!/^[a-f0-9]{7,64}$/.test(e.commit)) throw new Error("commit must be a hexadecimal Git commit hash");
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(e.type)) throw new Error("Invalid type");
  if (e.k3 && !/^-1$|^0$|^\+?1$/.test(e.k3)) throw new Error("k3 must be -1, 0 or +1");
  if (e.k3 === "1") e.k3 = "+1";
  if (input.sources !== undefined) {
    if (!Array.isArray(input.sources)) throw new Error("sources must be an array of knowledge-base-relative paths");
    e.sources = [...new Set(input.sources.map((s) => clean(s, "source", true, 1000).replace(/\\/g, "/")))].sort();
    for (const s of e.sources) {
      if (path.posix.isAbsolute(s) || /^[A-Za-z]:/.test(s) || s.split("/").some((p) => !p || p === "." || p === "..") || blocked(s))
        throw new Error("Unsafe or excluded source path");
    }
  }
  return e;
}

function readDurable(file) {
  const data = loadSealed(file);
  if (!data) throw new Error("Durable queue data is missing or corrupt: " + path.basename(file) + ". No data was discarded.");
  return data;
}

export class Queue {
  constructor(index, durable = index.dir) { this.index = index; this.dir = durable; }
  folder(name) {
    const p = path.join(this.dir, name);
    ensureDir(p);
    return p;
  }
  entries(folder = "pending") {
    const dir = this.folder(folder);
    return fs.readdirSync(dir).filter((n) => /^[a-f0-9]{64}\.json$/.test(n)).sort().map((n) => {
      const e = readDurable(path.join(dir, n));
      if (e.id + ".json" !== n) throw new Error("Queue entry identity mismatch");
      return e;
    }).sort((a, b) => a.created.localeCompare(b.created) || a.id.localeCompare(b.id));
  }

  capture(e) {
    const state = this.index.ensure();
    const m = state.manifest;
    const type = this.index.resolveType(m, e.type);
    const sources = new Set(e.sources);
    if (e.rd !== "NEW") {
      const matches = Object.values(state.records.records).filter((r) => r.id === e.rd);
      if (!matches.length) throw new Error(e.rd + " was not found in the indexed knowledge base");
      for (const r of matches) sources.add(r.path);
    }
    const captured = [...sources].sort().map((p) => ({ path: p, sha256: sha(readSafe(this.index.root, p)) }));
    return { type: type || e.type, knownType: Boolean(type), captured };
  }

  add(input) {
    const e = normalize(input);
    const pending = this.entries();
    const recorded = this.entries("recorded");
    const id = sha(JSON.stringify(e));
    const duplicate = [...pending, ...recorded].find((x) => x.id === id);
    if (duplicate) return { status: "duplicate", id, pending: pending.length };

    const conflict = [...pending, ...recorded].find((x) => x.entry.slice.toLowerCase() === e.slice.toLowerCase() && x.entry.rd === e.rd && x.entry.type === e.type);
    if (conflict) throw new Error("Conflicting entry for the same slice, RD and type: " + conflict.id.slice(0, 12) + ". Existing entry retained; use a distinct slice identifier for an additional finding.");

    const c = this.capture(e);
    // Detect duplicates expressed through type aliases.
    const aliasConflict = [...pending, ...recorded].find((x) => x.entry.slice.toLowerCase() === e.slice.toLowerCase() && x.entry.rd === e.rd && x.type === c.type);
    if (aliasConflict) throw new Error("An entry already exists for this slice, RD and type: " + aliasConflict.id.slice(0, 12));
    const data = { id, created: new Date().toISOString(), entry: e, type: c.type, knownType: c.knownType, sources: c.captured };
    saveSealed(path.join(this.folder("pending"), id + ".json"), data);
    return { status: "queued", id, pending: pending.length + 1, knownType: c.knownType };
  }

  batch(id) {
    if (!/^[a-f0-9]{12,64}$/.test(id || "")) throw new Error("Provide the batch identifier shown by export");
    const dir = this.folder("batches");
    const matches = fs.readdirSync(dir).filter((n) => n.endsWith(".json") && n.startsWith(id));
    if (matches.length !== 1) throw new Error("Batch not found or ambiguous");
    return readDurable(path.join(dir, matches[0]));
  }

  export(opts = {}) {
    const pending = this.entries();
    if (!pending.length) throw new Error("No pending findings to export");
    const selected = opts.all ? pending : pending.slice(0, 5);
    if (selected.length < 3 && !opts.partial) throw new Error("Only " + selected.length + " pending finding(s); recommended batch is 3–5. Use --partial to export a smaller draft.");
    const state = this.index.ensure();
    const changes = [];
    for (const item of selected) {
      for (const s of item.sources) {
        let current = null;
        try { current = sha(readSafe(this.index.root, s.path)); } catch {}
        if (current !== s.sha256) changes.push({ id: item.id, path: s.path, before: s.sha256, current });
      }
      if (item.entry.rd !== "NEW") {
        const currentPaths = Object.values(state.records.records).filter((r) => r.id === item.entry.rd).map((r) => r.path);
        for (const p of currentPaths) {
          if (!item.sources.some((s) => s.path === p)) changes.push({ id: item.id, path: p, before: null, current: state.records.records[p].sha256 });
        }
      }
    }
    if (changes.length && !opts.allowStale) {
      throw new Error("Source files changed since these findings were queued: " + [...new Set(changes.map((c) => c.path))].slice(0, 5).join(", ") + ". Review the sources, then use --allow-stale to export a draft that flags the changes.");
    }
    const id = sha(JSON.stringify({ ids: selected.map((x) => x.id), changes }));
    const draftDir = this.folder("drafts");
    let file = path.join(draftDir, "receipt-" + id.slice(0, 12) + ".md");
    if (opts.out) {
      file = path.resolve(opts.out);
      if (inside(this.index.root, file)) throw new Error("Export cannot write into the knowledge base");
      if (!file.toLowerCase().endsWith(".md")) throw new Error("Export output must be a .md file");
      assertNoLinks(file);
      // Custom output must be inside another ignored cache directory to prevent accidental indexing.
      const parent = path.dirname(file);
      if (!parent.split(path.sep).some((p) => p.toLowerCase() === ".lookup-cache-pending"))
        throw new Error("Custom export output must be inside a .lookup-cache-pending directory; omit --out to use the default drafts directory");
      if (!inside(this.dir, file)) throw new Error("Custom export output must be inside this knowledge base's Lookup cache storage");
    }

    const lines = [
      "# Combined R&D receipt — DRAFT", "",
      "**Status:** UNVERIFIED DRAFT. Review before adding anything to the knowledge base.",
      "",
      "Batch: " + id.slice(0, 12),
      "",
      "Entries: " + selected.length,
      "",
      "| # | Slice | R&D target | Type | Commit | Tests reported |",
      "|---|---|---|---|---|---|"
    ];
    selected.forEach((x, i) => {
      const e = x.entry;
      lines.push("| " + [i + 1, e.slice, e.rd === "NEW" ? "NEW (assign RD number)" : e.rd, x.type, e.commit, e.tests].map(cell).join(" | ") + " |");
    });
    lines.push("", "## Maths and K3 checks", "",
      "K3 values are supplied by the submitter: -1 = contradicted, 0 = unknown or unresolved, +1 = supported. Missing checks remain unresolved.", "",
      "| Slice | Maths check | K3 |",
      "|---|---|---|");
    for (const x of selected) {
      const e = x.entry;
      lines.push("| " + [e.slice, e.maths || "PENDING — not supplied", e.k3 || "0 (unresolved — not supplied)"].map(cell).join(" | ") + " |");
    }
    lines.push("", "## Findings", "");
    for (const [i, x] of selected.entries()) {
      const e = x.entry;
      lines.push("### " + (i + 1) + ". " + cell(e.slice) + " — " + e.rd, "",
        ...e.finding.split("\n").map((l) => "> " + l), "",
        "Type: " + x.type + (x.knownType ? "" : " (new or unknown type; full keyword search required)"), "");
      if (x.sources.length) {
        lines.push("Knowledge base sources at queue time:", "");
        for (const s of x.sources) lines.push("- " + s.path + " — SHA-256 " + s.sha256);
        lines.push("");
      }
    }
    lines.push("## Source changes", "");
    if (!changes.length) lines.push("No changes detected in the captured source files.");
    else for (const c of changes) lines.push("- REVIEW REQUIRED: " + c.path + " — queued " + (c.before || "absent") + "; current " + (c.current || "missing or unreadable"));
    lines.push("", "## Before recording", "",
      "- Verify each finding, test result and commit against its source.",
      "- Complete the maths check and tri-state K3 check.",
      "- Copy any required source transcripts and images into the knowledge base.",
      "- For new or unclear topics, consult AI_INDEX.md and run a full keyword search, including individual singular keywords.",
      "- Write all reviewed entries on one receipt, then refresh Myco once.",
      "- After recording, acknowledge this batch with the ack command.", "");
    const content = lines.join("\n");

    // Save the batch manifest first. Pending entries are never removed by export.
    const batchFile = path.join(this.folder("batches"), id + ".json");
    if (!fs.existsSync(batchFile)) saveSealed(batchFile, { id, ids: selected.map((x) => x.id), created: new Date().toISOString(), sha256: sha(content) });
    else readDurable(batchFile);

    assertNoLinks(file);
    ensureDir(path.dirname(file));
    if (fs.existsSync(file)) {
      const st = fs.lstatSync(file);
      if (!st.isFile() || st.isSymbolicLink() || fs.readFileSync(file, "utf8") !== content)
        throw new Error("Export destination already exists with different content; it was not overwritten. Pending findings retained.");
    } else {
      // Publish a complete file without replacing an existing destination.
      const tmp = file + "." + process.pid + "." + Date.now() + ".tmp";
      let fd;
      try {
        fd = fs.openSync(tmp, "wx", 0o600);
        fs.writeFileSync(fd, content, "utf8");
        fs.fsyncSync(fd);
        fs.closeSync(fd); fd = undefined;
        fs.linkSync(tmp, file);
      } finally {
        if (fd !== undefined) fs.closeSync(fd);
        try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== "ENOENT") throw e; }
      }
    }
    return { batch: id.slice(0, 12), file, exported: selected.length, pending: pending.length, changes: changes.length };
  }

  ack(id) {
    const b = this.batch(id);
    const pending = new Map(this.entries().map((e) => [e.id, e]));
    const recordedDir = this.folder("recorded");
    let count = 0;
    for (const entryId of b.ids) {
      const e = pending.get(entryId);
      if (!e) continue;
      const dest = path.join(recordedDir, entryId + ".json");
      if (fs.existsSync(dest)) {
        const old = readDurable(dest);
        if (old.id !== e.id) throw new Error("Recorded entry conflict");
      } else saveSealed(dest, { ...e, recorded: new Date().toISOString(), batch: b.id });
      // The durable copy exists before the pending copy is removed.
      fs.unlinkSync(path.join(this.folder("pending"), entryId + ".json"));
      count++;
    }
    return { acknowledged: count, pending: this.entries().length };
  }
}
