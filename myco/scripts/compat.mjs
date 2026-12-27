// Generate root compatibility entry points for existing Myco commands.
import { existsSync, mkdirSync, writeFileSync, lstatSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.resolve(here, "..");
const root = path.resolve(app, "..");

if (path.basename(app) === "myco" && existsSync(path.join(root, "package.json"))) {
  const dir = path.join(root, "dist");
  const check = (p) => {
    try {
      if (lstatSync(p).isSymbolicLink()) throw new Error("Refusing linked compatibility path: " + p);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
    }
  };
  check(dir);
  mkdirSync(dir, { recursive: true });
  const files = {
    "cli.js": ['#!/usr/bin/env node', 'import "../myco/dist/cli.js";', ''],
    "index.js": ['export * from "../myco/dist/index.js";', ''],
    "cli.d.ts": ['export * from "../myco/dist/cli.js";', ''],
    "index.d.ts": ['export * from "../myco/dist/index.js";', ''],
  };
  for (const [name, lines] of Object.entries(files)) {
    const target = path.join(dir, name);
    check(target);
    writeFileSync(target, lines.join("\n"), { mode: name === "cli.js" ? 0o755 : 0o644 });
  }
}
