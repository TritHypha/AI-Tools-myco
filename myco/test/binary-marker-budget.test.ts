import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { SearchGraph } from "../src/graph/model.ts";
import { loadGraphOutcome, saveGraph } from "../src/graph/store.ts";

async function fixture(): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "myco-binary-budget-"));
  assert.ok((await fs.realpath(root)).startsWith((await fs.realpath(os.tmpdir())) + path.sep));
  return root;
}

async function cleanup(root: string): Promise<void> {
  assert.ok((await fs.realpath(root)).startsWith((await fs.realpath(os.tmpdir())) + path.sep));
  await fs.rm(root, { recursive: true, force: true });
}

async function graphFor(root: string, names: string[]): Promise<SearchGraph> {
  const graph = new SearchGraph();
  for (const name of names) {
    const stat = await fs.stat(path.join(root, name));
    graph.setFile(name, stat.mtimeMs, stat.size, new Map(), "binary");
  }
  return graph;
}

test("an image-heavy index reloads using early binary witnesses without removing the byte budget", { timeout: 240_000 }, async () => {
  const root = await fixture();
  try {
    // 8,400 full 8,000-byte reads exceed 64 MiB. One early zero byte is already
    // sufficient evidence for the same binary predicate; names must remain indexed.
    const early = Buffer.alloc(8000, 97);
    early[0] = 0;
    const names: string[] = [];
    for (let index = 0; index < 8400; index += 1) {
      const name = `image-${index}.bin`;
      await fs.writeFile(path.join(root, name), early);
      names.push(name);
    }
    const graph = await graphFor(root, names);
    assert.deepEqual(await saveGraph(root, graph), { written: true });
    const loaded = await loadGraphOutcome(root);
    assert.equal(loaded.status, "ok");
    if (loaded.status === "ok") {
      for (const name of names) assert.ok(loaded.graph.fileByPath(name), name);
    }

    // The same admissible names with only a late witness still require more
    // than the existing byte budget. A future writer may refuse persistence;
    // otherwise the reader must continue refusing that expensive payload.
    const late = Buffer.alloc(8000, 97);
    late[7999] = 0;
    for (const name of names) await fs.writeFile(path.join(root, name), late);
    const saved = await saveGraph(root, await graphFor(root, names));
    if (!saved.written) assert.equal(saved.reason, "resource-limit");
    else assert.equal((await loadGraphOutcome(root)).status, "rejected");
  } finally {
    await cleanup(root);
  }
});

for (const nul of [0, 255, 256, 7999, 8000, null]) {
  test(`binary witness position ${nul ?? "absent"} respects the original 8,000-byte window`, async () => {
    const root = await fixture();
    try {
      const body = Buffer.alloc(8001, 97);
      if (nul !== null) body[nul] = 0;
      await fs.writeFile(path.join(root, "claimed-binary.bin"), body);
      assert.deepEqual(await saveGraph(root, await graphFor(root, ["claimed-binary.bin"])), { written: true });
      const outcome = await loadGraphOutcome(root);
      assert.equal(outcome.status, nul !== null && nul < 8000 ? "ok" : "rejected");
    } finally {
      await cleanup(root);
    }
  });
}
