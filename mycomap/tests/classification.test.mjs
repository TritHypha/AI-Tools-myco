// Tests for archive-directory status, host .mjs -> .wasm -> .fungi tracing,
// structural artifact categories, and the honest "unverified" default status.
import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

import { indexProject } from "../src/index.mjs";
import { isArchiveDirSegment, structuralArtifact } from "../src/classifier.mjs";

async function write(root, rel, content) {
  const p = path.join(root, rel);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, content);
}

async function makeProject() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-classify-"));
  // 1. archive directories
  await write(root, "archive-ts-packages/pkg/src/old-service.mjs", "export function oldService() { return 1; }\n");
  await write(root, "pkgs-archive/src/older.mjs", "export function older() { return 2; }\n");
  await write(root, "lib/old_archived/x.mjs", "export function x() { return 3; }\n");
  await write(root, "archive/y.mjs", "export function y() { return 4; }\n");
  await write(root, "packages/data-archive/src/store.mjs", "export function storeArchiveItem() { return 5; }\n");
  await write(root, "docs/architecture/overview-notes.txt", "plain notes\n");
  await write(root, "src/archiver.mjs", "export function archiver() { return 6; }\n");
  await write(root, "research/archive-policy-notes.txt", "notes about archive policy\n");

  // 2. host loads compiled wasm built from .fungi
  await write(root, "packages/mem/src/governed-memory.fungi", "pure flow governedMemoryK3(a: Int) -> Int {\n  return a\n}\n");
  await write(root, "packages/mem/src/owner-policy.fungi", "pure flow ownerPolicyK3(a: Int) -> Int {\n  return a\n}\n");
  await write(root, "packages/mem/src/never-used.fungi", "pure flow neverUsedK3(a: Int) -> Int {\n  return a\n}\n");
  await write(root, "packages/mem/wasm/governed_memory.wasm", Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
  await write(root, "packages/mem/wasm/owner_policy.wasm", Buffer.from([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]));
  await write(root, "packages/mem/wasm/governed-memory-manifest.json", JSON.stringify({
    artifacts: { "src/governed-memory.fungi": { bytes: 1 }, "wasm/governed_memory.wasm": { bytes: 8 } },
  }));
  await write(root, "packages/mem/host/governed-memory.mjs",
    'import { readFileSync } from "node:fs";\nconst bytes = readFileSync(new URL("../wasm/governed_memory.wasm", import.meta.url));\nexport function loadGoverned() { return new WebAssembly.Module(bytes); }\n');
  await write(root, "packages/mem/host/_k3.mjs",
    'import { readFileSync } from "node:fs";\nexport function loadWasm(name) {\n  return readFileSync(new URL(`../wasm/${name}.wasm`, import.meta.url));\n}\nexport const wasm = loadWasm("owner_policy");\n');
  await write(root, "packages/mem/host/owner.mjs",
    'import {\n  wasm,\n} from "./_k3.mjs";\nexport function ownerCheck() { return wasm; }\n');
  await write(root, "packages/mem/tests/placeholder.test.mjs",
    'import { readFileSync } from "node:fs";\nconst options = { file: "never-used.fungi" };\nconst b = readFileSync(new URL("../wasm/governed_memory.wasm", import.meta.url));\n');

  // 3. structural artifacts
  await write(root, "docs/audits/2026-run-receipt.json", '{"route": "/api", "handler": "x"}\n');
  await write(root, "evidence/run-1/command-output.txt", "ok\n");
  await write(root, "reports/run.log", "started\nfinished\n");
  await write(root, "data/iso/list.xml", "<list><item>GBP</item></list>\n");
  await write(root, "tables/rates.csv", "a,b\n1,2\n");
  await write(root, "pkg/sbom.json", '{"bomFormat": "CycloneDX"}\n');
  await write(root, "pkg/.graph/boundary-policy.json", '{"boundary": []}\n');
  await write(root, "samples/fixtures/vector.dat.txt", "1 2 3\n");
  await write(root, "misc/unclear.xyz", "???\n");
  await write(root, "src/receipt-generator.mjs", "export function generateReceipt() { return {}; }\n");
  return root;
}

test("archive directory segments: prefixed/suffixed match, unrelated names do not", () => {
  for (const s of ["archive", "archived", "archives", "archive-ts-packages", "pkgs-archive", "old_archived", "Archive-Old"]) {
    assert.equal(isArchiveDirSegment(s), true, s);
  }
  for (const s of ["architecture", "research", "archiver", "data-archive", "galerina-data-archive", "search", "archivebox", "prearchive"]) {
    assert.equal(isArchiveDirSegment(s), false, s);
  }
});

test("structural artifact kinds map to fixed categories and leave unclear files alone", () => {
  assert.equal(structuralArtifact("a/receipt.json").category, "doc-governance");
  assert.equal(structuralArtifact("run.log").category, "service-infra");
  assert.equal(structuralArtifact("t/rates.csv").category, "service-data");
  assert.equal(structuralArtifact("t/fixtures/v.txt").category, "test");
  assert.equal(structuralArtifact("p/sbom.json").category, "config");
  assert.equal(structuralArtifact("misc/unclear.xyz"), null);
  assert.equal(structuralArtifact("src/receipt-generator.mjs"), null);
});

test("index: archive status, wasm tracing, artifact categories, unverified default", async () => {
  const root = await makeProject();
  const result = await indexProject(root, { branches: false, worktrees: false });
  const target = (result.targets || result.index?.targets || [])[0];
  let files = target && target.files;
  if (!files) {
    const manifest = JSON.parse(await fs.readFile(path.join(root, ".mycomap", "manifest.json"), "utf8"));
    const t = manifest.targets[0];
    files = JSON.parse(await fs.readFile(path.join(root, ".mycomap", "targets", t.token, "index.json"), "utf8")).files;
  }
  const by = new Map(files.map((f) => [f.path, f]));
  const st = (p) => by.get(p)?.status;

  assert.equal(st("archive-ts-packages/pkg/src/old-service.mjs"), "deprecated");
  assert.equal(st("pkgs-archive/src/older.mjs"), "deprecated");
  assert.equal(st("lib/old_archived/x.mjs"), "deprecated");
  assert.equal(st("archive/y.mjs"), "deprecated");
  assert.notEqual(st("packages/data-archive/src/store.mjs"), "deprecated");
  assert.notEqual(st("docs/architecture/overview-notes.txt"), "deprecated");
  assert.notEqual(st("src/archiver.mjs"), "deprecated");
  assert.equal(st("research/archive-policy-notes.txt"), "unverified", "archive in a file name is not an archive directory");

  // status never claims "working"
  assert.equal(files.some((f) => f.status === "working"), false);
  assert.equal(st("src/archiver.mjs"), "unverified");

  // wasm artifacts indexed by path only
  const wasm = by.get("packages/mem/wasm/governed_memory.wasm");
  assert.ok(wasm, "wasm artifact recorded");
  assert.equal(wasm.artifact, true);
  assert.deepEqual(wasm.relations.compiledFrom.map((x) => x.target), ["packages/mem/src/governed-memory.fungi"]);

  const gm = by.get("packages/mem/src/governed-memory.fungi");
  assert.equal(gm.wiring, "connected");
  assert.ok(gm.relations.loadedByHosts.some((h) => h.target === "packages/mem/host/governed-memory.mjs" && h.via === "packages/mem/wasm/governed_memory.wasm"));

  // loader-name + multi-line import chain
  const op = by.get("packages/mem/src/owner-policy.fungi");
  assert.equal(op.wiring, "connected");
  const k3 = by.get("packages/mem/host/_k3.mjs");
  assert.ok(k3.relations.dependents.includes("packages/mem/host/owner.mjs"), "multi-line import resolved");

  // placeholder "never-used.fungi" in a test must not be mapped to the wasm
  const nu = by.get("packages/mem/src/never-used.fungi");
  assert.equal(nu.wiring, "unwired");

  assert.equal(by.get("docs/audits/2026-run-receipt.json").primaryCategory, "doc-governance");
  assert.equal(by.get("evidence/run-1/command-output.txt").primaryCategory, "doc-governance");
  assert.equal(by.get("reports/run.log").primaryCategory, "service-infra");
  assert.equal(by.get("data/iso/list.xml").primaryCategory, "service-data");
  assert.equal(by.get("tables/rates.csv").primaryCategory, "service-data");
  assert.equal(by.get("pkg/sbom.json").primaryCategory, "config");
  assert.equal(by.get("pkg/.graph/boundary-policy.json").primaryCategory, "config");
  assert.equal(by.get("samples/fixtures/vector.dat.txt").primaryCategory, "test");
  assert.equal(by.get("misc/unclear.xyz").primaryCategory, "unknown");
  assert.notEqual(by.get("src/receipt-generator.mjs").artifactKind, "receipt");
});

test("branch plane records wasm artifacts without reading them", async () => {
  const root = await makeProject();
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { stdio: "ignore" });
  git("init", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "T");
  git("add", ".");
  git("commit", "-m", "init");
  await indexProject(root, {});
  const manifest = JSON.parse(await fs.readFile(path.join(root, ".mycomap", "manifest.json"), "utf8"));
  const branch = manifest.targets.find((t) => t.plane === "Y");
  assert.ok(branch, "branch target exists");
  const idx = JSON.parse(await fs.readFile(path.join(root, ".mycomap", "targets", branch.token, "index.json"), "utf8"));
  const gm = idx.files.find((f) => f.path === "packages/mem/src/governed-memory.fungi");
  assert.equal(gm.wiring, "connected");
  assert.ok(idx.files.some((f) => f.path === "packages/mem/wasm/owner_policy.wasm" && f.artifact));
});
