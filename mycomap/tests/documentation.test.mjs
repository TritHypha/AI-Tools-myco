import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { parseFile, indexProject } from "../src/index.mjs";

test("index retains every documentation reference and finding beyond former limits", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-docs-"));
  try {
    const tick = String.fromCharCode(96);
    const lines = ["# Guide", "[existing](src/present.mjs)", "[duplicate](src/present.mjs)"];
    for (let i = 0; i < 120; i++) lines.push("[link " + i + "](docs/item-" + i + ".md)");
    for (let i = 0; i < 250; i++) lines.push(tick + "src/missing-" + i + ".mjs" + tick);
    lines.push("[last](src/last.mjs)");
    await fs.mkdir(path.join(root, "src"));
    const code = "export function value(a) {\n  const b = a + 1;\n  return b;\n}\n";
    await fs.writeFile(path.join(root, "src", "present.mjs"), code);
    await fs.writeFile(path.join(root, "src", "last.mjs"), code);
    const text = lines.join("\n");
    await fs.writeFile(path.join(root, "README.md"), text);
    const parsed = parseFile("README.md", text);
    assert.equal(parsed.docPathRefs.length, 372);
    assert.equal(parsed.docPathRefs.at(-1).ref, "src/last.mjs");

    const result = await indexProject(root, { branches: false, worktrees: false });
    const x = result.targets.find((t) => t.plane === "X");
    assert.equal(x.docDrift.filter((d) => d.kind === "broken-doc-ref").length, 250);
    assert.equal(result.manifest.targets.find((t) => t.plane === "X").docDriftCount, x.docDrift.length);
    const doc = x.files.find((f) => f.path === "README.md");
    assert.deepEqual(doc.relations.docLinks, ["src/present.mjs", "src/last.mjs"]);
    assert.deepEqual(x.files.find((f) => f.path === "src/last.mjs").relations.docLinks, ["README.md"]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
