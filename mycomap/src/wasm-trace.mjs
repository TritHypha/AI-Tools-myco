// wasm-trace.mjs — Trace host .mjs/.js/.ts loading of compiled .wasm artifacts back to
// the .fungi source they were compiled from, so used .fungi modules are not "unwired".
//
// Mapping .wasm -> .fungi, strongest evidence first:
//   1. ASSERTED: a manifest (*.json) or build script that names both the .wasm and .fungi file(s).
//   2. INFERRED: same normalized stem (hyphen/underscore/case-insensitive), choosing the
//      candidate sharing the longest directory prefix with the .wasm when several match.
// If neither yields a unique answer, no link is made (zero-trust: never guess).

import * as path from "node:path";

function normStem(p) {
  const base = path.posix.basename(p).toLowerCase();
  return base.replace(/\.(wasm|fungi)$/, "").replace(/_/g, "-");
}

function dirOf(p) {
  return path.posix.dirname(p);
}

function commonPrefixSegments(a, b) {
  const as = a.split("/");
  const bs = b.split("/");
  let n = 0;
  while (n < as.length && n < bs.length && as[n] === bs[n]) n++;
  return n;
}

function resolveRelative(fromPosix, ref, set) {
  const clean = ref.replace(/\\/g, "/").replace(/^file:\/\//, "");
  const dir = dirOf(fromPosix);
  const cands = [];
  if (clean.startsWith(".")) {
    cands.push(path.posix.normalize(path.posix.join(dir, clean)));
  } else {
    cands.push(path.posix.normalize(clean.replace(/^\//, "")));
    cands.push(path.posix.normalize(path.posix.join(dir, clean)));
  }
  for (const c of cands) if (set.has(c)) return c;
  return null;
}

function nearestByBasename(fromPosix, ref, paths, set) {
  const base = path.posix.basename(ref.replace(/\\/g, "/")).toLowerCase();
  const matches = paths.filter((p) => path.posix.basename(p).toLowerCase() === base);
  if (matches.length === 1) return matches[0];
  if (matches.length === 0) return null;
  // Prefer a match inside the loader's own package (longest shared prefix), if unique.
  const scored = matches
    .map((m) => ({ m, s: commonPrefixSegments(dirOf(fromPosix), dirOf(m)) }))
    .sort((a, b) => b.s - a.s);
  if (scored.length > 1 && scored[0].s === scored[1].s) return null;
  return scored[0].m;
}

export function traceWasmToFungi(files) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const wasmPaths = files.filter((f) => f.path.toLowerCase().endsWith(".wasm")).map((f) => f.path);
  const wasmSet = new Set(wasmPaths);
  const fungiPaths = files.filter((f) => f.path.toLowerCase().endsWith(".fungi")).map((f) => f.path);
  const fungiSet = new Set(fungiPaths);
  const fungiByStem = new Map();
  for (const f of fungiPaths) {
    const s = normStem(f);
    if (!fungiByStem.has(s)) fungiByStem.set(s, []);
    fungiByStem.get(s).push(f);
  }

  // 1. Asserted mappings from manifests / build scripts that name both artifacts.
  const asserted = new Map(); // wasm path -> Set(fungi paths)
  for (const f of files) {
    const wrefs = f.wasmRefs || [];
    const frefs = f.fungiRefs || [];
    if (wrefs.length === 0 || frefs.length === 0) continue;
    if (f.language === "wasm") continue;
    // Only build metadata may assert a mapping. Tests and hosts often pass placeholder
    // names such as "kernel.fungi" to the parser, which are not sources of the .wasm.
    const metaBase = path.posix.basename(f.path).toLowerCase();
    const isBuildMeta = /manifest/.test(metaBase) || (f.language === "javascript" && /^build[-_.]/.test(metaBase));
    if (!isBuildMeta) continue;
    const resolvedWasm = [];
    for (const w of wrefs) {
      const r = resolveRelative(f.path, w.ref, wasmSet) || nearestByBasename(f.path, w.ref, wasmPaths, wasmSet);
      if (r) resolvedWasm.push(r);
    }
    const resolvedFungi = [];
    for (const s of frefs) {
      let r = resolveRelative(f.path, s.ref, fungiSet);
      if (!r) {
        // Manifest paths are often relative to the package root (parent of wasm/ or of the manifest dir).
        const clean = s.ref.replace(/\\/g, "/");
        const parent = dirOf(dirOf(f.path));
        const c = path.posix.normalize(path.posix.join(parent, clean));
        if (fungiSet.has(c)) r = c;
      }
      if (!r) r = nearestByBasename(f.path, s.ref, fungiPaths, fungiSet);
      if (r) resolvedFungi.push(r);
    }
    // Only trust a metadata file that ties exactly one wasm artifact to its source(s);
    // multi-artifact manifests list many pairs and cannot be paired reliably by listing alone.
    const uniqW = [...new Set(resolvedWasm)];
    if (uniqW.length === 1) {
      // Keep only sources whose stem matches the artifact, or sources imported by such a
      // stem-matched source (compiled-in dependencies). Anything else is not evidence.
      const wStem = normStem(uniqW[0]);
      const matched = resolvedFungi.filter((r) => normStem(r) === wStem);
      if (matched.length === 0) continue;
      const allowed = new Set(matched);
      for (const m of matched) {
        const mn = byPath.get(m);
        for (const imp of (mn && mn.imports) || []) {
          if (imp.kind !== "local") continue;
          const dep = resolveRelative(m, imp.specifier, fungiSet);
          if (dep) allowed.add(dep);
        }
      }
      for (let i = resolvedFungi.length - 1; i >= 0; i--) if (!allowed.has(resolvedFungi[i])) resolvedFungi.splice(i, 1);
    }
    if (uniqW.length !== 1 || resolvedFungi.length === 0) continue;
    const w = uniqW[0];
    if (!asserted.has(w)) asserted.set(w, new Set());
    for (const r of resolvedFungi) asserted.get(w).add(r);
  }

  const wasmSources = new Map(); // wasm -> { sources: [], basis }
  for (const w of wasmPaths) {
    const a = asserted.get(w);
    if (a && a.size > 0 && a.size <= 6) {
      wasmSources.set(w, { sources: [...a], basis: "ASSERTED" });
      continue;
    }
    const cands = fungiByStem.get(normStem(w)) || [];
    if (cands.length === 1) {
      wasmSources.set(w, { sources: [cands[0]], basis: "INFERRED" });
    } else if (cands.length > 1) {
      const scored = cands
        .map((c) => ({ c, s: commonPrefixSegments(dirOf(w), dirOf(c)) }))
        .sort((x, y) => y.s - x.s);
      if (scored[0].s > scored[1].s && scored[0].s >= 1) {
        wasmSources.set(w, { sources: [scored[0].c], basis: "INFERRED" });
      }
    }
  }

  // 2. Host loaders -> wasm -> fungi
  let links = 0;
  for (const f of files) {
    f.relations.loadedWasm = [];
    f.relations.compiledFrom = [];
    f.relations.compiledTo = [];
    f.relations.loadedByHosts = [];
  }
  for (const w of wasmPaths) {
    const node = byPath.get(w);
    const src = wasmSources.get(w);
    if (!node || !src) continue;
    for (const s of src.sources) {
      node.relations.compiledFrom.push({ target: s, basis: src.basis });
      const sn = byPath.get(s);
      if (sn) sn.relations.compiledTo.push({ target: w, basis: src.basis });
    }
  }

  for (const f of files) {
    if (!f.wasmRefs || f.wasmRefs.length === 0) continue;
    if (f.path.toLowerCase().endsWith(".wasm")) continue;
    const isLoader = ["javascript", "typescript", "tsx", "jsx"].includes(f.language);
    if (!isLoader) continue;
    for (const ref of f.wasmRefs) {
      let w = null;
      if (ref.kind === "loader-name") {
        // loadWasm("name"): look in sibling/child wasm dirs of the loader's package first.
        const base = ref.ref.toLowerCase();
        const pkg = dirOf(dirOf(f.path));
        const local = wasmPaths.filter((p) => path.posix.basename(p).toLowerCase() === base && (p.startsWith(pkg + "/") || dirOf(p) === dirOf(f.path)));
        if (local.length === 1) w = local[0];
        else w = nearestByBasename(f.path, ref.ref, wasmPaths, wasmSet);
      } else {
        w = resolveRelative(f.path, ref.ref, wasmSet);
        if (!w && !ref.ref.includes("/") && !ref.ref.includes("\\")) {
          w = nearestByBasename(f.path, ref.ref, wasmPaths, wasmSet);
        }
      }
      if (!w) continue;
      if (!f.relations.loadedWasm.some((x) => x.target === w)) {
        f.relations.loadedWasm.push({ target: w, basis: "ASSERTED", line: ref.line });
        const wn = byPath.get(w);
        if (wn && !wn.relations.dependents.includes(f.path)) wn.relations.dependents.push(f.path);
      }
      const src = wasmSources.get(w);
      if (!src) continue;
      for (const s of src.sources) {
        if (s === f.path) continue;
        const sn = byPath.get(s);
        if (!sn) continue;
        if (!f.relations.dependencies.some((d) => d.target === s && d.via)) {
          f.relations.dependencies.push({ target: s, basis: src.basis, via: w });
          links++;
        }
        if (!sn.relations.dependents.includes(f.path)) sn.relations.dependents.push(f.path);
        if (!sn.relations.loadedByHosts.some((x) => x.target === f.path)) {
          sn.relations.loadedByHosts.push({ target: f.path, via: w, basis: src.basis });
        }
        if (f.status === "test" && !sn.relations.testedBy.some((t) => t.target === f.path)) {
          sn.relations.testedBy.push({ target: f.path, basis: src.basis });
        }
      }
    }
  }
  return { links, mappedWasm: wasmSources.size, wasmArtifacts: wasmPaths.length };
}
