import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { indexProject, loadIndex } from "../src/index.mjs";
import { isCachePath } from "../src/security.mjs";

test("mycomap excludes all companion caches and durable R&D storage", async (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "mycomap-exclude-")));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.writeFileSync(path.join(root, "keep.md"), "# Visible document\n");
  const dirs = [".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending"];
  for (const d of dirs) {
    fs.mkdirSync(path.join(root, "nested", d), { recursive: true });
    fs.writeFileSync(path.join(root, "nested", d, "hidden.md"), "# Hidden document\n");
    assert.equal(isCachePath("nested/" + d.toUpperCase() + "/hidden.md"), true);
  }
  await indexProject(root);
  const loaded = await loadIndex(root);
  const files = loaded.targets.flatMap((x) => x.files.map((f) => f.path));
  assert.ok(files.includes("keep.md"));
  assert.equal(files.some((f) => f.includes("hidden.md")), false);
});
