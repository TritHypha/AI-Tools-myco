import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { spawnSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const myco = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Myco excludes default, custom and previous project-cache locations", async (t) => {
  try { await fs.access(path.join(myco, "dist", "cli.js")); }
  catch { t.skip("Myco has not been built"); return; }
  const base = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-project-cache-")));
  t.after(() => fs.rm(base, { recursive: true, force: true }));
  const isolated = path.join(base, "subprojects", "myco");
  await fs.mkdir(path.join(isolated, "myco"), { recursive: true });
  await fs.copyFile(path.join(myco, "package.json"), path.join(isolated, "myco", "package.json"));
  await fs.cp(path.join(myco, "dist"), path.join(isolated, "myco", "dist"), { recursive: true });
  const parent = path.join(base, "parent");
  const dirs = [path.join(parent, ".project-cache"), path.join(parent, "custom"), path.join(parent, "previous")];
  await fs.mkdir(parent, { recursive: true });
  await fs.writeFile(path.join(parent, "keep.md"), "visibleprojectword\n");
  for (const d of dirs) {
    await fs.mkdir(d);
    await fs.writeFile(path.join(d, "hidden.md"), "hiddenprojectword\n");
  }
  const config = path.join(isolated, ".project-cache-config");
  await fs.mkdir(config);
  await fs.writeFile(path.join(config, ".project-cache-config.json"), JSON.stringify({
    version: 1, cacheDir: dirs[1], projects: {}, excluded: [dirs[2]],
  }));
  const script = path.join(base, "check.mjs");
  await fs.writeFile(script, [
    'import assert from "node:assert/strict";',
    'import { pathToFileURL } from "node:url";',
    'import path from "node:path";',
    'const [repo, parent, ...dirs] = process.argv.slice(2);',
    'const load = (p) => import(pathToFileURL(path.join(repo, "myco", "dist", p)).href);',
    'const { buildIndex, DEFAULT_INDEX_OPTIONS } = await load("ingest/indexer.js");',
    'const result = await buildIndex(parent, { ...DEFAULT_INDEX_OPTIONS, useGitignore: false });',
    'assert.deepEqual([...result.graph.files()].map(f => f.path), ["keep.md"]);',
    'for (const d of dirs) await assert.rejects(buildIndex(d), /MYCO-MYCOMAP-CACHE/);',
  ].join("\n"));
  const r = spawnSync(process.execPath, [script, isolated, parent, ...dirs], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + "\n" + r.stderr);

  await fs.writeFile(path.join(config, ".project-cache-config.json"), "{bad");
  const bad = spawnSync(process.execPath, [path.join(isolated, "myco", "dist", "cli.js"), "index", parent], { encoding: "utf8" });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stdout + bad.stderr, /PROJECT-CACHE-CONFIG/);
});

test("unified entry point runs project-cache", () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", path.join(myco, "src", "cli.ts"), "--app", "project-cache", "--help"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /project-cache/);
});
