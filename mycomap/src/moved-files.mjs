// moved-files.mjs — Infer moved folders from shared relative paths, even when
// file contents changed. Uses only existing index metadata.
import * as path from "node:path";

const GENERIC = new Set([
  "readme.md", "readme", "index.ts", "index.js", "index.mjs", "index.tsx", "index.jsx",
  "index.fungi", "package.json", "package-lock.json", "tsconfig.json", "license",
  "license.md", "license.txt", ".gitignore", ".gitattributes", "todo.md", "changelog.md",
  "main.ts", "main.js", "main.mjs", "__init__.py", "cargo.toml", "mod.rs",
]);

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const sameContent = (a, b) => Boolean(a.sha256 && b.sha256 && a.sha256 === b.sha256);

function groupBy(files, key) {
  const m = new Map();
  for (const f of files) {
    const k = key(f);
    if (!k) continue;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(f);
  }
  return m;
}

/**
 * Detect inferred moves between files that exist on only one side.
 * A source folder may split across several destination folders.
 */
export function detectMoves(filesA, filesB) {
  const byBase = groupBy(filesB, (f) => path.posix.basename(f.path));
  const candidates = new Map();

  for (const a of filesA) {
    const ap = a.path.split("/");
    const matches = byBase.get(ap[ap.length - 1]) || [];
    for (const b of matches) {
      const bp = b.path.split("/");
      let common = 0;
      while (common < ap.length && common < bp.length &&
             ap[ap.length - 1 - common] === bp[bp.length - 1 - common]) common++;
      // Register the broadest alignment and every more specific directory alignment.
      for (let k = 1; k <= common; k++) {
        if (k >= ap.length || k >= bp.length) continue;
        const from = ap.slice(0, ap.length - k).join("/");
        const to = bp.slice(0, bp.length - k).join("/");
        if (from === to) continue;
        const key = from + "\0" + to;
        let c = candidates.get(key);
        if (!c) {
          c = { from, to, pairs: [], distinctive: 0, identical: 0 };
          candidates.set(key, c);
        }
        c.pairs.push([a, b]);
        if (k >= 2 || !GENERIC.has(ap[ap.length - 1].toLowerCase())) c.distinctive++;
        if (sameContent(a, b)) c.identical++;
      }
    }
  }

  // Count unmatched files under each directory to measure coverage.
  function directoryCounts(files) {
    const counts = new Map();
    for (const f of files) {
      const parts = f.path.split("/");
      for (let i = 1; i < parts.length; i++) {
        const d = parts.slice(0, i).join("/");
        counts.set(d, (counts.get(d) || 0) + 1);
      }
    }
    return counts;
  }
  const countA = directoryCounts(filesA);
  const countB = directoryCounts(filesB);

  const accepted = [];
  for (const c of candidates.values()) {
    const n = c.pairs.length;
    if (n < 2) continue;
    const coverageA = n / countA.get(c.from);
    const coverageB = n / countB.get(c.to);
    // Require a meaningful share of at least one side; destination folders may
    // also contain many newly added files.
    if (Math.max(coverageA, coverageB) < 0.5 && coverageA + coverageB < 0.6) continue;
    if (c.distinctive < 2 && c.identical < 1) continue;
    accepted.push(c);
  }

  // Prefer mappings with the most supporting files. For equal support, prefer
  // the broader folder mapping, then deterministic lexical order.
  accepted.sort((x, y) =>
    y.pairs.length - x.pairs.length ||
    y.identical - x.identical ||
    (x.from.split("/").length + x.to.split("/").length) -
      (y.from.split("/").length + y.to.split("/").length) ||
    cmp(x.from, y.from) || cmp(x.to, y.to));

  // Detect competing mappings before assigning files. A file pair is ambiguous
  // when another mapping offers an equally supported alternative.
  const alternativesA = new Map();
  const alternativesB = new Map();
  function addAlt(m, key, other, c) {
    if (!m.has(key)) m.set(key, new Map());
    const inner = m.get(key);
    const prev = inner.get(other);
    if (!prev || c.pairs.length > prev.pairs.length) inner.set(other, c);
  }
  for (const c of accepted) {
    for (const [a, b] of c.pairs) {
      addAlt(alternativesA, a.path, b.path, c);
      addAlt(alternativesB, b.path, a.path, c);
    }
  }

  const usedA = new Set();
  const usedB = new Set();
  const moved = [];
  const folders = new Map();
  const ambiguous = new Map();

  function record(a, b, folder) {
    usedA.add(a.path);
    usedB.add(b.path);
    const contentChanged = a.sha256 && b.sha256 ? a.sha256 !== b.sha256 : null;
    moved.push({
      from: a.path,
      to: b.path,
      basis: "INFERRED",
      reason: folder ? "folder-relative-path" : "unique-identical-content",
      contentChanged,
      categoryA: a.primaryCategory,
      categoryB: b.primaryCategory,
      statusA: a.status,
      statusB: b.status,
      wiringA: a.wiring,
      wiringB: b.wiring,
      ...(folder ? { folderFrom: folder.from, folderTo: folder.to } : {}),
    });
  }

  function strength(c, a, b) {
    return [c.pairs.length, sameContent(a, b) ? 1 : 0];
  }

  function isAmbiguous(a, b, c) {
    const mine = strength(c, a, b);
    const check = (alts, otherPath, reverse) => {
      if (!alts) return [];
      const out = [];
      for (const [other, oc] of alts) {
        if (other === otherPath) continue;
        const oa = reverse ? fileA.get(other) : a;
        const ob = reverse ? b : fileB.get(other);
        const s = strength(oc, oa, ob);
        if (s[0] > mine[0] || (s[0] === mine[0] && s[1] >= mine[1])) out.push(other);
      }
      return out;
    };
    const to = check(alternativesA.get(a.path), b.path, false);
    const from = check(alternativesB.get(b.path), a.path, true);
    return { to, from };
  }

  const fileA = new Map(filesA.map((f) => [f.path, f]));
  const fileB = new Map(filesB.map((f) => [f.path, f]));

  for (const c of accepted) {
    for (const [a, b] of c.pairs) {
      if (usedA.has(a.path) || usedB.has(b.path)) continue;
      const amb = isAmbiguous(a, b, c);
      if (amb.to.length || amb.from.length) {
        if (amb.to.length) {
          ambiguous.set(a.path, {
            from: a.path,
            candidates: [b.path, ...amb.to].sort(cmp),
          });
        }
        continue;
      }
      // Fold this pair into an already selected broader mapping when consistent.
      let folder = c;
      for (const f of folders.values()) {
        if ((c.from === f.from || c.from.startsWith(f.from + "/")) &&
            (c.to === f.to || c.to.startsWith(f.to + "/"))) {
          const ra = c.from.slice(f.from.length);
          const rb = c.to.slice(f.to.length);
          if (ra === rb) { folder = f; break; }
        }
      }
      const key = folder.from + "\0" + folder.to;
      let entry = folders.get(key);
      if (!entry) {
        entry = { from: folder.from, to: folder.to, basis: "INFERRED", files: 0, identical: 0, changed: 0, unknownContent: 0 };
        folders.set(key, entry);
      }
      record(a, b, entry);
      entry.files++;
      if (!a.sha256 || !b.sha256) entry.unknownContent++;
      else if (a.sha256 === b.sha256) entry.identical++;
      else entry.changed++;
    }
  }

  // Individual renamed files: only unique identical content is sufficient.
  const restA = filesA.filter((f) => !usedA.has(f.path));
  const restB = filesB.filter((f) => !usedB.has(f.path));
  const hashA = groupBy(restA, (f) => f.sha256);
  const hashB = groupBy(restB, (f) => f.sha256);
  for (const [h, xs] of hashA) {
    const ys = hashB.get(h);
    if (xs.length !== 1 || !ys || ys.length !== 1) continue;
    if (ambiguous.has(xs[0].path)) continue;
    record(xs[0], ys[0], null);
  }

  moved.sort((x, y) => cmp(x.from, y.from) || cmp(x.to, y.to));
  const movedFolders = [...folders.values()].sort((x, y) => y.files - x.files || cmp(x.from, y.from) || cmp(x.to, y.to));
  return {
    movedFolders,
    moved,
    ambiguousMoves: [...ambiguous.values()].filter((x) => !usedA.has(x.from)).sort((x, y) => cmp(x.from, y.from)),
  };
}
