// parser.mjs — Static, offline, read-only extractor for software source,
// .fungi/.gate files, mathematical documents, and engineering documents.
// Extracts locator-only metadata (symbols, imports, headings, markers) — never stores bodies.

import * as path from "node:path";
import { fileDeprecationLine } from "./deprecation.mjs";
import { extractHostWiring, extractManifestPins } from "./host-wiring.mjs";

const EXT_LANG = new Map([
  [".fungi", "fungi"],
  [".gate", "gate"],
  [".ts", "typescript"],
  [".tsx", "tsx"],
  [".mts", "typescript"],
  [".cts", "typescript"],
  [".js", "javascript"],
  [".jsx", "jsx"],
  [".mjs", "javascript"],
  [".cjs", "javascript"],
  [".py", "python"],
  [".rs", "rust"],
  [".go", "go"],
  [".c", "c"],
  [".h", "c"],
  [".cc", "cpp"],
  [".cpp", "cpp"],
  [".hpp", "cpp"],
  [".cu", "cuda"],
  [".cuh", "cuda"],
  [".ptx", "ptx"],
  [".java", "java"],
  [".cs", "csharp"],
  [".php", "php"],
  [".rb", "ruby"],
  [".sh", "shell"],
  [".bash", "shell"],
  [".ps1", "powershell"],
  [".psm1", "powershell"],
  [".bat", "batch"],
  [".cmd", "batch"],
  [".sql", "sql"],
  [".graphql", "graphql"],
  [".gql", "graphql"],
  [".html", "html"],
  [".htm", "html"],
  [".css", "css"],
  [".scss", "css"],
  [".vue", "vue"],
  [".svelte", "svelte"],
  [".md", "markdown"],
  [".mdx", "markdown"],
  [".rst", "rst"],
  [".txt", "text"],
  [".tex", "latex"],
  [".sty", "latex"],
  [".bib", "bibtex"],
  [".json", "json"],
  [".jsonc", "json"],
  [".yaml", "yaml"],
  [".yml", "yaml"],
  [".toml", "toml"],
  [".ini", "ini"],
  [".xml", "xml"],
  [".csv", "csv"],
]);

export function detectLanguage(relPath) {
  const base = path.basename(relPath).toLowerCase();
  if (base === "dockerfile" || base.startsWith("dockerfile.")) return "dockerfile";
  if (base === "makefile") return "makefile";
  const ext = path.extname(base);
  return EXT_LANG.get(ext) || "other";
}

export function isCodeLanguage(lang) {
  return [
    "fungi", "gate", "typescript", "tsx", "javascript", "jsx",
    "python", "rust", "go", "c", "cpp", "cuda", "ptx",
    "java", "csharp", "php", "ruby", "shell", "powershell",
    "sql", "graphql", "vue", "svelte", "html", "css",
  ].includes(lang);
}

export function isDocLanguage(lang) {
  return ["markdown", "rst", "text", "latex", "bibtex"].includes(lang);
}

function pushUnique(arr, seen, key, item, max = 120) {
  if (arr.length >= max || seen.has(key)) return;
  seen.add(key);
  arr.push(item);
}

/**
 * Parse file text into locator-only structural facts.
 */
export function parseFile(relPath, content) {
  const language = detectLanguage(relPath);
  const lines = content.split(/\r?\n/);
  const lineCount = lines.length;

  const symbols = [];
  const symSeen = new Set();
  const imports = [];
  const impSeen = new Set();
  const headings = [];
  const docPathRefs = [];
  const refSeen = new Set();

  let todoCount = 0;
  let nonEmptyCodeLines = 0;
  let hasDeprecated = false;
  let hasDesignTag = false;
  let hasShippedTag = false;
  let hasAspirationalTag = false;
  let hasMathBlocks = false;
  let hasProofKeywords = false;
  let hasEngineeringUnits = false;

  const isJsTs = ["typescript", "tsx", "javascript", "jsx"].includes(language);
  const isFungi = language === "fungi" || language === "gate";
  const isPy = language === "python";
  const isRust = language === "rust";
  const isC = ["c", "cpp", "cuda"].includes(language);
  const isGo = language === "go";
  const isDoc = isDocLanguage(language);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const lineNo = idx + 1;
    const trimmed = line.trim();

    if (trimmed && !trimmed.startsWith("//") && !trimmed.startsWith("#") && !trimmed.startsWith("/*") && !trimmed.startsWith("*")) {
      nonEmptyCodeLines++;
    }

    if (/\b(TODO|FIXME|TBD|STUB|NOT_IMPLEMENTED|UNIMPLEMENTED)\b/i.test(trimmed)) {
      todoCount++;
    }
    if (/\[DESIGN\]|\[PROPOSAL\]|\[DRAFT\]|\bstatus\s*:\s*(planned|draft|proposal|design)/i.test(trimmed)) {
      hasDesignTag = true;
    }
    if (/\[SHIPPED\]|\bstatus\s*:\s*(shipped|implemented|active)/i.test(trimmed)) {
      hasShippedTag = true;
    }
    if (/\[ASPIRATIONAL\]/i.test(trimmed)) {
      hasAspirationalTag = true;
    }

    // --- JS / TS ---
    if (isJsTs) {
      let m;
      if ((m = trimmed.match(/^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)/))) {
        pushUnique(symbols, symSeen, "fn:" + m[1], { name: m[1], kind: "function", line: lineNo, exported: trimmed.startsWith("export") });
      } else if ((m = trimmed.match(/^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)/))) {
        pushUnique(symbols, symSeen, "cls:" + m[1], { name: m[1], kind: "class", line: lineNo, exported: trimmed.startsWith("export") });
      } else if ((m = trimmed.match(/^export\s+(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/))) {
        pushUnique(symbols, symSeen, "var:" + m[1], { name: m[1], kind: "export", line: lineNo, exported: true });
      } else if ((m = trimmed.match(/^export\s+(?:interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/))) {
        pushUnique(symbols, symSeen, "type:" + m[1], { name: m[1], kind: "type", line: lineNo, exported: true });
      }
      // Imports
      const impRe = /(?:import\s+(?:[^'"]+\s+from\s+)?|export\s+[^'"]+\s+from\s+|require\s*\(\s*)['"]([^'"]+)['"]/g;
      while ((m = impRe.exec(trimmed)) !== null) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: m[1].startsWith(".") ? "local" : "external" });
      }
    }

    // --- .fungi / .gate ---
    if (isFungi) {
      let m;
      if ((m = trimmed.match(/^(?:export\s+|pub\s+)?(?:(secure|guarded|pure)\s+)?(flow|gate|fn|function|struct|type|contract|enum|module)\s+([A-Za-z_][A-Za-z0-9_-]*)/))) {
        const kind = m[1] ? m[1] + " " + m[2] : m[2];
        pushUnique(symbols, symSeen, kind + ":" + m[3], { name: m[3], kind, line: lineNo, exported: /^(export|pub)\b/.test(trimmed) || m[2] === "flow" || m[2] === "gate" });
      }
      if (!/^import\s+(?:plugin\b|type\s+[{*A-Za-z_]|[{*]|[A-Za-z_$][\w$-]*(?:\s*,\s*\{[^}]*\})?\s+from\s+)/.test(trimmed) && (m = trimmed.match(/^(?:import|use|from)\s+['"]?([A-Za-z0-9_./@-]+)['"]?/))) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: m[1].startsWith(".") ? "local" : "external" });
      }
    }

    // --- Python ---
    if (isPy) {
      let m;
      if ((m = line.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)/))) {
        pushUnique(symbols, symSeen, "fn:" + m[1], { name: m[1], kind: "function", line: lineNo, exported: !m[1].startsWith("_") });
      } else if ((m = line.match(/^class\s+([A-Za-z_][A-Za-z0-9_]*)/))) {
        pushUnique(symbols, symSeen, "cls:" + m[1], { name: m[1], kind: "class", line: lineNo, exported: !m[1].startsWith("_") });
      } else if ((m = trimmed.match(/^from\s+([A-Za-z0-9_.]+)\s+import\b/))) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: m[1].startsWith(".") ? "local" : "external" });
      } else if ((m = trimmed.match(/^import\s+([A-Za-z0-9_.]+)/))) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: "external" });
      }
    }

    // --- Rust ---
    if (isRust) {
      let m;
      if ((m = trimmed.match(/^(pub(?:\([^)]+\))?\s+)?(?:async\s+)?(fn|struct|enum|trait|mod)\s+([A-Za-z_][A-Za-z0-9_]*)/))) {
        pushUnique(symbols, symSeen, m[2] + ":" + m[3], { name: m[3], kind: m[2], line: lineNo, exported: Boolean(m[1]) });
      } else if ((m = trimmed.match(/^use\s+([A-Za-z0-9_:]+)/))) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: m[1].startsWith("crate::") || m[1].startsWith("super::") || m[1].startsWith("self::") ? "local" : "external" });
      }
    }

    // --- C / C++ / CUDA ---
    if (isC) {
      let m;
      if ((m = trimmed.match(/^#include\s+[<"]([^>"]+)[>"]/))) {
        pushUnique(imports, impSeen, m[1], { specifier: m[1], line: lineNo, kind: trimmed.includes('"') ? "local" : "external" });
      } else if ((m = trimmed.match(/^(?:__global__|__device__|__host__|static|inline|extern)?\s*(?:[A-Za-z_][A-Za-z0-9_:*<>\s]+)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\([^;]*\)\s*\{?$/))) {
        if (!["if", "for", "while", "switch", "return", "catch"].includes(m[1])) {
          const kind = trimmed.startsWith("__global__") ? "cuda-kernel" : "function";
          pushUnique(symbols, symSeen, kind + ":" + m[1], { name: m[1], kind, line: lineNo, exported: !trimmed.startsWith("static") });
        }
      }
    }

    // --- Go ---
    if (isGo) {
      let m;
      if ((m = trimmed.match(/^func\s+(?:\([^)]+\)\s+)?([A-Za-z_][A-Za-z0-9_]*)/))) {
        pushUnique(symbols, symSeen, "fn:" + m[1], { name: m[1], kind: "function", line: lineNo, exported: /^[A-Z]/.test(m[1]) });
      } else if ((m = trimmed.match(/^type\s+([A-Za-z_][A-Za-z0-9_]*)\s+(struct|interface)/))) {
        pushUnique(symbols, symSeen, m[2] + ":" + m[1], { name: m[1], kind: m[2], line: lineNo, exported: /^[A-Z]/.test(m[1]) });
      }
    }

    // --- Docs / Math / Engineering ---
    if (isDoc) {
      let m;
      if ((m = trimmed.match(/^(#{1,4})\s+(.+)$/)) && headings.length < 60) {
        headings.push({ level: m[1].length, text: m[2].trim().slice(0, 140), line: lineNo });
      }
      if (language === "latex" && (m = trimmed.match(/^\\(section|subsection|subsubsection|chapter)\*?\{([^}]+)\}/)) && headings.length < 60) {
        headings.push({ level: m[1] === "section" ? 1 : 2, text: m[2].trim().slice(0, 140), line: lineNo });
      }
      if (/\$\$|\\begin\{(equation|align|theorem|lemma|proof|corollary|matrix|pmatrix)\}|\\(forall|exists|sum|int|frac|in|subseteq|Rightarrow|iff)\b|[∀∃∈⊆⇒⇔∑∫∏≤≥≠±√∞∧∨¬⊢⊨]/.test(trimmed)) {
        hasMathBlocks = true;
      }
      if (/\b(theorem|lemma|corollary|proposition|axiom|q\.e\.d\.|qed|kleene\s+k3|three-valued\s+logic|balanced\s+ternary|formal\s+proof|induction\s+hypothesis|bijection|isomorphism|eigenvalue|variance|p-value)\b/i.test(trimmed)) {
        hasProofKeywords = true;
      }
      if (/\b(\d+(?:\.\d+)?\s*(?:°C|degC|mW|W|kW|MHz|GHz|kHz|mV|V|mA|A|Ω|ohm|nm|μm|mm|cm|ns|μs|ms|Gbps|MB\/s|GB\/s|TDP|RPM|dB|dBm)|schematic|bill\s+of\s+materials|BOM|thermal\s+budget|power\s+budget|tolerance|datasheet|pinout|PCB|circuit|runbook|test\s+protocol)\b/i.test(trimmed)) {
        hasEngineeringUnits = true;
      }
      // Extract markdown links and inline code file references for doc-code linking & stale detection
      const mdLinkRe = /\[[^\]]*\]\(([^)#\s]+)(?:#[^)]*)?\)/g;
      while ((m = mdLinkRe.exec(trimmed)) !== null) {
        const href = m[1];
        if (!/^https?:\/\//i.test(href) && !href.startsWith("mailto:")) {
          pushUnique(docPathRefs, refSeen, href, { ref: href, line: lineNo, kind: "link" }, Infinity);
        }
      }
      const codePathRe = /`([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+\.(?:ts|tsx|js|jsx|mjs|cjs|fungi|gate|py|rs|go|c|cpp|cu|json|md|yml|yaml|toml|sql))`/g;
      while ((m = codePathRe.exec(trimmed)) !== null) {
        pushUnique(docPathRefs, refSeen, m[1], { ref: m[1], line: lineNo, kind: "code-ref" }, Infinity);
      }
    }
  }

  // Whole-file JS/TS pass: multi-line import/export statements, dynamic import(),
  // and references to compiled .wasm artifacts (literal paths and loadWasm("name")).
  const wasmRefs = [];
  const wasmSeen = new Set();
  const fungiRefs = [];
  const fungiSeen = new Set();
  if (isJsTs) {
    const lineOf = (offset) => content.slice(0, offset).split(/\r?\n/).length;
    const addImp = (spec, offset) => {
      if (!spec) return;
      pushUnique(imports, impSeen, spec, { specifier: spec, line: lineOf(offset), kind: spec.startsWith(".") ? "local" : "external" });
    };
    let mm;
    const fromRe = /(?:^|[;\n])\s*(?:import|export)\s+(?:type\s+)?[^;"']*?\bfrom\s*["']([^"'\n]+)["']/g;
    while ((mm = fromRe.exec(content)) !== null) addImp(mm[1], mm.index);
    const sideRe = /(?:^|[;\n])\s*import\s*["']([^"'\n]+)["']/g;
    while ((mm = sideRe.exec(content)) !== null) addImp(mm[1], mm.index);
    const dynRe = /\b(?:import|require)\s*\(\s*["']([^"'\n]+)["']\s*\)/g;
    while ((mm = dynRe.exec(content)) !== null) addImp(mm[1], mm.index);

    const wasmLitRe = /["'`]([^"'`\n$]*\.wasm)["'`]/gi;
    while ((mm = wasmLitRe.exec(content)) !== null) {
      pushUnique(wasmRefs, wasmSeen, mm[1], { ref: mm[1], line: lineOf(mm.index), kind: "literal" }, 60);
    }
    // Loader convention: loadWasm("name") resolves to <name>.wasm next to the loader's wasm dir.
    const loaderRe = /\bload[A-Za-z]*Wasm[A-Za-z]*\s*\(\s*["']([A-Za-z0-9_.-]+)["']/g;
    while ((mm = loaderRe.exec(content)) !== null) {
      const ref = mm[1].endsWith(".wasm") ? mm[1] : mm[1] + ".wasm";
      pushUnique(wasmRefs, wasmSeen, ref, { ref, line: lineOf(mm.index), kind: "loader-name" }, 60);
    }
  }
  // .fungi sources named by manifests / build scripts (used to map .wasm -> .fungi).
  if (isJsTs || language === "json" || language === "other") {
    const lineOf2 = (offset) => content.slice(0, offset).split(/\r?\n/).length;
    let fm;
    const fungiRe = /["'`]([^"'`\n$]*[A-Za-z0-9_-]\.fungi)["'`]/g;
    while ((fm = fungiRe.exec(content)) !== null) {
      pushUnique(fungiRefs, fungiSeen, fm[1], { ref: fm[1], line: lineOf2(fm.index) }, 60);
    }
    const wasmInMetaRe = /["'`]([^"'`\n$]*[A-Za-z0-9_-]\.wasm)["'`]/gi;
    if (!isJsTs) {
      while ((fm = wasmInMetaRe.exec(content)) !== null) {
        pushUnique(wasmRefs, wasmSeen, fm[1], { ref: fm[1], line: lineOf2(fm.index), kind: "literal" }, 60);
      }
    }
  }

  if (isFungi) {
    // Remove comments while preserving quoted paths and line numbers.
    const clean = content.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
      (s) => s.startsWith("/") ? s.replace(/[^\n]/g, " ") : s);
    const patterns = [
      /^[ \t]*import\s+(?:type\s+)?(?:\{[^}]*\}|\*\s+as\s+[\w$-]+|[A-Za-z_$][\w$-]*(?:\s*,\s*\{[^}]*\})?)\s+from\s*["']([^"'\n]+)["']/gm,
      /^[ \t]*export\s+(?:type\s+)?(?:\{[^}]*\}|\*(?:\s+as\s+[\w$-]+)?)\s+from\s*["']([^"'\n]+)["']/gm,
      /^[ \t]*import\s+plugin\s+(?:[A-Za-z_-]+\s+)*["']([^"'\n]+)["']/gm,
    ];
    for (const re of patterns) {
      for (const m of clean.matchAll(re)) {
        const spec = m[1];
        const line = clean.slice(0, m.index).split("\n").length;
        pushUnique(imports, impSeen, spec, { specifier: spec, line, kind: spec.startsWith(".") ? "local" : "external" }, Infinity);
      }
    }
  }
  const hostWiring = extractHostWiring(relPath, content, language) || extractManifestPins(relPath, content, language);

  // Extract package.json scripts/deps as structural signals if JSON
  let packageMeta = null;
  if (path.basename(relPath).toLowerCase() === "package.json") {
    try {
      const parsed = JSON.parse(content);
      packageMeta = {
        name: typeof parsed.name === "string" ? parsed.name : null,
        scripts: parsed.scripts && typeof parsed.scripts === "object" ? Object.keys(parsed.scripts) : [],
        deps: [
          ...Object.keys(parsed.dependencies || {}),
          ...Object.keys(parsed.devDependencies || {}),
        ].slice(0, 60),
      };
    } catch {
      // ignore invalid JSON
    }
  }

  const isStub = isCodeLanguage(language) && (
    (nonEmptyCodeLines <= 2 && symbols.length === 0) ||
    (nonEmptyCodeLines <= 20 && todoCount >= 2) ||
    /throw\s+new\s+Error\s*\(\s*['"](?:not\s+implemented|todo|stub)/i.test(content)
  );

  hasDeprecated = fileDeprecationLine(content, language, isDoc) !== null;

  return {
    language,
    lineCount,
    symbols,
    imports,
    headings,
    docPathRefs,
    wasmRefs,
    fungiRefs,
    hostWiring,
    packageMeta,
    markers: {
      todoCount,
      nonEmptyCodeLines,
      hasDeprecated,
      hasDesignTag,
      hasShippedTag,
      hasAspirationalTag,
      hasMathBlocks,
      hasProofKeywords,
      hasEngineeringUnits,
      isStub,
    },
  };
}
