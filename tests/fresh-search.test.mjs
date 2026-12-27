import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { indexProject, loadIndex } from "../src/index.mjs";
import { refreshForSearch } from "../src/refresh.mjs";

const cliPath = path.resolve("bin/mycomap.mjs");

function git(dir, args) {
  return execFileSync("git", ["-C", dir, "-c", "user.name=Test", "-c", "user.email=test@example.invalid", ...args], {
    encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
  });
}

function cli(args) {
  const r = spawnSync(process.execPath, [cliPath, ...args], { encoding: "utf8" });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

function search(query, dir, ...args) {
  const r = cli(["search", query, dir, "--json", ...args]);
  assert.equal(r.code, 0, r.stderr);
  return { ...JSON.parse(r.stdout), stderr: r.stderr };
}

async function fixture(t, { gitRepo = true } = {}) {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-fresh-"));
  const root = path.join(base, "project");
  await fs.mkdir(root);
  t.after(async () => { await fs.rm(base, { recursive: true, force: true }); });
  const put = async (rel, content, dir = root) => {
    const file = path.join(dir, rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  };
  const commit = () => {
    git(root, ["add", "-A"]);
    git(root, ["commit", "-qm", "change"]);
  };
  if (gitRepo) git(root, ["init", "-q", "-b", "main"]);
  return { base, root, put, commit };
}

const code = (name, description = "Handles secure memory.") =>
  "// " + description + "\nexport function " + name + "() {\n  return 1;\n}\n";

test("search automatically refreshes committed, uncommitted, renamed, and deleted files", async (t) => {
  const { root, put, commit } = await fixture(t);
  await put("src/initial.mjs", code("initialValue", "Initial module."));
  await put("src/stable.mjs", code("stableValue", "Stable module."));
  commit();
  await indexProject(root);

  let r = search("initial", root);
  assert.equal(r.freshness.refreshed, false);
  assert.equal(r.hits[0].path, "src/initial.mjs");

  await put("src/secure-memory-handles.mjs", code("secureMemoryHandles"));
  commit();
  r = search("secure-memory-handles", root);
  assert.equal(r.freshness.refreshed, true);
  assert.equal(r.hits[0].path, "src/secure-memory-handles.mjs");
  let loaded = await loadIndex(root);
  let x = loaded.targets.find((v) => v.plane === "X");
  assert.equal(x.incremental.reparsed, 1);
  assert.ok(x.incremental.reused >= 2);
  // Default search does not refresh other planes.
  assert.equal(loaded.targets.find((v) => v.plane === "Y").files.some((f) => f.path.includes("secure-memory-handles")), false);

  await put("src/native-aot-memory-bridge.mjs", code("nativeBridge", "Bridges native memory."));
  r = search("native-aot-memory-bridge", root);
  assert.equal(r.hits[0].path, "src/native-aot-memory-bridge.mjs");
  assert.equal(r.hits[0].uncommitted, true);

  await put("src/initial.mjs", code("quartzunique", "Changed purpose of this module."));
  r = search("quartzunique", root);
  assert.equal(r.hits[0].path, "src/initial.mjs");
  assert.equal(r.hits[0].description, "Changed purpose of this module.");

  await fs.rename(path.join(root, "src/initial.mjs"), path.join(root, "src/renamed.mjs"));
  await fs.unlink(path.join(root, "src/native-aot-memory-bridge.mjs"));
  r = search("quartzunique", root);
  assert.deepEqual(r.hits.map((h) => h.path), ["src/renamed.mjs"]);
  assert.equal(search("native-aot-memory-bridge", root, "--no-synonyms").hits.some((h) => h.path.includes("native-aot")), false);

  r = search("secure-memory-handles", root, "--branch", "main");
  assert.equal(r.hits[0].plane, "Y");
  assert.equal(r.hits[0].path, "src/secure-memory-handles.mjs");

  const before = await fs.stat(path.join(root, ".mycomap", "manifest.json"));
  r = search("stable", root);
  assert.equal(r.freshness.refreshed, false);
  const after = await fs.stat(path.join(root, ".mycomap", "manifest.json"));
  assert.equal(after.mtimeMs, before.mtimeMs);
});

test("default search ranks active files, hides archives, deduplicates, and limits output", async (t) => {
  const { root, put, commit } = await fixture(t);
  await put("src/memory.mjs", code("memory", "Manages application memory."));
  await put("src/consumer.mjs", 'import { memory } from "./memory.mjs";\n// Consumer module.\nexport function consume() { return memory(); }\n');
  await put("archive-old/memory.mjs", code("memory", "Archived memory implementation."));
  await put("archive/tests/memory.test.mjs", code("memoryTest", "Archived memory test."));
  await put("src/retired-store.mjs", "// DEPRECATED: replaced by memory.mjs\nexport function memoryOld() { return 2; }\n");
  await put("evidence/memory.mjs", code("memory", "Copied memory evidence."));
  await put("tests/memory.test.mjs", code("memoryTest", "Tests application memory."));
  for (let i = 0; i < 12; i++) {
    await put("src/part-" + i + ".mjs", code("part" + i, "Part of the system.") + "// memory\nexport const memoryPart" + i + " = 1;\n");
  }
  await put("README.md", '# Project\n\nA file is deprecated when it says "This module is deprecated".\n');
  commit();
  await indexProject(root);

  const r = search("memory", root);
  assert.equal(r.hits.length, 10);
  assert.equal(r.truncated, true);
  assert.equal(r.hits[0].path, "src/memory.mjs");
  assert.equal(r.hits[0].description, "Manages application memory.");
  assert.ok(r.hits[0].connections.usedBy.files.includes("src/consumer.mjs"));
  assert.equal(new Set(r.hits.map((h) => h.path)).size, r.hits.length);
  assert.equal(r.hiddenArchived, 3);

  const more = search("memory", root, "--limit", "100", "--all");
  assert.equal(more.hits.length, more.totalHits);
  assert.equal(new Set(more.hits.map((h) => h.path)).size, more.hits.length);
  assert.ok(more.hits.every((h) => !h.plane || h.plane === "X"));

  const archived = search("memory", root, "--limit", "100", "--include-archives");
  assert.equal(archived.hits.length, more.hits.length + 3);
  assert.ok(archived.hits.slice(-3).every((h) => h.status === "deprecated"));
  assert.equal(archived.hiddenArchived, 0);

  const deprecated = search("memory", root, "--status", "deprecated");
  assert.ok(deprecated.hits.length > 0);
  assert.ok(deprecated.hits.every((h) => h.status === "deprecated"));

  const readme = search("project", root);
  assert.ok(readme.hits.some((h) => h.path === "README.md"));

  const text = cli(["search", "memory", root]);
  assert.equal(text.code, 0);
  assert.match(text.stdout, /src\/memory\.mjs/);
  assert.match(text.stdout, /used by consumer\.mjs/);
  assert.doesNotMatch(text.stdout, /commit=/);

  for (const bad of ["0", "-1", "2x", "1.5"]) {
    assert.notEqual(cli(["search", "memory", root, "--limit", bad]).code, 0);
  }
  assert.notEqual(cli(["search", "memory", root, "--plane", "Q"]).code, 0);
});

test("explicit branch and worktree searches refresh only requested scopes", async (t) => {
  const { base, root, put, commit } = await fixture(t);
  await put("src/main.mjs", code("mainValue", "Main module."));
  commit();
  const wt = path.join(base, "other-worktree");
  git(root, ["branch", "feature"]);
  git(root, ["worktree", "add", "-q", wt, "feature"]);
  await indexProject(root);

  await put("src/worktree-only.mjs", code("worktreeOnly", "Only in the other worktree."), wt);
  assert.equal(search("worktreeOnly", root, "--no-synonyms").totalHits, 0);
  let r = search("worktreeOnly", root, "--worktrees", "--no-synonyms");
  assert.equal(r.hits[0].path, "src/worktree-only.mjs");
  assert.equal(r.hits[0].plane, "Z");
  r = search("worktreeOnly", root, "--worktree", "other-worktree", "--no-synonyms");
  assert.equal(r.hits[0].plane, "Z");

  await put("src/branch-only.mjs", code("branchOnly", "Only on the feature branch."), wt);
  git(wt, ["add", "src/branch-only.mjs"]);
  git(wt, ["commit", "-qm", "branch change"]);
  r = search("branchOnly", root, "--branch", "feature", "--no-synonyms");
  assert.equal(r.hits[0].path, "src/branch-only.mjs");
  assert.equal(r.hits[0].plane, "Y");
  assert.equal(r.hits[0].description, "Only on the feature branch.");

  r = search("mainValue", root, "--branches", "--worktrees", "--no-synonyms");
  assert.equal(r.hits.length, 1);
  // The same path is also in the main branch, the feature branch, and the other worktree.
  assert.equal(r.hits[0].alsoIn, 3);

  git(root, ["worktree", "remove", "--force", wt]);
  git(root, ["branch", "-D", "feature"]);
  r = search("branchOnly", root, "--all", "--no-synonyms");
  assert.equal(r.totalHits, 0);
});

test("cache ignores itself, excludes secrets and nested ignored files, and remembers settings", async (t) => {
  const { root, put, commit } = await fixture(t);
  await put("src/app.mjs", code("appValue", "Application module."));
  commit();
  await indexProject(root, { branches: false, worktrees: false });

  assert.equal(await fs.readFile(path.join(root, ".mycomap", ".gitignore"), "utf8"), "*\n");
  assert.equal(git(root, ["check-ignore", ".mycomap/manifest.json"]).trim(), ".mycomap/manifest.json");
  assert.equal(git(root, ["status", "--porcelain"]).trim(), "");

  await put(".env", "needle=DO_NOT_EXPOSE\n");
  await put(".env.", "needle=DO_NOT_EXPOSE\n").catch(() => {});
  await put("keys/private.txt", "needle DO_NOT_EXPOSE\n");
  await put(".mycomap/nested.md", "# needle DO_NOT_EXPOSE\n");
  await put("nested/.gitignore", "hidden-*\n");
  await put("nested/hidden-file.md", "# needle ignored\n");
  await put("nested/visible.md", "# needle visible\n\nVisible document about needle.\n");
  await put("src/leak.mjs", "// password=DO_NOT_EXPOSE\nexport function needleLeak() { return 1; }\n");

  const r = search("needle", root, "--no-synonyms", "--limit", "100");
  assert.deepEqual(r.hits.map((h) => h.path).sort(), ["nested/visible.md", "src/leak.mjs"]);
  assert.doesNotMatch(JSON.stringify(r), /DO_NOT_EXPOSE/);

  const disabled = cli(["search", "needle", root, "--branches"]);
  assert.equal(disabled.code, 1);
  assert.match(disabled.stderr, /disabled/);

  assert.equal(cli(["index", root]).code, 0);
  let loaded = await loadIndex(root);
  assert.equal(loaded.manifest.settings.branches, false);
  assert.equal(loaded.manifest.settings.worktrees, false);

  assert.equal(cli(["index", root, "--branches", "--worktrees"]).code, 0);
  loaded = await loadIndex(root);
  assert.equal(loaded.manifest.settings.branches, true);
  assert.equal(loaded.manifest.settings.worktrees, true);

  await fs.unlink(path.join(root, ".mycomap", ".gitignore"));
  search("appValue", root);
  assert.equal(await fs.readFile(path.join(root, ".mycomap", ".gitignore"), "utf8"), "*\n");
});

test("failed refresh warns and returns cached results marked stale", async (t) => {
  const { root, put, commit } = await fixture(t);
  await put("src/app.mjs", code("appValue", "Application module."));
  commit();
  await indexProject(root);
  await put("src/new.mjs", code("newValue", "New module."));

  const lock = path.join(root, ".mycomap", "refresh.lock");
  // A directory at the lock path prevents a safe refresh.
  await fs.mkdir(lock);
  const r = cli(["search", "appValue", root, "--json"]);
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.stderr, /WARNING: mycomap refresh failed; results are STALE/);
  const parsed = JSON.parse(r.stdout);
  assert.equal(parsed.freshness.stale, true);
  assert.equal(parsed.hits[0].path, "src/app.mjs");
  await fs.rmdir(lock);

  const cached = cli(["search", "appValue", root]);
  assert.equal(cached.code, 0);
  assert.equal(cached.stderr, "");

  const noRefresh = cli(["search", "appValue", root, "--no-refresh", "--json"]);
  assert.match(noRefresh.stderr, /may be STALE/);
});

test("legacy indexes migrate incrementally and non-git directories refresh", async (t) => {
  const { root, put } = await fixture(t, { gitRepo: false });
  await put("README.md", '# Guide\n\nExample: "This file is deprecated".\n');
  await put("stable.md", "# Stable\n\nA stable document for testing.\n");
  await indexProject(root);

  const manifestPath = path.join(root, ".mycomap", "manifest.json");
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  delete manifest.settings;
  await fs.writeFile(manifestPath, JSON.stringify(manifest));
  const targetPath = path.join(root, ".mycomap", "targets", manifest.targets[0].token, "index.json");
  const target = JSON.parse(await fs.readFile(targetPath, "utf8"));
  delete target.scanFingerprint;
  delete target.classificationRevision;
  target.files.find((f) => f.path === "README.md").status = "deprecated";
  await fs.writeFile(targetPath, JSON.stringify(target));

  const loaded = await refreshForSearch(root);
  assert.equal(loaded.freshness.refreshed, true);
  const x = loaded.targets[0];
  assert.equal(x.files.find((f) => f.path === "README.md").status, "unverified");
  assert.equal(x.incremental.reparsed, 1);

  await put("added.md", "# Added document\n\nNewly added documentation.\n");
  assert.equal(search("added", root).hits[0].path, "added.md");
});

test("refresh refuses a symbolic-link cache ignore file", async (t) => {
  const { base, root, put } = await fixture(t, { gitRepo: false });
  await put("app.md", "# Application\n\nApplication documentation.\n");
  await indexProject(root);
  const outside = path.join(base, "outside.txt");
  await fs.writeFile(outside, "unchanged\n");
  const ignore = path.join(root, ".mycomap", ".gitignore");
  await fs.unlink(ignore);
  try {
    await fs.symlink(outside, ignore);
  } catch (err) {
    if (["EPERM", "EACCES"].includes(err.code)) {
      t.skip("Creating symbolic links is not permitted");
      return;
    }
    throw err;
  }
  await put("other.md", "# Other\n\nAnother application document.\n");
  const r = cli(["search", "application", root, "--json"]);
  assert.match(r.stderr, /WARNING: mycomap refresh failed/);
  assert.equal(await fs.readFile(outside, "utf8"), "unchanged\n");
});

test("legacy indexes explain how to enable worktree searches", async (t) => {
  const { base, root, put, commit } = await fixture(t);
  await put("app.mjs", code("appValue", "Application module."));
  commit();
  const wt = path.join(base, "other-worktree");
  git(root, ["worktree", "add", "-q", "-b", "feature", wt]);
  await put("other.mjs", code("zirconworktree", "Other worktree module."), wt);
  await indexProject(root, { worktrees: false });
  const manifestPath = path.join(root, ".mycomap", "manifest.json");
  const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8"));
  delete manifest.settings;
  await fs.writeFile(manifestPath, JSON.stringify(manifest));

  for (const flags of [["--worktrees"], ["--worktree", "other-worktree"], ["--plane", "Z"], ["--worktrees", "--no-refresh"]]) {
    const r = cli(["search", "zirconworktree", root, ...flags]);
    assert.equal(r.code, 1);
    assert.ok(r.stderr.includes('index "' + root + '" --worktrees'), r.stderr);
    assert.match(r.stderr, /older index/);
  }

  assert.equal(cli(["index", root, "--worktrees"]).code, 0);
  const r = search("zirconworktree", root, "--worktree", "other-worktree");
  assert.equal(r.hits[0].path, "other.mjs");
  assert.equal(r.hits[0].plane, "Z");
});
