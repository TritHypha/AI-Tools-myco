// Keep mycomap's copy of the shared GPU runtime identical to myco's.
// Usage: node scripts/sync-gpu-runtime.mjs [--check]
import { readFileSync, writeFileSync } from "node:fs";

const src = new URL("../myco/src/gpu/gpu-runtime.js", import.meta.url);
const dst = new URL("../mycomap/src/gpu-runtime.mjs", import.meta.url);
const norm = (u) => readFileSync(u, "utf8").replace(/\r\n/g, "\n");
if (process.argv.includes("--check")) {
  if (norm(src) !== norm(dst)) {
    console.error("mycomap/src/gpu-runtime.mjs is out of date; run node scripts/sync-gpu-runtime.mjs");
    process.exit(1);
  }
  console.log("gpu runtime in sync");
} else writeFileSync(dst, norm(src));
