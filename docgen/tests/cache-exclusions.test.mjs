import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { build, locate } from "../src/index.mjs";

test("docgen excludes all companion caches and durable R&D storage", (t) => {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "docgen-exclude-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "project");
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, "keep.md"), "# Visible document\n");
  const dirs = [".mycomap", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending"];
  for (const d of dirs) {
    fs.mkdirSync(path.join(root, "nested", d), { recursive: true });
    fs.writeFileSync(path.join(root, "nested", d, "hidden.md"), "# Hidden document\n");
  }
  build(root);
  const index = JSON.parse(fs.readFileSync(path.join(root, ".docgen", "index.json"), "utf8"));
  assert.deepEqual(Object.keys(index.files), ["keep.md"]);
  for (const d of dirs) {
    assert.throws(() => locate(path.join(root, "nested", d)));
    if (d !== ".docgen") assert.throws(() => locate(root, path.join(root, "nested", d, "output")));
  }
});
