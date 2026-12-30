import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { spawnSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { buildIndex, DEFAULT_INDEX_OPTIONS } from "../src/ingest/indexer.ts";
import { isMycomapCachePath, MYCOMAP_GIT_EXCLUDES } from "../src/util/mycomap-cache.ts";
import { pinnedListing } from "../src/ingest/pinned.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "src", "cli.ts");
const dirs = [".mycomap", ".myco-diagnostics", ".myco-space", ".docgen", ".lookup-cache", ".lookupcache", ".lookup-cache-pending"];

test("all companion app storage is unconditionally excluded", async (t) => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-combined-")));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const git = (...args: string[]) => {
    const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
  };
  git("init", "-q", "-b", "main");
  git("config", "user.email", "synthetic@example.invalid");
  git("config", "user.name", "Synthetic");
  git("config", "core.autocrlf", "false");
  await fs.writeFile(path.join(dir, "keep.md"), "visibleword\n");
  for (const d of dirs) {
    await fs.mkdir(path.join(dir, "nested", d), { recursive: true });
    await fs.writeFile(path.join(dir, "nested", d, "hidden.md"), "hiddenword\n");
    assert.equal(isMycomapCachePath("nested/" + d.toUpperCase() + "./hidden.md"), true);
    assert.equal(isMycomapCachePath("C:\\project\\" + d + "\\hidden.md"), true);
    assert.equal(isMycomapCachePath(d + "-old/keep.md"), false);
    assert.ok(MYCOMAP_GIT_EXCLUDES.includes(":(exclude,glob,icase)**/" + d + "/**"));
  }
  git("add", "-f", ".");
  git("commit", "-q", "-m", "initial");
  const result = await buildIndex(dir, { ...DEFAULT_INDEX_OPTIONS, useGitignore: false, includeVendored: true });
  assert.deepEqual([...result.graph.files()].map((f) => f.path), ["keep.md"]);
  assert.deepEqual(pinnedListing(dir, "HEAD").entries.map((e) => e.relPath), ["keep.md"]);
  for (const d of dirs) await assert.rejects(buildIndex(path.join(dir, "nested", d)), /MYCO-MYCOMAP-CACHE/);
});

test("unified entry point runs companion apps and preserves Myco commands", () => {
  const run = (...args: string[]) => spawnSync(process.execPath, ["--experimental-strip-types", cli, ...args], { encoding: "utf8" });
  const help = run("--help");
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /myco search/);
  for (const app of ["mycomap", "lookup-cache", "docgen"]) {
    const r = run("--app", app, "--help");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout.toLowerCase(), new RegExp(app === "lookup-cache" ? "lookup cache" : app));
  }
  assert.equal(run("--app", "unknown").status, 2);
  assert.equal(run("--app", "__proto__").status, 2);
  assert.equal(run("--app", "docgen", "unknown-command").status, 2);
});

test("root compatibility entry points forward to the moved Myco app", async (t) => {
  const repo = path.resolve(root, "..");
  try {
    await fs.access(path.join(root, "dist", "cli.js"));
  } catch {
    t.skip("Myco has not been built");
    return;
  }
  const built = path.join(repo, "dist", "cli.js");
  for (const args of [["--version"], ["--app", "docgen", "--help"], ["--app", "myco", "--version"]]) {
    const r = spawnSync(process.execPath, [built, ...args], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.length > 0);
  }
  const bad = spawnSync(process.execPath, [built, "--app", "unknown"], { encoding: "utf8" });
  assert.equal(bad.status, 2);
  const { pathToFileURL } = await import("node:url");
  const direct = await import(pathToFileURL(path.join(root, "dist", "index.js")).href);
  const compat = await import(pathToFileURL(path.join(repo, "dist", "index.js")).href);
  assert.equal(compat.VERSION, direct.VERSION);
});
