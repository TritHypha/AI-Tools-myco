// classifier.mjs — Evidence-backed intent classifier, status detector, and
// confidence/basis grader (ASSERTED vs INFERRED; uncertain files -> "unknown").

import * as path from "node:path";
import { isCodeLanguage, isDocLanguage } from "./parser.mjs";

const EXACT_SELF_CORRECTION = [
  /^\.?eslintrc(\..+)?$/i,
  /^eslint\.config\.(js|mjs|cjs|ts)$/i,
  /^\.?prettierrc(\..+)?$/i,
  /^prettier\.config\.(js|mjs|cjs|ts)$/i,
  /^biome\.jsonc?$/i,
  /^tsconfig(\..+)?\.json$/i,
  /^\.stylelintrc(\..+)?$/i,
  /^\.editorconfig$/i,
  /^\.markdownlint(\..+)?$/i,
  /^ruff\.toml$/i,
  /^\.flake8$/i,
  /^mypy\.ini$/i,
  /^clippy\.toml$/i,
  /^rustfmt\.toml$/i,
  /^\.pre-commit-config\.ya?ml$/i,
  /^\.drift-duplicates-allow$/i,
];

const EXACT_CONFIG = [
  /^package\.json$/i,
  /^package-lock\.json$/i,
  /^pnpm-lock\.yaml$/i,
  /^yarn\.lock$/i,
  /^cargo\.toml$/i,
  /^pyproject\.toml$/i,
  /^go\.mod$/i,
  /^next\.config\.(js|mjs|cjs|ts)$/i,
  /^vite\.config\.(js|mjs|cjs|ts)$/i,
  /^vitest\.config\.(js|mjs|cjs|ts)$/i,
  /^jest\.config\.(js|mjs|cjs|ts)$/i,
  /^tailwind\.config\.(js|mjs|cjs|ts)$/i,
  /^postcss\.config\.(js|mjs|cjs|ts)$/i,
  /^dockerfile(\..+)?$/i,
  /^docker-compose(\..+)?\.ya?ml$/i,
  /^\.gitignore$/i,
  /^\.gitattributes$/i,
  /^\.dockerignore$/i,
  /^\.npmrc$/i,
  /^\.nvmrc$/i,
  /^makefile$/i,
  /^cmakelists\.txt$/i,
];

const EXACT_DOC_GOVERNANCE = [
  /^security\.md$/i,
  /^audit\.md$/i,
  /^license(\.md|\.txt)?$/i,
  /^notice(\.md|\.txt)?$/i,
  /^changelog\.md$/i,
  /^contributing\.md$/i,
  /^code_of_conduct\.md$/i,
  /^support\.md$/i,
  /^provenance\.md$/i,
  /^agents\.md$/i,
  /^claude\.md$/i,
  /^standards\.md$/i,
];

const EXACT_DOC_ARCHITECTURE = [
  /^readme(\.[a-z]{2})?\.md$/i,
  /^design\.md$/i,
  /^architecture\.md$/i,
  /^roadmap.*\.md$/i,
  /^spec(ification)?\.md$/i,
  /^index\.md$/i,
];

// Domain signal rules (applied to path segments, symbols, imports, headings, and bounded content).
const SIGNAL_RULES = [
  {
    category: "service-auth",
    pathRe: /(?:^|[\/_.-])(auth|authn|authz|cert|certs|certificate|certificates|pki|crl|revocation|issuer|delegation|signing|signer|login|session|rbac|permission|permissions|oauth|jwt|trust|root-?key|credential|gate|admission|security)(?:$|[\/_.-])/i,
    symbolRe: /(auth|cert|certificate|x509|crl|revok|issuer|delegat|sign(?:er|ature|ing)?|verify(?:cert|token|sig|trust|auth)|login|logout|session|token|jwt|oauth|rbac|permission|trust|rootkey|gate|admit|policy)/i,
    importRe: /(jsonwebtoken|passport|next-auth|@auth|jose|oauth|oidc|x509|pki|cert|auth|revocation|issuer|signer|trust)/i,
    contentRe: /\b(certificate|x\.509|revocation\s+list|crl|delegated\s+issuer|root\s+key|authenticate|authorization|bearer\s+token|jwt|oauth|rbac|permission\s+check|verify\s+signature|cert\s+chain)\b/i,
  },
  {
    category: "service-crypto",
    pathRe: /(?:^|[\/_.-])(crypto|cipher|ciphers|encrypt|decrypt|hash|hashing|sha256|sha256d|shake256|ed25519|mldsa|ml-dsa|kyber|aes|hmac|merkle|attestation|digest|keystore|tmx)(?:$|[\/_.-])/i,
    symbolRe: /(cipher|encrypt|decrypt|hash|sha256|shake256|ed25519|mldsa|kyber|aes|gcm|chacha|hmac|merkle|attest|digest|kdf|pbkdf|scrypt|argon2)/i,
    importRe: /(node:crypto|^crypto$|@noble\/|tweetnacl|libsodium|sodium|argon2|bcrypt|blake|sha256|shake|merkle|cipher)/i,
    contentRe: /\b(aes-256|chacha20|ed25519|ml-dsa|fips\s*20[234]|shake256|sha256d|merkle\s+(tree|root)|ciphertext|plaintext|hmac-sha|nonce|key\s+derivation)\b/i,
  },
  {
    category: "service-api",
    pathRe: /(?:^|[\/_.-])(api|routes?|router|endpoints?|controllers?|handlers?|middleware|rpc|grpc|graphql|zmq|webhook|webhooks|server|http)(?:$|[\/_.-])/i,
    symbolRe: /(^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$|handler|controller|router|route|endpoint|middleware|serveHttp|createServer|listen|zmq|rpc)/i,
    importRe: /(express|fastify|koa|hono|next\/server|node:http|node:https|zeromq|zmq|ws|socket\.io|trpc|graphql|apollo)/i,
    contentRe: /\b(NextResponse|NextRequest|createServer|app\.(get|post|put|delete|use)|status\(200\)|status\(40[0134]\)|Content-Type|application\/json)\b/,
  },
  {
    category: "service-data",
    pathRe: /(?:^|[\/_.-])(db|database|sql|sqlite|postgres|prisma|drizzle|schema|schemas|migrations?|storage|store|cache|repo|repository|repositories|models?|spore|tritmesh|persist)(?:$|[\/_.-])/i,
    symbolRe: /(query|migrate|schema|repository|store|cache|save|load|upsert|select|insert|sqlite|postgres|spore|tritmesh)/i,
    importRe: /(node:sqlite|better-sqlite3|sqlite3|pg|postgres|mysql|prisma|@prisma|drizzle|mongoose|redis|ioredis|knex|typeorm)/i,
    contentRe: /\b(CREATE\s+TABLE|ALTER\s+TABLE|SELECT\s+.+\s+FROM|INSERT\s+INTO|BEGIN\s+TRANSACTION|prisma\.|drizzle\()/i,
  },
  {
    category: "service-compute",
    pathRe: /(?:^|[\/_.-])(compiler|compile|parser|parse|lexer|lex|ast|ir|gir|vm|runtime|engine|kernel|kernels|cuda|ptx|gpu|miner|mining|regex|dfa|nfa|automaton|wasm|lowering|solver|tensor|matrix|freivalds)(?:$|[\/_.-])/i,
    symbolRe: /(compile|parse|tokenize|lex|lower|emit|eval|execute|runKernel|mine|sha256d|dfa|nfa|match|regex|tensor|matmul|freivalds|vm)/i,
    importRe: /(wasm|webassembly|cuda|ptx|llvm|ast|parser|lexer|compiler|regex)/i,
    contentRe: /\b(__global__|__device__|threadIdx|blockIdx|opcode|bytecode|abstract\s+syntax\s+tree|lowering|register\s+alloc|deterministic\s+finite\s+automaton)\b/i,
  },
  {
    category: "service-infra",
    pathRe: /(?:^|[\/_.-])(infra|telemetry|sensor|sensors|nvml|hwinfo|thermal|temp|temperature|supervisor|worker|workers|ipc|scheduler|cron|logger|logging|metrics|monitor|monitoring|watchdog|health|daemon)(?:$|[\/_.-])/i,
    symbolRe: /(telemetry|sensor|nvml|hwinfo|thermal|temp|supervisor|spawnWorker|worker|schedule|logger|metric|monitor|watchdog|healthCheck)/i,
    importRe: /(node:worker_threads|node:child_process|node:os|pino|winston|prom-client|opentelemetry|nvml|hwinfo)/i,
    contentRe: /\b(HWiNFO|NVML|thermal\s+throttle|temperature|heartbeat|watchdog|worker_threads|child_process|healthcheck)\b/i,
  },
  {
    category: "component",
    pathRe: /(?:^|[\/_.-])(components?|ui|views?|widgets?|modals?|forms?|buttons?|styles?|layouts?|templates?|frontend)(?:$|[\/_.-])/i,
    symbolRe: /(Component|Modal|Dialog|Button|Form|Card|Navbar|Sidebar|Header|Footer|Table|Panel|View|Layout|Page)$/,
    importRe: /(^react$|^react-dom|next\/link|next\/image|lucide-react|@radix-ui|clsx|tailwind|styled-components|vue|svelte)/i,
    contentRe: /\b(useState|useEffect|useMemo|useCallback|className=|return\s*\(\s*<[A-Za-z])/,
  },
  {
    category: "helper",
    pathRe: /(?:^|[\/_.-])(helpers?|utils?|utilities|common|shared|lib|adapters?|wrappers?|formatters?|validators?|constants?|types)(?:$|[\/_.-])/i,
    symbolRe: /(format|normalize|sanitize|validate|parse|stringify|encode|decode|escape|clamp|merge|pick|omit|chunk|debounce|throttle|helper|util)/i,
    importRe: /\/(utils?|helpers?|common|shared|lib)\b/i,
    contentRe: null,
  },
  {
    category: "self-correction",
    pathRe: /(?:^|[\/_.-])(eslint|prettier|biome|lint|linter|drift|path-leak|guard|checker|check|audit|verify|preflight|sanitize|ci|workflows?|hooks?|husky)(?:$|[\/_.-])/i,
    symbolRe: /(lint|checkDrift|driftCheck|pathLeak|guard|audit|preflight|verify|validateContract|selfCheck|selfTest)/i,
    importRe: /(eslint|prettier|biome|typescript|zod|ajv)/i,
    contentRe: /\b(eslint|drift-check|path-leak-guard|self-test|fail-closed|preflight|github\/workflows)\b/i,
  },
  {
    category: "entrypoint",
    pathRe: /(?:^|[\/_.-])(cli|main|index|app|server|boot|bootstrap|entry|bin|page|layout)\.[^/]+$/i,
    symbolRe: /(^main$|^runCli$|^startServer$|^bootstrap$|^run$)/i,
    importRe: /(node:util|commander|yargs|cac|meow)/i,
    contentRe: /(#!\/usr\/bin\/env|process\.argv|parseArgs\()/,
  },
];

// Archive directory detection. A directory segment marks archived (deprecated) content when
// it is exactly an archive word, or has "archive"/"archived"/"archives" as a prefix or suffix
// token separated by - _ or . (e.g. archive-ts-packages/, ts-packages-archive/, old_archive/).
// Exceptions: names where "archive" is the product subject (data-archive, galerina-data-archive)
// and unrelated words that merely contain the letters (architecture, research, archiver).
const ARCHIVE_WORDS = new Set(["archive", "archived", "archives"]);
const ARCHIVE_SUBJECT_PREFIXES = new Set(["data", "file", "document", "documents", "doc", "media", "email", "mail", "photo", "digital", "web", "news"]);

export function isArchiveDirSegment(segment) {
  const s = String(segment || "").toLowerCase();
  if (ARCHIVE_WORDS.has(s)) return true;
  const tokens = s.split(/[-_.]+/).filter(Boolean);
  if (tokens.length < 2) return false;
  if (ARCHIVE_WORDS.has(tokens[0])) return true;
  const last = tokens[tokens.length - 1];
  if (last === "archived") return true;
  if (last === "archive" || last === "archives") {
    return !ARCHIVE_SUBJECT_PREFIXES.has(tokens[tokens.length - 2]);
  }
  return false;
}

export function archiveDirFor(posixPath) {
  const dirs = posixPath.split("/").slice(0, -1);
  return dirs.find((d) => isArchiveDirSegment(d)) || null;
}

const SOURCE_CODE_EXT = /\.(fungi|gate|ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rs|go|c|h|cc|cpp|hpp|cu|ps1|sh)$/i;

// Structural artifact kinds for non-source files. Returns { kind, category } or null.
// Only clearly identifiable artifacts are returned; anything else stays for normal scoring.
export function structuralArtifact(posixPath, language) {
  const base = posixPath.split("/").pop() || "";
  const b = base.toLowerCase();
  const lower = posixPath.toLowerCase();
  const dirs = lower.split("/").slice(0, -1);
  const ext = b.includes(".") ? "." + b.split(".").pop() : "";
  const isSource = SOURCE_CODE_EXT.test(b);
  const inDir = (re) => dirs.some((d) => re.test(d));

  if (!isSource && (inDir(/^(fixtures?|__fixtures__|golden|snapshots?|__snapshots__)$/) || /\.(fixture|golden|snap)\.[a-z0-9]+$/.test(b))) {
    return { kind: "fixture", category: "test" };
  }
  if (!isSource && (/(^|[._-])receipts?([._-]|$)/.test(b) || inDir(/^receipts?$/))) {
    return { kind: "receipt", category: "doc-governance" };
  }
  if (ext === ".log" || (!isSource && inDir(/^logs?$/))) {
    return { kind: "log", category: "service-infra" };
  }
  if (!isSource && inDir(/^evidence$/) && [".txt", ".json", ".jsonl", ".tap", ".csv"].includes(ext)) {
    return { kind: "evidence", category: "doc-governance" };
  }
  if (
    ext === ".wat" || ext === ".wasm" || ext === ".tsbuildinfo" ||
    b === "sbom.json" || b === "galerina-package.json" || /\.lock$/.test(b) || b === "package-lock.json" || /\.lmanifest(\.json)?$/.test(b) || b === "build-manifest.json" ||
    dirs.includes(".graph") || inDir(/^generated$/)
  ) {
    return { kind: "generated", category: ext === ".wat" || ext === ".wasm" ? "service-compute" : "config" };
  }
  if ([".csv", ".tsv", ".jsonl", ".ndjson"].includes(ext)) {
    return { kind: "data", category: "service-data" };
  }
  if (!isSource && inDir(/^data$/) && [".json", ".xml", ".yaml", ".yml"].includes(ext)) {
    return { kind: "data", category: "service-data" };
  }
  if (!isSource && inDir(/^(results|benchmark-results)$/) && [".json", ".txt", ".csv"].includes(ext)) {
    return { kind: "data", category: "service-data" };
  }
  if (/^licen[cs]e(\.(md|txt))?$/.test(b)) {
    return { kind: "license", category: "doc-governance" };
  }
  return null;
}

function addScore(scores, evidence, category, weight, kind, signal, line) {
  scores.set(category, (scores.get(category) || 0) + weight);
  if (evidence.length < 40) {
    const item = { kind, signal: String(signal).slice(0, 120), category };
    if (typeof line === "number") item.line = line;
    evidence.push(item);
  }
}

export function classifyFile(relPath, parsed, content) {
  const posix = relPath.replace(/\\/g, "/");
  const base = path.basename(posix);
  const baseLower = base.toLowerCase();
  const dirLower = path.dirname(posix).toLowerCase();
  const ext = path.extname(baseLower);

  const scores = new Map();
  const evidence = [];
  let assertedCategory = null;

  // 1. Exact ASSERTED structural rules
  if (posix.startsWith(".github/workflows/") || posix.startsWith(".github/actions/")) {
    assertedCategory = "self-correction";
    addScore(scores, evidence, "self-correction", 10, "path", "GitHub workflow/action");
  }
  if (!assertedCategory && EXACT_SELF_CORRECTION.some((re) => re.test(base))) {
    assertedCategory = "self-correction";
    addScore(scores, evidence, "self-correction", 10, "path", "exact self-correction config: " + base);
  }
  if (!assertedCategory && EXACT_CONFIG.some((re) => re.test(base))) {
    assertedCategory = "config";
    addScore(scores, evidence, "config", 10, "path", "exact config manifest: " + base);
  }

  // Test files (ASSERTED when matching standard test path/naming)
  const isTestPath =
    /(^|\/)(__tests__|tests?|specs?|fixtures?|mocks?|golden|benchmarks?|bench|fuzz)(\/|$)/i.test(posix) ||
    /\.(test|spec|bench|fuzz)\.[a-z0-9]+$/i.test(baseLower) ||
    /^test_.*\.py$/i.test(baseLower) ||
    (isCodeLanguage(parsed.language) && /^(?:kat|known[-_]answer)[-_][a-z0-9].*\.[a-z0-9]+$/i.test(baseLower)) ||
    /_test\.(go|rs|py|ts|js|mjs)$/i.test(baseLower);

  if (isTestPath && !isDocLanguage(parsed.language)) {
    assertedCategory = "test";
    addScore(scores, evidence, "test", 10, "path", "test path/filename pattern");
  }

  // Document classification (Markdown, LaTeX, Text, RST)
  const isDoc = isDocLanguage(parsed.language);
  if (isDoc) {
    if (ext === ".tex" || ext === ".sty" || ext === ".bib") {
      assertedCategory = "doc-math";
      addScore(scores, evidence, "doc-math", 10, "extension", "LaTeX/BibTeX document (" + ext + ")");
    }
    if (!assertedCategory && EXACT_DOC_GOVERNANCE.some((re) => re.test(base))) {
      assertedCategory = "doc-governance";
      addScore(scores, evidence, "doc-governance", 9, "path", "governance/policy document: " + base);
    }
    if (!assertedCategory && EXACT_DOC_ARCHITECTURE.some((re) => re.test(base))) {
      addScore(scores, evidence, "doc-architecture", 6, "path", "architecture/readme document: " + base);
    }
    if (/(^|\/)(proofs?|math|mathematics|formal|theorems?|kleene|ternary)(\/|$)/i.test(posix) || /proof|theorem|lemma|math|kleene|k3|ternary/i.test(baseLower)) {
      addScore(scores, evidence, "doc-math", 6, "path", "math/proof path signal");
    }
    if (parsed.markers.hasMathBlocks) {
      addScore(scores, evidence, "doc-math", 5, "keyword", "mathematical notation/equations/LaTeX blocks");
    }
    if (parsed.markers.hasProofKeywords) {
      addScore(scores, evidence, "doc-math", 5, "keyword", "theorem/lemma/proof/formal-methods terminology");
    }
    if (/(^|\/)(hardware|schematics?|package-schematics|engineering|specs?|runbooks?|thermal|pcb|photonic|circuits?)(\/|$)/i.test(posix) || /schematic|hardware|thermal|runbook|protocol|bom|datasheet|tolerance/i.test(baseLower)) {
      addScore(scores, evidence, "doc-engineering", 6, "path", "engineering/hardware path signal");
    }
    if (parsed.markers.hasEngineeringUnits) {
      addScore(scores, evidence, "doc-engineering", 5, "keyword", "engineering units/tolerances/hardware terms");
    }
    if (/(^|\/)(governance|security|audit|rd|intake|receipts?|policies|compliance)(\/|$)/i.test(posix) || /(audit|security|governance|intake|receipt|rd-\d+|zero-trust|policy|compliance)/i.test(baseLower)) {
      addScore(scores, evidence, "doc-governance", 6, "path", "governance/security/R&D path signal");
    }
    if (/(^|\/)(docs?|architecture|design|adr|rfcs?|guides?|reference)(\/|$)/i.test(posix)) {
      addScore(scores, evidence, "doc-architecture", 4, "path", "documentation/architecture folder");
    }
    for (const h of parsed.headings) {
      if (/theorem|lemma|proof|corollary|kleene|k3|equation|formal|algebra|ternary|matrix|tensor/i.test(h.text)) {
        addScore(scores, evidence, "doc-math", 3, "heading", h.text, h.line);
      } else if (/hardware|thermal|voltage|power|schematic|tolerance|runbook|wiring|circuit|pcb|gpu|cpu|benchmark|sensor/i.test(h.text)) {
        addScore(scores, evidence, "doc-engineering", 3, "heading", h.text, h.line);
      } else if (/security|audit|governance|compliance|policy|zero-trust|threat\s+model|licence|license|intake|revocation/i.test(h.text)) {
        addScore(scores, evidence, "doc-governance", 3, "heading", h.text, h.line);
      } else if (/architecture|design|overview|install|usage|api|roadmap|components?|structure/i.test(h.text)) {
        addScore(scores, evidence, "doc-architecture", 2, "heading", h.text, h.line);
      }
    }
  }

  // 2. Domain rules for code & config files (and secondary tagging for docs)
  if (!isDoc) {
    if (parsed.language === "tsx" || parsed.language === "jsx" || parsed.language === "vue" || parsed.language === "svelte" || parsed.language === "css" || parsed.language === "html") {
      addScore(scores, evidence, "component", 4, "extension", "UI language: " + parsed.language);
    }
    if (parsed.language === "sql") {
      addScore(scores, evidence, "service-data", 6, "extension", "SQL schema/query file");
    }
    if (parsed.language === "cuda" || parsed.language === "ptx") {
      addScore(scores, evidence, "service-compute", 7, "extension", "GPU/CUDA/PTX compute file");
    }
    if (["json", "yaml", "toml", "ini"].includes(parsed.language) && !assertedCategory) {
      if (/(config|settings|manifest|schema|tsconfig|eslint|prettier)/i.test(baseLower)) {
        addScore(scores, evidence, "config", 4, "path", "config data file: " + base);
      }
    }
    if (parsed.packageMeta) {
      const hasLintScript = parsed.packageMeta.scripts.some((s) => /lint|check|drift|format|typecheck/i.test(s));
      if (hasLintScript) {
        addScore(scores, evidence, "self-correction", 3, "keyword", "package.json has lint/check scripts");
      }
    }

    const headSample = content.slice(0, 12000);
    for (const rule of SIGNAL_RULES) {
      if (rule.pathRe && rule.pathRe.test(posix)) {
        const w = rule.category === "entrypoint" ? 4 : 6;
        addScore(scores, evidence, rule.category, w, "path", "path matches " + rule.category);
      }
      if (rule.symbolRe) {
        let symHits = 0;
        for (const sym of parsed.symbols) {
          if (rule.symbolRe.test(sym.name)) {
            symHits++;
            if (symHits <= 3) {
              addScore(scores, evidence, rule.category, 3, "symbol", sym.kind + " " + sym.name, sym.line);
            }
          }
        }
      }
      if (rule.importRe) {
        let impHits = 0;
        for (const imp of parsed.imports) {
          if (rule.importRe.test(imp.specifier)) {
            impHits++;
            if (impHits <= 3) {
              addScore(scores, evidence, rule.category, 3, "import", imp.specifier, imp.line);
            }
          }
        }
      }
      if (rule.contentRe && rule.contentRe.test(headSample)) {
        const m = headSample.match(rule.contentRe);
        addScore(scores, evidence, rule.category, 2, "keyword", m ? m[0].slice(0, 60) : rule.category);
      }
    }
  }

  // 2b. Structural artifact kind (fixture, receipt, log, evidence, generated, data, license).
  const artifact = structuralArtifact(posix, parsed.language);
  if (artifact) {
    addScore(scores, evidence, artifact.category, 10, "path", artifact.kind + " artifact: " + base);
  }

  // Rank categories
  const ranked = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  // Domain category of compiled output, ignoring the generic "wasm" compute path signal.
  let generatedDomain = null;
  if (artifact && artifact.kind === "generated" && artifact.category === "service-compute" && !assertedCategory) {
    const dom = ranked.find(([cat, sc]) => cat !== "service-compute" && sc >= 6 && cat.startsWith("service-"));
    if (dom) generatedDomain = dom[0];
  }

  const MIN_PRIMARY_SCORE = 4;

  let primaryCategory = "unknown";
  let confidence = "none";
  let basis = "INFERRED";

  if (artifact && artifact.kind !== "generated" && assertedCategory !== "test") {
    // The structural role of a non-source artifact outweighs incidental domain keywords.
    primaryCategory = artifact.category;
    confidence = "high";
    basis = "ASSERTED";
  } else if (assertedCategory) {
    primaryCategory = assertedCategory;
    confidence = "high";
    basis = "ASSERTED";
  } else if (artifact && artifact.kind === "generated" && !generatedDomain) {
    // Generated output: compiled .wat/.wasm keeps a confident domain category (e.g. auth);
    // otherwise classify by what it is (compiled output -> service-compute, build metadata -> config).
    primaryCategory = artifact.category;
    confidence = "medium";
    basis = "ASSERTED";
  } else if (generatedDomain) {
    primaryCategory = generatedDomain;
    basis = "INFERRED";
    confidence = "medium";
  } else if (ranked.length > 0 && ranked[0][1] >= MIN_PRIMARY_SCORE) {
    primaryCategory = ranked[0][0];
    basis = "INFERRED";
    confidence = ranked[0][1] >= 9 ? "high" : ranked[0][1] >= 6 ? "medium" : "low";
  }

  const secondaryCategories = ranked
    .filter(([cat, sc]) => cat !== primaryCategory && sc >= 4)
    .slice(0, 3)
    .map(([cat]) => cat);

  // 3. Implementation Status: unverified | test | planned | deprecated
  // "unverified" is the default: mycomap reads structure only and never builds, runs, or
  // tests code, so it cannot claim a file is "working".
  let status = "unverified";
  const archiveDir = archiveDirFor(posix);
  if (primaryCategory === "test" || isTestPath) {
    status = "test";
  } else if (
    archiveDir ||
    /(^|\/)(deprecated|legacy|retired|obsolete|old)(\/|$)/i.test(posix) ||
    /(deprecated|legacy|retired|obsolete)/i.test(baseLower) ||
    parsed.markers.hasDeprecated
  ) {
    status = "deprecated";
  } else if (
    parsed.markers.isStub ||
    parsed.markers.hasDesignTag ||
    parsed.markers.hasAspirationalTag ||
    (isDoc && /(roadmap|proposal|draft|wishlist|todo|rfc|plan)/i.test(baseLower) && !parsed.markers.hasShippedTag)
  ) {
    status = "planned";
  }

  // Keep only evidence items relevant to primary/secondary (or top signals)
  const relevantCats = new Set([primaryCategory, ...secondaryCategories]);
  const filteredEvidence = primaryCategory === "unknown"
    ? evidence.slice(0, 5)
    : evidence.filter((e) => relevantCats.has(e.category)).slice(0, 12);

  if (archiveDir) {
    filteredEvidence.push({ kind: "path", signal: "archive directory: " + archiveDir, category: primaryCategory });
  }

  return {
    primaryCategory,
    secondaryCategories,
    confidence,
    basis,
    status,
    artifactKind: artifact ? artifact.kind : null,
    evidence: filteredEvidence,
  };
}
