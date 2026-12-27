import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { normPath, sha } from "../src/files.mjs";

const cli = fileURLToPath(new URL("../lookup-cache.mjs", import.meta.url));

function fixture(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "lookup-migration-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const kb = path.join(base, "kb");
  fs.mkdirSync(kb);
  fs.writeFileSync(path.join(kb, "RD-0001-encryption.md"), "# RD-0001 — Encryption\n\nEncryption protects messages.\n");
  const home = path.join(base, "new", ".lookup-cache");
  const old = path.join(base, "old", ".lookup-cache");
  const id = sha(normPath(kb)).slice(0, 16);
  const durable = path.join(base, "new", ".lookup-cache-pending", id);
  const run = (...args) => spawnSync(process.execPath, [cli, ...args, "--kb", kb, "--home", home, "--json"], { encoding: "utf8" });
  const ok = (...args) => {
    const r = run(...args);
    assert.equal(r.status, 0, r.stderr || r.stdout);
    return JSON.parse(r.stdout);
  };
  const queue = () => ok("queue", "--slice", "Slice 1", "--rd", "RD-0001", "--type", "crypto",
    "--finding", "Durable finding", "--tests", "passed", "--commit", "abcdef1234567");
  return { base, kb, home, old, id, durable, run, ok, queue };
}

test("moves legacy durable data and preserves it when the cache is cleared", (t) => {
  const f = fixture(t);
  f.ok("index", "--public-only");
  f.queue();
  const draft = f.ok("export", "--partial");
  const legacy = path.join(f.home, f.id);
  for (const name of ["pending", "batches", "drafts", "settings.json"]) {
    fs.rmSync(path.join(legacy, name), { recursive: true, force: true });
    fs.cpSync(path.join(f.durable, name), path.join(legacy, name), { recursive: true });
  }
  fs.rmSync(path.dirname(f.durable), { recursive: true, force: true });
  const before = fs.readdirSync(path.join(legacy, "pending"));
  const bytes = fs.readFileSync(path.join(legacy, "pending", before[0]));

  assert.equal(f.ok("pending").total, 1);
  assert.deepEqual(fs.readFileSync(path.join(f.durable, "pending", before[0])), bytes);
  assert.equal(fs.existsSync(path.join(legacy, "pending")), false);
  assert.equal(fs.existsSync(path.join(legacy, "settings.json")), false);
  assert.ok(fs.existsSync(path.join(f.durable, "drafts", path.basename(draft.file))));

  fs.rmSync(f.home, { recursive: true, force: true });
  assert.equal(f.ok("pending").total, 1);
  const status = f.run("status");
  assert.equal(status.status, 2);
  assert.equal(JSON.parse(status.stdout).publicOnly, true);
  assert.equal(f.ok("ack", draft.batch).acknowledged, 1);
  assert.equal(fs.readdirSync(path.join(f.durable, "recorded")).length, 1);
});

test("imports another installation without changing it and does not resurrect acknowledged data", (t) => {
  const f = fixture(t);
  f.ok("index", "--public-only");
  f.queue();
  const draft = f.ok("export", "--partial");
  fs.mkdirSync(path.dirname(f.old), { recursive: true });
  fs.cpSync(f.home, f.old, { recursive: true });
  for (const name of ["pending", "batches", "drafts", "settings.json"]) {
    fs.cpSync(path.join(f.durable, name), path.join(f.old, f.id, name), { recursive: true });
  }
  fs.rmSync(f.home, { recursive: true, force: true });
  fs.rmSync(path.dirname(f.durable), { recursive: true, force: true });

  const snapshot = (dir) => {
    const out = {};
    const visit = (p) => {
      for (const e of fs.readdirSync(p, { withFileTypes: true })) {
        const full = path.join(p, e.name);
        if (e.isDirectory()) visit(full);
        else out[path.relative(dir, full)] = crypto.createHash("sha256").update(fs.readFileSync(full)).digest("hex");
      }
    };
    visit(dir);
    return out;
  };
  const before = snapshot(f.old);
  const imported = f.ok("migrate", "--from", f.old);
  assert.ok(imported.durable >= 4);
  assert.ok(imported.cache >= 2);
  const status = f.run("status");
  assert.equal(status.status, 0);
  assert.equal(JSON.parse(status.stdout).publicOnly, true);
  assert.equal(f.ok("pending").total, 1);
  assert.equal(f.ok("ack", draft.batch).acknowledged, 1);
  assert.equal(f.ok("migrate", "--from", f.old).durable, 0);
  assert.equal(f.ok("pending").total, 0);
  assert.deepEqual(snapshot(f.old), before);
});

test("migration conflicts and corrupt data fail without losing either copy", (t) => {
  const f = fixture(t);
  f.queue();
  const name = fs.readdirSync(path.join(f.durable, "pending"))[0];
  const legacy = path.join(f.home, f.id, "pending");
  fs.mkdirSync(legacy, { recursive: true });
  const target = path.join(f.durable, "pending", name);
  const original = fs.readFileSync(target);
  fs.writeFileSync(path.join(legacy, name), "corrupt");
  assert.equal(f.run("pending").status, 1);
  assert.deepEqual(fs.readFileSync(target), original);
  assert.equal(fs.readFileSync(path.join(legacy, name), "utf8"), "corrupt");

  fs.unlinkSync(path.join(legacy, name));
  const data = JSON.parse(original.toString("utf8")).data;
  data.created = "2000-01-01T00:00:00.000Z";
  const body = JSON.stringify(data);
  fs.writeFileSync(path.join(legacy, name), JSON.stringify({ sha256: sha(body), data }) + "\n");
  const r = f.run("pending");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Migration conflict/);
  assert.deepEqual(fs.readFileSync(target), original);
  assert.ok(fs.existsSync(path.join(legacy, name)));
});
