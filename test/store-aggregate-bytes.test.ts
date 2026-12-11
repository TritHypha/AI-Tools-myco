import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { SearchGraph } from "../src/graph/model.ts";
import { loadGraphOutcome, saveGraph } from "../src/graph/store.ts";

test("refuse more shards than the reader admits before publication", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-shard-count-"));
  try {
    const terms = new Map<string, number>();
    for (let i = 0; i < 250_001; i++) terms.set(`term${i}`, 1);
    const graph = new SearchGraph();
    graph.setFile("a.txt", 1, 0, terms);
    // The real writer plans every shard. Trap publication so the regression
    // cannot create 250,001 tiny files on a broken implementation.
    t.mock.method(fs, "open", async () => { throw new Error("unreadable cache publication attempted"); });
    assert.deepEqual(await saveGraph(root, graph, { maxEntries: 2, maxChars: 1024 }),
      { written: false, reason: "resource-limit" });
  } finally {
    t.mock.restoreAll();
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("save and reload a sharded graph beyond the former 128 MiB aggregate ceiling", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-total-bytes-"));
  try {
    const terms = new Map<string, number>();
    for (let i = 0; i < 17_000; i++) terms.set("t".repeat(4080) + String(i), 1);
    const graph = new SearchGraph();
    graph.setFile("a.txt", 1, 0, terms);
    graph.setFile("b.txt", 1, 0, terms);
    assert.deepEqual(await saveGraph(root, graph), { written: true });
    const manifestPath = path.join(root, ".myco/index-manifest.json");
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
    assert.ok(manifest.shards.reduce((n: number, s: { bytes: number }) => n + s.bytes, 0) > 128 * 1024 * 1024);
    const loaded = await loadGraphOutcome(root);
    assert.equal(loaded.status, "ok");
    if (loaded.status !== "ok") throw new Error("expected a saved cache to reload");
    assert.equal(loaded.graph.termEdgeCount(), 34_000);
    assert.equal(loaded.graph.filesWithTerm("t".repeat(4080) + "16999")?.size, 2);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("read independent shards above 128 MiB total and still reject tampering", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-shard-total-"));
  try {
    const dir = path.join(root, ".myco");
    await fs.mkdir(dir);
    const shards = [];
    for (let i = 0; i < 2; i++) {
      const name = `index-${String(i).padStart(3, "0")}.json`;
      const body = JSON.stringify({ format: 2, kind: "myco-shard", index: i,
        files: [{ p: `${i}.txt`, m: 1, s: 0, t: [[i === 0 ? "alpha" : "beta", 1]] }] });
      const bytes = Buffer.from(" ".repeat(64 * 1024 * 1024) + body);
      await fs.writeFile(path.join(dir, name), bytes);
      shards.push({ name, sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.length, pieces: 1, terms: 1 });
    }
    await fs.writeFile(path.join(dir, "index-manifest.json"), JSON.stringify({
      format: 2, kind: "myco-manifest", createdAt: 1, fileCount: 2, termEdges: 2, shards,
    }));
    const loaded = await loadGraphOutcome(root);
    assert.equal(loaded.status, "ok");
    if (loaded.status !== "ok") throw new Error("expected independent valid shards to load");
    assert.equal(loaded.graph.filesWithTerm("beta")?.size, 1);
    // Same size, syntactically valid, but digest no longer agrees with the manifest.
    const handle = await fs.open(path.join(dir, shards[1]!.name), "r+");
    try { await handle.write(Buffer.from("\n"), 0, 1, 0); } finally { await handle.close(); }
    assert.equal((await loadGraphOutcome(root)).status, "rejected");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
