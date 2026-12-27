// search.mjs — Synonym-aware search across X (working tree), Y (branches),
// and Z (worktrees, including uncommitted files), labeling each hit with
// plane, branch, worktree, commit, uncommitted flag, and onlyInTarget flag.

import { expandSynonyms } from "./taxonomy.mjs";

export function searchIndex(loaded, query, opts = {}) {
  const { manifest, targets } = loaded;
  const rawTerms = (query || "")
    .split(/[\s,]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const useSynonyms = opts.synonyms !== false;
  const expanded = useSynonyms
    ? expandSynonyms(rawTerms)
    : new Map(rawTerms.map((t) => [t, { via: "exact", origin: t }]));

  const primaryTarget =
    targets.find((t) => t.plane === "Y" && t.branch === manifest.primaryBranch) ||
    targets.find((t) => t.plane === "X");
  const primaryPaths = new Set((primaryTarget?.files || []).map((f) => f.path));
  const primarySymbols = new Set();
  for (const f of primaryTarget?.files || []) {
    for (const s of f.symbols || []) primarySymbols.add(s.name.toLowerCase());
  }

  const hits = [];

  for (const target of targets) {
    if (target.status !== "ok") continue;
    if (opts.plane && target.plane.toUpperCase() !== opts.plane.toUpperCase()) continue;
    if (opts.branch && (target.branch || "").toLowerCase() !== opts.branch.toLowerCase()) continue;
    if (opts.worktree && !(target.worktree || "").toLowerCase().includes(opts.worktree.toLowerCase())) continue;

    for (const file of target.files || []) {
      if (opts.category && file.primaryCategory !== opts.category && !(file.secondaryCategories || []).includes(opts.category)) {
        continue;
      }
      if (opts.status && file.status !== opts.status) continue;
      if (opts.wiring && file.wiring !== opts.wiring) continue;

      if (rawTerms.length === 0) {
        hits.push(makeHit(target, file, 1, ["filter"], [], primaryPaths, primarySymbols));
        continue;
      }

      const pathLower = file.path.toLowerCase();
      const catLower = [file.primaryCategory, ...(file.secondaryCategories || [])].join(" ").toLowerCase();
      const symNames = (file.symbols || []).map((s) => s.name);
      const headingTexts = (file.headings || []).map((h) => h.text);
      const evidenceSignals = (file.evidence || []).map((e) => e.signal);

      let score = 0;
      const matchedVia = new Set();
      const matchedOn = [];

      for (const [term, meta] of expanded) {
        const isExact = meta.via === "exact";
        const boost = isExact ? 3 : 1;

        if (pathLower.includes(term)) {
          score += 4 * boost;
          matchedVia.add(meta.via);
          if (matchedOn.length < 6) matchedOn.push("path:" + term);
        }
        if (catLower.includes(term)) {
          score += 3 * boost;
          matchedVia.add(meta.via);
          if (matchedOn.length < 6) matchedOn.push("category:" + term);
        }
        for (const sn of symNames) {
          if (sn.toLowerCase().includes(term)) {
            score += 4 * boost;
            matchedVia.add(meta.via);
            if (matchedOn.length < 6) matchedOn.push("symbol:" + sn);
            break;
          }
        }
        for (const h of headingTexts) {
          if (h.toLowerCase().includes(term)) {
            score += 2 * boost;
            matchedVia.add(meta.via);
            if (matchedOn.length < 6) matchedOn.push("heading:" + h.slice(0, 60));
            break;
          }
        }
        for (const ev of evidenceSignals) {
          if (ev.toLowerCase().includes(term)) {
            score += 2 * boost;
            matchedVia.add(meta.via);
            if (matchedOn.length < 6) matchedOn.push("evidence:" + ev.slice(0, 60));
            break;
          }
        }
      }

      if (score > 0) {
        hits.push(makeHit(target, file, score, [...matchedVia], matchedOn, primaryPaths, primarySymbols));
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path));
  const limit = opts.limit || 100;
  return {
    query,
    expandedTerms: [...expanded.keys()],
    totalHits: hits.length,
    truncated: hits.length > limit,
    hits: hits.slice(0, limit),
  };
}

function makeHit(target, file, score, matchedVia, matchedOn, primaryPaths, primarySymbols) {
  const missingFromPrimary = !primaryPaths.has(file.path);
  const newSymbolsNotInPrimary = (file.symbols || [])
    .map((s) => s.name)
    .filter((n) => !primarySymbols.has(n.toLowerCase()))
    .slice(0, 5);

  return {
    score,
    plane: target.plane,
    kind: target.kind,
    targetName: target.name,
    branch: target.branch,
    worktree: target.worktree,
    commit: target.commit,
    uncommitted: Boolean(file.uncommitted),
    onlyInTarget: missingFromPrimary,
    path: file.path,
    primaryCategory: file.primaryCategory,
    secondaryCategories: file.secondaryCategories,
    confidence: file.confidence,
    basis: file.basis,
    status: file.status,
    wiring: file.wiring,
    matchedVia,
    matchedOn,
    newSymbolsNotInPrimary,
    evidence: (file.evidence || []).slice(0, 4),
    relations: {
      dependencies: (file.relations?.dependencies || []).length,
      dependents: (file.relations?.dependents || []).length,
      testedBy: (file.relations?.testedBy || []).length,
    },
  };
}
