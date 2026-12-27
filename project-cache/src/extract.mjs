// Deterministic extraction of functions, Fungi rules and cross-project interfaces.
import * as path from "node:path";
import { LANG, extract as docExtract, isTestPath } from "../../docgen/src/extract.mjs";
import { clean, containsSecret } from "./safety.mjs";

export const KINDS = ["function", "syntax", "security", "gir", "cross-project"];
const GIR = /\bgir(?:[\s_.-]*v?\d+[a-z]?)?\b|GIR_V?\d|GIR[A-Z_]|[a-z]Gir(?:V?\d|[A-Z_]|\b)/i;
const FUNGI = /fungi/i;
const SECURITY = /\b(?:zero[- ]trust|fail(?:s|ed)?[- ]closed|deny|denied|must not|must never|never|untrusted|unauthori[sz]ed|authori[sz]ation|authorisation|capability|capabilities|taint(?:ed)?|secret(?:s)?|signature(?:s)?|verify|verification|reject(?:s|ed)?|security|sandbox|forbid(?:den)?)\b/i;
const RULE = /\b(?:must|must not|never|always|only|required|requires|deny|denies|reject|rejects|refuse|refuses|fail[- ]closed|forbidden|shall|cannot|do not)\b/i;
const SYNTAX = /\b(?:syntax|grammar|keyword|declaration|declare|flow|contract|effects?|import|export|type|return|module|fn|function|pure|let|match)\b/i;
const EXCHANGE = /\b(?:import|export|emit|encode|decode|seriali[sz]e|deseriali[sz]e|schema|version|adapter|consume|produce|producer|consumer|send|receive|load|read|write|pass|exchange|bundle|lower|validate|accept|reject|input|output)\w*/i;
const PROJECT_RE = {
  Galerina: /\bgalerina\b/i,
  SLIDE: /\bSLIDE\b|(?:^|[\s/_.-])slide(?:$|[\s/_.-])/,
  "lyth-weaver": /\blyth(?:[-_ ]?weaver)?\b/i,
};

export function supported(rel) {
  const ext = path.posix.extname(rel).toLowerCase();
  if (LANG.has(ext)) return true;
  if (ext === ".json") return /(?:gir|fungi|schema|contract)/i.test(rel) && !/(?:package-lock|\.mutations)\.json$/i.test(rel);
  return ext === ".gir";
}

function mentions(project, text) {
  return Object.keys(PROJECT_RE).filter((p) => p !== project && PROJECT_RE[p].test(text));
}

function priority(rel) {
  const p = rel.toLowerCase();
  let n = 0;
  if (p.startsWith("docs/language/fungi/")) n += 12;
  if (/(^|\/)(security|agents|readme|architecture)\.md$/.test(p)) n += 6;
  if (/(^|\/)(contracts|governance|specs?|security)\//.test(p)) n += 4;
  if (/(syntax|grammar|language)/.test(p)) n += 3;
  if (/(superpowers|reports|reviews|history|changelog|todo)/.test(p)) n -= 5;
  if (isTestPath(rel) || /(^|\/)(tests?|fixtures|examples)\//.test(p)) n -= 6;
  return n;
}

export function extractFile(project, rel, input) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const ext = path.posix.extname(rel).toLowerCase();
  const language = LANG.get(ext) || "json";
  const lines = text.split("\n");
  const entries = [];
  const seen = new Set();
  const base = priority(rel);
  const add = (kind, line, name, value, weight = 0) => {
    const n = clean(name, 120), v = clean(value, 260);
    if (!v || containsSecret(n + " " + v)) return;
    const key = kind + ":" + line + ":" + n;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ kind, line, name: n, text: v, weight: base + weight });
  };

  const doc = LANG.has(ext) ? docExtract(rel, text) : null;
  if (doc) {
    for (const f of doc.functions) {
      const sig = f.name + "(" + f.inputs.join(", ") + ")" + (f.output ? " -> " + f.output : "");
      const desc = f.intent || f.doc || "";
      const effects = f.effects ? " [effects: " + f.effects + "]" : "";
      add("function", f.line, f.name, sig + effects + (desc ? " — " + desc : ""), f.exported ? 3 : 0);
    }
  }

  const markdown = language === "markdown";
  const fungiDoc = markdown && (FUNGI.test(rel) || FUNGI.test(text.slice(0, 2000)));
  const girFile = GIR.test(rel);
  const candidates = [];
  let heading = "";
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.length > 4000) continue;
    const line = raw.trim();
    if (!line || line.length < 4) continue;
    if (markdown && (line.startsWith("\x60\x60\x60") || line.startsWith("~~~"))) { fence = !fence; continue; }
    const h = markdown ? /^#{1,6}\s+(.+)$/.exec(line) : null;
    if (h) heading = h[1];
    const context = line + " " + heading;
    const others = mentions(project, line);
    const isGir = GIR.test(line) || (girFile && EXCHANGE.test(line) && /["']?(?:schema|version|format|producer|consumer)["']?\s*[:=]/i.test(line));
    let kind = null, score = 0;
    if (isGir) {
      kind = "gir";
      score = 4 + (/(?:gir[\s_.-]*v?2|v2[\s_.-]*gir)/i.test(line) ? 4 : 0) + (EXCHANGE.test(line) ? 2 : 0) + (others.length ? 3 : 0);
    } else if (others.length && (markdown || /^\s*(?:import|export|\/\/|\*|\/\*)/.test(line) || EXCHANGE.test(line))) {
      kind = "cross-project";
      score = 2 + others.length + (EXCHANGE.test(line) ? 2 : 0);
    } else if (markdown && fungiDoc && (FUNGI.test(rel) || FUNGI.test(context)) && SYNTAX.test(context)) {
      kind = "syntax";
      score = 2 + (fence ? 2 : 0) + (RULE.test(line) ? 1 : 0) + (FUNGI.test(line) ? 1 : 0);
    } else if (markdown && SECURITY.test(context) && RULE.test(line)) {
      kind = "security";
      score = 2 + (/zero[- ]trust|fail[- ]closed|untrusted|deny/i.test(line) ? 2 : 0);
    } else if (!markdown && /^(?:\/\/|\/?\*|#)/.test(line) && /zero[- ]trust|fail[- ]closed/i.test(line)) {
      kind = "security";
      score = 1;
    }
    if (!kind) continue;
    if (!markdown && kind === "gir" && !EXCHANGE.test(line) && !/^\s*(?:\/\/|\/?\*|#)/.test(line) && !/(?:const|type|interface|class|function|flow|def)\b/.test(line)) score -= 3;
    if (line.length < 12) continue;
    candidates.push({ kind, line: i + 1, name: heading || path.posix.basename(rel), text: line, score });
  }

  // Keep the most informative lines of each kind, then restore source order.
  const limits = { syntax: 40, security: 24, gir: 30, "cross-project": 16 };
  for (const kind of Object.keys(limits)) {
    const chosen = candidates.filter((c) => c.kind === kind)
      .sort((a, b) => b.score - a.score || a.line - b.line)
      .slice(0, limits[kind]);
    for (const c of chosen) add(kind, c.line, c.name, c.text, c.score);
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  entries.sort((a, b) => a.line - b.line || cmp(a.kind, b.kind) || cmp(a.name, b.name));
  return entries;
}

export function sharedEntry(rel, e) {
  if (e.kind === "gir" || e.kind === "cross-project" || e.kind === "syntax") return true;
  if (e.kind === "security") return /fungi|zero[- ]trust|fail[- ]closed/i.test(rel + " " + e.name + " " + e.text);
  return false;
}
