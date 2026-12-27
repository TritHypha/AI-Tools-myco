// mycomap-cache.test.ts - .mycomap is always excluded; similar names remain indexed.
import { test } from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { spawnSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { isMycomapCachePath } from "../src/util/mycomap-cache.ts";
import { buildIndex, DEFAULT_INDEX_OPTIONS } from "../src/ingest/indexer.ts";
import { walk, gitTrackedPaths } from "../src/ingest/walk.ts";
import { pinnedListing } from "../src/ingest/pinned.ts";
import { SearchGraph } from "../src/graph/model.ts";
import { loadGraph, loadGraphOutcome, saveGraph } from "../src/graph/store.ts";
import { search, searchFile, isError } from "../src/query/search.ts";
import type { SearchOptions } from "../src/query/search.ts";
import { compareTree, searchTree } from "../src/query/branches.ts";
import { scanLinks, startLinkMonitor } from "../src/links.ts";
import { checkContentDrift, readFileManifest, verifyFileManifest, writeFileManifest } from "../src/review/file-manifest.ts";
import { readIndexCoverage } from "../src/review/coverage-file.ts";
import { reviewRepo } from "../src/review/check.ts";

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "cli.ts");
const opts: SearchOptions = { mode: "word", caseSensitive: "smart", files: false, limit: 100, context: 0 };
const excluded = [".mycomap/cache.md", "nested/deep/.mycomap/cache.md", "other/.MYCOMAP/cache.md"];
const allowed = [
  "mycomap/keep.md", ".mycomap-old/keep.md", ".mycomaps/keep.md",
  "x.mycomap/keep.md", ".mycomap.md", "nested/.mycomap_backup/keep.md",
];

function git(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error("git " + args.join(" ") + ": " + r.stderr);
  return r.stdout.trim();
}
function myco(...args: string[]) {
  return spawnSync(process.execPath, ["--experimental-strip-types", cli, ...args], { encoding: "utf8" });
}
async function put(root: string, rel: string, text: string): Promise<void> {
  const p = path.join(root, ...rel.split("/"));
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, text);
}
async function fixture(t: TestContext): Promise<{ dir: string; temp: string }> {
  const temp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-mycomap-")));
  t.after(() => fs.rm(temp, { recursive: true, force: true }));
  const dir = path.join(temp, "repo");
  await fs.mkdir(dir);
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.email", "synthetic@example.invalid");
  git(dir, "config", "user.name", "Synthetic");
  git(dir, "config", "core.autocrlf", "false");
  await put(dir, ".gitignore", ".myco/\n");
  for (const p of excluded) await put(dir, p, "sharedword cacheonlyword\n[broken](missing-cache.md)\n");
  for (const p of allowed) await put(dir, p, "sharedword\n");
  git(dir, "add", "-f", ".");
  git(dir, "commit", "-q", "-m", "initial");
  return { dir, temp };
}
const paths = (g: SearchGraph): string[] => [...g.files()].map((f) => f.path).sort();
const visible = [".gitignore", ...allowed].sort();

test("MYCOMAP-01 matches whole path segments on Windows and POSIX paths", () => {
  for (const p of [
    ".mycomap", ".mycomap/a", "a/b/.mycomap/c", "a\\.mycomap\\c",
    "C:\\project\\.MYCOMAP\\c", "/project/.MycoMap/c", "a/.mycomap./c", "a/.mycomap /c",
  ]) assert.equal(isMycomapCachePath(p), true, p);
  for (const p of [...allowed, "mycomap", "..mycomap/a", ".myco/a", "a/.mycomap.txt", "a/mycomap/.b"])
    assert.equal(isMycomapCachePath(p), false, p);
});

test("MYCOMAP-02 working-folder indexing excludes tracked and untracked caches despite negations", async (t) => {
  const { dir } = await fixture(t);
  await put(dir, ".gitignore", ".myco/\n!.mycomap/\n!.mycomap/**\n");
  await put(dir, ".mycoignore", "!.mycomap/\n");
  await put(dir, "untracked/.mycomap/new.md", "cacheonlyword\n");
  for (const options of [
    DEFAULT_INDEX_OPTIONS,
    { ...DEFAULT_INDEX_OPTIONS, useGitignore: false, includeVendored: true },
    { ...DEFAULT_INDEX_OPTIONS, includeTrackedIgnored: false },
  ]) {
    const r = await buildIndex(dir, options);
    assert.deepEqual(paths(r.graph), [...visible, ".mycoignore"].sort());
    assert.equal(r.graph.filesWithTerm("cacheonlyword"), undefined);
  }
  const walked = await walk(dir, DEFAULT_INDEX_OPTIONS);
  assert.equal(walked.some((f) => isMycomapCachePath(f.relPath)), false);
  assert.equal([...gitTrackedPaths(dir)!].some(isMycomapCachePath), false);
  const cache = path.join(dir, ".mycomap");
  await assert.rejects(buildIndex(cache), /MYCO-MYCOMAP-CACHE/);
  await assert.rejects(walk(path.join(dir, "nested", "deep", ".mycomap"), DEFAULT_INDEX_OPTIONS), /MYCO-MYCOMAP-CACHE/);
  await assert.rejects(fs.stat(path.join(cache, ".myco")));
  assert.equal(await fs.readFile(path.join(cache, "cache.md"), "utf8"), "sharedword cacheonlyword\n[broken](missing-cache.md)\n");
});

test("MYCOMAP-03 pinned-commit indexing excludes committed cache files and links", async (t) => {
  const { dir } = await fixture(t);
  const blob = git(dir, "rev-parse", "HEAD:.mycomap/cache.md");
  git(dir, "update-index", "--add", "--cacheinfo", "120000," + blob + ",.mycomap/link");
  git(dir, "commit", "-q", "-m", "cache link");
  const listing = pinnedListing(dir, "HEAD");
  assert.deepEqual(listing.entries.map((e) => e.relPath).sort(), visible);
  assert.deepEqual(listing.symlinks, []);
  const r = await buildIndex(dir, { ...DEFAULT_INDEX_OPTIONS, atCommit: "HEAD" });
  assert.deepEqual(paths(r.graph), visible);
  const m = await writeFileManifest(dir, r.graph, { pinnedCommit: r.stats.pinnedCommit! });
  assert.deepEqual(m.files.map((f) => f.path).sort(), visible);
  assert.throws(() => pinnedListing(path.join(dir, ".mycomap"), "HEAD"), /MYCO-MYCOMAP-CACHE/);
});

async function makeLegacy(dir: string, sharded: boolean): Promise<void> {
  const g = new SearchGraph();
  for (const p of [...allowed, ...excluded]) {
    const st = await fs.stat(path.join(dir, ...p.split("/")));
    const terms = new Map<string, number>([["sharedword", 1]]);
    if (excluded.includes(p)) terms.set("cacheonlyword", 1);
    g.setFile(p, st.mtimeMs, st.size, terms);
  }
  const m = await writeFileManifest(dir, g);
  for (const p of excluded) {
    const st = await fs.stat(path.join(dir, ...p.split("/")));
    m.files.push({ path: p, bytes: st.size, mtimeMs: st.mtimeMs, sha256: "0".repeat(64) });
  }
  m.fileCount = m.files.length;
  await fs.writeFile(path.join(dir, ".myco", "index-files.json"), JSON.stringify(m));

  const records = [...g.files()].map((f) => ({
    p: f.path, m: f.mtimeMs, s: f.size, t: [...g.forwardOf(f.id)!],
  }));
  if (!sharded) {
    await fs.writeFile(path.join(dir, ".myco", "index.json"),
      JSON.stringify({ format: 1, createdAt: Date.now(), files: records }));
    return;
  }
  const { createHash } = await import("node:crypto");
  const shards = [];
  for (let i = 0; i < 2; i++) {
    const files = i === 0 ? records.slice(0, 4) : records.slice(4);
    const text = JSON.stringify({ format: 2, kind: "myco-shard", index: i, files });
    const name = "index-00" + i + ".json";
    await fs.writeFile(path.join(dir, ".myco", name), text);
    shards.push({
      name, sha256: createHash("sha256").update(text).digest("hex"),
      bytes: Buffer.byteLength(text), pieces: files.length,
      terms: files.reduce((n, f) => n + f.t.length, 0),
    });
  }
  await fs.rm(path.join(dir, ".myco", "index.json"), { force: true });
  await fs.writeFile(path.join(dir, ".myco", "index-manifest.json"), JSON.stringify({
    format: 2, kind: "myco-manifest", createdAt: Date.now(),
    fileCount: records.length, termEdges: records.reduce((n, f) => n + f.t.length, 0), shards,
  }));
}

for (const sharded of [false, true]) {
  test("MYCOMAP-04 legacy " + (sharded ? "sharded" : "single-file") + " index and manifest hide cache entries", async (t) => {
    const { dir } = await fixture(t);
    await makeLegacy(dir, sharded);
    const indexFile = path.join(dir, ".myco", sharded ? "index-001.json" : "index.json");
    const before = await fs.readFile(indexFile, "utf8");
    const loaded = await loadGraph(dir);
    assert.ok(loaded);
    assert.deepEqual(paths(loaded.graph), [...allowed].sort());
    assert.equal(loaded.meta.fileCount, allowed.length);
    assert.equal(loaded.graph.filesWithTerm("cacheonlyword"), undefined);
    assert.equal(await fs.readFile(indexFile, "utf8"), before, "loading is read-only");

    const m = await readFileManifest(dir);
    assert.ok(typeof m === "object");
    assert.deepEqual(m.files.map((f) => f.path).sort(), [...allowed].sort());
    assert.equal(m.fileCount, allowed.length);
    assert.equal((await verifyFileManifest(dir, loaded.graph)).state, "ok");
    const drift = await checkContentDrift(dir, m, { deep: true });
    assert.equal(drift.checked, allowed.length);
    assert.deepEqual(drift.silent, []);

    const cliResult = myco("search", "sharedword", dir, "--no-refresh", "--no-branches", "--json");
    assert.equal(cliResult.status, 0, cliResult.stdout + cliResult.stderr);
    assert.equal(cliResult.stdout.includes("cacheonlyword"), false);
    const parsed = JSON.parse(cliResult.stdout);
    assert.equal(parsed.matches.length, allowed.length);

    const refreshed = await buildIndex(dir);
    assert.equal(refreshed.stats.removed, excluded.length);
    assert.deepEqual(paths(refreshed.graph), visible);
    const stored = await fs.readFile(path.join(dir, ".myco", "index.json"), "utf8");
    assert.equal(stored.includes("cacheonlyword"), false);
  });
}

test("MYCOMAP-05 search and direct manifest writes filter in-memory stale entries", async (t) => {
  const { dir } = await fixture(t);
  const g = new SearchGraph();
  for (const p of [...allowed, ...excluded]) {
    g.setFile(p, 1, 10, new Map([["sharedword", 1], ...(excluded.includes(p) ? [["cacheonlyword", 1] as [string, number]] : [])]));
  }
  g.setFile(".mycomap/large.bin", 1, 100, new Map(), "large", 0,
    { type: "UNKNOWN", state: "INDEXED_UNKNOWN", reason: "OVERSIZE", thresholdBytes: 50 });
  for (const mode of ["word", "substring", "regex"] as const) {
    for (const files of [false, true]) {
      const r = await search(dir, g, files ? "md" : "sharedword", { ...opts, mode, files });
      assert.ok(!isError(r));
      assert.deepEqual([...new Set(r.matches.map((m) => m.path))].sort(), [...allowed].sort());
      assert.deepEqual(r.unknown, []);
    }
  }
  const none = await search(dir, g, "cacheonlyword", opts);
  assert.ok(!isError(none));
  assert.equal(none.matches.length, 0);
  assert.equal(none.prunedToZero, true);
  assert.equal(g.fileCount(), allowed.length + excluded.length + 1, "search does not mutate its input");

  assert.ok(isError(await searchFile(path.join(dir, ".mycomap", "cache.md"), "sharedword", opts)));
  assert.ok(isError(await search(path.join(dir, ".mycomap"), g, "sharedword", opts)));
  assert.equal(myco("search", "sharedword", path.join(dir, ".mycomap", "cache.md")).status, 2);
  assert.equal(myco("index", path.join(dir, ".mycomap")).status, 2);

  const m = await writeFileManifest(dir, g);
  assert.deepEqual(m.files.map((f) => f.path).sort(), [...allowed].sort());
  await saveGraph(dir, g);
  assert.deepEqual(paths((await loadGraph(dir))!.graph), [...allowed].sort());

  const supplied = { ...m, files: [...m.files, { path: excluded[0]!, bytes: 1, mtimeMs: 1, sha256: "0".repeat(64) }] };
  const drift = await checkContentDrift(dir, supplied, { deep: true });
  assert.equal(drift.checked, allowed.length);
  const pinnedDrift = await checkContentDrift(dir,
    { ...supplied, source: { ...supplied.source, pinned: true, commit: git(dir, "rev-parse", "HEAD") } },
    { deep: true });
  assert.equal(pinnedDrift.checked, allowed.length);

  const manifestPath = path.join(dir, ".myco", "index-files.json");
  await fs.writeFile(manifestPath, JSON.stringify({ ...supplied, fileCount: m.files.length }));
  assert.equal((await verifyFileManifest(dir, (await loadGraph(dir))!.graph)).state, "unusable");
});

test("MYCOMAP-06 branch and worktree searches exclude caches", async (t) => {
  const { dir } = await fixture(t);
  git(dir, "branch", "feature");
  await put(dir, "untracked/.mycomap/new.md", "sharedword cacheonlyword\n");
  const r = await searchTree(dir, dir, "sharedword", { mode: "word", caseSensitive: "smart" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.results.length, 3);
  for (const target of r.results) {
    assert.equal(target.status, "ok");
    assert.equal(target.files, visible.length, target.token);
    const data = JSON.parse(await fs.readFile(path.join(r.dir, target.token, "hits.json"), "utf8"));
    assert.deepEqual(data.hits.map((h: { path: string }) => h.path).sort(), [...allowed].sort());
  }
  const none = await searchTree(dir, dir, "cacheonlyword", { mode: "word", caseSensitive: "smart" });
  assert.equal(none.results.reduce((n, x) => n + x.hits, 0), 0);
  await assert.rejects(searchTree(path.join(dir, ".mycomap"), dir, "sharedword",
    { mode: "word", caseSensitive: "smart" }), /MYCO-MYCOMAP-CACHE/);
});

test("MYCOMAP-07 comparison refuses cache paths and filters directory history", async (t) => {
  const { dir } = await fixture(t);
  for (const p of [".mycomap/cache.md", "nested/deep/.mycomap/cache.md", ".mycomap\\cache.md", "other/.MYCOMAP/cache.md"]) {
    await assert.rejects(compareTree(dir, dir, p), /MYCO-MYCOMAP-CACHE/);
  }
  const refused = myco("compare", ".mycomap/cache.md", dir);
  assert.equal(refused.status, 2);
  assert.equal(refused.stdout.includes("cacheonlyword"), false);

  await put(dir, ".mycomap.md", "changed similar name\n");
  const ok = await compareTree(dir, dir, ".mycomap.md");
  assert.equal(ok.rows.find((r) => r.kind === "worktree")?.state, "changed");

  await put(dir, "nested/deep/.mycomap/cache.md", "cache history only\n");
  git(dir, "add", "-f", "nested/deep/.mycomap/cache.md");
  git(dir, "commit", "-q", "-m", "change cache only");
  const cacheCommit = git(dir, "rev-parse", "HEAD");
  await put(dir, "nested/deep/.mycomap/cache.md", "uncommitted cache change\n");
  const history = await compareTree(dir, dir, "nested");
  assert.equal(history.thread.some((e) => e.sha === cacheCommit), false);
  assert.equal(history.thread.some((e) => e.sha === "(uncommitted)"), false);
});

test("MYCOMAP-08 link scanning excludes cache sources and targets", async (t) => {
  const { dir, temp } = await fixture(t);
  await put(dir, "links.md", [
    "[cache](.mycomap/cache.md)",
    "[encoded](%2Emycomap/cache.md)",
    "[nested](nested/deep/.MYCOMAP/cache.md)",
    "[similar](.mycomap-old/keep.md)",
    "[missing similar](.mycomaps/missing.md)",
    "",
  ].join("\n"));
  const r = await scanLinks(dir);
  assert.equal(r.files, allowed.length + 1);
  assert.equal(r.directories.some(isMycomapCachePath), false);
  assert.equal(r.findings.some((f) => isMycomapCachePath(f.source)), false);
  assert.deepEqual(r.findings.map((f) => [f.target, f.kind]).sort(), [
    [".mycomap/cache.md", "EXCLUDED"],
    [".mycomaps/missing.md", "BROKEN"],
    ["%2Emycomap/cache.md", "EXCLUDED"],
    ["nested/deep/.MYCOMAP/cache.md", "EXCLUDED"],
  ].sort());
  const cache = await scanLinks(path.join(dir, ".mycomap"));
  assert.equal(cache.files, 0);
  assert.deepEqual(cache.issues, ["MYCOMAP_CACHE_EXCLUDED"]);
  await assert.rejects(startLinkMonitor(path.join(dir, ".mycomap"), path.join(temp, "snapshot.json"), {}, false),
    /MYCO-MYCOMAP-CACHE/);
});

test("MYCOMAP-09 legacy coverage is filtered and review does not report cache gaps", async (t) => {
  const { dir } = await fixture(t);
  const indexed = myco("index", dir);
  assert.equal(indexed.status, 0, indexed.stdout + indexed.stderr);
  const file = path.join(dir, ".myco", "index-coverage.json");
  const cov = JSON.parse(await fs.readFile(file, "utf8"));
  cov.lists.unreadable.push(excluded[0]);
  cov.lists.withheldSecret.push(excluded[1]);
  cov.lists.omittedOverlong.push(excluded[2]);
  cov.lists.overSize.push(".mycomap/large.bin");
  cov.stats.skippedLarge += 1;
  await fs.writeFile(file, JSON.stringify(cov));
  const read = await readIndexCoverage(dir);
  assert.ok(typeof read === "object");
  for (const list of Object.values(read.lists)) assert.equal(list.some(isMycomapCachePath), false);
  assert.equal(read.stats.skippedLarge, 0);
  const review = await reviewRepo(dir, { write: false });
  const vsGit = review.checks.find((c) => c.id === "index.vs-git");
  assert.ok(vsGit);
  assert.equal(vsGit.details.some((d) => d.includes(".mycomap/")), false);
  assert.equal(vsGit.status, "PASS", vsGit.reason);
  assert.equal(myco("index", dir).status, 0);
  const rewritten = JSON.parse(await fs.readFile(file, "utf8"));
  for (const list of Object.values(rewritten.lists) as string[][]) assert.equal(list.some(isMycomapCachePath), false);
});

test("MYCOMAP-10 links into a cache do not bypass the exclusion", async (t) => {
  const { dir, temp } = await fixture(t);
  const alias = path.join(temp, "alias");
  try {
    await fs.symlink(path.join(dir, ".mycomap"), alias, process.platform === "win32" ? "junction" : "dir");
  } catch {
    t.skip("directory links unavailable on this host");
    return;
  }
  await assert.rejects(buildIndex(alias), /MYCO-MYCOMAP-CACHE/);
  assert.ok(isError(await searchFile(path.join(alias, "cache.md"), "sharedword", opts)));
  assert.equal((await loadGraphOutcome(alias)).status, "rejected");
  await fs.unlink(alias);
});
