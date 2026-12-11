import { strict as assert } from "node:assert";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { SearchGraph } from "../src/graph/model.ts";
import { loadGraphOutcome, saveGraph } from "../src/graph/store.ts";

test("an image corpus above the former binary-marker ceiling round-trips and still rejects a forged last marker", { timeout: 180_000 }, async () => {
  const parent = path.resolve(os.tmpdir());
  const root = await fs.mkdtemp(path.join(parent, "myco-binary-count-"));
  const count = 16_385; // Fixed regression input: one beyond the former reader-only ceiling.
  const graph = new SearchGraph();
  const empty = new Map<string, number>();
  try {
    for (let offset = 0; offset < count; offset += 32) {
      await Promise.all(Array.from({ length: Math.min(32, count - offset) }, async (_, i) => {
        const relative = `image-${String(offset + i).padStart(5, "0")}.bin`;
        const file = path.join(root, relative);
        await fs.writeFile(file, Buffer.from([0]));
        const stat = await fs.stat(file);
        graph.setFile(relative, stat.mtimeMs, stat.size, empty, "binary");
      }));
    }
    assert.deepEqual(await saveGraph(root, graph), { written: true });
    const loaded = await loadGraphOutcome(root);
    assert.equal(loaded.status, "ok", "a cache admitted by the writer must not fail merely at marker 16,385");
    if (loaded.status !== "ok") return;
    assert.equal(loaded.graph.fileCount(), count);
    assert.equal([...loaded.graph.files()].every(file => file.contentSkip === "binary"), true);

    // Match the changed file's metadata so the refusal must come from checking
    // its actual text bytes, including the marker after the former ceiling.
    const last = `image-${String(count - 1).padStart(5, "0")}.bin`;
    await fs.writeFile(path.join(root, last), "A");
    const stat = await fs.stat(path.join(root, last));
    graph.setFile(last, stat.mtimeMs, stat.size, empty, "binary");
    assert.deepEqual(await saveGraph(root, graph), { written: true });
    assert.equal((await loadGraphOutcome(root)).status, "rejected");
  } finally {
    const relative = path.relative(parent, path.resolve(root));
    assert.ok(relative && !relative.startsWith("..") && !path.isAbsolute(relative));
    await fs.rm(root, { recursive: true, force: true });
  }
});
