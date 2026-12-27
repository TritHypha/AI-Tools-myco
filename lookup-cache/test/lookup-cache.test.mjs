import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {  } from "../src/index.mjs";
import {  } from "../src/queue.mjs";
import { singular, queryTerms } from "../src/text.mjs";

const cli = fileURLToPath(new URL("../lookup-cache.mjs", import.meta.url));

function fixture(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lookup-cache-test-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const kb = path.join(base, "kb");
  const home = path.join(base, ".lookup-cache");
  fs.mkdirSync(kb);
  const put = (rel, content) => {
    const p = path.join(kb, ...rel.split("/"));
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content);
    return p;
  };
  const record = (id, title, tags, body = "This is a sufficiently detailed research finding for testing.") =>
    "# RD-" + id + " — " + title + "\n\n**Subject tags:** " + tags.map((x) => "\x60" + x + "\x60").join(", ") +
    "\n**Subject tag basis:** AUTHORED\n\n## Summary\n\n" + body + "\n";
  put("AI_INDEX.md", "<!-- SUBJECT-CATEGORIES-BEGIN -->\n- \x60crypto\x60 — [Cryptography](KB-CATEGORY-INDEX.md#crypto) — 2 public documents\n- \x60compiler\x60 — [Compiler](KB-CATEGORY-INDEX.md#compiler) — 1 public documents\n<!-- SUBJECT-CATEGORIES-END -->\n");
  put("docs/existing.md", "# Existing documentation\n\nA unique documentation phrase about telescopes.\n");
  put("research/rd/RD-0001-encryption.md", record("0001", "Encryption keys", ["crypto"], "Encryption protects messages using authenticated keys. See [documentation](../../docs/existing.md) and RD-0002."));
  put("research/rd/RD-0002-compiler.md", record("0002", "Compiler parser", ["compiler"], "The compiler parser checks syntax and produces diagnostics."));
  put("private/research/rd/RD-0003-private.md", record("0003", "Private signature", ["crypto"], "Private research describes signature verification procedures."));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [cli, ...args, "--kb", kb, "--home", home], { encoding: "utf8" });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const json = (...args) => {
    const r = run(...args, "--json");
    assert.equal(r.code, 0, r.err || r.out);
    return JSON.parse(r.out);
  };
  const storage = () => path.join(home, fs.readdirSync(home).find((n) => /^[a-f0-9]{16}$/.test(n)));
  const durable = () => path.join(base, ".lookup-cache-pending", fs.readdirSync(path.join(base, ".lookup-cache-pending")).find((n) => /^[a-f0-9]{16}$/.test(n)));
  return { base, kb, home, put, record, run, json, storage, durable };
}

function finding(n, extra = {}) {
  return { slice: "Slice " + n, rd: "RD-0001", type: "crypto", finding: "Finding number " + n, tests: "12 tests passed", commit: "abcdef" + n, ...extra };
}
function queueInput(f, data) {
  const p = path.join(f.base, "input.json");
  fs.writeFileSync(p, JSON.stringify(data));
  return p;
}

test("indexes actual subject types and preserves source links", (t) => {
  const f = fixture(t);
  const d = f.json("index");
  assert.equal(d.records, 3);
  const types = f.json("types").types.map((x) => x.key);
  assert.ok(types.includes("crypto"));
  assert.ok(types.includes("compiler"));
  const r = f.json("lookup", "cryptography");
  assert.equal(r.mode, "cache");
  assert.equal(r.type, "crypto");
  assert.equal(r.total, 2);
  const one = f.json("lookup", "RD-0001");
  assert.deepEqual(one.results[0].links, ["docs/existing.md"]);
  assert.deepEqual(one.results[0].related, ["RD-0002"]);
  assert.match(one.results[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(f.json("index").updated, 0);
  assert.equal(fs.readFileSync(path.join(f.home, ".gitignore"), "utf8"), "*\n");
  assert.equal(fs.readFileSync(path.join(f.home, ".mycoignore"), "utf8"), "*\n");
});

test("detects changed, added and deleted sources and rebuilds corrupt cache", (t) => {
  const f = fixture(t);
  f.json("index");
  f.put("research/rd/RD-0001-encryption.md", f.record("0001", "Changed compiler", ["compiler"]));
  const stale = f.run("lookup", "crypto", "--no-refresh");
  assert.equal(stale.code, 1);
  assert.match(stale.err, /Stale cache/);
  assert.equal(f.run("status").code, 2);
  const r = f.json("lookup", "compiler");
  assert.equal(r.refreshed, true);
  assert.equal(r.total, 2);
  f.put("research/rd/RD-0004-new.md", f.record("0004", "New compiler", ["compiler"]));
  assert.equal(f.json("lookup", "compiler").total, 3);
  fs.unlinkSync(path.join(f.kb, "research/rd/RD-0004-new.md"));
  assert.equal(f.json("lookup", "compiler").total, 2);
  const typeDir = path.join(f.storage(), "cache", "types");
  fs.writeFileSync(path.join(typeDir, fs.readdirSync(typeDir)[0]), "broken");
  assert.equal(f.json("lookup", "compiler").refreshed, true);
  f.put("AI_INDEX.md", fs.readFileSync(path.join(f.kb, "AI_INDEX.md"), "utf8") + "\nChanged catalogue\n");
  assert.equal(f.json("lookup", "compiler").refreshed, true);
});

test("supports singular keywords and full-search fallback", (t) => {
  const f = fixture(t);
  assert.equal(singular("memories"), "memory");
  assert.deepEqual(queryTerms(["keys", "compilers"]), ["key", "compiler"]);
  assert.equal(f.json("lookup", "key").results[0].id, "RD-0001");
  const r = f.json("lookup", "telescope");
  assert.equal(r.mode, "full-fallback");
  assert.equal(r.results[0].path, "docs/existing.md");
  const full = f.json("search", "telescopes", "parsers");
  assert.deepEqual(full.terms, ["telescope", "parser"]);
  assert.equal(full.counts.telescope, 1);
  assert.equal(full.counts.parser, 1);
  assert.equal(f.json("lookup", "telescope", "--no-fallback").total, 0);
});

test("excludes secrets, caches and links and supports private filtering", (t) => {
  const f = fixture(t);
  const secretPaths = [
    ".env", "keys/RD-0100-key.md", ".mycomap/RD-0101-cache.md", ".lookup-cache/RD-0102-cache.md",
    "gdpr-agent/RD-0103.md", ".myco/RD-0104.md", "wallet/RD-0105.md", "receiving.local/RD-0106.md"
  ];
  for (const p of secretPaths) f.put(p, f.record("0100", "Forbidden", ["crypto"], "forbiddenneedle forbiddenneedle forbiddenneedle"));
  const outside = path.join(f.base, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "RD-0200-outside.md"), f.record("0200", "Outside", ["crypto"], "forbiddenneedle forbiddenneedle forbiddenneedle"));
  fs.symlinkSync(outside, path.join(f.kb, "linked"), process.platform === "win32" ? "junction" : "dir");
  assert.equal(f.json("index").records, 3);
  assert.equal(f.json("search", "forbiddenneedle").total, 0);
  assert.equal(f.json("index", "--public-only").records, 2);
  assert.equal(f.json("lookup", "crypto").total, 1);
  assert.equal(f.json("search", "signature").total, 0);
  assert.equal(f.json("index", "--include-private").records, 3);
  const bad = f.run("index", "--home", path.join(f.kb, ".lookup-cache"));
  // Duplicate options are rejected; use a direct invocation to check source protection.
  assert.equal(bad.code, 1);
  const direct = spawnSync(process.execPath, [cli, "index", "--kb", f.kb, "--home", path.join(f.kb, ".lookup-cache")], { encoding: "utf8" });
  assert.equal(direct.status, 1);
  assert.deepEqual(fs.readdirSync(path.join(f.kb, ".lookup-cache")), ["RD-0102-cache.md"]);
});

test("queues durably, deduplicates, exports one draft and acknowledges explicitly", (t) => {
  const f = fixture(t);
  const before = fs.readFileSync(path.join(f.kb, "research/rd/RD-0001-encryption.md"), "utf8");
  const input = queueInput(f, [finding(1), finding(2), finding(3, { rd: "NEW", k3: -1, maths: "2 + 2 = 4" })]);
  assert.equal(f.json("queue", "--input", input).pending, 3);
  assert.equal(f.json("queue", "--input", input).results.every((r) => r.status === "duplicate"), true);
  const conflict = queueInput(f, finding(1, { finding: "Different finding" }));
  assert.equal(f.run("queue", "--input", conflict).code, 1);
  f.json("index", "--force");
  assert.equal(f.json("pending").total, 3);
  const d = f.json("export");
  const draft = fs.readFileSync(d.file, "utf8");
  assert.match(draft, /UNVERIFIED DRAFT/);
  assert.match(draft, /Finding number 1/);
  assert.match(draft, /Finding number 3/);
  assert.match(draft, /K3/);
  assert.equal(draft.includes("\r"), false);
  assert.equal(f.json("pending").total, 3);
  assert.equal(f.json("export").file, d.file);
  fs.writeFileSync(d.file, "User edited this draft\n");
  assert.equal(f.run("export").code, 1);
  assert.equal(fs.readFileSync(d.file, "utf8"), "User edited this draft\n");
  assert.equal(f.json("pending").total, 3);
  assert.equal(f.run("export", "--out", path.join(f.kb, "receipt.md")).code, 1);
  assert.equal(fs.readFileSync(path.join(f.kb, "research/rd/RD-0001-encryption.md"), "utf8"), before);
  assert.equal(f.json("ack", d.batch).acknowledged, 3);
  assert.equal(f.json("pending").total, 0);
  assert.equal(f.json("ack", d.batch).acknowledged, 0);
  assert.equal(fs.readdirSync(path.join(f.durable(), "recorded")).length, 3);
});

test("retains pending data after export failure and flags changed sources", (t) => {
  const f = fixture(t);
  f.json("queue", "--input", queueInput(f, finding(1)));
  assert.equal(f.run("export").code, 1);
  const drafts = path.join(f.durable(), "drafts");
  fs.writeFileSync(drafts, "blocking file");
  assert.equal(f.run("export", "--partial").code, 1);
  assert.equal(f.json("pending").total, 1);
  fs.unlinkSync(drafts);
  f.put("research/rd/RD-0001-encryption.md", f.record("0001", "Updated encryption", ["crypto"]));
  const stale = f.run("export", "--partial");
  assert.equal(stale.code, 1);
  assert.match(stale.err, /Source files changed/);
  const d = f.json("export", "--partial", "--allow-stale");
  assert.match(fs.readFileSync(d.file, "utf8"), /REVIEW REQUIRED/);
  assert.equal(f.json("pending").total, 1);
});

test("rejects unsafe queue input and fails closed on corrupt pending data", (t) => {
  const f = fixture(t);
  assert.equal(f.run("queue", "--input", queueInput(f, finding(1, { sources: ["../outside.md"] }))).code, 1);
  assert.equal(f.run("queue", "--input", queueInput(f, finding(1, { sources: [".env"] }))).code, 1);
  assert.equal(f.run("queue", "--input", queueInput(f, finding(1, { rd: "RD-9999" }))).code, 1);
  f.json("queue", "--input", queueInput(f, finding(1)));
  const dir = path.join(f.durable(), "pending");
  const p = path.join(dir, fs.readdirSync(dir)[0]);
  fs.writeFileSync(p, "corrupt");
  assert.equal(f.run("pending").code, 1);
  assert.equal(f.run("export", "--partial").code, 1);
  assert.equal(fs.readFileSync(p, "utf8"), "corrupt");
});

test("derives types from untagged records and generic knowledge bases", (t) => {
  const f = fixture(t);
  fs.unlinkSync(path.join(f.kb, "AI_INDEX.md"));
  f.put("RD-0005-thermal.md", "# RD-0005 — Thermal monitoring\n\nThermal sensors report the temperature of the device.\n");
  f.put("RD-0006-thermal.md", "# RD-0006 — Thermal limits\n\nThermal limits stop the device when it becomes too hot.\n");
  f.put("RD-0007-thermal.md", "# RD-0007 — Thermal sampling\n\nThermal sampling records temperatures at regular intervals.\n");
  f.json("index");
  const r = f.json("lookup", "thermal");
  assert.equal(r.total, 3);
  assert.equal(r.summary.origin, "derived-from-titles");
});
