// Run the registered test suites from the repository root.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const suites = [
  ["myco-maths-simulation", ".", ".test.mjs", []],
  ["myco-research", ".", ".test.mjs", []],
  ["myco-token-watcher", ".", ".test.mjs", []],
  ["myco-maths-theories", ".", ".test.mjs", []],
  ["myco-maths-watch", ".", ".test.mjs", []],
  ["myco-maths-quantum-correlations", ".", ".test.mjs", []],
  ["myco-visual", ".", ".test.mjs", []],
  ["myco-diagnostics", "tests", ".test.mjs", []],
  ["myco-lab", ".", ".test.mjs", []],
  ["myco-math", ".", ".test.mjs", []],
  ["myco-numerics", ".", ".test.mjs", []],
  ["myco-inverse", ".", ".test.mjs", []],
  ["myco-identifiability", ".", ".test.mjs", []],
  ["myco-maths-compatibility", ".", ".test.mjs", []],
  ["myco-maths-bounds", ".", ".test.mjs", []],
  ["myco-mutation", ".", ".test.mjs", []],
  ["myco-language", ".", ".test.mjs", []],
  ["myco-reference", ".", ".test.mjs", []],
  ["project-support", ".", ".test.mjs", []],
  ["myco-hub", "test", ".test.mjs", []],
  ["myco", "test", ".test.ts", ["--experimental-strip-types"]],
  ["mycomap", "tests", ".test.mjs", []],
  ["lookup-cache", "test", ".test.mjs", []],
  ["docgen", "tests", ".test.mjs", []],
  ["project-cache", "tests", ".test.mjs", []],
];
const results = [];
for (const [app, dir, suffix, flags] of suites) {
  const cwd = path.join(root, app);
  const files = readdirSync(path.join(cwd, dir)).filter((f) => f.endsWith(suffix)).sort().map((f) => dir + "/" + f);
  console.log("== " + app);
  const r = files.length
    ? spawnSync(process.execPath, [...flags, "--test", ...files], { cwd, stdio: "inherit" })
    : { status: 1 };
  if (r.error) console.error(r.error.message);
  results.push([app, r.status ?? 1]);
}
for (const [app, status] of results) console.log(app + ": " + (status === 0 ? "PASS" : "FAIL"));
process.exitCode = results.some(([, status]) => status !== 0) ? 1 : 0;
