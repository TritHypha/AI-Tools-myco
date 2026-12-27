// extract.mjs — deterministic, offline extraction of documentation facts.
import * as path from "node:path";

export const LANG = new Map(Object.entries({
  ".fungi": "fungi", ".gate": "fungi",
  ".js": "javascript", ".jsx": "javascript", ".mjs": "javascript", ".cjs": "javascript",
  ".ts": "typescript", ".tsx": "typescript", ".mts": "typescript", ".cts": "typescript",
  ".rs": "rust", ".py": "python", ".pyi": "python",
  ".md": "markdown", ".markdown": "markdown", ".mdx": "markdown",
}));

export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const uniq = (xs) => [...new Set(xs)];
export const sorted = (xs) => uniq(xs).sort(cmp);
export const clip = (s, n = 200) => {
  const t = String(s ?? "").replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1) + "…" : t;
};

export function hasPrivateKey(text) {
  return /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/.test(text);
}

export function redact(text) {
  return text
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9_-]{20,})\b/g, "[REDACTED]")
    .replace(/\b((?:password|passwd|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|secret[_-]?key)\s*["']?\s*[:=]\s*)(["'])([^"'\r\n]+)\2/gi, "$1$2[REDACTED]$2")
    .replace(/\b(https?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, "$1[REDACTED]@");
}

const ident = (c) => !!c && /[\w$]/.test(c);

export function lex(text, lang) {
  const code = text.split("");
  const bare = text.split("");
  const comments = [];
  const strings = [];
  const blank = (arr, a, b) => {
    for (let k = a; k < b; k++) if (arr[k] !== "\n") arr[k] = " ";
  };
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    const start = i;
    let comment = false;
    if ((lang === "python" && c === "#") || (lang !== "python" && c === "/" && text[i + 1] === "/")) {
      const end = text.indexOf("\n", i);
      i = end < 0 ? n : end;
      comment = true;
    } else if (lang !== "python" && c === "/" && text[i + 1] === "*") {
      i += 2;
      let depth = 1;
      while (i < n && depth) {
        if (lang === "rust" && text[i] === "/" && text[i + 1] === "*") { depth++; i += 2; }
        else if (text[i] === "*" && text[i + 1] === "/") { depth--; i += 2; }
        else i++;
      }
      comment = true;
    }
    if (comment) {
      comments.push({ start, end: i, text: text.slice(start, i) });
      blank(code, start, i);
      blank(bare, start, i);
      continue;
    }
    if (lang === "rust" && (c === "r" || c === "b") && !ident(text[i - 1])) {
      const m = /^(?:br|r)(#*)"/.exec(text.slice(i, i + 260));
      if (m) {
        const close = '"' + m[1];
        const end = text.indexOf(close, i + m[0].length);
        i = end < 0 ? n : end + close.length;
        strings.push({ start, end: i, text: text.slice(start, i) });
        blank(bare, start, i);
        continue;
      }
    }
    let isString = c === '"' || c === "'" || (c === "`" && ["javascript", "typescript", "fungi"].includes(lang));
    if (lang === "rust" && c === "'") {
      isString = /^'(?:\\(?:u\{[0-9a-fA-F]+\}|x[0-9a-fA-F]{2}|.)|[^'\\\n])'/.test(text.slice(i, i + 16));
    }
    if (isString) {
      const triple = lang === "python" && text.startsWith(c + c + c, i);
      const delim = triple ? c + c + c : c;
      i += delim.length;
      while (i < n) {
        if (text[i] === "\\") { i = Math.min(n, i + 2); continue; }
        if (text.startsWith(delim, i)) { i += delim.length; break; }
        if (!triple && c !== "`" && text[i] === "\n") break;
        i++;
      }
      strings.push({ start, end: i, text: text.slice(start, i) });
      blank(bare, start, i);
      continue;
    }
    i++;
  }
  return { code: code.join(""), bare: bare.join(""), comments, strings };
}

function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  return (offset) => {
    let lo = 0, hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

function cleanComment(s) {
  return s.replace(/^\/\*+!?/, "").replace(/\*\/$/, "")
    .split("\n").map((l) => l.trim().replace(/^(?:\/\/[!/]?|#+|\*)\s?/, "").trim())
    .filter(Boolean).join(" ");
}

function matching(s, open, limit = 6000) {
  const pairs = { "(": ")", "[": "]", "{": "}" };
  const stack = [];
  const end = Math.min(s.length, open + limit);
  for (let i = open; i < end; i++) {
    const c = s[i];
    if (pairs[c]) stack.push(pairs[c]);
    else if (c === ")" || c === "]" || c === "}") {
      if (stack[stack.length - 1] !== c) return -1;
      stack.pop();
      if (!stack.length) return i;
    }
  }
  return -1;
}

function splitParams(s) {
  const out = [];
  let depth = 0, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ("([{<".includes(c)) depth++;
    else if (")]}".includes(c)) depth = Math.max(0, depth - 1);
    else if (c === ">" && s[i - 1] !== "=" && s[i - 1] !== "-") depth = Math.max(0, depth - 1);
    if (c === "," && depth === 0) { if (cur.trim()) out.push(clip(cur, 120)); cur = ""; }
    else cur += c;
  }
  if (cur.trim()) out.push(clip(cur, 120));
  return out;
}

export function isTestPath(p) {
  const parts = p.toLowerCase().split("/");
  const base = parts[parts.length - 1];
  if (LANG.get(path.posix.extname(base)) === "markdown") return false;
  return parts.slice(0, -1).some((x) => ["test", "tests", "__tests__", "spec", "specs"].includes(x)) ||
    /(?:^test[_-].*|.*[_-]tests?|.*\.(?:test|spec))\.[a-z]+$/.test(base);
}

export function slug(s) {
  return s.trim().toLowerCase().replace(/<[^>]*>/g, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[^\p{L}\p{N}\p{M}_\- ]/gu, "").replace(/ /g, "-");
}

function baseDoc(p, language, text) {
  return {
    path: p, language, lines: text.length ? text.replace(/\n$/, "").split("\n").length : 0,
    summary: "", functions: [], types: [], exports: [], imports: [], comments: [],
    tests: [], rd: sorted([...text.matchAll(/\bRD[-_]?(\d{2,8})\b/gi)].map((m) => "RD-" + m[1])),
    headings: [], anchors: [], links: [], mentions: [], references: [],
    isTest: isTestPath(p),
  };
}

function parseMarkdown(p, text) {
  const d = baseDoc(p, "markdown", text);
  const lines = text.split("\n");
  let fence = null;
  const counts = new Map();
  const refs = new Map();
  const visible = [];
  let inComment = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !line.trim().slice(f[1].length).trim()) fence = null;
      visible.push(null);
      continue;
    }
    if (f && !inComment) { fence = f[1]; visible.push(null); continue; }
    let v = line;
    if (inComment) {
      const end = v.indexOf("-->");
      if (end < 0) { visible.push(null); continue; }
      v = v.slice(end + 3);
      inComment = false;
    }
    v = v.replace(/<!--[\s\S]*?-->/g, "");
    const begin = v.indexOf("<!--");
    if (begin >= 0) { v = v.slice(0, begin); inComment = true; }
    visible.push(v);
    const def = /^\s{0,3}\[([^\]]+)\]:\s*(<[^>]+>|\S+)/.exec(v);
    if (def && !def[1].startsWith("^")) refs.set(def[1].toLowerCase(), def[2].replace(/^<|>$/g, ""));
  }
  for (let i = 0; i < visible.length; i++) {
    if (visible[i] === null) continue;
    const line = visible[i];
    const h = /^\s{0,3}(#{1,6})\s+(.+?)(?:\s+#+)?\s*$/.exec(line);
    let level = 0, title = "";
    if (h) { level = h[1].length; title = h[2]; }
    else if (i + 1 < visible.length && line.trim() && visible[i + 1] && /^\s{0,3}(=+|-+)\s*$/.test(visible[i + 1]) &&
      !/^\s*(?:[-*+>|]|\d+\.)\s/.test(line) && (i === 0 || !visible[i - 1]?.trim())) {
      level = visible[i + 1].trim()[0] === "=" ? 1 : 2;
      title = line.trim();
    }
    if (level) {
      const s = slug(title);
      const count = counts.get(s) || 0;
      counts.set(s, count + 1);
      d.anchors.push(count ? s + "-" + count : s);
      if (d.headings.length < 100) d.headings.push({ level, title: clip(title, 160), line: i + 1 });
    }
    for (const m of line.matchAll(/<[a-z][a-z0-9]*\b[^>]*\b(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)) d.anchors.push(m[1]);
    const plain = line.replace(/(`+)[\s\S]*?\1/g, (s) => " ".repeat(s.length));
    const def = /^\s{0,3}\[([^\]]+)\]:\s*(<[^>]+>|\S+)/.exec(plain);
    if (def && !def[1].startsWith("^")) {
      d.links.push({ target: def[2].replace(/^<|>$/g, ""), line: i + 1 });
    } else {
      for (const m of plain.matchAll(/!?\[[^\]\n]*\]\(\s*(<[^>\n]+>|(?:[^()\s]|\([^()\s]*\))+)(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g)) {
        d.links.push({ target: m[1].replace(/^<|>$/g, ""), line: i + 1 });
      }
      for (const m of plain.matchAll(/!?\[([^\]\n]+)\]\[([^\]\n]*)\]/g)) {
        const key = (m[2] || m[1]).toLowerCase();
        if (!refs.has(key)) d.links.push({ target: "[" + key + "]", line: i + 1, missingReference: true });
      }
    }
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      const v = m[1].trim();
      if (/^(?:\.{0,2}\/)?[\w@./-]+\.(?:fungi|gate|js|jsx|mjs|cjs|ts|tsx|mts|cts|rs|py|md)$/.test(v) && d.mentions.length < 200) d.mentions.push(v);
    }
    if (!d.summary && !level && line.trim() && !/^\s*(?:---|\||<|!\[)/.test(line)) d.summary = clip(line, 240);
  }
  const lineOf = lineIndex(text);
  for (const m of text.matchAll(/<!--([\s\S]*?)-->/g)) {
    if (d.comments.length >= 20) break;
    d.comments.push({ line: lineOf(m.index), text: clip(m[1], 200) });
  }
  d.mentions = sorted(d.mentions);
  d.anchors = uniq(d.anchors);
  return d;
}
export function extract(p, input) {
  const language = LANG.get(path.posix.extname(p).toLowerCase());
  if (!language) throw new Error("unsupported file: " + p);
  const text = redact(input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
  if (language === "markdown") return parseMarkdown(p, text);
  const d = baseDoc(p, language, text);
  const { code, bare, comments, strings } = lex(text, language);
  const lineOf = lineIndex(text);
  const lines = text.split("\n");
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const endLine = (offset) => {
    const l = lineOf(offset);
    return l < starts.length ? starts[l] - 1 : text.length;
  };
  const js = language === "javascript" || language === "typescript";
  const commentsByEnd = new Map();
  for (const c of comments) {
    const first = lineOf(c.start), last = lineOf(Math.max(c.start, c.end - 1));
    const cleaned = cleanComment(c.text);
    if (!cleaned) continue;
    commentsByEnd.set(last, { first, last, text: cleaned, block: c.text.startsWith("/*") });
    if (d.comments.length < 30) d.comments.push({ line: first, text: clip(cleaned, 200) });
  }

  function preceding(offset) {
    let l = lineOf(offset) - 1;
    const parts = [];
    while (l > 0) {
      const t = lines[l - 1].trim();
      if ((language === "python" && t.startsWith("@")) ||
          (js && t.startsWith("@")) ||
          (language === "rust" && /^#\[.*\]$/.test(t))) { l--; continue; }
      const c = commentsByEnd.get(l);
      if (!c) break;
      parts.unshift(c.text);
      if (c.block) break;
      l = c.first - 1;
    }
    return clip(parts.join(" "), 240);
  }

  const pyDocs = new Map();
  if (language === "python") {
    for (const s of strings) {
      const raw = s.text;
      if (raw.startsWith('"""') || raw.startsWith("'''")) {
        const closed = raw.length >= 6 && raw.endsWith(raw.slice(0, 3));
        pyDocs.set(lineOf(s.start), raw.slice(3, closed ? -3 : undefined));
      }
    }
  }
  function pyDocAfter(offset) {
    let l = lineOf(offset) + 1;
    while (l <= lines.length && !lines[l - 1].trim()) l++;
    return pyDocs.get(l) || "";
  }

  if (language === "python") {
    const first = strings[0];
    if (first && pyDocs.has(lineOf(first.start)) && !bare.slice(0, first.start).trim()) d.summary = clip(pyDocs.get(lineOf(first.start)), 240);
  }
  if (!d.summary) {
    const firstCode = bare.search(/\S/);
    const lead = comments.filter((c) => (firstCode < 0 || c.start < firstCode) && !c.text.startsWith("#!"));
    if (lead.length) d.summary = clip(lead.slice(0, 4).map((c) => cleanComment(c.text)).join(" "), 240);
  }

  const addExport = (s) => { if (s) d.exports.push(clip(s, 160)); };
  const addImport = (spec, offset, extra = {}) => {
    if (spec) d.imports.push({ spec: clip(spec, 300), line: lineOf(offset), ...extra });
  };
  const active = (m, word) => {
    const at = m.index + m[0].length - m[0].trimStart().length;
    return bare.slice(at, at + word.length) === word;
  };

  function signature(nameEnd, kind, start, name, exported) {
    let open = nameEnd;
    while (open < code.length && /\s/.test(code[open])) open++;
    if (code[open] === "<") {
      let depth = 0;
      for (; open < Math.min(code.length, nameEnd + 1000); open++) {
        if (code[open] === "<") depth++;
        else if (code[open] === ">" && code[open - 1] !== "-") { depth--; if (!depth) { open++; break; } }
      }
      while (open < code.length && /\s/.test(code[open])) open++;
    }
    let inputs = [], output = "", close = -1;
    if (code[open] === "(") {
      close = matching(bare, open);
      if (close >= 0) inputs = splitParams(code.slice(open + 1, close));
    }
    const after = close >= 0 ? close + 1 : nameEnd;
    if (close >= 0) {
      const tail = code.slice(after, Math.min(code.length, after + 800));
      const tailBare = bare.slice(after, Math.min(code.length, after + 800));
      const arrow = /^\s*(?:->|:)/.exec(tail);
      if (arrow) {
        let depth = 0, stop = tail.length;
        for (let i = arrow[0].length; i < tail.length; i++) {
          const c = tailBare[i];
          if (c === "(" || c === "[" || c === "<") depth++;
          else if (c === ")" || c === "]" || (c === ">" && tailBare[i - 1] !== "-" && tailBare[i - 1] !== "=")) depth = Math.max(0, depth - 1);
          else if (c === "{") {
            if (depth === 0) {
              const before = tail.slice(arrow[0].length, i).trim();
              if (js && (!before || /[|&,]$/.test(before))) {
                const m = matching(bare, after + i, 800);
                if (m >= 0) { i = m - after; continue; }
              }
              stop = i; break;
            }
          } else if (depth === 0 && (c === ";" || (language === "python" && c === ":"))) { stop = i; break; }
          else if (depth === 0 && c === "=" && tail[i + 1] === ">") { stop = i; break; }
          else if (depth === 0 && c === "\n") {
            const rest = tail.slice(i + 1).trimStart();
            const current = tail.slice(arrow[0].length, i).trim();
            if (current && (language !== "javascript" && language !== "typescript"
              ? !/[|,&<]$/.test(current)
              : !rest.startsWith("{") && !/^[|&]/.test(rest))) { stop = i; break; }
          }
        }
        output = clip(tail.slice(arrow[0].length, stop).replace(/\s+where\s+.*$/, ""), 160);
      }
    }
    let doc = preceding(start);
    if (language === "python" && close >= 0) {
      let colon = close + 1;
      while (colon < code.length && code[colon] !== ":" && colon < close + 1000) colon++;
      doc = clip(pyDocAfter(colon), 240) || doc;
    }
    const fn = { name, kind, line: lineOf(start), inputs, output, exported, doc };
    if (language === "fungi") {
      const tail = code.slice(after, Math.min(code.length, after + 1600));
      const contract = /^[ \t]*(?:(?:->|:)[^\n]*)?\s*contract\s*\{/.exec(tail);
      if (contract) {
        const openC = after + contract[0].length - 1;
        const closeC = matching(bare, openC, 1600);
        if (closeC >= 0) {
          const body = code.slice(openC + 1, closeC);
          const intent = /\bintent\s*\{\s*"([^"]*)"/.exec(body);
          const effects = /\beffects\s*\{([^}]*)\}/.exec(body);
          if (intent) {
            if (!fn.doc) fn.doc = clip(intent[1], 240);
            else if (!fn.doc.includes(intent[1])) fn.intent = clip(intent[1], 240);
          }
          if (effects) fn.effects = clip(effects[1], 160) || "none";
        }
      }
    }
    d.functions.push(fn);
    if (exported) addExport(name);
    return fn;
  }

  const seen = new Set();
  const declare = (re, kind, type = false) => {
    for (const m of bare.matchAll(re)) {
      const name = m[1];
      if (!name) continue;
      const start = m.index + m[0].length - m[0].trimStart().length;
      const nameOffset = m.index + m[0].lastIndexOf(name);
      const key = nameOffset + ":" + name;
      if (seen.has(key)) continue;
      seen.add(key);
      let exported = false;
      if (js || language === "fungi") exported = /\b(?:export|pub|public)\b/.test(m[0].slice(0, m[0].lastIndexOf(name)));
      if (language === "rust") exported = /^\s*pub\b/.test(m[0]);
      if (language === "python") exported = !name.startsWith("_") && !/^[ \t]/.test(m[0]);
      if (language === "fungi" && /^(?:flow|gate)$/.test(kind) && !/\bprivate\b/.test(m[0])) exported = true;
      if (type) {
        let doc = preceding(start);
        if (language === "python") doc = clip(pyDocAfter(m.index + m[0].length), 240) || doc;
        d.types.push({ name, kind, line: lineOf(start), exported, doc });
        if (exported) addExport(name);
      } else signature(nameOffset + name.length, kind, start, name, exported);
    }
  };

  const ID = "([A-Za-z_$][\\w$]*)";
  if (js) {
    declare(new RegExp("^[ \\t]*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:async\\s+)?function\\s*\\*?\\s*" + ID, "gm"), "function");
    declare(new RegExp("^[ \\t]*(?:export\\s+)?(?:default\\s+)?(?:declare\\s+)?(?:abstract\\s+)?class\\s+" + ID, "gm"), "class", true);
    declare(new RegExp("^[ \\t]*(?:export\\s+)?(?:declare\\s+)?(?:interface|type|enum|namespace)\\s+" + ID, "gm"), "type", true);

    const arrowRe = new RegExp("^[ \\t]*(export\\s+)?(?:const|let|var)\\s+" + ID + "\\s*(?::[^=\\n]+)?=\\s*(?:async\\s+)?(?:function\\b\\s*[\\w$]*\\s*)?", "gm");
    for (const m of bare.matchAll(arrowRe)) {
      const name = m[2];
      let pos = m.index + m[0].length;
      const isFunction = /function\b/.test(m[0]);
      const start = m.index + m[0].length - m[0].trimStart().length;
      if (bare[pos] === "<") {
        const close = bare.indexOf(">", pos);
        if (close >= 0 && close - pos < 300) {
          pos = close + 1;
          while (pos < bare.length && /\s/.test(bare[pos])) pos++;
        }
      }
      if (bare[pos] === "(") {
        const close = matching(bare, pos);
        if (close >= 0) {
          const tail = bare.slice(close + 1, close + 400);
          if (isFunction || /^\s*(?::[^\n=]*?)?=>/.test(tail)) signature(pos, "function", start, name, !!m[1]);
        }
      } else if (!isFunction) {
        const single = /^([A-Za-z_$][\w$]*)\s*=>/.exec(bare.slice(pos, pos + 200));
        if (single) {
          d.functions.push({ name, kind: "function", line: lineOf(start), inputs: [single[1]], output: "", exported: !!m[1], doc: preceding(start) });
          if (m[1]) addExport(name);
        }
      }
    }

    const methodRe = /^[ \t]+(?:(?:public|private|protected|static|async|override|readonly|abstract|get|set)\s+)*([#A-Za-z_$][\w$]*)\s*\(/gm;
    const blocked = new Set(["if", "for", "while", "switch", "catch", "with", "function", "return", "super"]);
    for (const m of bare.matchAll(methodRe)) {
      const name = m[1];
      if (blocked.has(name)) continue;
      const open = m.index + m[0].length - 1;
      const close = matching(bare, open);
      if (close < 0) continue;
      const tail = bare.slice(close + 1, endLine(close));
      if (!/^\s*(?::[^;={]+)?\s*\{\s*$/.test(tail)) continue;
      const start = m.index + m[0].length - m[0].trimStart().length;
      signature(open, "method", start, name, false);
    }

    for (const m of code.matchAll(/^[ \t]*import\s+(?:type\s+)?(?:[^;'"]*?\s+from\s*)?["']([^"'\n]+)["']/gm)) {
      if (active(m, "import")) addImport(m[1], m.index);
    }
    for (const m of code.matchAll(/^[ \t]*export\s+(?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+[\w$]+)?)\s*from\s*["']([^"'\n]+)["']/gm)) {
      if (active(m, "export")) addImport(m[1], m.index, { reexport: true });
    }
    for (const m of code.matchAll(/\b(require|import)\s*\(\s*["']([^"'\n]+)["']\s*\)/g)) {
      if (bare.slice(m.index, m.index + m[1].length) === m[1]) addImport(m[2], m.index);
    }
    for (const m of bare.matchAll(/^[ \t]*export\s+(?:type\s+)?\{([^}]*)\}/gm)) {
      for (const part of m[1].split(",")) {
        const t = part.trim();
        if (t) addExport(t.split(/\s+as\s+/).pop().trim());
      }
    }
    for (const m of bare.matchAll(/^[ \t]*export\s+\*(?:\s+as\s+([\w$]+))?/gm)) addExport(m[1] || "*");
    for (const m of bare.matchAll(/^[ \t]*export\s+(?:declare\s+)?(?:const|let|var)\s+([\w$]+)/gm)) addExport(m[1]);
    for (const m of bare.matchAll(/^[ \t]*export\s+default\b[ \t]*([\w$]*)/gm)) addExport("default" + (m[1] && !["function", "class", "async"].includes(m[1]) ? " (" + m[1] + ")" : ""));
    for (const m of bare.matchAll(/\b(?:module\.exports|exports)\.([\w$]+)\s*=/g)) addExport(m[1]);
    for (const m of bare.matchAll(/\bmodule\.exports\s*=\s*\{([^}]*)\}/g)) {
      for (const part of m[1].split(",")) {
        const t = part.trim().split(":")[0].trim();
        if (/^[\w$]+$/.test(t)) addExport(t);
      }
    }
    for (const m of bare.matchAll(/\bmodule\.exports\s*=\s*([\w$]+)\s*;?/g)) addExport(m[1]);
  } else if (language === "fungi") {
    const mods = "(?:(?:export|pub|public|private|pure|secure|guarded|async|unsafe|external|extern|default)\\s+)*";
    const FN = "([A-Za-z_][\\w-]*)";
    for (const kind of ["flow", "gate", "fn", "function"]) declare(new RegExp("^[ \\t]*" + mods + kind + "\\s+" + FN, "gm"), kind);
    for (const kind of ["struct", "record", "type", "contract", "enum", "module", "trait", "interface"]) {
      declare(new RegExp("^[ \\t]*" + mods + kind + "\\s+" + FN, "gm"), kind, true);
    }
    for (const m of code.matchAll(/^[ \t]*(import|use|from)\b[^\n;]*/gm)) {
      if (!active(m, m[1])) continue;
      let stmt = m[0];
      if (stmt.includes("{") && !stmt.includes("}")) {
        const close = code.indexOf("}", m.index);
        if (close >= 0 && close - m.index < 3000) stmt = code.slice(m.index, endLine(close));
      }
      const quoted = /["']([^"'\n]+)["']/.exec(stmt);
      if (quoted) addImport(quoted[1], m.index);
      else {
        const rest = stmt.replace(/^\s*(?:import|use|from)\s+/, "").trim();
        const from = /\bfrom\s+([\w./:-]+)/.exec(rest);
        const spec = from ? from[1] : rest.split(/\s+/)[0];
        if (spec) addImport(spec, m.index);
      }
    }
    for (const m of code.matchAll(/^[ \t]*export\s+(?:\{[^}]*\}|\*)\s*from\s*["']([^"'\n]+)["']/gm)) {
      if (active(m, "export")) addImport(m[1], m.index, { reexport: true });
    }
    for (const m of bare.matchAll(/^[ \t]*export\s*\{([^}]*)\}/gm)) {
      for (const part of m[1].split(",")) if (part.trim()) addExport(part.trim().split(/\s+as\s+/).pop());
    }
    for (const m of bare.matchAll(/^[ \t]*(?:export|pub)\s+(?:const|let)\s+([\w-]+)/gm)) addExport(m[1]);
  } else if (language === "rust") {
    declare(/^[ \t]*(?:pub(?:\s*\([^)\n]*\))?\s+)?(?:(?:const|async|unsafe|default)\s+)*(?:extern\s+)?fn\s+([A-Za-z_]\w*)/gm, "function");
    for (const kind of ["struct", "enum", "trait", "union", "type", "mod"]) {
      declare(new RegExp("^[ \\t]*(?:pub(?:\\s*\\([^)\\n]*\\))?\\s+)?(?:unsafe\\s+)?" + kind + "\\s+([A-Za-z_]\\w*)", "gm"), kind, true);
    }
    for (const m of bare.matchAll(/^[ \t]*(pub(?:\s*\([^)\n]*\))?\s+)?use\s+([^;]+);/gm)) {
      const spec = clip(m[2], 300);
      addImport(spec, m.index);
      if (m[1]) addExport(spec);
    }
    for (const m of bare.matchAll(/^[ \t]*(?:pub(?:\s*\([^)\n]*\))?\s+)?extern\s+crate\s+(\w+)/gm)) addImport(m[1], m.index);
    for (const m of bare.matchAll(/^[ \t]*(?:pub(?:\s*\([^)\n]*\))?\s+)?mod\s+(\w+)\s*;/gm)) addImport("mod:" + m[1], m.index);
    for (const m of bare.matchAll(/^[ \t]*pub(?:\s*\([^)\n]*\))?\s+(?:const|static)\s+(?:mut\s+)?(\w+)/gm)) addExport(m[1]);
    for (const m of bare.matchAll(/#\[(?:test|tokio::test|rstest)(?:\([^\]]*\))?\]/g)) {
      const tail = bare.slice(m.index + m[0].length, m.index + m[0].length + 500);
      const f = /^\s*(?:#\[[^\]]*\]\s*)*(?:pub\s+)?(?:async\s+)?fn\s+(\w+)/.exec(tail);
      if (f) d.tests.push({ name: f[1], line: lineOf(m.index) });
    }
  } else if (language === "python") {
    declare(/^[ \t]*(?:async\s+)?def\s+([A-Za-z_]\w*)/gm, "function");
    declare(/^[ \t]*class\s+([A-Za-z_]\w*)/gm, "class", true);
    for (const f of d.functions) {
      if (/^[ \t]/.test(lines[f.line - 1])) f.kind = "method";
      if (/^test(?:_|$)/.test(f.name)) d.tests.push({ name: f.name, line: f.line });
    }
    for (const m of code.matchAll(/^[ \t]*from\s+(\.*[\w.]*)\s+import\s+(\([^)]*\)|[^\n;]+)/gm)) {
      if (!active(m, "from")) continue;
      const names = m[2].replace(/[()]/g, "").split(",").map((x) => x.trim().split(/\s+as\s+/)[0].trim()).filter((x) => /^[\w*]+$/.test(x));
      addImport(m[1], m.index, { names });
    }
    for (const m of bare.matchAll(/^[ \t]*import\s+([^\n;]+)/gm)) {
      for (const part of m[1].split(",")) {
        const spec = part.trim().split(/\s+as\s+/)[0];
        if (/^[\w.]+$/.test(spec)) addImport(spec, m.index);
      }
    }
    const all = /^__all__\s*=\s*[\[(]([^\])]*)[\])]/m.exec(code);
    if (all) d.exports = [...all[1].matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
    else for (const m of bare.matchAll(/^([A-Za-z][A-Za-z0-9_]*)\s*(?::[^=\n]+)?=(?!=)/gm)) addExport(m[1]);
  }

  if (js || language === "fungi") {
    for (const m of code.matchAll(/\b(test|it|describe|bench)\s*(?:\.\s*(?:only|skip|todo))?\s*\(\s*(["'\x60])([^"'\x60\n]{1,200})\2/g)) {
      if (bare.slice(m.index, m.index + m[1].length) === m[1] && (d.isTest || (language === "fungi" && m[1] === "test"))) {
        d.tests.push({ name: clip(m[3], 160), line: lineOf(m.index) });
      }
    }
  }
  if (language === "fungi") {
    for (const m of bare.matchAll(/^[ \t]*test\s+([\w-]+)/gm)) d.tests.push({ name: m[1], line: lineOf(m.index) });
  }
  if (d.isTest) {
    d.references = sorted(strings.map((s) => s.text.slice(1, -1)).filter((s) => s.length <= 300 && /^[\w@./-]+\.(?:fungi|gate|js|jsx|mjs|cjs|ts|tsx|mts|cts|rs|py)$/.test(s))).slice(0, 200);
  }

  d.functions.sort((a, b) => a.line - b.line || cmp(a.name, b.name));
  d.types.sort((a, b) => a.line - b.line || cmp(a.name, b.name));
  d.exports = sorted(d.exports);
  const exported = new Set(d.exports);
  for (const f of d.functions) if (f.kind !== "method" && exported.has(f.name)) f.exported = true;
  const seenImports = new Set();
  d.imports = d.imports.filter((x) => {
    const k = x.spec + "|" + x.line;
    if (seenImports.has(k)) return false;
    seenImports.add(k);
    return true;
  }).sort((a, b) => a.line - b.line || cmp(a.spec, b.spec));
  return d;
}
