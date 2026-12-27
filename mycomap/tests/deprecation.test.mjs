import test from "node:test";
import assert from "node:assert/strict";
import { parseFile, classifyFile } from "../src/index.mjs";

function status(p, text) {
  return classifyFile(p, parseFile(p, text), text).status;
}
const code = "export function computeValue(a) {\n  const b = a + 1;\n  return b * 2;\n}\n";

test("incidental deprecation mentions do not deprecate the whole file", () => {
  assert.equal(status("tools/admission/schema.ts", "export type SuiteState = 'ACTIVE' | 'VERIFY_ONLY' | 'RETIRED';\n// unknown or retired suite\n" + code), "unverified");
  assert.equal(status("README.md", "# Project\n\nThe renderer clears retired buffers.\n\n## Deprecated\n\nThe old API is obsolete.\n"), "unverified");
  assert.equal(status("src/api.mjs", code + "/**\n * @deprecated use computeValue\n */\nexport function oldValue() { return 1; }\n"), "unverified");
  assert.equal(status("src/api.mjs", "/** @deprecated use computeValue */\n" + code), "unverified");
  assert.equal(status("data/state.json", JSON.stringify({ suites: [{ status: "retired" }] })), "unverified");
  assert.equal(status("docs/guide.md", "# Guide\n\nIf this module is deprecated, migrate it.\n\n~~~md\nThis file is deprecated.\n~~~\n"), "unverified");
  assert.equal(status("docs/guide.md", "# Guide\n\nThis file is not deprecated.\n"), "unverified");
});

test("explicit whole-file deprecation and archive paths remain deprecated", () => {
  for (const [p, text] of [
    ["src/a.mjs", "// DEPRECATED: use the new module\n" + code],
    ["src/a.mjs", "/**\n * This module is deprecated.\n */\n" + code],
    ["src/a.fungi", "// @deprecated This file is superseded\n" + code],
    ["docs/a.md", "# Old design (obsolete)\n\nDetails.\n"],
    ["docs/a.md", "---\nstatus: retired\n---\n# Design\n"],
    ["data/a.json", JSON.stringify({ status: "deprecated" })],
    ["config/a.yaml", "status: obsolete\n"],
    ["archive-ts-packages/a.mjs", code],
    ["src/legacy/a.mjs", code],
  ]) assert.equal(status(p, text), "deprecated", p + ": " + text);
});
