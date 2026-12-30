// graph.mjs — Builds the locator-only relationship graph:
// dependencies (outbound), dependents (inbound), covering tests, doc-code links,
// wiring status (connected | entrypoint | unwired | test-only | document),
// and doc-vs-code stale/drift detection.

import * as path from "node:path";
import { isCodeLanguage, isDocLanguage } from "./parser.mjs";
import { traceWasmToFungi } from "./wasm-trace.mjs";
import { traceHostWiring, wiringSourceKind } from "./host-wiring.mjs";

export const LINKS_FILE = "mycomap.links.json";

// Only resolve exact paths already admitted to this plane. Never open a declared path.
function declareLinks(byPath, text) {
  const source = byPath.get(LINKS_FILE);
  if (!source) return;
  let spec;
  try { spec = JSON.parse(text.replace(/^\uFEFF/, "")); } catch { /* reported below */ }
  if (spec?.schema !== 1 || Object.keys(spec).some(k => !["schema","dependencies","tests"].includes(k))) {
    throw new Error("Invalid " + LINKS_FILE + " schema");
  }
  let unresolved = 0;
  const add = (edges, target) => {
    if (!edges.some(edge => edge.target === target)) edges.push({target, basis:"DECLARED"});
  };
  for (const key of ["dependencies","tests"]) {
    const pairs = spec[key] === undefined ? [] : spec[key];
    if (!Array.isArray(pairs) || pairs.length > 10000) throw new Error("Invalid " + LINKS_FILE + " list");
    for (const pair of pairs) {
      if (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1] ||
          !pair.every(p => typeof p === "string" && !/[\\:\x00]/.test(p) &&
            p.split("/").every(part => part && part !== "." && part !== ".."))) {
        throw new Error("Expected two distinct project-relative paths in " + LINKS_FILE);
      }
      const [consumer, dependency] = pair.map(p => byPath.get(p));
      if (!consumer || !dependency) { unresolved++; continue; }
      add(consumer.relations.dependencies, dependency.path);
      if (!dependency.relations.dependents.includes(consumer.path)) dependency.relations.dependents.push(consumer.path);
      if (key === "tests") {
        add(consumer.relations.testsTarget, dependency.path);
        add(dependency.relations.testedBy, consumer.path);
      }
    }
  }
  source.declarations = {unresolved};
}

const RESOLVE_EXTS = [
  "", ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
  ".fungi", ".gate", ".py", ".rs", ".go", ".c", ".h", ".cpp", ".hpp", ".cu", ".json", ".md",
];

function resolveLocalImport(fromPosix, specifier, fileSet) {
  if (!specifier.startsWith(".")) return null;
  const dir = path.posix.dirname(fromPosix);
  const raw = path.posix.normalize(path.posix.join(dir, specifier));
  // Direct match or JS->TS extension swap (.js -> .ts/.mts)
  const candidates = [raw];
  if (raw.endsWith(".js")) {
    candidates.push(raw.slice(0, -3) + ".ts", raw.slice(0, -3) + ".tsx", raw.slice(0, -3) + ".mjs");
  } else if (raw.endsWith(".mjs")) {
    candidates.push(raw.slice(0, -4) + ".mts", raw.slice(0, -4) + ".ts");
  }
  for (const base of candidates) {
    for (const ext of RESOLVE_EXTS) {
      const p = base + ext;
      if (fileSet.has(p)) return p;
    }
    for (const idx of ["/index.ts", "/index.tsx", "/index.js", "/index.mjs", "/index.fungi", "/mod.rs", "/__init__.py"]) {
      const p = base + idx;
      if (fileSet.has(p)) return p;
    }
  }
  return null;
}

function resolveDocRef(docPosix, ref, fileSet) {
  const clean = ref.replace(/^\.\//, "").replace(/\\/g, "/");
  if (fileSet.has(clean)) return clean;
  const dir = path.posix.dirname(docPosix);
  const joined = path.posix.normalize(path.posix.join(dir, clean));
  if (fileSet.has(joined)) return joined;
  return null;
}

/**
 * Enrich file nodes with relationships, wiring status, and doc-vs-code drift findings.
 */
export function buildGraph(files, declarations) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const fileSet = new Set(byPath.keys());

  // Initialize relationship structures
  for (const f of files) {
    f.relations = {
      dependencies: [],   // { target, basis: "ASSERTED" | "INFERRED" | "DECLARED" }
      externalDeps: [],   // external package names
      dependents: [],     // inbound file paths
      testedBy: [],       // { target, basis: "ASSERTED" | "INFERRED" | "DECLARED" }
      testsTarget: [],    // for test files: targets covered
      docLinks: [],       // docs referencing this file (or code referenced by this doc)
    };
  }

  // Index by basename stem for inferred test-to-source matching
  const nonTestByStem = new Map();
  for (const f of files) {
    if (f.status === "test" || isDocLanguage(f.language)) continue;
    const base = path.posix.basename(f.path);
    const stem = base.replace(/\.[^.]+$/, "").toLowerCase();
    if (stem.length >= 3 && !["index", "main", "utils", "types", "mod"].includes(stem)) {
      if (!nonTestByStem.has(stem)) nonTestByStem.set(stem, []);
      nonTestByStem.get(stem).push(f.path);
    }
  }

  // 1. Resolve imports -> dependencies, dependents, ASSERTED covering tests
  for (const f of files) {
    const depSeen = new Set();
    const extSeen = new Set();
    for (const imp of f.imports || []) {
      if (imp.kind === "local") {
        const resolved = resolveLocalImport(f.path, imp.specifier, fileSet);
        if (resolved && resolved !== f.path && !depSeen.has(resolved)) {
          depSeen.add(resolved);
          f.relations.dependencies.push({ target: resolved, basis: "ASSERTED" });
          const targetNode = byPath.get(resolved);
          if (targetNode) {
            targetNode.relations.dependents.push(f.path);
            if (f.status === "test") {
              f.relations.testsTarget.push({ target: resolved, basis: "ASSERTED" });
              targetNode.relations.testedBy.push({ target: f.path, basis: "ASSERTED" });
            }
          }
        }
      } else if (!extSeen.has(imp.specifier) && extSeen.size < 40) {
        extSeen.add(imp.specifier);
        f.relations.externalDeps.push(imp.specifier);
      }
    }

    // Inferred covering test match by stem (e.g. foo.test.ts -> foo.ts)
    if (f.status === "test") {
      const base = path.posix.basename(f.path).toLowerCase();
      const stem = base
        .replace(/\.(test|spec|bench|fuzz)\.[^.]+$/, "")
        .replace(/^test_/, "")
        .replace(/^(?:kat|known[-_]answer)[-_](.+?)\.[^.]+$/, "$1")
        .replace(/_test\.[^.]+$/, "");
      const matches = nonTestByStem.get(stem) || [];
      for (const m of matches) {
        const already = f.relations.testsTarget.some((t) => t.target === m);
        if (!already) {
          f.relations.testsTarget.push({ target: m, basis: "INFERRED" });
          const targetNode = byPath.get(m);
          if (targetNode && !targetNode.relations.testedBy.some((t) => t.target === f.path)) {
            targetNode.relations.testedBy.push({ target: f.path, basis: "INFERRED" });
          }
        }
      }
    }
  }

  // 2. Resolve doc-to-code references & detect stale/broken doc references
  const docDrift = [];
  const docLinkSeen = new Map();
  const addDocLink = (node, target) => {
    let seen = docLinkSeen.get(node);
    if (!seen) {
      seen = new Set(node.relations.docLinks);
      docLinkSeen.set(node, seen);
    }
    if (!seen.has(target)) {
      seen.add(target);
      node.relations.docLinks.push(target);
    }
  };
  for (const f of files) {
    if (!isDocLanguage(f.language)) continue;
    for (const ref of f.docPathRefs || []) {
      const resolved = resolveDocRef(f.path, ref.ref, fileSet);
      if (resolved) {
        addDocLink(f, resolved);
        const targetNode = byPath.get(resolved);
        if (targetNode) addDocLink(targetNode, f.path);
        // Check timestamp drift if both have mtimeMs (working tree / worktree)
        if (targetNode && f.mtimeMs && targetNode.mtimeMs && targetNode.mtimeMs - f.mtimeMs > 86400 * 1000 * 7) {
          docDrift.push({
            kind: "doc-older-than-code",
            doc: f.path,
            target: resolved,
            detail: "Referenced code modified >7 days after doc",
          });
        }
      } else if (ref.kind === "code-ref" && ref.ref.includes("/")) {
        // Explicit inline code path reference that no longer exists in this tree
        docDrift.push({
          kind: "broken-doc-ref",
          doc: f.path,
          target: ref.ref,
          line: ref.line,
          detail: "Document references path not present in target tree",
        });
      }
    }
  }

  // 2b. Host .mjs -> compiled .wasm -> .fungi source tracing
  const wasmTrace = traceWasmToFungi(files);
  const wasmSources = new Map();
  for (const f of files) {
    const compiled = f.relations.compiledFrom || [];
    if (compiled.length) wasmSources.set(f.path, { sources: compiled.map((c) => c.target), basis: compiled[0].basis });
  }
  traceHostWiring(files, wasmSources);
  declareLinks(byPath, declarations);

  // 3. Assign wiring / connectivity status
  for (const f of files) {
    const isDoc = isDocLanguage(f.language);
    const isCode = isCodeLanguage(f.language);
    const strictWiring = /\.(fungi|gate|wasm)$/i.test(f.path);
    const declaredTests = new Set(f.relations.testedBy.filter(t => t.basis === "DECLARED").map(t => t.target));
    const prodDependents = f.relations.dependents.filter((depPath) => {
      const node = byPath.get(depPath);
      return node && node.status !== "test" && !declaredTests.has(depPath) &&
        (!strictWiring || wiringSourceKind(node) === "production");
    });
    const testDependents = f.relations.dependents.filter((depPath) => {
      const node = byPath.get(depPath);
      return node && (node.status === "test" || (strictWiring && wiringSourceKind(node) === "test"));
    });

    if (isDoc) {
      f.wiring = "document";
    } else if (f.primaryCategory === "config" || f.primaryCategory === "self-correction") {
      f.wiring = "connected";
    } else if (f.status === "test") {
      f.wiring = f.relations.testsTarget.length > 0 ? "connected" : "entrypoint";
    } else if (f.primaryCategory === "entrypoint" || /(^|\/)(bin|cli|scripts?|tools|pages|app)\//i.test(f.path)) {
      f.wiring = prodDependents.length > 0 ? "connected" : "entrypoint";
    } else if (!isCode) {
      f.wiring = "connected";
    } else if (prodDependents.length > 0) {
      f.wiring = "connected";
    } else if (testDependents.length > 0 || f.relations.testedBy.length > 0) {
      f.wiring = "test-only";
    } else {
      f.wiring = "unwired";
    }
  }

  // 4. Category summary & edge counts
  const categoryCounts = {};
  const statusCounts = {};
  const wiringCounts = {};
  let totalEdges = 0;
  for (const f of files) {
    categoryCounts[f.primaryCategory] = (categoryCounts[f.primaryCategory] || 0) + 1;
    statusCounts[f.status] = (statusCounts[f.status] || 0) + 1;
    wiringCounts[f.wiring] = (wiringCounts[f.wiring] || 0) + 1;
    totalEdges += f.relations.dependencies.length + f.relations.testedBy.length + f.relations.docLinks.length;
  }

  for (const f of files) {
    totalEdges += (f.relations.loadedByHosts || []).length;
  }

  return {
    categoryCounts,
    statusCounts,
    wiringCounts,
    totalEdges,
    wasmTrace,
    docDrift,
  };
}
