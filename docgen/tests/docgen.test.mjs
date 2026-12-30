import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { extract } from "../src/extract.mjs";
import { build, check, filePage } from "../src/index.mjs";

const CLI = fileURLToPath(new URL("../bin/docgen.mjs", import.meta.url));
const T = String.fromCharCode(96);

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "docgen-test-"));
  const root = path.join(base, "project");
  fs.mkdirSync(root);
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const put = (p, s) => {
    const abs = path.join(root, ...p.split("/"));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, s);
  };
  const read = (p) => fs.readFileSync(path.join(root, ...p.split("/")), "utf8");
  const index = (out = path.join(root, ".docgen")) => JSON.parse(fs.readFileSync(path.join(out, "index.json"), "utf8"));
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
  put("src/math.ts", [
    "// Mathematical helpers. RD-4004",
    "/** Add two numbers. */",
    "export function add(a: number, b: number = 2): number {",
    "  return a + b;",
    "}",
    "export const twice = (n: number): number => n * 2;",
    "export interface Pair { a: number; b: number }",
    "// export function fake() {}",
    "const text = \"function imaginary() {}\";",
  ].join("\n"));
  put("src/main.mjs", "import {\n  add\n} from './math.js';\nexport default function run() { return add(1); }\n");
  put("tests/math.test.mjs", "import { add } from '../src/math.ts';\ntest('adds numbers', () => add(1, 2));\n");
  put("py/util.py", '"""Python utilities."""\n\ndef greet(name: str, count: int = 1) -> str:\n    """Return a greeting."""\n    return name * count\n');
  put("py/app.py", "from .util import greet\nimport os\n\nclass App:\n    pass\n");
  put("py/test_util.py", "from util import greet\n\ndef test_greet():\n    assert greet('a')\n");
  put("rs/src/lib.rs", "//! Rust library\nmod store;\nuse crate::store::Store;\n\npub fn open<'a>(name: &'a str) -> Result<Store, String> {\n todo!()\n}\n\n#[test]\nfn checks_open() {}\n");
  put("rs/src/store.rs", "pub struct Store {}\nimpl Store {\n pub fn new() -> Self { Store {} }\n}\n");
  put("fungi/base.fungi", "/// Base flow.\npure flow base(x: Int) -> Int\n{\n return x\n}\n");
  put("fungi/policy.fungi", '/// Policy decisions. RD-123\nimport "./base.fungi"\n\npure flow decide(\n  context: Int,\n  value: Int\n) -> Verdict\ncontract {\n  intent { "Admit valid values." }\n  effects {}\n}\n{\n return base(context)\n}\n');
  put("README.md", [
    "# Project", "", "Existing project documentation. RD-4004", "",
    "[Math](src/math.ts)", "[Guide](docs/guide.md#usage)",
    "[Missing](missing.md)", "[Bad anchor](docs/guide.md#absent)",
    "[External](https://example.com)", "",
    T + T + T + "md", "[Ignored](not-real.md)", T + T + T, "",
  ].join("\n"));
  put("docs/guide.md", "# Guide\n\n## Usage\n\nUse " + T + "src/main.mjs" + T + ".\n");
  return { base, root, put, read, index, cli };
}

function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(dir, p).split(path.sep).join("/")] = fs.readFileSync(p).toString("base64");
    }
  };
  walk(dir);
  return out;
}

test("extracts JavaScript and TypeScript declarations and ignores comments and strings", () => {
  const d = extract("a.ts", "export async function f<T>(x: T): Promise<T> { return x; }\n/* function hidden() {} */\nconst g = x => x;\nmodule.exports = { g };\n");
  assert.deepEqual(d.functions.map((f) => f.name), ["f", "g"]);
  assert.equal(d.functions[0].output, "Promise<T>");
  assert.ok(d.exports.includes("f"));
  assert.ok(d.exports.includes("g"));
});

test("indexes all supported languages and their relationships", (t) => {
  const f = fixture(t);
  const before = f.read("README.md");
  const r = build(f.root);
  assert.equal(r.files, 12);
  const ix = f.index().files;
  assert.deepEqual(ix["src/math.ts"].data.functions.map((x) => x.name), ["add", "twice"]);
  assert.deepEqual(ix["src/math.ts"].data.functions[0].inputs, ["a: number", "b: number = 2"]);
  assert.equal(ix["src/math.ts"].data.functions[0].doc, "Add two numbers.");
  assert.deepEqual(ix["src/main.mjs"].relations.dependencies, ["src/math.ts"]);
  assert.deepEqual(ix["src/math.ts"].relations.tests, ["tests/math.test.mjs"]);
  assert.deepEqual(ix["src/math.ts"].relations.documentedBy, ["README.md"]);
  assert.deepEqual(ix["src/math.ts"].data.rd, ["RD-4004"]);
  assert.deepEqual(ix["py/app.py"].relations.dependencies, ["py/util.py"]);
  assert.equal(ix["py/util.py"].data.functions[0].doc, "Return a greeting.");
  assert.equal(ix["py/util.py"].data.functions[0].output, "str");
  assert.ok(ix["rs/src/lib.rs"].relations.dependencies.includes("rs/src/store.rs"));
  assert.equal(ix["rs/src/lib.rs"].data.functions[0].output, "Result<Store, String>");
  assert.equal(ix["rs/src/lib.rs"].data.tests[0].name, "checks_open");
  const fn = ix["fungi/policy.fungi"].data.functions[0];
  assert.deepEqual(fn.inputs, ["context: Int", "value: Int"]);
  assert.equal(fn.output, "Verdict");
  assert.equal(fn.doc, "Admit valid values.");
  assert.equal(fn.effects, "none");
  assert.deepEqual(ix["fungi/policy.fungi"].relations.dependencies, ["fungi/base.fungi"]);
  assert.equal(f.read("README.md"), before);
  assert.equal(f.read(".docgen/.gitignore"), "*\n");
});

test("output is deterministic and unchanged builds write nothing", (t) => {
  const f = fixture(t);
  build(f.root);
  const first = snapshot(path.join(f.root, ".docgen"));
  const second = build(f.root);
  assert.equal(second.parsed, 0);
  assert.equal(second.written, 0);
  assert.equal(second.rendered, 0);
  assert.deepEqual(snapshot(path.join(f.root, ".docgen")), first);
  const other = path.join(f.base, "other");
  build(f.root, { out: other });
  assert.deepEqual(snapshot(other), first);
  for (const [p, content] of Object.entries(first)) {
    const b = Buffer.from(content, "base64");
    assert.ok(!b.includes(13), "CR in " + p);
    assert.ok(!(b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf), "BOM in " + p);
  }
});

test("incrementally updates changed files and removes deleted pages", (t) => {
  const f = fixture(t);
  build(f.root);
  f.put("fungi/base.fungi", "pure flow base(x: Int, y: Int) -> Int\n{\n return x\n}\n");
  f.put("new.py", "def added():\n    pass\n");
  fs.unlinkSync(path.join(f.root, "rs/src/store.rs"));
  const c = check(f.root);
  assert.ok(c.issues.some((i) => i.type === "changed" && i.path === "fungi/base.fungi"));
  assert.ok(c.issues.some((i) => i.type === "added" && i.path === "new.py"));
  assert.ok(c.issues.some((i) => i.type === "deleted" && i.path === "rs/src/store.rs"));
  const r = build(f.root);
  assert.equal(r.parsed, 2);
  assert.equal(r.deleted, 1);
  assert.ok(!fs.existsSync(path.join(f.root, ".docgen", filePage("rs/src/store.rs"))));
  assert.ok(fs.existsSync(path.join(f.root, ".docgen", filePage("new.py"))));
  assert.ok(check(f.root).issues.some((i) => i.type === "unresolved-import" && i.path === "rs/src/lib.rs"));
});

test("reports broken links and persistent stale documentation without writing", (t) => {
  const f = fixture(t);
  build(f.root);
  f.put("src/math.ts", f.read("src/math.ts") + "\nexport const changed = 1;\n");
  const before = snapshot(path.join(f.root, ".docgen"));
  const c = check(f.root);
  assert.deepEqual(snapshot(path.join(f.root, ".docgen")), before);
  const broken = c.issues.filter((i) => i.type === "broken-link").map((i) => i.target);
  assert.deepEqual(broken, ["missing.md", "docs/guide.md#absent"]);
  assert.ok(c.issues.some((i) => i.type === "stale-doc" && i.path === "README.md"));
  build(f.root);
  assert.ok(check(f.root).issues.some((i) => i.type === "stale-doc"));
  build(f.root, { ackDocs: true });
  assert.ok(!check(f.root).issues.some((i) => i.type === "stale-doc"));
  f.put("src/math.ts", f.read("src/math.ts") + "\n// another change\n");
  f.put("README.md", f.read("README.md") + "\nUpdated.\n");
  build(f.root);
  assert.ok(!check(f.root).issues.some((i) => i.type === "stale-doc"));
});

test("local link checks stay inside explicit directories and never follow redirects", t => {
  const f = fixture(t);
  const dir = path.join(f.base, "references");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "report.txt"), "ok");
  fs.symlinkSync(f.root, path.join(dir, "redirect"), process.platform === "win32" ? "junction" : "dir");
  const base = new URL("file:///").href;
  const prefix = process.platform === "win32" ? "/" + dir.replaceAll("\\","/") : base.slice(0,-1)+dir;
  f.put("references.md", ["report.txt","missing.txt","redirect/README.md",".env","report.txt#part","../outside"]
    .map(name=>"[ref]("+encodeURI(prefix+"/"+name)+")").join("\n"));
  build(f.root);
  const issues = opts => check(f.root, opts).issues.filter(x => x.path === "references.md");
  assert.equal(issues().filter(x=>x.type==="unchecked-link").length,6);
  const checked = issues({linkRoots:[dir]});
  assert.equal(checked.filter(x=>x.type==="unchecked-link").length,4);
  assert.deepEqual(checked.filter(x=>x.type==="broken-link").map(x=>x.target),[encodeURI(prefix+"/missing.txt")]);
  const cli=f.cli("check",f.root,"--link-root",dir,"--json");
  assert.equal(JSON.parse(cli.stdout).checkedLocalLinks,2);
});

test("excludes secrets, caches, and symbolic links", (t) => {
  const f = fixture(t);
  const secret = "DO_NOT_INDEX_THIS_CONTENT";
  for (const p of [".env", ".env.local.md", "keys/a.md", ".cookie", "bitcoin.conf", "wallet.md", "seed-phrase.md", "receiving.local", "gdpr-agent/a.md", ".myco/index.json", ".mycomap/a.md", "private-key.py"]) f.put(p, secret);
  f.put("leak.md", "-----BEGIN " + "PRIVATE KEY-----\n" + secret);
  f.put("redact.md", "# Redact\n\npassword = \"abcdefghijklmnop\"\n");
  const outside = path.join(f.base, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "outside.md"), secret);
  fs.symlinkSync(outside, path.join(f.root, "escape"), process.platform === "win32" ? "junction" : "dir");
  build(f.root);
  const all = JSON.stringify(f.index());
  assert.ok(!all.includes(secret));
  assert.ok(!all.includes("abcdefghijklmnop"));
  assert.ok(!Object.keys(f.index().files).some((p) => p.startsWith("escape/")));
});

test("refuses unowned output and preserves edited generated pages", (t) => {
  const f = fixture(t);
  f.put("existing/README.md", "keep me");
  assert.throws(() => build(f.root, { out: path.join(f.root, "existing") }), /not owned/);
  assert.throws(() => build(f.root, { out: f.root }), /must not/);
  assert.equal(f.read("existing/README.md"), "keep me");
  build(f.root);
  const page = ".docgen/" + filePage("src/math.ts");
  f.put(page, "my edits\n");
  f.put("src/math.ts", "export function changed() {}\n");
  const r = build(f.root);
  assert.equal(r.conflicts.length, 1);
  assert.equal(f.read(page), "my edits\n");
  fs.unlinkSync(path.join(f.root, "src/math.ts"));
  build(f.root);
  assert.equal(f.read(page), "my edits\n");
  assert.ok(check(f.root).issues.some((i) => i.type === "modified-output"));
});

test("refuses symbolic links in output directories", (t) => {
  const f = fixture(t);
  const outside = path.join(f.base, "outside");
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(f.root, ".docgen"), process.platform === "win32" ? "junction" : "dir");
  assert.throws(() => build(f.root), /symbolic link/);
  assert.deepEqual(fs.readdirSync(outside), []);
});

test("repairs missing generated pages and rejects another project's output", (t) => {
  const f = fixture(t);
  build(f.root);
  const page = path.join(f.root, ".docgen", filePage("src/main.mjs"));
  fs.unlinkSync(page);
  const r = build(f.root);
  assert.equal(r.written, 1);
  const other = path.join(f.base, "other-project");
  fs.mkdirSync(other);
  assert.throws(() => build(other, { out: path.join(f.root, ".docgen") }), /different project/);
});

test("CLI provides compact search, show, docs, and check commands", (t) => {
  const f = fixture(t);
  assert.equal(f.cli("build", f.root).status, 0);
  const s = f.cli("search", "add", f.root, "--limit", "2");
  assert.equal(s.status, 0, s.stderr);
  assert.match(s.stdout, /src\/math\.ts/);
  const show = f.cli("show", "decide", f.root);
  assert.equal(show.status, 0, show.stderr);
  assert.match(show.stdout, /output: Verdict/);
  const docs = f.cli("search", "documentation", f.root, "--docs");
  assert.match(docs.stdout, /README\.md/);
  assert.equal(f.cli("docs", f.root).status, 0);
  assert.equal(f.cli("check", f.root).status, 1);
  assert.equal(f.cli("show", "does-not-exist", f.root).status, 1);
  assert.equal(f.cli("build", f.root, "--unknown").status, 2);
  f.put("new.py", "def newly_added():\n pass\n");
  assert.match(f.cli("search", "newly_added", f.root).stdout, /new\.py/);
});
