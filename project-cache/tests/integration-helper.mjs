import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const [repo, base] = process.argv.slice(2);
const load = (p) => import(pathToFileURL(path.join(repo, p)).href);
const pc = await load("project-cache/src/index.mjs");
const doc = await load("docgen/src/index.mjs");
const lookup = await load("lookup-cache/src/files.mjs");
const planes = await load("mycomap/src/planes.mjs");
const security = await load("mycomap/src/security.mjs");
for (const p of ["Galerina", "SLIDE", "lyth-weaver"]) {
  fs.mkdirSync(path.join(base, p), { recursive: true });
  fs.writeFileSync(path.join(base, p, "README.md"), "# GIR v2\nGIR v2 exchange with Galerina and SLIDE.\n");
}
const parent = path.join(base, "parent");
fs.mkdirSync(parent);
fs.writeFileSync(path.join(parent, "keep.md"), "# Keep\nvisible content\n");
const custom = path.join(parent, "custom");
const previous = path.join(parent, "previous");
pc.build({ cacheDir: previous });
pc.configure({}, { cacheDir: custom });
pc.build();
pc.build({ cacheDir: path.join(base, ".project-cache") });
// Additional ordinary files verify that the entire custom directory is excluded.
for (const dir of [custom, previous]) fs.writeFileSync(path.join(dir, "extra.md"), "# Extra\nexcluded content\n");
fs.mkdirSync(path.join(parent, ".project-cache"));
fs.writeFileSync(path.join(parent, ".project-cache", "extra.md"), "excluded content\n");

assert.deepEqual(lookup.walk(parent).files, ["keep.md"]);
const mapped = await planes.walkDiskPlane(parent);
assert.deepEqual(mapped.files.map((f) => f.path), ["keep.md"]);
const out = path.join(base, "doc-output");
doc.build(parent, { out });
const index = JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8"));
assert.deepEqual(Object.keys(index.files), ["keep.md"]);
for (const dir of [custom, previous, path.join(parent, ".project-cache"), path.join(base, ".project-cache")]) {
  assert.throws(() => lookup.rootOf(dir));
  assert.throws(() => doc.locate(dir));
  assert.ok((await planes.walkDiskPlane(dir)).error);
}
assert.equal(security.isCachePath("anywhere/Galerina/.project-cache.json"), true);
assert.equal(doc.sensitive("anywhere/Galerina/.project-cache.json"), true);
assert.equal(lookup.blocked("anywhere/Galerina/.project-cache.json"), true);
