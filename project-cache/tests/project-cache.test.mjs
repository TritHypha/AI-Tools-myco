import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build, check, configure, configuration, search, renderSearch } from "../src/index.mjs";
import { main } from "../src/cli.mjs";

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const repo = path.dirname(app);

function fixture(t) {
  const base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "project-cache-test-")));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const put = (rel, text) => {
    const f = path.join(base, ...rel.split("/"));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
    return f;
  };
  put("Galerina/docs/language/fungi/01-flows.md", "# Fungi syntax\nA pure flow must declare its effects in a contract.\n");
  put("Galerina/src/emit.fungi", "pure flow emitGir(x: Int) -> Int\n{\n return x\n}\n");
  put("Galerina/SECURITY.md", "# Security\nUntrusted input must fail closed and deny access.\n");
  put("SLIDE/src/read.mjs", "export function readGir(bundle) { return bundle; }\n");
  put("SLIDE/README.md", "# Exchange\nSLIDE reads GIR v2 bundles produced by Galerina.\n");
  put("lyth-weaver/route.ts", "export function routeGir(x: string): string { return x; }\n");
  const context = { base, configDir: path.join(base, "settings") };
  const cache = path.join(base, ".project-cache");
  const data = (s, c = cache) => path.join(c, s, ".project-cache.json");
  const cli = (...args) => {
    const out = [], err = [];
    const code = main(args, { out: (s) => out.push(s), err: (s) => err.push(s) }, context);
    return { code, out: out.join("\n"), err: err.join("\n") };
  };
  return { base, put, context, cache, data, cli };
}

function linkDir(target, link) {
  fs.symlinkSync(target, link, process.platform === "win32" ? "junction" : "dir");
}

test("builds separate deterministic sections and returns compact ranked results", (t) => {
  const f = fixture(t);
  const b = build(f.context);
  assert.equal(b.cacheDir, f.cache);
  for (const s of ["Galerina", "SLIDE", "lyth-weaver", "shared"]) assert.ok(fs.existsSync(f.data(s)));
  assert.equal(fs.readFileSync(path.join(f.cache, ".gitignore"), "utf8"), "*\n");
  assert.equal(fs.readFileSync(path.join(f.cache, ".mycoignore"), "utf8"), "*\n");
  const sections = ["Galerina", "SLIDE", "lyth-weaver", "shared"];
  const before = sections.map((s) => fs.readFileSync(f.data(s), "utf8"));
  build({ ...f.context, rebuild: true });
  assert.deepEqual(sections.map((s) => fs.readFileSync(f.data(s), "utf8")), before);

  const r = search("emitGir", { ...f.context, project: "galerina", kind: "function" });
  assert.equal(r.results[0].name, "emitGir");
  assert.equal(r.results[0].path, "src/emit.fungi");
  assert.equal(r.results[0].line, 1);
  assert.ok(search("flow", { ...f.context, kind: "syntax" }).results.length);
  assert.ok(search("untrusted", { ...f.context, kind: "security" }).results.length);
  const shared = search("GIR v2", { ...f.context, project: "shared" });
  assert.ok(shared.results.some((x) => x.project === "SLIDE" && x.kind === "gir"));
  const limited = search("gir", { ...f.context, limit: 50, maxBytes: 512 });
  assert.ok(Buffer.byteLength(renderSearch(limited)) <= 512);
  assert.match(r.notice, /never use cached data for authorization/i);
  assert.deepEqual(fs.readdirSync(path.join(f.base, "SLIDE")).sort(), ["README.md", "src"]);
});

test("refreshes changed, added and deleted files incrementally and refuses stale reads", (t) => {
  const f = fixture(t);
  assert.equal(f.cli("check").code, 1);
  assert.equal(fs.existsSync(f.cache), false);
  build(f.context);
  const slideBefore = fs.readFileSync(f.data("SLIDE"), "utf8");
  assert.deepEqual(build(f.context).refreshed, []);

  const file = path.join(f.base, "Galerina", "src", "emit.fungi");
  const st = fs.statSync(file);
  fs.writeFileSync(file, "pure flow sendGir(x: Int) -> Int\n{\n return x\n}\n");
  fs.utimesSync(file, st.atime, st.mtime);
  const stale = f.cli("search", "emitGir", "--no-refresh");
  assert.equal(stale.code, 2);
  assert.equal(stale.out, "");
  assert.equal(check(f.context).sections.Galerina.status, "stale");

  const updated = build(f.context);
  assert.deepEqual(updated.refreshed, ["Galerina", "shared"]);
  assert.equal(updated.sections.Galerina.parsed, 1);
  assert.equal(updated.sections.Galerina.reused, 2);
  assert.equal(fs.readFileSync(f.data("SLIDE"), "utf8"), slideBefore);
  assert.equal(search("emitGir", f.context).results.some((x) => x.name === "emitGir"), false);
  assert.equal(search("sendGir", f.context).results[0].name, "sendGir");

  f.put("SLIDE/src/new.mjs", "export function newlyAdded() {}\n");
  assert.equal(search("newlyAdded", f.context).results.length, 1);
  fs.unlinkSync(file);
  assert.equal(build(f.context).sections.Galerina.removed, 1);
  assert.equal(search("sendGir", f.context).results.some((x) => x.name === "sendGir"), false);
  assert.equal(f.cli("check").code, 0);
});

test("saves custom cache and project locations and retains exclusions for previous locations", (t) => {
  const f = fixture(t);
  const custom = path.join(f.base, "custom-cache");
  const second = path.join(f.base, "second-cache");
  assert.equal(f.cli("configure", "--cache-dir", custom).code, 0);
  assert.equal(configuration(f.context).cacheDir, custom);
  build(f.context);
  assert.ok(fs.existsSync(f.data("Galerina", custom)));
  assert.equal(fs.existsSync(f.cache), false);
  build({ ...f.context, cacheDir: second });
  assert.equal(configuration(f.context).cacheDir, custom);
  configure(f.context, { default: true });
  assert.equal(configuration(f.context).cacheDir, f.cache);
  const saved = JSON.parse(fs.readFileSync(path.join(f.context.configDir, ".project-cache-config.json"), "utf8"));
  assert.ok(saved.excluded.includes(custom));
  assert.ok(saved.excluded.includes(second));

  f.put("other-slide/a.mjs", "export function alternateSlide() {}\n");
  configure(f.context, { projects: { SLIDE: path.join(f.base, "other-slide") } });
  assert.equal(search("alternateSlide", { ...f.context, project: "SLIDE" }).results.length, 1);
});

test("rejects traversal, overlapping output, foreign directories and linked paths", (t) => {
  const f = fixture(t);
  for (const p of ["Galerina", "SLIDE", "lyth-weaver"]) {
    assert.throws(() => build({ ...f.context, cacheDir: path.join(f.base, p, "cache") }), /separate from source projects/);
  }
  assert.throws(() => build({ ...f.context, cacheDir: f.base }), /separate from source projects/);
  assert.throws(() => build({ ...f.context, cacheDir: f.base + path.sep + "x" + path.sep + ".." + path.sep + "cache" }), /traversal/);
  f.put("foreign/keep.txt", "keep");
  assert.throws(() => build({ ...f.context, cacheDir: path.join(f.base, "foreign") }), /not owned/);
  assert.equal(fs.readFileSync(path.join(f.base, "foreign", "keep.txt"), "utf8"), "keep");

  const outside = path.join(f.base, "outside");
  f.put("outside/leak.mjs", "export function escapedFunction() {}\n");
  linkDir(outside, path.join(f.base, "Galerina", "linked"));
  const b = build(f.context);
  assert.equal(b.sections.Galerina.skipped.links, 1);
  assert.equal(search("escapedFunction", f.context).results.some((x) => x.name === "escapedFunction"), false);

  linkDir(outside, path.join(f.base, "cache-link"));
  assert.throws(() => build({ ...f.context, cacheDir: path.join(f.base, "cache-link") }), /symbolic link or junction/);
  linkDir(path.join(f.base, "SLIDE"), path.join(f.base, "slide-link"));
  assert.throws(() => configure(f.context, { projects: { SLIDE: path.join(f.base, "slide-link") } }), /symbolic link or junction/);

  const section = path.join(f.cache, "SLIDE");
  fs.renameSync(section, path.join(f.base, "saved-slide-cache"));
  linkDir(outside, section);
  assert.throws(() => search("gir", f.context), /symbolic link or junction/);
  assert.equal(fs.existsSync(path.join(outside, ".project-cache.json")), false);
});

test("does not cache secret files, secret content or private documents", (t) => {
  const f = fixture(t);
  f.put("Galerina/keys/a.mjs", "export function hiddenKeyFunction() {}\n");
  f.put("Galerina/.env.local", "hiddenEnvironment");
  f.put("Galerina/wallet.json", "{}");
  f.put("Galerina/private-key.ts", "export function hiddenPrivate() {}\n");
  f.put("Galerina/content.mjs", "export function hiddenContent() {}\nconst token = '" + "ghp_" + "a".repeat(36) + "';\n");
  f.put("Galerina/notes-PRIVATE.md", "# Private\nGIR v2 hiddenPrivateDocument must fail closed.\n");
  f.put("Galerina/.mycomap/a.mjs", "export function hiddenCache() {}\n");
  const original = path.join(f.base, "outside-hardlink.mjs");
  fs.writeFileSync(original, "export function hiddenHardlink() {}\n");
  fs.linkSync(original, path.join(f.base, "Galerina", "hardlink.mjs"));
  build(f.context);
  const all = ["Galerina", "SLIDE", "lyth-weaver", "shared"].map((s) => fs.readFileSync(f.data(s), "utf8")).join("\n");
  assert.doesNotMatch(all, /hiddenKeyFunction|hiddenEnvironment|hiddenPrivate|hiddenContent|hiddenPrivateDocument|hiddenCache|hiddenHardlink|ghp_/);

  f.put("SLIDE/src/read.mjs", "export function readGir() {}\nconst password = 'abcdefghijklmnop';\n");
  assert.equal(search("readGir", { ...f.context, project: "SLIDE", kind: "function" }).results.length, 0);
});

test("fails closed on corrupted cache or configuration and supports explicit rebuild", (t) => {
  const f = fixture(t);
  build(f.context);
  const file = f.data("Galerina");
  const obj = JSON.parse(fs.readFileSync(file, "utf8"));
  obj.data.files[0].path = "../outside.mjs";
  fs.writeFileSync(file, JSON.stringify(obj));
  const r = f.cli("search", "gir");
  assert.equal(r.code, 2);
  assert.equal(r.out, "");
  assert.match(r.err, /failed validation/);
  assert.equal(f.cli("build", "--rebuild").code, 0);
  assert.equal(f.cli("check").code, 0);

  fs.writeFileSync(path.join(f.context.configDir, ".project-cache-config.json"), "{bad");
  assert.equal(f.cli("search", "gir").code, 2);
});

test("CLI validates commands and options", (t) => {
  const f = fixture(t);
  assert.equal(f.cli("--help").code, 0);
  assert.equal(f.cli("unknown").code, 2);
  assert.equal(f.cli("search", "gir", "--limit", "0").code, 2);
  assert.equal(f.cli("search", "gir", "--project", "__proto__").code, 2);
  assert.equal(f.cli("status", "--rebuild").code, 2);
  assert.equal(f.cli("build").code, 0);
  const r = f.cli("functions", "routeGir", "--json");
  assert.equal(r.code, 0);
  assert.equal(JSON.parse(r.out).results[0].project, "lyth-weaver");
  assert.equal(f.cli("search", "zzzzunmatched").code, 1);
  const help = spawnSync(process.execPath, [path.join(app, "bin", "project-cache.mjs"), "--help"], { encoding: "utf8" });
  assert.equal(help.status, 0);
  assert.match(help.stdout, /project-cache/);
});

test("all companion apps exclude default, custom and previous project-cache locations", (t) => {
  const f = fixture(t);
  // Use an isolated copy so this test never changes the real saved configuration.
  const isolatedBase = path.join(f.base, "isolated");
  const isolated = path.join(isolatedBase, "subprojects", "myco");
  fs.mkdirSync(isolated, { recursive: true });
  for (const name of ["project-cache", "docgen", "lookup-cache", "mycomap"]) {
    fs.cpSync(path.join(repo, name), path.join(isolated, name), {
      recursive: true,
      filter: (src) => !path.basename(src).startsWith(".") && !["node_modules", "tests", "test"].includes(path.basename(src)),
    });
  }
  const r = spawnSync(process.execPath, [path.join(app, "tests", "integration-helper.mjs"), isolated, isolatedBase], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout + "\n" + r.stderr);
});
