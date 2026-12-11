import { strict as assert } from "node:assert";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { SearchGraph } from "../src/graph/model.ts";
import { loadGraphOutcome, saveGraph } from "../src/graph/store.ts";

const shards = { maxEntries: 100, maxChars: 1024 };
function fixture(): SearchGraph {
  const graph = new SearchGraph();
  const terms = new Map<string, number>();
  for (let i = 0; i < 400; i++) terms.set(`term${i}`, 1);
  graph.setFile("a.txt", 1, 0, terms);
  return graph;
}

test("writer refuses a smaller total budget before replacing a saved cache", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-roof-write-"));
  try {
    const old = new SearchGraph(); old.setFile("old.txt", 1, 0, new Map([["keep", 1]]));
    assert.deepEqual(await saveGraph(root, old), { written: true });
    const before = await fs.readFile(path.join(root, ".myco/index.json"));
    assert.deepEqual(await saveGraph(root, fixture(), shards, { maxTotalBytes: 3000 }),
      { written: false, reason: "resource-limit" });
    assert.deepEqual(await fs.readFile(path.join(root, ".myco/index.json")), before);
    assert.equal((await loadGraphOutcome(root)).status, "ok");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test("reader counts manifest plus all shards and admits the exact byte boundary", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-roof-read-"));
  try {
    assert.deepEqual(await saveGraph(root, fixture(), shards), { written: true });
    const dir = path.join(root, ".myco");
    const files = await fs.readdir(dir);
    const sizes = await Promise.all(files.map(async (file) => (await fs.stat(path.join(dir, file))).size));
    const total = sizes.reduce((a, b) => a + b, 0);
    assert.ok(Math.max(...sizes) < total - 1, "the test must cross the combined bound, not one file's bound");
    assert.equal((await loadGraphOutcome(root, { maxTotalBytes: total })).status, "ok");
    assert.equal((await loadGraphOutcome(root, { maxTotalBytes: total - 1 })).status, "rejected");
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

test("callers cannot raise the 100 GB roof or provide an invalid budget", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-roof-options-"));
  try {
    for (const maxTotalBytes of [0, -1, 1.5, NaN, Infinity, 100_000_000_001]) {
      await assert.rejects(saveGraph(root, fixture(), shards, { maxTotalBytes }), /MYCO-CACHE-BUDGET/);
      await assert.rejects(loadGraphOutcome(root, { maxTotalBytes }), /MYCO-CACHE-BUDGET/);
    }
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});
