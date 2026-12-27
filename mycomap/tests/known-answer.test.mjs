import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseFile, classifyFile, indexProject, loadIndex } from "../src/index.mjs";

const body = "export function computeValue(a) {\n  const b = a + 1;\n  return b * 2;\n}\n";
function classify(p, text = body) {
  return classifyFile(p, parseFile(p, text), text);
}

test("known-answer test filenames classify as tests", () => {
  for (const p of ["tools/route/kat-proposal.ts", "src/kat_hash.py", "src/KAT-vector.fungi", "src/known-answer-sha.mjs", "src/known_answer_sha.rs"]) {
    const c = classify(p);
    assert.equal(c.primaryCategory, "test", p);
    assert.equal(c.status, "test", p);
    assert.equal(c.basis, "ASSERTED", p);
  }
  for (const p of ["src/katana.ts", "src/kat.ts", "src/bobkat-route.ts", "docs/kat-proposal.md"]) {
    assert.notEqual(classify(p).primaryCategory, "test", p);
  }
});

test("known-answer tests link to covered code and old indexes are rebuilt", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-kat-"));
  try {
    await fs.mkdir(path.join(root, "tools"));
    await fs.writeFile(path.join(root, "tools", "proposal.ts"), body);
    await fs.writeFile(path.join(root, "tools", "schema.ts"), body);
    await fs.writeFile(path.join(root, "tools", "kat-proposal.ts"), 'import { computeValue } from "./schema.ts";\n' + body);
    const first = await indexProject(root, { branches: false, worktrees: false });
    const x = first.targets.find((t) => t.plane === "X");
    const f = x.files.find((f) => f.path === "tools/kat-proposal.ts");
    assert.equal(f.status, "test");
    assert.deepEqual(
      f.relations.testsTarget.map((t) => [t.target, t.basis]).sort(),
      [["tools/proposal.ts", "INFERRED"], ["tools/schema.ts", "ASSERTED"]],
    );
    const indexFile = path.join(root, ".mycomap", "targets", x.token, "index.json");
    const old = JSON.parse(await fs.readFile(indexFile, "utf8"));
    old.schemaVersion = 2;
    old.files.find((f) => f.path === "tools/kat-proposal.ts").status = "unverified";
    await fs.writeFile(indexFile, JSON.stringify(old));
    assert.ok(await loadIndex(root));
    const second = await indexProject(root, { branches: false, worktrees: false });
    const y = second.targets.find((t) => t.plane === "X");
    assert.equal(y.incremental.reused, 0);
    assert.equal(y.files.find((f) => f.path === "tools/kat-proposal.ts").status, "test");
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
