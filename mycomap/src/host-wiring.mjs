// host-wiring.mjs — Static extraction and resolution of host references to .fungi
// sources and constructed .wasm paths. Never executes project code.
import * as path from "node:path";
import { archiveDirFor } from "./classifier.mjs";

const ID = /^[A-Za-z_$][\w$]*$/;
const EXT = /\.(fungi|wasm)$/i;
const HASH = /^(?:sha256:)?[a-f0-9]{64}$/i;
const JS = new Set(["javascript", "typescript", "tsx", "jsx"]);
const READ = /^(?:readFile(?:Sync)?|readText(?:File)?(?:Sync)?|createReadStream)$/;
const BT = String.fromCharCode(96);

export function wiringSourceKind(f) {
  if (!f) return "other";
  if (archiveDirFor(f.path) || f.status === "deprecated") return "archive";
  if (f.status === "test") return "test";
  const parts = f.path.toLowerCase().split("/");
  for (let i = 0; i < parts.length; i++) {
    const ts = parts[i].split(/[^a-z0-9]+/).filter(Boolean);
    const dir = i < parts.length - 1;
    if (ts.some((t) => ["audit", "audits", "auditing"].includes(t))) return "audit";
    if (ts.some((t) => ["test", "tests", "spec", "specs", "fixture", "fixtures"].includes(t))) return "test";
    if (dir && ["benchmark", "benchmarks", "docs", "doc", "evidence", "receipts", "results", "snapshots", "proofs"].includes(parts[i])) {
      if (["benchmark", "benchmarks"].includes(parts[i])) return "test";
      // packages/fungi/core/docs is a product package, not the repository documentation.
      if ((i >= 2 && parts[i - 2] === "packages") || (i >= 3 && parts[i - 3] === "packages")) continue;
      return "other";
    }
  }
  if (["markdown", "mdx", "rst", "text", "latex", "bibtex", "json", "yaml", "toml", "ini", "xml", "csv", "other"].includes(f.language)) return "other";
  return "production";
}

function tokenize(s) {
  const out = [];
  let i = 0, line = 1;
  while (i < s.length) {
    const c = s[i];
    if (c === "\n") { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && s[i + 1] === "/") {
      while (i < s.length && s[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && s[i + 1] === "*") {
      i += 2;
      while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) { if (s[i] === "\n") line++; i++; }
      i += 2;
      continue;
    }
    const startLine = line;
    if (c === '"' || c === "'" || c === BT) {
      let j = i + 1, value = "";
      while (j < s.length && s[j] !== c) {
        if (s[j] === "\\" && j + 1 < s.length) {
          const nx = s[j + 1];
          value += nx === "\\" ? "\\" : nx === c ? c : "\\" + nx;
          if (nx === "\n") line++;
          j += 2;
          continue;
        }
        if (s[j] === "\n") {
          if (c !== BT) break;
          line++;
        }
        value += s[j++];
      }
      out.push({ t: c === BT ? "template" : "str", v: value, line: startLine });
      i = s[j] === c ? j + 1 : j;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[\w$]/.test(s[j])) j++;
      out.push({ t: "id", v: s.slice(i, j), line });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[\w.]/.test(s[j])) j++;
      out.push({ t: "num", v: s.slice(i, j), line });
      i = j;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (["=>", "==", "!=", "&&", "||", "??", "?.", "+=", "<=", ">="].includes(two)) {
      out.push({ t: "p", v: two, line });
      i += 2;
      continue;
    }
    out.push({ t: "p", v: c, line });
    i++;
  }
  return out;
}

function cleanPath(p) {
  if (typeof p !== "string") return null;
  let x = p.replace(/\\/g, "/");
  if (!x || x.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(x)) return null;
  x = path.posix.normalize(x);
  if (x === ".." || x.startsWith("../")) return null;
  return x;
}

export function extractHostWiring(relPath, content, language) {
  if (!JS.has(language)) return null;
  if (!/\.(?:fungi|wasm)|readFile|readText|createReadStream/.test(content) && !/import\s*\{[^}]*\}\s*from\s*["']\./.test(content)) return null;
  const T = tokenize(content);
  const n = T.length;
  const v = (i) => T[i]?.v;
  const match = new Map();
  const stack = [];
  for (let i = 0; i < n; i++) {
    if (T[i].t !== "p") continue;
    if (["(", "[", "{"].includes(v(i))) stack.push(i);
    else if ([")", "]", "}"].includes(v(i))) {
      const o = stack.pop();
      if (o !== undefined) { match.set(o, i); match.set(i, o); }
    }
  }

  function split(a, b, sep = ",") {
    const parts = [];
    let s = a;
    for (let i = a; i < b; i++) {
      if (T[i].t === "p" && ["(", "[", "{"].includes(v(i)) && match.has(i)) { i = match.get(i); continue; }
      if (T[i].t === "p" && v(i) === sep) { parts.push([s, i]); s = i + 1; }
    }
    if (s < b) parts.push([s, b]);
    return parts.filter(([x, y]) => y > x);
  }

  function exprEnd(a) {
    let i = a;
    for (; i < n; i++) {
      const t = T[i];
      if (t.t === "p") {
        if (["(", "[", "{"].includes(t.v) && match.has(i)) { i = match.get(i); continue; }
        if ([")", "]", "}", ";", ","].includes(t.v)) break;
      }
      if (i > a && t.line > T[i - 1].line) {
        const prev = v(i - 1), cur = t.v;
        if (!["+", "=", "=>", ".", "(", ",", "?", ":", "??", "||", "&&"].includes(prev) &&
            !["+", ".", "(", "?", ":", "??", "||", "&&"].includes(cur)) break;
      }
    }
    return i;
  }

  const funcs = [];
  function parseParams(a, b) {
    return split(a, b).map(([x, y]) => {
      const name = T[x]?.t === "id" ? v(x) : null;
      let def = null;
      for (let k = x + 1; k < y; k++) if (v(k) === "=") { def = [k + 1, y]; break; }
      return { name, def };
    });
  }
  for (let i = 0; i < n; i++) {
    if (T[i].t !== "id") continue;
    if (v(i) === "function") {
      let j = i + 1, name = null;
      if (v(j) === "*") j++;
      if (T[j]?.t === "id") { name = v(j); j++; }
      if (v(j) !== "(" || !match.has(j)) continue;
      const pe = match.get(j);
      let b = pe + 1;
      while (b < n && b < pe + 20 && v(b) !== "{" && v(b) !== ";") b++;
      if (v(b) === "{" && match.has(b)) funcs.push({ name, params: parseParams(j + 1, pe), start: i, a: b + 1, b: match.get(b) });
    } else if (["const", "let", "var"].includes(v(i)) && T[i + 1]?.t === "id" && v(i + 2) === "=") {
      let j = i + 3;
      if (v(j) === "async") j++;
      let params = null, arrow = -1;
      if (T[j]?.t === "id" && v(j + 1) === "=>") {
        params = [{ name: v(j), def: null }]; arrow = j + 1;
      } else if (v(j) === "(" && match.has(j)) {
        const pe = match.get(j);
        let k = pe + 1;
        if (v(k) === ":") { while (k < n && k < pe + 12 && v(k) !== "=>" && v(k) !== ";") k++; }
        if (v(k) === "=>") { params = parseParams(j + 1, pe); arrow = k; }
      }
      if (params) {
        const b = arrow + 1;
        if (v(b) === "{" && match.has(b)) funcs.push({ name: v(i + 1), params, start: i, a: b + 1, b: match.get(b) });
        else funcs.push({ name: v(i + 1), params, start: i, a: b, b: exprEnd(b) });
      }
    }
  }

  function enclosing(i) {
    let best = null;
    for (const f of funcs) if (i >= f.a && i < f.b && (!best || f.b - f.a < best.b - best.a)) best = f;
    return best;
  }
  function parentFunc(f) {
    let best = null;
    for (const g of funcs) {
      if (g !== f && f.start >= g.a && f.start < g.b && (!best || g.b - g.a < best.b - best.a)) best = g;
    }
    return best;
  }

  const here = path.posix.dirname(relPath);
  const vars = new Map();
  const loops = new Map();
  for (let i = 0; i < n - 2; i++) {
    if (T[i].t === "id" && ["const", "let", "var"].includes(v(i)) && T[i + 1]?.t === "id") {
      const name = v(i + 1);
      if (v(i + 2) === "=") {
        const a = i + 3, b = exprEnd(a);
        if (!vars.has(name)) vars.set(name, []);
        vars.get(name).push({ a, b, f: enclosing(i), mutable: v(i) !== "const" });
      } else if (v(i + 2) === "of" && T[i + 3]?.t === "id") {
        loops.set(name, v(i + 3));
      }
    }
  }

  const dirValue = (p) => p === null ? null : { p };
  function lookup(name, at, env, depth) {
    if (env && Object.prototype.hasOwnProperty.call(env, name)) return env[name];
    for (let f = enclosing(at); f; f = parentFunc(f)) {
      if (f.params.some((x) => x.name === name)) return null;
    }
    const defs = vars.get(name);
    if (defs) {
      const visible = defs.filter((d) => !d.f || (at >= d.f.a && at < d.f.b));
      if (visible.length !== 1 || visible[0].mutable) return null;
      return evalExpr(visible[0].a, visible[0].b, at, env, depth + 1);
    }
    if (name === "__dirname") return { p: here };
    return null;
  }

  function combine(cur, next, separator) {
    if (!cur || !next || next.s === undefined) return null;
    if (cur.p !== undefined) return dirValue(cleanPath(path.posix.join(cur.p, next.s)));
    return { s: separator ? path.posix.join(cur.s, next.s) : cur.s + next.s };
  }

  const funcByName = new Map();
  for (const f of funcs) {
    if (!f.name) continue;
    if (funcByName.has(f.name)) funcByName.set(f.name, null);
    else funcByName.set(f.name, f);
  }

  function evalExpr(a, b, at = a, env = {}, depth = 0) {
    if (a >= b || depth > 12) return null;
    if (v(a) === "await" || v(a) === "new") return evalExpr(a + 1, b, at, env, depth + 1);
    const plus = split(a, b, "+");
    if (plus.length > 1) {
      let cur = evalExpr(plus[0][0], plus[0][1], at, env, depth + 1);
      for (const [x, y] of plus.slice(1)) {
        cur = combine(cur, evalExpr(x, y, at, env, depth + 1), false);
        if (!cur) return null;
      }
      return cur;
    }
    if (b - a === 1) {
      if (T[a].t === "str") return { s: v(a) };
      if (T[a].t === "template") {
        let bad = false;
        const s = v(a).replace(/\$\{([^}]*)\}/g, (_, e) => {
          const name = e.trim();
          const val = ID.test(name) ? lookup(name, at, env, depth + 1) : null;
          if (!val || val.s === undefined) { bad = true; return ""; }
          return val.s;
        });
        return bad ? null : { s };
      }
      if (T[a].t === "id") return lookup(v(a), at, env, depth + 1);
      return null;
    }
    if (b - a <= 12) {
      const text = T.slice(a, b).map((t) => t.v).join("");
      if (text === "import.meta.dirname") return { p: here };
      if (text === "process.cwd()") return { p: "." };
      if (/^(?:path\.)?dirname\((?:fileURLToPath\()?import\.meta\.url\)?\)$/.test(text)) return { p: here };
    }
    if (v(a) === "(" && match.get(a) === b - 1) return evalExpr(a + 1, b - 1, at, env, depth + 1);

    let j = a;
    while (j + 1 < b && T[j].t === "id" && v(j + 1) === ".") j += 2;
    if (T[j]?.t === "id" && v(j + 1) === "(" && match.get(j + 1) === b - 1) {
      const fn = v(j);
      const args = split(j + 2, b - 1);
      if (fn === "URL" && args.length === 2) {
        const [x, y] = args[1];
        const baseText = T.slice(x, y).map((t) => t.v).join("");
        const first = evalExpr(args[0][0], args[0][1], at, env, depth + 1);
        if (!first) return null;
        if (first.p !== undefined) return first;
        if (baseText === "import.meta.url") return dirValue(cleanPath(path.posix.join(here, first.s)));
        const base = evalExpr(x, y, at, env, depth + 1);
        if (base?.p !== undefined) return dirValue(cleanPath(path.posix.join(base.p, first.s)));
        return null;
      }
      if (fn === "join" || fn === "resolve") {
        if (!args.length) return null;
        let cur = evalExpr(args[0][0], args[0][1], at, env, depth + 1);
        for (const [x, y] of args.slice(1)) {
          cur = combine(cur, evalExpr(x, y, at, env, depth + 1), true);
          if (!cur) return null;
        }
        return cur;
      }
      if (["fileURLToPath", "normalize"].includes(fn) && args.length === 1) return evalExpr(args[0][0], args[0][1], at, env, depth + 1);
      if (fn === "dirname" && args.length === 1) {
        const x = evalExpr(args[0][0], args[0][1], at, env, depth + 1);
        return x?.p !== undefined ? { p: path.posix.dirname(x.p) } : null;
      }
      const helper = funcByName.get(fn);
      if (helper && helper.params.length && v(helper.a - 1) === "=>") {
        const local = {};
        for (let k = 0; k < helper.params.length; k++) {
          const p = helper.params[k];
          if (!p.name) return null;
          local[p.name] = args[k] ? evalExpr(args[k][0], args[k][1], at, env, depth + 1) : null;
        }
        for (let k = helper.a; k < helper.b; k++) if (READ.test(v(k))) return null;
        return evalExpr(helper.a, helper.b, helper.a, local, depth + 1);
      }
    }
    return null;
  }

  const refs = [];
  const seen = new Set();
  function add(value, at, kind, extra = {}) {
    if (!value) return;
    const anchored = value.p !== undefined;
    const ref = anchored ? value.p : value.s;
    if (typeof ref !== "string" || !EXT.test(ref) || /[\s<>*?$]/.test(ref)) return;
    if (cleanPath(ref) === null) return;
    const item = { ref: ref.replace(/\\/g, "/"), line: T[at]?.line || 1, kind, ...extra };
    if (anchored) item.anchored = true;
    const key = JSON.stringify([item.ref, item.kind, item.anchored || false, item.pin || ""]);
    if (seen.has(key)) return;
    seen.add(key);
    refs.push(item);
  }

  const calls = [];
  const callsByName = new Map();
  for (let i = 0; i < n - 1; i++) {
    if (T[i].t !== "id" || v(i + 1) !== "(" || !match.has(i + 1)) continue;
    if (v(i - 1) === "function") continue;
    const c = { name: v(i), i, end: match.get(i + 1), args: split(i + 2, match.get(i + 1)) };
    calls.push(c);
    if (!callsByName.has(c.name)) callsByName.set(c.name, []);
    callsByName.get(c.name).push(c);
  }
  const reads = calls.filter((c) => READ.test(c.name) && c.args.length);
  const hasRead = reads.length > 0;

  function arrayValues(name, at) {
    const defs = (vars.get(name) || []).filter((d) => !d.f || (at >= d.f.a && at < d.f.b));
    if (defs.length !== 1) return [];
    let { a, b } = defs[0];
    while (a < b && v(a) !== "[") {
      if (["Object", ".", "freeze", "("].includes(v(a))) a++;
      else return [];
    }
    if (v(a) !== "[" || !match.has(a)) return [];
    return split(a + 1, match.get(a)).map(([x, y]) => evalExpr(x, y, at)).filter((x) => x?.s !== undefined);
  }

  const manifests = [];
  for (const c of reads) {
    const [a, b] = c.args[0];
    const val = evalExpr(a, b, c.i);
    if (val) {
      add(val, c.i, "read");
      const s = val.p ?? val.s;
      if (typeof s === "string" && /\.json$/i.test(s)) manifests.push({ ref: s, anchored: val.p !== undefined, line: T[c.i].line });
    }
  }

  // Expression-bodied readers such as: const read = name => readFileSync(new URL("../src/" + name, ...))
  for (const f of funcs) {
    if (!f.name || !f.params.length || v(f.a - 1) !== "=>") continue;
    const bodyReads = reads.filter((c) => c.i >= f.a && c.i < f.b);
    if (!bodyReads.length) continue;
    for (const c of callsByName.get(f.name) || []) {
      const env = {};
      f.params.forEach((p, k) => {
        if (p.name) env[p.name] = c.args[k] ? evalExpr(c.args[k][0], c.args[k][1], c.i) : null;
      });
      for (const r of bodyReads) add(evalExpr(r.range?.[0] ?? r.args[0][0], r.args[0][1], r.i, env), c.i, "read");
    }
  }

  // Hash-pinned maps and records in hosts that read files.
  const pins = [];
  if (hasRead) {
    for (let i = 0; i < n; i++) {
      if (T[i].t === "str" && EXT.test(v(i)) && v(i + 1) === ":" && T[i + 2]?.t === "str" && HASH.test(v(i + 2))) {
        pins.push({ a: i, b: i + 1, pin: v(i + 2) });
      }
    }
    for (let i = 0; i < n; i++) {
      if (T[i].t !== "p" || v(i) !== "{" || !match.has(i)) continue;
      const end = match.get(i);
      if (end - i > 80) continue;
      let pin = null;
      const candidates = [];
      for (const [a, b] of split(i + 1, end)) {
        if (b - a < 3 || v(a + 1) !== ":") continue;
        const key = v(a);
        if (["sha256", "hash", "pin", "digest", "sourceDigest", "sourceSha256"].includes(key) && b - a === 3 && T[a + 2].t === "str" && HASH.test(v(a + 2))) pin = v(a + 2);
        if (["file", "path", "source", "sourcePath", "src", "entry", "fungi", "fungiFile", "wasm", "module"].includes(key)) candidates.push([a + 2, b]);
      }
      if (pin) for (const [a, b] of candidates) pins.push({ a, b, pin });
    }
  }

  // Prefixes used to read pinned maps: new URL("../" + name, import.meta.url)
  const pinPrefixes = new Set();
  if (pins.length) {
    for (const c of callsByName.get("URL") || []) {
      if (c.args.length !== 2) continue;
      const parts = split(c.args[0][0], c.args[0][1], "+");
      if (parts.length === 2 && parts[1][1] - parts[1][0] === 1 && T[parts[1][0]].t === "id") {
        const prefix = evalExpr(parts[0][0], parts[0][1], c.i);
        const base = T.slice(c.args[1][0], c.args[1][1]).map((t) => t.v).join("");
        if (prefix?.s !== undefined && base === "import.meta.url") {
          const p = cleanPath(path.posix.join(here, prefix.s));
          if (p !== null) pinPrefixes.add(p);
        }
      }
    }
  }
  for (const p of pins) {
    const extra = { pin: p.pin.replace(/^sha256:/i, "").toLowerCase() };
    if (pinPrefixes.size) extra.prefixes = [...pinPrefixes];
    add(evalExpr(p.a, p.b, p.a), p.a, "pin", extra);
  }

  const dynamic = [];
  for (let i = 0; i < n; i++) {
    const t = T[i];
    if (t.t === "template") {
      const m = t.v.match(/^([^$]*)\$\{\s*([A-Za-z_$][\w$]*)\s*\}([^$]*\.(?:fungi|wasm))$/i);
      if (m) dynamic.push({ a: i, b: i + 1, name: m[2] });
    } else if (t.t === "id" && v(i + 1) === "+" && T[i + 2]?.t === "str" && EXT.test(v(i + 2))) {
      let a = i;
      if (v(i - 1) === "+" && T[i - 2]?.t === "str") a = i - 2;
      dynamic.push({ a, b: i + 3, name: t.v });
    } else if (t.t === "str" && v(i + 1) === "+" && T[i + 2]?.t === "id" && v(i + 3) !== "+" && /\/$/.test(t.v)) {
      const f = enclosing(i);
      if (f && f.params.some((p) => p.name === v(i + 2))) {
        dynamic.push({ a: i, b: i + 3, name: v(i + 2), filename: true });
      }
    }
  }

  const loaders = [];
  for (const d of dynamic) {
    let ls = d.a, le = d.b;
    while (ls > 0 && T[ls - 1].line === T[d.a].line) ls--;
    while (le < n && T[le].line === T[d.a].line) le++;
    const lineTokens = T.slice(ls, le).filter((t) => t.t === "id").map((t) => t.v);
    if (lineTokens.some((x) => ["throw", "Error", "writeFileSync", "writeFile", "parseProgram", "compile", "compilePure", "lex"].includes(x))) continue;

    let f = enclosing(d.a), paramIndex = -1;
    for (; f; f = parentFunc(f)) {
      paramIndex = f.params.findIndex((p) => p.name === d.name);
      if (paramIndex >= 0) break;
    }

    let a = d.a, b = d.b;
    for (let guard = 0; guard < 8; guard++) {
      let best = null;
      for (const c of calls) {
        if (c.i + 1 < a && a < c.end && (!best || c.i > best.i)) best = c;
      }
      if (!best || !["URL", "join", "resolve", "fileURLToPath"].includes(best.name)) break;
      let start = best.i;
      while (start >= 2 && v(start - 1) === "." && T[start - 2]?.t === "id") start -= 2;
      if (v(start - 1) === "new") start--;
      a = start; b = best.end + 1;
    }

    const outer = f || enclosing(d.a);
    const scopeA = outer ? outer.a : 0;
    const scopeB = outer ? outer.b : n;
    let scopeReads = false;
    for (let k = scopeA; k < scopeB; k++) {
      if (T[k].t === "id" && (READ.test(v(k)) || v(k) === "checked")) { scopeReads = true; break; }
    }
    if (!scopeReads) continue;

    const evaluate = (value) => {
      if (d.filename && value !== "__MYCOMAP_ARG__" && !EXT.test(value)) return null;
      const env = { [d.name]: { s: value } };
      return evalExpr(a, b, d.a, env) || evalExpr(d.a, d.b, d.a, env);
    };
    const values = [];
    const put = (val, at) => { if (val?.s !== undefined) values.push({ value: val.s, at }); };
    if (f && paramIndex >= 0) {
      const p = f.params[paramIndex];
      if (p.def) put(evalExpr(p.def[0], p.def[1], f.a), d.a);
      for (const c of callsByName.get(f.name) || []) {
        if (!c.args[paramIndex]) continue;
        const [x, y] = c.args[paramIndex];
        put(evalExpr(x, y, c.i), c.i);
        if (y - x === 1 && loops.has(v(x))) {
          for (const val of arrayValues(loops.get(v(x)), c.i)) put(val, c.i);
        }
      }
    } else {
      put(lookup(d.name, d.a, {}, 0), d.a);
      if (loops.has(d.name)) for (const val of arrayValues(loops.get(d.name), d.a)) put(val, d.a);
    }
    for (const x of values) add(evaluate(x.value), x.at, "constructed");

    if (f && f.name && paramIndex >= 0) {
      const symbolic = evaluate("__MYCOMAP_ARG__");
      if (symbolic) {
        const loader = { name: f.name, index: paramIndex, pattern: symbolic.p ?? symbolic.s, anchored: symbolic.p !== undefined, line: T[d.a].line };
        if (!loaders.some((l) => l.name === loader.name && l.index === loader.index && l.pattern === loader.pattern)) loaders.push(loader);
      }
    }
  }

  // Literal call arguments to imported modules; only resolved against known loaders.
  const aliases = [];
  for (let i = 0; i < n; i++) {
    if (v(i) !== "import" || v(i + 1) !== "{" || !match.has(i + 1)) continue;
    const end = match.get(i + 1);
    if (v(end + 1) !== "from" || T[end + 2]?.t !== "str" || !v(end + 2).startsWith(".")) continue;
    for (const [a, b] of split(i + 2, end)) {
      if (b - a === 1) aliases.push({ imported: v(a), local: v(a), from: v(end + 2) });
      else if (b - a === 3 && v(a + 1) === "as") aliases.push({ imported: v(a), local: v(a + 2), from: v(end + 2) });
    }
  }
  const exportedCalls = [];
  for (const alias of aliases) {
    for (const c of callsByName.get(alias.local) || []) {
      const args = c.args.map(([a, b]) => {
        if (b - a === 1 && (T[a].t === "str" || T[a].t === "id")) {
          const val = evalExpr(a, b, c.i);
          if (val?.s !== undefined && val.s.length <= 160) return val.s;
        }
        return null;
      });
      if (args.some((x) => x !== null)) exportedCalls.push({ name: alias.imported, from: alias.from, args, line: T[c.i].line });
    }
  }

  if (!refs.length && !loaders.length && !exportedCalls.length && !manifests.length) return null;
  return { refs, loaders, calls: exportedCalls, manifests };
}

// JSON manifests contribute wiring only when a host actually reads that manifest.
export function extractManifestPins(relPath, content, language) {
  if (language !== "json" || !/\.(?:fungi|wasm)/.test(content)) return null;
  let obj;
  try { obj = JSON.parse(content.replace(/^\uFEFF/, "")); } catch { return null; }
  const refs = [];
  const lines = content.split(/\r?\n/);
  const lineMap = new Map();
  lines.forEach((l, i) => {
    for (const m of l.matchAll(/"([^"\n]+\.(?:fungi|wasm))"/gi)) if (!lineMap.has(m[1])) lineMap.set(m[1], i + 1);
  });
  function add(ref, pin) {
    if (typeof ref !== "string" || !EXT.test(ref) || typeof pin !== "string" || !HASH.test(pin)) return;
    refs.push({ ref, line: lineMap.get(ref) || 1, kind: "pin", pin: pin.replace(/^sha256:/i, "").toLowerCase() });
  }
  function walk(x, depth = 0) {
    if (!x || typeof x !== "object" || depth > 20) return;
    if (Array.isArray(x)) { for (const y of x) walk(y, depth + 1); return; }
    const pin = x.sha256 || x.hash || x.pin || x.digest;
    if (typeof pin === "string") {
      for (const k of ["file", "path", "source", "sourcePath", "src", "entry", "fungi", "wasm", "module"]) add(x[k], pin);
    }
    for (const [k, y] of Object.entries(x)) {
      if (EXT.test(k)) {
        if (typeof y === "string") add(k, y);
        else if (y && typeof y === "object") add(k, y.sha256 || y.hash || y.pin);
      }
      if (y && typeof y === "object") walk(y, depth + 1);
    }
  }
  walk(obj);
  return refs.length ? { refs, loaders: [], calls: [], manifests: [] } : null;
}

export function resolveHostRef(from, ref, set, byPath = null, byBase = null) {
  if (!ref || typeof ref.ref !== "string") return null;
  const raw = ref.ref.replace(/\\/g, "/");
  if (cleanPath(raw) === null) return null;
  const dir = path.posix.dirname(from);
  const at = (base, r = raw) => {
    const p = cleanPath(path.posix.join(base, r));
    return p !== null && set.has(p) ? p : null;
  };
  const choose = (items) => {
    const found = [...new Set(items.filter(Boolean))];
    if (found.length <= 1) return found.length ? found[0] : null;
    if (ref.pin && byPath) {
      const pinned = found.filter((p) => byPath.get(p)?.sha256 === ref.pin);
      if (pinned.length === 1) return pinned[0];
    }
    return null;
  };
  if (ref.anchored) return set.has(cleanPath(raw)) ? cleanPath(raw) : null;

  if (ref.prefixes?.length) {
    const found = [...new Set(ref.prefixes.map((p) => at(p)).filter(Boolean))];
    if (found.length) return choose(found);
  }
  if (raw.startsWith("./") || raw.startsWith("../")) return at(dir);

  const local = at(dir), root = at(".");
  if (local || root) return choose([local, root]);

  // Package-relative paths, e.g. host/index.mjs referring to src/policy.fungi.
  const pkg = /(?:^|\/)(host|wasm|src|lib|scripts|dist)$/.test(dir) ? path.posix.dirname(dir) : dir;
  if (raw.includes("/")) {
    const p = at(pkg);
    if (p) return p;
  } else {
    const found = [...new Set(["src", "wasm"].map((sub) => at(path.posix.join(pkg, sub))).filter(Boolean))];
    if (found.length) return choose(found);
  }

  // A bare or partial name elsewhere is usable only when a recorded hash identifies
  // exactly one indexed file. Never guess between duplicate basenames.
  if (ref.pin && byBase) {
    const matches = (byBase.get(path.posix.basename(raw)) || []).filter((f) =>
      f.sha256 === ref.pin && (f.path === raw || f.path.endsWith("/" + raw)));
    if (matches.length === 1) return matches[0].path;
  }
  return null;
}

export function traceHostWiring(files, wasmSources = new Map()) {
  const byPath = new Map(files.map((f) => [f.path, f]));
  const fungi = new Set(files.filter((f) => /\.fungi$/i.test(f.path)).map((f) => f.path));
  const wasm = new Set(files.filter((f) => /\.wasm$/i.test(f.path)).map((f) => f.path));
  const all = new Set(byPath.keys());
  const byBase = new Map();
  for (const f of files) {
    if (!EXT.test(f.path)) continue;
    const b = path.posix.basename(f.path);
    if (!byBase.has(b)) byBase.set(b, []);
    byBase.get(b).push(f);
  }
  let links = 0;

  function link(f, target, ref, basis = "ASSERTED") {
    if (!target || target === f.path) return;
    if (wasm.has(target)) {
      if (!f.relations.loadedWasm.some((x) => x.target === target)) {
        f.relations.loadedWasm.push({ target, basis, line: ref.line });
      }
      const wn = byPath.get(target);
      if (!wn.relations.dependents.includes(f.path)) wn.relations.dependents.push(f.path);
      const src = wasmSources.get(target);
      if (src) for (const s of src.sources) linkFungi(f, s, ref, src.basis, target);
    } else if (fungi.has(target)) {
      linkFungi(f, target, ref, basis, null);
    }
  }

  function linkFungi(f, target, ref, basis, via) {
    if (target === f.path) return;
    const sn = byPath.get(target);
    if (!sn) return;
    if (!f.relations.dependencies.some((d) => d.target === target)) {
      f.relations.dependencies.push(via ? { target, basis, via } : { target, basis, line: ref.line, kind: ref.kind });
      links++;
    }
    if (!sn.relations.dependents.includes(f.path)) sn.relations.dependents.push(f.path);
    if (!sn.relations.loadedByHosts.some((x) => x.target === f.path)) {
      sn.relations.loadedByHosts.push(via ? { target: f.path, via, basis } : { target: f.path, basis, line: ref.line, kind: ref.kind });
    }
    if (wiringSourceKind(f) === "test" && !sn.relations.testedBy.some((t) => t.target === f.path)) {
      sn.relations.testedBy.push({ target: f.path, basis });
    }
  }

  function resolve(f, ref) {
    const set = /\.wasm$/i.test(ref.ref) ? wasm : fungi;
    return resolveHostRef(f.path, ref, set, byPath, byBase);
  }

  function modulePath(from, spec) {
    if (!spec.startsWith(".")) return null;
    const p = cleanPath(path.posix.join(path.posix.dirname(from), spec));
    if (p === null) return null;
    for (const ext of ["", ".ts", ".js", ".mjs", ".cjs", ".tsx"]) if (all.has(p + ext)) return p + ext;
    if (p.endsWith(".js") && all.has(p.slice(0, -3) + ".ts")) return p.slice(0, -3) + ".ts";
    return null;
  }

  for (const f of files) {
    const h = f.hostWiring;
    if (!h || !JS.has(f.language)) continue;
    for (const ref of h.refs || []) link(f, resolve(f, ref), ref, ref.kind === "constructed" ? "INFERRED" : "ASSERTED");

    for (const c of h.calls || []) {
      const mp = modulePath(f.path, c.from);
      const mod = mp && byPath.get(mp);
      if (!mod?.hostWiring) continue;
      for (const l of mod.hostWiring.loaders || []) {
        if (l.name !== c.name) continue;
        const arg = c.args[l.index];
        if (typeof arg !== "string" || !arg || arg.includes("..") || arg.startsWith("/")) continue;
        const value = l.pattern.split("__MYCOMAP_ARG__").join(arg);
        if (!EXT.test(value)) continue;
        const ref = { ref: value, anchored: l.anchored, line: c.line, kind: "constructed" };
        link(f, resolve(mod, ref), ref, "INFERRED");
      }
    }

    for (const m of h.manifests || []) {
      const mp = resolveHostRef(f.path, m, all, byPath);
      const manifest = mp && byPath.get(mp);
      if (!manifest || manifest.language !== "json" || !manifest.hostWiring) continue;
      // A manifest's own directory is not sufficient evidence of production use.
      if (archiveDirFor(manifest.path) || manifest.status === "test") continue;
      for (const ref of manifest.hostWiring.refs || []) {
        const target = resolve(manifest, ref);
        if (!target) continue;
        const node = byPath.get(target);
        // Manifest entries must match the indexed content when a content hash exists.
        if (node.sha256 && /^[a-f0-9]{64}$/i.test(node.sha256) && ref.pin !== node.sha256) continue;
        link(f, target, { ...ref, line: m.line, kind: "manifest-pin" }, "INFERRED");
      }
    }
  }
  return { links };
}
