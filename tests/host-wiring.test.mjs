import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { createHash } from "node:crypto";
import * as os from "node:os";
import * as path from "node:path";
import { parseFile, indexProject } from "../src/index.mjs";

const body = "export function computeValue(a) {\n  const b = a + 1;\n  return b * 2;\n}\n";
const hash = (s) => createHash("sha256").update(s).digest("hex");
const wasm = Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]);

async function withIndex(files, fn) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-wiring-"));
  try {
    for (const [p, content] of Object.entries(files)) {
      const full = path.join(root, ...p.split("/"));
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, content);
    }
    const result = await indexProject(root, { branches: false, worktrees: false });
    const x = result.targets.find((t) => t.plane === "X");
    const get = (p) => {
      const f = x.files.find((f) => f.path === p);
      assert.ok(f, "indexed " + p);
      return f;
    };
    await fn(get, { root, x });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}

function linked(get, from, to) {
  const a = get(from), b = get(to);
  assert.ok(a.relations.dependencies.some((d) => d.target === to), from + " -> " + to);
  assert.ok(b.relations.dependents.includes(from), to + " <- " + from);
}

function unlinked(get, from, to) {
  assert.ok(!get(from).relations.dependencies.some((d) => d.target === to), from + " should not link " + to);
  assert.ok(!get(to).relations.dependents.includes(from), to + " should not depend on " + from);
}

test("fungi named, plugin, side-effect, and re-export imports are wired", async () => {
  const entry = [
    'import "./side.fungi";',
    'import { finish } from "./named.fungi";',
    'import plugin safe "./plugin.fungi";',
    'export { other } from "./exported.fungi";',
    "// import { hidden } from \"./commented.fungi\";",
    '/* import plugin safe "./blocked.fungi"; */',
  ].join("\n");
  const parsed = parseFile("src/entry.fungi", entry);
  assert.deepEqual(parsed.imports.map((i) => [i.specifier, i.line]).sort((a, b) => a[1] - b[1]), [
    ["./side.fungi", 1], ["./named.fungi", 2], ["./plugin.fungi", 3], ["./exported.fungi", 4],
  ]);
  const files = { "src/entry.fungi": entry + "\n" + body };
  for (const n of ["side", "named", "plugin", "exported", "commented", "blocked"]) files["src/" + n + ".fungi"] = body;
  await withIndex(files, (get) => {
    for (const n of ["side", "named", "plugin", "exported"]) {
      linked(get, "src/entry.fungi", "src/" + n + ".fungi");
      assert.equal(get("src/" + n + ".fungi").wiring, "connected");
    }
    for (const n of ["commented", "blocked"]) {
      unlinked(get, "src/entry.fungi", "src/" + n + ".fungi");
      assert.equal(get("src/" + n + ".fungi").wiring, "unwired");
    }
  });
});

test("hosts link directly read and hash-pinned fungi sources", async () => {
  const pinned = body + "// pinned\n";
  await withIndex({
    "pkg/host/index.mjs": [
      'import fs from "node:fs";',
      'export const direct = fs.readFileSync(new URL("../src/direct.fungi", import.meta.url), "utf8");',
      "const PINS = {",
      '  "src/pinned.fungi": "' + hash(pinned) + '",',
      "};",
      "export function load(name) { return fs.readFileSync(new URL(\"../\" + name, import.meta.url)); }",
      '// fs.readFileSync(new URL("../src/commented.fungi", import.meta.url));',
    ].join("\n"),
    "pkg/src/direct.fungi": body,
    "pkg/src/pinned.fungi": pinned,
    "pkg/src/commented.fungi": body,
  }, (get) => {
    linked(get, "pkg/host/index.mjs", "pkg/src/direct.fungi");
    linked(get, "pkg/host/index.mjs", "pkg/src/pinned.fungi");
    assert.equal(get("pkg/src/direct.fungi").wiring, "connected");
    assert.equal(get("pkg/src/pinned.fungi").wiring, "connected");
    unlinked(get, "pkg/host/index.mjs", "pkg/src/commented.fungi");
  });
});

test("constructed wasm paths link defaults, local calls, and imported loaders", async () => {
  const tick = String.fromCharCode(96);
  const files = {
    "pkg/artifacts.mjs": [
      'import { readFileSync } from "node:fs";',
      'export function gates(name = "compression_io") {',
      '  const file = "wasm/" + name + ".wasm";',
      "  return readFileSync(new URL(file, import.meta.url));",
      "}",
      'export const local = gates("local_gate");',
      "export function templated(name) {",
      "  return readFileSync(new URL(" + tick + "./wasm/" + "$" + "{name}.wasm" + tick + ", import.meta.url));",
      "}",
    ].join("\n"),
    "pkg/consumer.mjs": [
      'import { gates as loadGate, templated } from "./artifacts.mjs";',
      'export const a = loadGate("remote_gate");',
      'export const b = templated("template_gate");',
    ].join("\n"),
  };
  for (const n of ["compression_io", "local_gate", "remote_gate", "template_gate", "unused"]) {
    files["pkg/src/" + n + ".fungi"] = body;
    files["pkg/wasm/" + n + ".wasm"] = wasm;
  }
  await withIndex(files, (get) => {
    for (const [host, n] of [
      ["pkg/artifacts.mjs", "compression_io"],
      ["pkg/artifacts.mjs", "local_gate"],
      ["pkg/consumer.mjs", "remote_gate"],
      ["pkg/consumer.mjs", "template_gate"],
    ]) {
      assert.ok(get(host).relations.loadedWasm.some((w) => w.target === "pkg/wasm/" + n + ".wasm"), host + " loads " + n);
      linked(get, host, "pkg/src/" + n + ".fungi");
      assert.equal(get("pkg/src/" + n + ".fungi").wiring, "connected");
    }
    assert.equal(get("pkg/src/unused.fungi").wiring, "unwired");
  });
});

test("manifest wiring requires a reading host and matching content hash", async () => {
  const good = body + "// good\n";
  await withIndex({
    "pkg/host.mjs": 'import fs from "node:fs";\nexport const manifest = JSON.parse(fs.readFileSync(new URL("./manifest.json", import.meta.url), "utf8"));\n',
    "pkg/manifest.json": JSON.stringify({
      artifacts: [
        { file: "src/good.fungi", sha256: hash(good) },
        { file: "src/changed.fungi", sha256: hash("different content") },
      ],
    }),
    "pkg/unread.json": JSON.stringify({ file: "src/unread.fungi", sha256: hash(body) }),
    "pkg/src/good.fungi": good,
    "pkg/src/changed.fungi": body,
    "pkg/src/unread.fungi": body,
  }, (get) => {
    linked(get, "pkg/host.mjs", "pkg/src/good.fungi");
    unlinked(get, "pkg/host.mjs", "pkg/src/changed.fungi");
    unlinked(get, "pkg/host.mjs", "pkg/src/unread.fungi");
    assert.equal(get("pkg/src/changed.fungi").wiring, "unwired");
  });
});

test("tests, audits, and archives do not count as production fungi wiring", async () => {
  const read = (p) => 'import fs from "node:fs";\nexport const data = fs.readFileSync(new URL(' + JSON.stringify(p) + ', import.meta.url));\n';
  await withIndex({
    "src/tested.fungi": body,
    "src/audited.fungi": body,
    "src/archived.fungi": body,
    "tests/check.mjs": read("../src/tested.fungi"),
    "audit/check.mjs": read("../src/audited.fungi"),
    "archive/check.mjs": read("../src/archived.fungi"),
  }, (get) => {
    linked(get, "tests/check.mjs", "src/tested.fungi");
    assert.equal(get("src/tested.fungi").wiring, "test-only");
    linked(get, "audit/check.mjs", "src/audited.fungi");
    assert.equal(get("src/audited.fungi").wiring, "unwired");
    assert.equal(get("src/archived.fungi").wiring, "unwired");
  });
});

test("ambiguous basenames and paths outside the project are not guessed", async () => {
  await withIndex({
    "one/shared.fungi": body + "// one\n",
    "two/shared.fungi": body + "// two\n",
    "src/safe.fungi": body,
    "host.mjs": [
      'import fs from "node:fs";',
      'export const a = fs.readFileSync("shared.fungi");',
      'export const b = fs.readFileSync(new URL("../outside.fungi", import.meta.url));',
      'export const c = fs.readFileSync(new URL("./src/missing.fungi", import.meta.url));',
    ].join("\n"),
    "pinned.mjs": [
      'import fs from "node:fs";',
      'const pins = { "shared.fungi": "' + hash(body + "// two\n") + '" };',
      "export const data = fs.readFileSync(Object.keys(pins)[0]);",
    ].join("\n"),
  }, (get, { x }) => {
    unlinked(get, "host.mjs", "one/shared.fungi");
    unlinked(get, "host.mjs", "two/shared.fungi");
    assert.deepEqual(get("host.mjs").relations.dependencies, []);
    linked(get, "pinned.mjs", "two/shared.fungi");
    unlinked(get, "pinned.mjs", "one/shared.fungi");
    assert.equal(x.schemaVersion, 6);
  });
});
