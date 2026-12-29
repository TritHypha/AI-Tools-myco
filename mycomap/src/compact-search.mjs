// compact-search.mjs — Ranked, deduplicated search with short descriptions.
import * as path from "node:path";
import { expandSynonyms } from "./taxonomy.mjs";
import { archiveDirFor } from "./classifier.mjs";
import { matchesScope } from "./scope.mjs";
import { makeFilter } from "./gpu-runtime.mjs";
import { cleanText, describeHit } from "./describe.mjs";
import { isCachePath, secretSkipReason, SKIP_DIRS, toPosix } from "./security.mjs";

export const DEFAULT_SEARCH_LIMIT = 10;

const STOP = new Set(["a", "an", "and", "the", "of", "for", "to", "in", "on", "is"]);

function normalize(s) {
  return String(s ?? "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function singular(w) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

export function isInactiveFile(file) {
  const p = toPosix(file.path || "");
  if (file.status === "deprecated") return true;
  if (archiveDirFor(p)) return true;
  const dirs = p.split("/").slice(0, -1);
  return dirs.some((d) => /^(deprecated|legacy|retired|obsolete|old)$/i.test(d));
}

export function isExcludedFile(p) {
  const rel = toPosix(String(p || ""));
  if (!rel || rel.startsWith("/") || rel.split("/").includes("..")) return true;
  if (secretSkipReason(rel) || isCachePath(rel)) return true;
  return rel.split("/").slice(0, -1).some((s) => SKIP_DIRS.has(s.toLowerCase()));
}

function relationPath(r) {
  if (typeof r === "string") return r;
  if (r && typeof r === "object") return r.target || r.path || r.from || "";
  return "";
}

function relationList(arrays, max = 3) {
  const seen = new Set();
  for (const arr of arrays) {
    for (const r of arr || []) {
      const p = relationPath(r);
      if (p && !isExcludedFile(p)) seen.add(p);
    }
  }
  return { total: seen.size, files: [...seen].slice(0, max) };
}

function connections(file) {
  const r = file.relations || {};
  const out = {};
  const groups = {
    uses: [r.dependencies, r.compiledFrom, r.loadedWasm, r.testsTarget],
    usedBy: [r.dependents, r.loadedByHosts],
    tests: [r.testedBy],
    docs: [r.docLinks],
  };
  for (const [name, arrays] of Object.entries(groups)) {
    const list = relationList(arrays);
    if (list.total) out[name] = list;
  }
  return out;
}

function hasWord(text, term) {
  let i = text.indexOf(term);
  while (i !== -1) {
    const before = i === 0 ? " " : text[i - 1];
    const after = text[i + term.length] || " ";
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after)) return true;
    i = text.indexOf(term, i + 1);
  }
  return false;
}

function fieldScore(f, term, raw) {
  let score = 0;
  let via = "";
  const add = (n, label) => {
    if (n > score) {
      score = n;
      via = label;
    }
  };
  if (f.baseRaw.includes(raw) || (term && f.base.includes(term))) {
    add(term && hasWord(f.base, term) ? 60 : 45, "filename");
  }
  if (f.dirRaw.includes(raw) || (term && f.dir.includes(term))) {
    add(term && hasWord(f.dir, term) ? 30 : 22, "path");
  }
  if (f.symRaw.includes(raw) || (term && f.sym.includes(term))) {
    add(term && hasWord(f.sym, term) ? 40 : 32, "symbol");
  }
  if (f.headRaw.includes(raw) || (term && f.head.includes(term))) {
    add(term && f.title && f.title.includes(term) ? 42 : 28, "heading");
  }
  if (f.cat.includes(raw)) add(10, "category");
  if (f.ev.includes(raw)) add(8, "evidence");
  return { score, via };
}

function lazy(obj, key, fn) {
  Object.defineProperty(obj, key, {
    configurable: true,
    enumerable: true,
    get() {
      const value = fn();
      Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
      return value;
    },
  });
}

function prepare(file) {
  const p = toPosix(file.path);
  const slash = p.lastIndexOf("/");
  const base = p.slice(slash + 1);
  const dir = slash >= 0 ? p.slice(0, slash) : "";
  const symbols = (file.symbols || []).map((s) => s.name || "").join(" ");
  const headings = (file.headings || []).map((h) => h.text || "");
  const f = {
    p,
    pathRaw: p.toLowerCase(),
    baseRaw: base.toLowerCase(),
    dirRaw: dir.toLowerCase(),
    symRaw: symbols.toLowerCase(),
    headRaw: headings.join("\n").toLowerCase(),
    cat: [file.primaryCategory, ...(file.secondaryCategories || [])].join(" ").toLowerCase(),
    ev: (file.evidence || []).map((e) => e.signal || "").join("\n").toLowerCase(),
  };
  lazy(f, "base", () => normalize(base));
  lazy(f, "stem", () => normalize(base.replace(/\.[^.]+$/, "")));
  lazy(f, "dir", () => normalize(dir));
  lazy(f, "sym", () => normalize(symbols));
  lazy(f, "head", () => normalize(headings.join(" ")));
  lazy(f, "title", () => normalize(headings[0] || ""));
  return f;
}

function secondaryKind(file, f) {
  const p = f.pathRaw;
  if (/(^|\/)(evidence|receipts|snapshots|fixtures|golden|logs|transcripts)\//.test(p)) return "evidence";
  if (file.status === "test" || file.primaryCategory === "test" || /(^|\/)(tests?|__tests__)\//.test(p)) return "test";
  if (/(^|\/)(generated|results|vendor)\//.test(p) || /(^|[-_.])(receipt|results|lock)([-_.]|$)/.test(f.baseRaw)) return "generated";
  return null;
}

function queryPlan(query, opts) {
  const q = String(query || "").trim();
  const rawTerms = [...new Set(q.toLowerCase().split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
  const qNorm = normalize(q);
  let words = qNorm.split(" ").filter(Boolean);
  if (words.length > 1) {
    const meaningful = words.filter((w) => !STOP.has(w));
    if (meaningful.length) words = meaningful;
  }
  words = [...new Set(words)];

  const synonyms = new Map();
  if (opts.synonyms !== false && rawTerms.length) {
    const expanded = expandSynonyms([...new Set([...rawTerms, ...words])]);
    for (const [term, meta] of expanded) {
      if (meta.via !== "exact" && !words.includes(normalize(term))) {
        synonyms.set(term, { norm: normalize(term), origin: meta.origin });
      }
    }
  }

  const probes = [...new Set([
    ...words.map(singular),
    ...words,
    ...[...synonyms.keys()].filter((t) => t.length > 2),
  ])];
  const special = new Set(".*+?^$|()[]{}\\");
  const escapeRegex = (t) => [...t].map((c) => special.has(c) ? "\\" + c : c).join("");
  const directProbes = [...new Set([...words.map(singular), ...words])];
  const probePattern = directProbes.length ? new RegExp(directProbes.map(escapeRegex).join("|")) : null;
  const synonymTerms = [...synonyms.keys()].filter((t) => t.length > 2);
  const synonymGlobal = synonymTerms.length ? new RegExp(synonymTerms.map(escapeRegex).join("|"), "g") : null;
  const synonymPattern = synonyms.size
    ? new RegExp([...synonyms.keys()].filter((t) => t.length > 2).map(escapeRegex).join("|"))
    : null;
  return { q, rawTerms, qNorm, words, synonyms, probes, probePattern, synonymGlobal, synonymPattern };
}

function probeText(file) {
  let text = file.path;
  for (const sym of file.symbols || []) text += "\n" + (sym.name || "");
  for (const h of file.headings || []) text += "\n" + (h.text || "");
  for (const e of file.evidence || []) text += "\n" + (e.signal || "");
  return text + "\n" + (file.primaryCategory || "") + " " + (file.secondaryCategories || []).join(" ");
}

function passesProbe(file, probePattern, synonymGlobal) {
        const original = probeText(file);
        const text = original.toLowerCase();
        if (!probePattern || !probePattern.test(text)) {
          if (!synonymGlobal) return false;
          synonymGlobal.lastIndex = 0;
          let found = false;
          let match;
          while ((match = synonymGlobal.exec(text)) !== null) {
            const start = match.index;
            const end = start + match[0].length;
            const before = original[start - 1] || "";
            const after = original[end] || "";
            const left = !before || !/[a-z0-9]/i.test(before) ||
              (/[a-z]/.test(before) && /[A-Z]/.test(original[start]));
            const right = !after || !/[a-z0-9]/i.test(after) ||
              (/[a-z]/.test(original[end - 1]) && /[A-Z]/.test(after));
            if (left && right) { found = true; break; }
          }
          if (!found) return false;
        }
  return true;
}

/**
 * Build a per-target reducer that keeps only files which can match the query.
 * compactSearch gives identical results on the reduced targets.
 */
export async function candidateReducer(query, opts = {}, gpu = null, estimatedBytes = 0, batchBytes = 16 * 1024 * 1024, batchFiles = 2048) {
  const { rawTerms, probes, probePattern, synonymGlobal } = queryPlan(query, opts);
  let useGpu = false;
  if (gpu) useGpu = rawTerms.length && probes.length ? await gpu.prepare(makeFilter(probes, false), estimatedBytes) : (gpu.note("query has no literal terms; CPU filtering"), false);
  return async (target) => {
    if (!rawTerms.length || !Array.isArray(target.files)) return target;
    const files = target.files.filter((f) => f && typeof f.path === "string");
    const kept = [];
    for (let i = 0; i < files.length;) {
      let j = i;
      let mask = null;
      if (useGpu) {
        const recs = [];
        let bytes = 0;
        while (j < files.length && j - i < batchFiles && (j === i || bytes < batchBytes)) {
          const b = Buffer.from(probeText(files[j++]).toLowerCase(), "utf8");
          recs.push(b);
          bytes += b.length;
        }
        mask = await gpu.scan(recs);
        if (!mask) useGpu = false;
      } else j = Math.min(files.length, i + batchFiles);
      for (let k = i; k < j; k++) {
        if (mask && !mask[k - i]) continue;
        if (passesProbe(files[k], probePattern, synonymGlobal)) kept.push(files[k]);
      }
      i = j;
    }
    return { ...target, files: kept };
  };
}

export function compactSearch(loaded, query, opts = {}) {
  const { q, rawTerms, qNorm, words, synonyms, probePattern, synonymGlobal, synonymPattern } = queryPlan(query, opts);

  const includeArchives = Boolean(opts.includeArchives || opts.status === "deprecated");
  const wantsTests = opts.status === "test" || opts.category === "test" || words.some((w) => ["test", "tests", "spec", "fixture", "fixtures"].includes(w));
  const wantsEvidence = words.some((w) => ["evidence", "receipt", "receipts", "snapshot", "snapshots", "log", "logs", "transcript", "transcripts", "results"].includes(w));
  const wantsPlanned = opts.status === "planned";

  const targets = [...(loaded.targets || [])].filter((t) => t.status === "ok" && matchesScope(t, opts));
  const planeOrder = { X: 0, Z: 1, Y: 2 };
  targets.sort((a, b) => (planeOrder[a.plane] ?? 9) - (planeOrder[b.plane] ?? 9));

  const unique = new Map();
  const hidden = new Set();

  for (const target of targets) {
    for (const file of target.files || []) {
      if (!file || typeof file.path !== "string") continue;
      if (rawTerms.length && !passesProbe(file, probePattern, synonymGlobal)) continue;
      if (isExcludedFile(file.path)) continue;
      if (opts.category && file.primaryCategory !== opts.category && !(file.secondaryCategories || []).includes(opts.category)) continue;
      if (opts.status && file.status !== opts.status) continue;
      if (opts.wiring && file.wiring !== opts.wiring) continue;

      const key = toPosix(file.path);
      const f = prepare(file);
      const inactive = isInactiveFile(file);
      let score = 0;
      const matchedVia = new Set();

      if (!rawTerms.length) {
        score = 1;
        matchedVia.add("filter");
      } else {
        let matchedWords = 0;
        for (const w of words) {
          let m = fieldScore(f, w, w);
          const s = singular(w);
          if (s !== w) {
            const alt = fieldScore(f, s, s);
            if (alt.score * 0.9 > m.score) m = { score: alt.score * 0.9, via: alt.via };
          }
          if (m.score > 0) {
            matchedWords++;
            score += m.score;
            matchedVia.add(m.via);
          }
        }

        for (const raw of rawTerms) {
          if (raw !== normalize(raw) && f.pathRaw.includes(raw)) {
            score += 15;
            matchedVia.add("path");
          }
        }

        if (qNorm) {
          const lower = q.toLowerCase().replace(/\\/g, "/");
          if (f.pathRaw === lower || f.baseRaw === lower) score += 200;
          else if (f.stem === qNorm) score += 160;
          else if (words.length > 1 && f.base.includes(qNorm)) score += 80;
          else if (words.length > 1 && f.dir.includes(qNorm)) score += 55;
          else if (words.length > 1 && (f.sym.includes(qNorm) || f.head.includes(qNorm))) score += 45;
        }

        if (words.length > 1 && matchedWords > 0) {
          if (matchedWords === words.length) score += 40 * words.length;
          else score *= 0.35 + 0.65 * (matchedWords / words.length) ** 2;
        }

        let synScore = 0;
        if (synonymPattern && (words.length === 1 || matchedWords > 0 || synonymPattern.test(f.pathRaw))) {
          for (const [term, meta] of synonyms) {
            // Synonyms must match whole words; "sign" must not match "signal".
            if (term.length <= 2) continue;
            if (f.baseRaw.includes(term) && hasWord(f.base, meta.norm)) synScore = Math.max(synScore, 12);
            else if (
              (f.dirRaw.includes(term) && hasWord(f.dir, meta.norm)) ||
              (f.symRaw.includes(term) && hasWord(f.sym, meta.norm)) ||
              (f.headRaw.includes(term) && hasWord(f.head, meta.norm))
            ) synScore = Math.max(synScore, 8);
            else if (f.cat.includes(term) && hasWord(f.cat, term)) synScore = Math.max(synScore, 4);
            if (synScore === 12) break;
          }
        }
        if (synScore) {
          score += synScore;
          matchedVia.add("synonym");
        }
        if (score <= 0) continue;
      }

      if (inactive && !includeArchives) {
        hidden.add(key);
        continue;
      }

      const secondary = secondaryKind(file, f);
      if (secondary === "test" && !wantsTests) score *= 0.55;
      else if ((secondary === "evidence" || secondary === "generated") && !wantsEvidence) score *= 0.35;
      else if (secondary === "test" && wantsTests) score *= 1.1;

      if (file.status === "planned" && !wantsPlanned) score *= 0.75;
      if (inactive) score *= 0.4;

      if (file.wiring === "connected" || file.wiring === "entrypoint") score *= 1.12;
      else if (file.wiring === "unwired" || file.wiring === "test-only") score *= 0.9;

      const dependents = (file.relations?.dependents || []).length + (file.relations?.loadedByHosts || []).length;
      score += Math.min(12, Math.log2(1 + dependents) * 2.5);

      if (/^(readme|ai_index|index)(\.[^.]+)?$/i.test(f.baseRaw)) score *= 1.15;
      const depth = key.split("/").length - 1;
      score -= Math.min(8, depth * 0.6);
      if (target.plane !== "X") score -= 1;

      const previous = unique.get(key);
      const entry = { file, target, score: Math.round(score * 10) / 10, matchedVia: [...matchedVia], inactive };
      if (!previous) {
        unique.set(key, { ...entry, alsoIn: [] });
      } else {
        // Targets are ordered with the current working tree first.
        previous.alsoIn.push(target);
      }
    }
  }

  const ranked = [...unique.values()];
  ranked.sort((a, b) =>
    Number(a.inactive) - Number(b.inactive) ||
    b.score - a.score ||
    a.file.path.length - b.file.path.length ||
    (a.file.path < b.file.path ? -1 : a.file.path > b.file.path ? 1 : 0)
  );
  for (const key of unique.keys()) hidden.delete(key);

  const limit = opts.limit === undefined ? DEFAULT_SEARCH_LIMIT : opts.limit;
  if (!Number.isInteger(limit) || limit < 1) throw new Error("--limit must be a positive integer");
  const selected = ranked.slice(0, limit);
  return {
    query: q,
    totalHits: ranked.length,
    hiddenArchived: hidden.size,
    truncated: ranked.length > selected.length,
    selected,
  };
}

export async function describeResults(root, result, loaded, opts = {}) {
  const hits = await Promise.all(result.selected.map(async ({ file, target, score, matchedVia, inactive, alsoIn }) => {
    const location = {
      plane: target.plane,
      worktree: target.plane === "X" ? path.resolve(root) : target.worktree,
      commit: target.commit,
    };
    const desc = await describeHit(path.resolve(root), location, file);
    const hit = {
      path: cleanPath(file.path),
      description: cleanText(desc.description, 140),
      descriptionBasis: desc.descriptionBasis,
      category: file.primaryCategory,
    };
    if (inactive) hit.status = "deprecated";
    else if (file.status === "planned") hit.status = "planned";
    if (file.uncommitted) hit.uncommitted = true;
    if (target.plane !== "X" || opts.showLocation) {
      hit.plane = target.plane;
      if (target.branch) hit.branch = cleanPath(target.branch);
      if (target.plane === "Z" && target.worktree) hit.worktree = cleanPath(path.basename(target.worktree));
    }
    if (alsoIn.length) hit.alsoIn = alsoIn.length;
    const c = connections(file);
    if (Object.keys(c).length) hit.connections = c;
    if (opts.verbose) {
      hit.score = score;
      hit.matchedVia = matchedVia;
      hit.status = file.status;
      hit.wiring = file.wiring;
      hit.commit = target.commit;
      hit.plane = target.plane;
    }
    return hit;
  }));

  const out = {
    query: result.query,
    totalHits: result.totalHits,
    shown: hits.length,
    truncated: result.truncated,
    hiddenArchived: result.hiddenArchived,
    freshness: loaded.freshness || { stale: null, refreshed: false },
    hits,
  };
  return out;
}

export function cleanPath(value) {
  return String(value ?? "").replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");
}

function shortRelation(p, from) {
  const a = path.posix.dirname(from);
  const b = path.posix.dirname(p);
  return cleanPath(a === b ? path.posix.basename(p) : p);
}

export function formatCompactResults(res) {
  const parts = [];
  parts.push(res.totalHits + " file(s) for '" + cleanPath(res.query) + "'" +
    (res.truncated ? ", showing " + res.hits.length : "") +
    (res.hiddenArchived ? "; " + res.hiddenArchived + " archived/deprecated hidden (--include-archives)" : ""));
  for (const h of res.hits) {
    const flags = [];
    if (h.status && (h.status === "deprecated" || h.status === "planned" || h.score !== undefined)) flags.push(h.status);
    if (h.uncommitted) flags.push("uncommitted");
    if (h.plane && h.plane !== "X") {
      flags.push(h.plane + ":" + (h.plane === "Z" ? (h.worktree || h.branch || "-") : (h.branch || "-")));
    }
    if (h.alsoIn) flags.push("+" + h.alsoIn + " other location(s)");
    parts.push(h.path + (flags.length ? " [" + flags.join(", ") + "]" : ""));
    parts.push("  " + (h.descriptionBasis === "INFERRED" ? "~ " : "") + h.description);
    if (h.connections) {
      const labels = { uses: "uses", usedBy: "used by", tests: "tests", docs: "docs" };
      const groups = [];
      for (const [k, v] of Object.entries(h.connections)) {
        const shown = v.files.slice(0, 2).map((p) => {
          const s = shortRelation(p, h.path);
          return s.length > 70 ? "…" + s.slice(-69) : s;
        });
        groups.push(labels[k] + " " + shown.join(", ") + (v.total > shown.length ? " (+" + (v.total - shown.length) + ")" : ""));
      }
      parts.push("  " + groups.slice(0, 3).join("; "));
    }
    if (h.score !== undefined) {
      parts.push("  score=" + h.score + "; " + h.category + "; " + h.wiring + "; via " + h.matchedVia.join(",") + "; commit=" + (h.commit || "-"));
    }
  }
  return parts.join("\n");
}
