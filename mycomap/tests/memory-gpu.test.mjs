import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { indexProject, loadIndex, slimTarget, renderGraphMarkdown, renderIndexMarkdown } from "../src/indexer.mjs";
import { readBranchPlane } from "../src/planes.mjs";
import { compactSearch, candidateReducer } from "../src/compact-search.mjs";
import { refreshForSearch } from "../src/refresh.mjs";
import { GpuSession, cpuScan, resolveRuntime } from "../src/gpu-runtime.mjs";

// A stand-in device that decodes the real wire format and answers like the kernel.
function fakeDevice(mode = "ok") {
  let pats = [], fold = false, calls = 0;
  return async () => ({
    api: "fake", device: "fake gpu", vramBytes: 1 << 30,
    async setPatterns(enc) {
      pats = []; fold = enc.fold === 1;
      for (let i = 257; i < enc.table.length; i += 2) pats.push(enc.bytes.subarray(enc.table[i], enc.table[i] + enc.table[i + 1]));
    },
    async scan(batch, n) {
      calls++;
      const recs = Array.from({ length: n }, () => Buffer.alloc(0));
      for (let k = 0; k < batch.nseg * 4; k += 4) {
        const id = batch.seg[k + 3];
        if (recs[id].length === 0) recs[id] = batch.data.subarray(batch.seg[k], batch.seg[k + 2]);
      }
      const out = cpuScan(recs, pats, fold);
      if (mode === "broken" || (mode === "flaky" && calls > 1)) out.fill(out[0] ? 0 : 1);
      return out;
    },
    close() {},
  });
}

const bin = fileURLToPath(new URL("../bin/mycomap.mjs", import.meta.url));
const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

async function repo() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-mem-"));
  git(dir, "init", "-b", "main");
  for (let i = 0; i < 12; i++) await fs.writeFile(path.join(dir, "mod" + i + ".js"), "export function parseToken" + i + "() { return " + i + "; }\n");
  await fs.writeFile(path.join(dir, "README.md"), "# Auth service\n\nToken parsing.\n");
  git(dir, "add", "."); git(dir, "commit", "-m", "one");
  git(dir, "checkout", "-b", "feature");
  await fs.writeFile(path.join(dir, "crypto.js"), "export function signToken() {}\n");
  git(dir, "add", "."); git(dir, "commit", "-m", "two");
  git(dir, "checkout", "main");
  return dir;
}
const strip = (r) => ({ ...r, selected: r.selected.map((s) => ({ path: s.file.path, score: s.score, via: s.matchedVia, t: s.target.id, also: s.alsoIn.map((t) => t.id) })) });

test("branch blobs stream in bounded batches with the same content", async () => {
  const dir = await repo();
  try {
    const sha = git(dir, "rev-parse", "HEAD");
    const all = await readBranchPlane(dir, sha);
    const got = [];
    const streamed = await readBranchPlane(dir, sha, { onBlob: (b) => got.push(b), batchBytes: 100 });
    assert.deepEqual(got, all.blobs);
    assert.deepEqual(streamed.blobs, []);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("low-memory indexing and reduced search match the full path", async () => {
  const dir = await repo();
  try {
    const low = await indexProject(dir, { memoryBudgetBytes: 1, batchBytes: 100 });
    const full = await loadIndex(dir);
    assert.equal(renderGraphMarkdown("p", full.manifest, low.targets), renderGraphMarkdown("p", full.manifest, full.targets));
    assert.equal(renderIndexMarkdown("p", full.manifest, low.targets), renderIndexMarkdown("p", full.manifest, full.targets));
    assert.ok(slimTarget(full.targets[0]).files.every((f) => f.symbols === undefined));
    for (const q of ["token", "auth", "parse token", "crypto", "nothing"]) {
      const opts = { allPlanes: true, limit: 20 };
      const want = strip(compactSearch(full, q, opts));
      for (const kind of [null, "ok", "broken", "flaky"]) {
        const gpu = kind && new GpuSession("auto", { openDevice: fakeDevice(kind), minBytes: 0 });
        const reduce = await candidateReducer(q, opts, gpu, 1000, 64, 3);
        const reduced = await refreshForSearch(dir, { ...opts, reduce });
        assert.deepEqual(strip(compactSearch(reduced, q, opts)), want, q + " " + kind);
        if (kind === "ok") assert.equal(gpu.report().backend, "gpu");
      }
    }
    await fs.writeFile(path.join(dir, "extra.js"), "export function tokenExtra() {}\n");
    const opts = { allPlanes: true, limit: 20 };
    const reduce = await candidateReducer("token", opts);
    const refreshed = await refreshForSearch(dir, { ...opts, reduce });
    assert.equal(refreshed.freshness.refreshed, true);
    assert.deepEqual(strip(compactSearch(refreshed, "token", opts)), strip(compactSearch(await loadIndex(dir), "token", opts)));
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("CLI memory and GPU flags work without a GPU", async () => {
  const dir = await repo();
  try {
    assert.equal(resolveRuntime({ gpu: "off" }, { APPDATA: dir, XDG_CONFIG_HOME: dir }, "MYCOMAP").gpu, "off");
    const env = { ...process.env, MYCO_GPU_BACKEND: "none", MYCOMAP_GPU: "auto", APPDATA: dir, XDG_CONFIG_HOME: dir, MYCO_CONFIG: "" };
    const run = (...a) => spawnSync(process.execPath, [bin, ...a], { encoding: "utf8", env });
    assert.equal(run("index", dir, "--memory-budget", "64").status, 0);
    assert.match(run("status", dir).stdout, /backend: cpu \(gpu=auto\) - CPU fallback/);
    const s = run("search", "token", dir, "--verbose");
    assert.equal(s.status, 0, s.stderr);
    assert.match(s.stderr, /backend: cpu/);
    assert.equal(run("compare", "main", "feature", dir).status, 0);
    assert.equal(run("graph", dir).status, 0);
    const on = run("status", dir, "--gpu", "on");
    assert.equal(on.status, 1);
    assert.match(on.stderr, /GPU required/);
  } finally { await fs.rm(dir, { recursive: true, force: true }); }
});

test("shared GPU runtime copy is in sync", async (t) => {
  const norm = async (u) => (await fs.readFile(new URL(u, import.meta.url), "utf8")).replace(/\r\n/g, "\n");
  let src;
  try { src = await norm("../../myco/src/gpu/gpu-runtime.js"); } catch { t.skip("standalone checkout"); return; }
  assert.equal(await norm("../src/gpu-runtime.mjs"), src);
});
