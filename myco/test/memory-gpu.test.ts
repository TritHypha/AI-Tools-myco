import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { createHash } from "node:crypto";
import { spawnSync, execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildIndex, DEFAULT_INDEX_OPTIONS } from "../src/ingest/indexer.ts";
import { loadGraphOutcome, saveGraph } from "../src/graph/store.ts";
import { DistinctCounter } from "../src/graph/term-store.ts";
import { search, searchFile, probeFor, isError, gpuFilterFor } from "../src/query/search.ts";
import type { SearchOptions } from "../src/query/search.ts";
import { searchTree } from "../src/query/branches.ts";
import { RegexExecutor } from "../src/query/regex-executor.ts";
import { GpuSession, cpuScan, makeFilter, resolveRuntime, verifyBridge } from "../src/gpu/runtime.ts";


// A stand-in device that decodes the real wire format and answers like the kernel.
function fakeDevice(mode = "ok") {
  let pats: Buffer[] = [], fold = false, calls = 0;
  return async () => ({
    api: "fake", device: "fake gpu", vramBytes: 1 << 30,
    async setPatterns(enc: { table: Uint32Array; bytes: Buffer; fold: number }) {
      pats = []; fold = enc.fold === 1;
      for (let i = 257; i < enc.table.length; i += 2) pats.push(enc.bytes.subarray(enc.table[i]!, enc.table[i]! + enc.table[i + 1]!));
    },
    async scan(batch: { data: Buffer; seg: Uint32Array; nseg: number }, n: number) {
      calls++;
      const recs = Array.from({ length: n }, () => Buffer.alloc(0));
      for (let k = 0; k < batch.nseg * 4; k += 4) {
        const id = batch.seg[k + 3]!;
        if (recs[id]!.length === 0) recs[id] = batch.data.subarray(batch.seg[k]!, batch.seg[k + 2]!);
      }
      const out = cpuScan(recs, pats, fold);
      if (mode === "broken" || (mode === "flaky" && calls > 1)) out.fill(out[0] ? 0 : 1);
      return out;
    },
    close() {},
  });
}

const cli = fileURLToPath(new URL("../src/cli.ts", import.meta.url));
const base: SearchOptions = { mode: "word", caseSensitive: "smart", files: false, limit: 1000, context: 0 };
const disk = { budgetBytes: 64 * 1024 * 1024, maxResidentEdges: 10 };

async function fixture(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "myco-mem-"));
  for (let i = 0; i < 30; i++) {
    const words = Array.from({ length: 20 }, (_, k) => "term" + ((i * 7 + k) % 50)).join(" ");
    await fs.writeFile(path.join(dir, "f" + i + ".txt"), words + "\n" + "alpha beta\n".repeat(i % 6) + (i % 4 ? "Gamma ray\n" : "concatenate\n") + "cat\n");
  }
  await fs.mkdir(path.join(dir, ".mycomap"));
  await fs.writeFile(path.join(dir, ".mycomap", "x.txt"), "alpha hidden\n");
  await fs.mkdir(path.join(dir, ".project-cache"));
  await fs.writeFile(path.join(dir, ".project-cache", "x.txt"), "alpha hidden\n");
  return dir;
}

const queries: Array<[string, Partial<SearchOptions>]> = [
  ["alpha", {}], ["alpha", { limit: 7, context: 1 }], ["term1", { mode: "substring", limit: 20 }],
  ["cat", {}], ["gamma", { mode: "substring" }], ["alpha|ray", { mode: "regex", limit: 9 }],
  ["f1", { mode: "substring", files: true }], ["f[12]", { mode: "regex", files: true, limit: 5 }], ["absentword", {}],
];

test("disk-backed index matches the in-memory index", async () => {
  const a = await fixture();
  try {
    const mem = (await buildIndex(a, DEFAULT_INDEX_OPTIONS)).graph;
    assert.equal(mem.diskStore(), null);
    assert.equal(mem.fileCount(), 30);
    assert.ok((await saveGraph(a, mem, { maxEntries: 100, maxChars: 1 << 20 })).written);
    const loaded = await loadGraphOutcome(a, undefined, disk);
    assert.equal(loaded.status, "ok");
    if (loaded.status !== "ok") return;
    assert.ok(loaded.graph.diskStore());
    assert.equal(loaded.meta.termCount, mem.termCount());
    assert.equal(loaded.graph.termEdgeCount(), mem.termEdgeCount());
    for (const [q, o] of queries) {
      const opts = { ...base, ...o };
      const want = await search(a, mem, q, opts);
      assert.deepEqual(await search(a, loaded.graph, q, opts), want, q);
      const probed = await loadGraphOutcome(a, undefined, { ...disk, probe: probeFor(q, opts), countTerms: false });
      if (probed.status === "ok") assert.deepEqual(await search(a, probed.graph, q, opts), want, q);
    }
    // Incremental update through the disk path, then read back resident.
    await fs.writeFile(path.join(a, "f3.txt"), "freshword alpha\n");
    await fs.rm(path.join(a, "f4.txt"));
    const opts = { ...base };
    const upd = await buildIndex(a, { ...DEFAULT_INDEX_OPTIONS, memory: { ...disk, blockBytes: 1 << 20, blockFiles: 5, probe: probeFor("alpha", opts) } });
    assert.equal(upd.priorStatus, "ok");
    assert.ok(upd.saved.written);
    const again = await loadGraphOutcome(a);
    if (again.status !== "ok") throw new Error("reload failed");
    for (const q of ["alpha", "freshword"]) assert.deepEqual(await search(a, upd.graph, q, opts), await search(a, again.graph, q, opts));
    upd.graph.dispose();
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("a tampered shard is refused by the disk-backed loader", async () => {
  const a = await fixture();
  try {
    const g = (await buildIndex(a, { ...DEFAULT_INDEX_OPTIONS, memory: disk })).graph;
    assert.ok(g.diskStore());
    await saveGraph(a, g, { maxEntries: 100, maxChars: 1 << 20 });
    await fs.appendFile(path.join(a, ".myco", "index-000.json"), " ");
    assert.equal((await loadGraphOutcome(a, undefined, disk)).status, "rejected");
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("spilled vocabulary counting is exact", () => {
  const c = new DistinctCounter(1000);
  for (let r = 0; r < 2; r++) for (let i = 0; i < 5000; i++) c.add("w" + i);
  assert.equal(c.total(), 5000);
});

test("many matches in one file are capped without losing counts", async () => {
  const a = await fs.mkdtemp(path.join(os.tmpdir(), "myco-cap-"));
  try {
    await fs.writeFile(path.join(a, "a.txt"), "zz\n".repeat(3));
    await fs.writeFile(path.join(a, "b.txt"), "zz ".repeat(200000) + "\n");
    const g = (await buildIndex(a, DEFAULT_INDEX_OPTIONS)).graph;
    const r = await search(a, g, "zz", { ...base, limit: 5 });
    if (isError(r)) throw new Error(r.error);
    assert.equal(r.matches.length, 5);
    assert.ok(r.matches.every((m) => m.path === "b.txt"));
    assert.ok(r.resultLimitExceeded);
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("large files stream with correct line numbers and context", async () => {
  const a = await fs.mkdtemp(path.join(os.tmpdir(), "myco-big-"));
  try {
    const filler = "x".repeat(1023);
    const lines: string[] = [];
    for (let i = 0; i < 9000; i++) lines.push(i % 1023 === 1022 || i % 1024 === 0 ? "needle" + " " + i : filler);
    const f = path.join(a, "big.txt");
    await fs.writeFile(f, lines.join("\n"));
    const r = await searchFile(f, "needle", { ...base, context: 2 });
    if (isError(r)) throw new Error(r.error);
    assert.ok(r.matches.length > 10);
    for (const m of r.matches) {
      const i = m.line - 1;
      assert.equal(m.text, lines[i]);
      assert.deepEqual(m.before, lines.slice(Math.max(0, i - 2), i));
      assert.deepEqual(m.after, lines.slice(i + 1, i + 3));
    }
    const g = (await buildIndex(a, DEFAULT_INDEX_OPTIONS)).graph;
    assert.ok(g.filesWithTerm("needle"));
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("batched regex scanning equals per-line scanning", async () => {
  const ex = new RegexExecutor("a+", "g");
  try {
    const lines = ["aa b a", "none", "aaa", "a a a"];
    const batch = await ex.scanBatch(lines, 1000, 100, 100, 5000);
    for (let i = 0; i < lines.length; i++) assert.deepEqual(batch[i]!.hits, (await ex.scan(lines[i]!, 1000, 100, 5000)).hits);
    const cut = await ex.scanBatch(lines, 1000, 3, 3, 5000);
    assert.equal(cut.length, 3);
  } finally { await ex.close(); }
});

test("streamed branch results keep the original format", async () => {
  const a = await fs.mkdtemp(path.join(os.tmpdir(), "myco-tree-"));
  try {
    const g = (...args: string[]) => execFileSync("git", ["-C", a, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { stdio: "ignore" });
    g("init");
    await fs.writeFile(path.join(a, "a.txt"), ('hit "quoted" ' + "y".repeat(100) + "\n").repeat(6000));
    g("add", "."); g("commit", "-m", "init");
    const r = await searchTree(a, a, "hit", { mode: "word", caseSensitive: "smart" });
    for (const t of r.results) {
      assert.equal(t.hits, 6000);
      const raw = await fs.readFile(path.join(r.dir, t.token, "hits.json"), "utf8");
      assert.equal(raw, JSON.stringify(JSON.parse(raw), null, 2) + "\n");
      assert.equal((await fs.readFile(path.join(r.dir, t.token, "hits.txt"), "utf8")).split("\n").length, 6001);
    }
    const none = await searchTree(a, a, "nothinghere", { mode: "word", caseSensitive: "smart" });
    const raw = await fs.readFile(path.join(none.dir, none.results[0]!.token, "hits.json"), "utf8");
    assert.equal(raw, JSON.stringify(JSON.parse(raw), null, 2) + "\n");
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("runtime settings resolve flag > env > config > default", async () => {
  const a = await fs.mkdtemp(path.join(os.tmpdir(), "myco-cfg-"));
  try {
    const env = { APPDATA: a, XDG_CONFIG_HOME: a };
    assert.equal(resolveRuntime({}, env).gpu, "auto");
    const cfg = path.join(a, "c.json");
    await fs.writeFile(cfg, JSON.stringify({ gpu: "off", memoryBudgetMb: 128 }));
    assert.equal(resolveRuntime({}, { MYCO_CONFIG: cfg }).memoryBudgetMb, 128);
    assert.equal(resolveRuntime({}, { MYCO_CONFIG: cfg, MYCO_GPU: "on" }).gpu, "on");
    assert.equal(resolveRuntime({ gpu: "auto" }, { MYCO_CONFIG: cfg, MYCO_GPU: "on" }).gpu, "auto");
    assert.throws(() => resolveRuntime({ gpu: "maybe" }, env), /--gpu/);
    assert.equal(resolveRuntime({ memoryBudget: "1024" }, env).blockSizeMb, 32);
    assert.equal(resolveRuntime({ memoryBudget: "256" }, env).blockSizeMb, 8);
    assert.equal(resolveRuntime({}, { ...env, MYCO_BLOCK_SIZE: "4" }).blockSizeMb, 4);
    assert.throws(() => resolveRuntime({ memoryBudget: "64", blockSize: "65" }, env), /--block-size/);
    assert.throws(() => resolveRuntime({ memoryBudget: "3" }, env), /--memory-budget/);
    verifyBridge(cfg, createHash("sha256").update(await fs.readFile(cfg)).digest("hex"));
    assert.throws(() => verifyBridge(cfg, "0".repeat(64)), /hash/);
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("GPU prefilter and CPU fallback give identical results", async () => {
  const a = await fixture();
  try {
    const g = (await buildIndex(a, DEFAULT_INDEX_OPTIONS)).graph;
    for (const kind of ["ok", "broken", "flaky"]) {
      for (const [q, o] of queries) {
        const gpu = new GpuSession("auto", { openDevice: fakeDevice(kind), minBytes: 0 });
        const opts = { ...base, ...o };
        const want = await search(a, g, q, opts);
        assert.deepEqual(await search(a, g, q, { ...opts, gpu, blockFiles: 4 }), want, kind + " " + q);
        assert.deepEqual(await search(a, g, q, { ...opts, blockFiles: 3, blockBytes: 200 }), want, q);
        if (q === "alpha") assert.equal(gpu.report().backend, kind === "ok" ? "gpu" : "cpu");
      }
    }
    assert.equal(gpuFilterFor("a.*b", "regex", true), null);
    assert.equal(makeFilter(["\u00e9t\u00e9"], true), null);
    const none = async () => { throw new Error("no GPU"); };
    const auto = new GpuSession("auto", { openDevice: none });
    assert.equal(await auto.init(), false);
    assert.match(auto.describe(), /backend: cpu.*CPU fallback: no GPU/);
    await assert.rejects(new GpuSession("on", { openDevice: none }).init(), /GPU required/);
    assert.equal(await new GpuSession("off", { openDevice: fakeDevice() }).init(), false);
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});

test("the real GPU, when present, agrees with the CPU", async (t) => {
  const gpu = new GpuSession("auto", { minBytes: 0 });
  try {
    if (!(await gpu.init())) { t.skip(gpu.report().reason); return; }
    const recs = Array.from({ length: 500 }, (_, i) => Buffer.from("line " + i + (i % 13 ? " filler" : " NeeDle") + "z".repeat(i * 5)));
    const f = makeFilter(["needle", "line 77"], true)!;
    assert.ok(await gpu.prepare(f, 1));
    assert.deepEqual([...(await gpu.scan(recs))!], [...cpuScan(recs, f.patterns, true)]);
  } finally { gpu.close(); }
});

test("CLI works without a GPU and reports the backend", async () => {
  const a = await fixture();
  try {
    const env = { ...process.env, MYCO_GPU_BACKEND: "none", MYCO_GPU: "auto", APPDATA: a, XDG_CONFIG_HOME: a, MYCO_CONFIG: "" };
    const run = (...args: string[]) => spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", cli, ...args], { encoding: "utf8", env });
    assert.equal(run("index", a, "--memory-budget", "64").status, 0);
    const st = run("status", a);
    assert.match(st.stdout, /memory: budget/);
    assert.match(st.stdout, /backend: cpu \(gpu=auto\) - CPU fallback/);
    const s = run("alpha", a, "--verbose");
    assert.equal(s.status, 0);
    assert.match(s.stderr, /backend: cpu/);
    const on = run("alpha", a, "--gpu", "on");
    assert.equal(on.status, 2);
    assert.match(on.stderr, /GPU required/);
  } finally { await fs.rm(a, { recursive: true, force: true }); }
});
