import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compareTargets, indexProject } from "../src/index.mjs";

const f = (p, sha256 = "hash:" + p) => ({ path: p, sha256, primaryCategory: "component", status: "unverified", wiring: "unwired" });
const target = (plane, files) => ({ plane, name: plane, files });
const pairs = (d) => d.moved.map((m) => [m.from, m.to]);

test("comparison detects a folder split by relative paths despite changed contents", () => {
  const a = target("Y", [
    f("packages-galerina/alpha/src/one.ts"),
    f("packages-galerina/alpha/src/two.ts"),
    f("packages-galerina/beta/src/three.ts"),
    f("packages-galerina/beta/src/four.ts", "same"),
    f("packages-galerina/beta/build.wasm", null),
    f("packages-galerina/deleted-only.ts"),
    f("stable.ts", "stable"),
  ]);
  const b = target("X", [
    f("packages-ts/alpha/src/one.ts"),
    f("packages-ts/alpha/src/two.ts"),
    f("archive-ts-packages/beta/src/three.ts"),
    f("archive-ts-packages/beta/src/four.ts", "same"),
    f("archive-ts-packages/beta/build.wasm", null),
    f("new-only.ts"),
    f("stable.ts", "stable"),
  ]);
  const d = compareTargets(a, b);
  assert.deepEqual(d.movedFolders.map((m) => [m.from, m.to, m.files]).sort(), [
    ["packages-galerina", "archive-ts-packages", 3],
    ["packages-galerina", "packages-ts", 2],
  ]);
  assert.equal(d.summary.moved, 5);
  assert.equal(d.summary.unchanged, 1);
  assert.deepEqual(d.onlyInA.map((x) => x.path), ["packages-galerina/deleted-only.ts"]);
  assert.deepEqual(d.onlyInB.map((x) => x.path), ["new-only.ts"]);
  const byFrom = new Map(d.moved.map((m) => [m.from, m]));
  assert.equal(byFrom.get("packages-galerina/alpha/src/one.ts").contentChanged, true);
  assert.equal(byFrom.get("packages-galerina/beta/src/four.ts").contentChanged, false);
  assert.equal(byFrom.get("packages-galerina/beta/build.wasm").contentChanged, null);
  assert.ok(d.moved.every((m) => m.basis === "INFERRED"));

  const reverse = compareTargets(b, a);
  assert.deepEqual(pairs(reverse).map(([x, y]) => [y, x]).sort(), pairs(d).sort());
});

test("comparison does not guess ambiguous moves or unrelated generic files", () => {
  const ambiguous = compareTargets(
    target("Y", [f("old/alpha.ts"), f("old/beta.ts")]),
    target("X", [f("first/alpha.ts"), f("first/beta.ts"), f("second/alpha.ts"), f("second/beta.ts")]),
  );
  assert.equal(ambiguous.summary.moved, 0);
  assert.equal(ambiguous.summary.ambiguousMoves, 2);
  assert.equal(ambiguous.onlyInA.length, 2);
  assert.equal(ambiguous.onlyInB.length, 4);

  const generic = compareTargets(
    target("Y", [f("old/README.md"), f("old/package.json")]),
    target("X", [f("new/README.md"), f("new/package.json")]),
  );
  assert.equal(generic.summary.moved, 0);
});

test("comparison detects unique identical renamed files and keeps same-path files", () => {
  const d = compareTargets(
    target("Y", [f("old/a.ts", "unique"), f("keep.ts", "1"), f("x/dup1.ts", "dup"), f("x/dup2.ts", "dup")]),
    target("X", [f("new/b.ts", "unique"), f("keep.ts", "2"), f("y/other1.ts", "dup"), f("copy/a-copy.ts", "unique2")]),
  );
  assert.deepEqual(pairs(d), [["old/a.ts", "new/b.ts"]]);
  assert.equal(d.moved[0].reason, "unique-identical-content");
  assert.deepEqual(d.changed.map((x) => x.path), ["keep.ts"]);
  assert.equal(d.onlyInA.length, 2);
});

test("CLI compares a renamed folder between a branch and the working tree", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-moved-"));
  const git = (...args) => execFileSync("git", ["-C", root, ...args], { stdio: "pipe" });
  const cli = fileURLToPath(new URL("../bin/mycomap.mjs", import.meta.url));
  try {
    git("init", "-b", "main");
    git("config", "user.email", "test@example.com");
    git("config", "user.name", "Test User");
    await fs.mkdir(path.join(root, "old"));
    for (const n of ["alpha", "beta"]) {
      await fs.writeFile(path.join(root, "old", n + ".mjs"), "export function " + n + "() { return 1; }\n");
    }
    git("add", "old");
    git("commit", "-m", "initial");
    await fs.rename(path.join(root, "old"), path.join(root, "new"));
    await fs.writeFile(path.join(root, "new", "alpha.mjs"), "export function alpha() { return 2; }\n");
    const indexed = await indexProject(root, { branches: true, worktrees: false });
    const x = indexed.targets.find((t) => t.plane === "X");
    const y = indexed.targets.find((t) => t.plane === "Y");
    const json = JSON.parse(execFileSync(process.execPath, [cli, "compare", y.id, x.id, root, "--json"], { encoding: "utf8" }));
    assert.equal(json.summary.moved, 2);
    const text = execFileSync(process.execPath, [cli, "compare", y.id, x.id, root], { encoding: "utf8" });
    assert.match(text, /moved=2/);
    assert.match(text, /\[moved folder\] old\/ -> new\/ \(2 files, 1 identical, 1 changed/);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
