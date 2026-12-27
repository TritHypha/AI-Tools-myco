// taxonomy.mjs — Fixed category taxonomy for software engineering, mathematical
// documents, and engineering documents, plus domain synonym groups.

export const CATEGORIES = [
  { id: "entrypoint",      group: "software",    label: "Entrypoint & Bootstrap",       description: "CLI entrypoints, main files, app bootstraps, UI pages/layouts" },
  { id: "component",       group: "software",    label: "UI Component & View",          description: "Frontend components, views, templates, stylesheets, client UI" },
  { id: "service-auth",    group: "software",    label: "Auth, Certificates & Trust",   description: "Authentication, authorization, certificates, PKI, signing, revocation, permissions, zero-trust gates" },
  { id: "service-crypto",  group: "software",    label: "Cryptography & Ciphers",       description: "Ciphers, encryption, hashing, digital signatures, post-quantum primitives, Merkle attestation" },
  { id: "service-api",     group: "software",    label: "API, Routing & Transport",     description: "HTTP/REST/GraphQL/RPC/ZMQ/WebSocket routes, handlers, controllers, middleware" },
  { id: "service-data",    group: "software",    label: "Data, Storage & Schemas",      description: "Database schemas, migrations, repositories, caches, .spore/SQL/ORM persistence" },
  { id: "service-compute", group: "software",    label: "Core Engine & Compute",        description: "Compilers, parsers, lexers, algorithms, regex engines, GPU/CUDA/mining kernels, VMs" },
  { id: "service-infra",   group: "software",    label: "Infra, Telemetry & Workers",   description: "Hardware sensors, NVML/HWiNFO, supervisors, workers, IPC, logging, metrics, scheduling" },
  { id: "helper",          group: "software",    label: "Helper & Utility",             description: "Shared utilities, helpers, formatters, validators, types, constants, adapters" },
  { id: "self-correction", group: "software",    label: "Self-Correction & QA",         description: "Linters (ESLint/Prettier/Biome), type-checkers, drift/path guards, CI/CD verification, hooks" },
  { id: "config",          group: "software",    label: "Configuration & Manifest",     description: "Package manifests, build/compiler configs, Docker, environment templates, workspace config" },
  { id: "test",            group: "software",    label: "Test, Fixture & Benchmark",    description: "Unit/integration tests, fixtures, golden vectors, mocks, fuzzers, benchmarks" },
  { id: "doc-architecture",group: "docs",        label: "Architecture & Design Doc",    description: "READMEs, architecture specs, design documents, ADRs, schematics, roadmaps, guides" },
  { id: "doc-governance",  group: "docs",        label: "Governance, Security & R&D",   description: "Security policies, audits, compliance, zero-trust rules, licences, changelogs, R&D receipts" },
  { id: "doc-math",        group: "math",        label: "Mathematical Document",        description: "Proofs, theorems, lemmas, Kleene K3/ternary logic, formal methods, equations, LaTeX" },
  { id: "doc-engineering", group: "engineering", label: "Engineering Document",         description: "Hardware specs, thermal/power budgets, tolerances, schematics, runbooks, test protocols, BOMs" },
  { id: "unknown",         group: "fallback",    label: "Unknown / Unclassified",       description: "Insufficient evidence to assign a category confidently" },
];

export const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]));

// Synonym groups for intent-aware search (e.g. "auth" finds certificates, signing, login, permissions).
export const SYNONYM_GROUPS = [
  ["auth", "authentication", "authorization", "cert", "certificate", "certificates", "x509", "pki", "signing", "sign", "signer", "verify", "verifier", "login", "logout", "session", "token", "jwt", "oauth", "rbac", "permission", "permissions", "revocation", "crl", "issuer", "delegation", "trust", "rootkey", "gate", "guard", "admission"],
  ["crypto", "cryptography", "cipher", "ciphers", "encrypt", "encryption", "decrypt", "decryption", "hash", "hashing", "sha256", "sha256d", "shake256", "ed25519", "mldsa", "ml-dsa", "kyber", "aes", "gcm", "chacha", "hmac", "merkle", "signature", "attestation", "digest", "nonce"],
  ["lint", "linter", "eslint", "prettier", "biome", "self-correction", "selfcorrection", "drift", "drift-check", "path-leak", "typecheck", "tsc", "audit", "static-analysis", "ci", "workflow", "precommit", "husky", "format", "formatter"],
  ["helper", "helpers", "util", "utils", "utility", "utilities", "common", "shared", "lib", "adapter", "wrapper", "marshal", "serialize", "format", "parse"],
  ["api", "route", "routes", "router", "endpoint", "endpoints", "controller", "handler", "http", "rest", "graphql", "rpc", "zmq", "websocket", "middleware", "server", "webhook"],
  ["data", "database", "db", "sql", "sqlite", "postgres", "prisma", "drizzle", "schema", "migration", "storage", "store", "cache", "repository", "model", "spore", "tritmesh", "query"],
  ["compute", "compiler", "parser", "lexer", "ast", "ir", "gir", "vm", "runtime", "engine", "kernel", "cuda", "ptx", "gpu", "miner", "mining", "regex", "automaton", "dfa", "nfa", "wasm", "lowering"],
  ["infra", "telemetry", "sensor", "sensors", "nvml", "hwinfo", "thermal", "temperature", "supervisor", "worker", "ipc", "scheduler", "logger", "logging", "metrics", "monitor", "monitoring"],
  ["component", "ui", "view", "page", "layout", "modal", "button", "form", "widget", "react", "tsx", "jsx", "css", "tailwind", "frontend"],
  ["test", "tests", "spec", "fixture", "fixtures", "mock", "golden", "benchmark", "bench", "fuzz", "harness", "assert"],
  ["math", "mathematics", "theorem", "lemma", "proof", "proofs", "corollary", "kleene", "k3", "ternary", "trit", "trits", "balanced-ternary", "equation", "formula", "matrix", "tensor", "formal", "statistics", "probability", "latex"],
  ["engineering", "hardware", "thermal", "voltage", "power", "watt", "wattage", "tolerance", "schematic", "schematics", "pcb", "circuit", "mechanical", "photonic", "optics", "runbook", "protocol", "bom", "datasheet"],
  ["governance", "policy", "security", "audit", "compliance", "zero-trust", "zerotrust", "license", "licence", "changelog", "contributing", "rd", "intake", "receipt"],
  ["architecture", "design", "readme", "adr", "rfc", "roadmap", "specification", "spec", "overview", "diagram", "blueprint"],
];

const SYNONYM_LOOKUP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const key = term.toLowerCase();
    if (!SYNONYM_LOOKUP.has(key)) SYNONYM_LOOKUP.set(key, new Set());
    const set = SYNONYM_LOOKUP.get(key);
    for (const peer of group) set.add(peer.toLowerCase());
  }
}

export function expandSynonyms(queryTerms) {
  const expanded = new Map(); // term -> { via: "exact" | "synonym:<orig>" }
  for (const raw of queryTerms) {
    const t = raw.toLowerCase().trim();
    if (!t) continue;
    expanded.set(t, { via: "exact", origin: t });
    const peers = SYNONYM_LOOKUP.get(t);
    if (peers) {
      for (const p of peers) {
        if (!expanded.has(p)) {
          expanded.set(p, { via: "synonym:" + t, origin: t });
        }
      }
    }
  }
  return expanded;
}
