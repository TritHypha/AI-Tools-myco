// secret-files.ts — Unconditional secret-file exclusions by path.
// No ignore rule, Git tracking, or CLI option can re-enable these paths.

import { promises as fs, realpathSync } from "node:fs";
import * as path from "node:path";

export const SECRET_FILE_ERROR = "MYCO-SECRET-FILE: secret files and directories are always excluded";

const SECRET_DIRS = new Set([
  "keys",
  "key-custody",
  "private-keys",
  "private_keys",
  "secrets",
  "wallets",
  ".ssh",
  ".aws",
  ".gnupg",
  "gdpr-agent",
]);

const memo = new Map<string, boolean>();

export function isSecretSegment(segment: string): boolean {
  const cached = memo.get(segment);
  if (cached !== undefined) return cached;
  let s = segment.normalize("NFKC").toLowerCase();
  const colon = s.indexOf(":");
  if (colon >= 0) s = s.slice(0, colon); // Windows alternate data stream
  s = s.replace(/[. ]+$/, ""); // Windows trailing dots/spaces
  const result =
    SECRET_DIRS.has(s) ||
    s.startsWith(".env") ||
    s.endsWith(".env") ||
    s.includes(".env.") ||
    s === ".cookie" ||
    s.endsWith(".cookie") ||
    s.startsWith(".cookie.") ||
    s === "bitcoin.conf" ||
    s.startsWith("bitcoin.conf.") ||
    s === "receiving.local" ||
    s.startsWith("receiving.local.") ||
    s === "wallet.dat" ||
    s === "wallet" ||
    /wallet.*\.(?:dat|json|bak|backup|key|keys|sqlite|db|enc|aes|txt)$/.test(s) ||
    /^wallet[-_. ](?:backup|bak|dat|keys?|priv|secret)/.test(s) ||
    /private[-_. ]?keys?/.test(s) ||
    /^(?:id_rsa|id_dsa|id_ecdsa|id_ed25519)(?:[._-].*)?$/.test(s) ||
    /\.(?:pem|key|p12|pfx|jks|keystore|kdbx|ppk)(?:\.(?:bak|backup|old))?$/.test(s) ||
    /^(?:credentials|secrets?)(?:\.(?:json|ya?ml|toml|txt|ini|conf|xml|csv|bak))?$/.test(s) ||
    /^(?:\.npmrc|\.pypirc|\.netrc|\.git-credentials)$/.test(s);
  if (memo.size >= 20000) memo.clear();
  memo.set(segment, result);
  return result;
}

/** True when any segment names an excluded secret file or directory. */
export function isSecretPath(p: string): boolean {
  let start = 0;
  for (let i = 0; i <= p.length; i++) {
    const c = i === p.length ? 47 : p.charCodeAt(i);
    if (c === 47 || c === 92) {
      if (i > start && isSecretSegment(p.slice(start, i))) return true;
      start = i + 1;
    }
  }
  return false;
}

/** Check a root or direct target both as given and at its physical location. */
export async function isSecretLocation(p: string): Promise<boolean> {
  const abs = path.resolve(p);
  if (isSecretPath(p) || isSecretPath(abs)) return true;
  let current = abs;
  const tail: string[] = [];
  for (;;) {
    try {
      const real = await fs.realpath(current);
      return isSecretPath(path.join(real, ...tail));
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return false;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

export async function assertNotSecretLocation(p: string): Promise<void> {
  if (await isSecretLocation(p)) throw new Error(SECRET_FILE_ERROR);
}

/** True only when the physical target resolves into a secret path. */
export async function resolvesIntoSecretPath(p: string): Promise<boolean> {
  let real: string;
  try {
    real = await fs.realpath(p);
  } catch {
    return false;
  }
  return isSecretPath(real);
}

/** Synchronous form for the synchronous pinned-commit reader. */
export function isSecretLocationSync(p: string): boolean {
  const abs = path.resolve(p);
  if (isSecretPath(p) || isSecretPath(abs)) return true;
  let current = abs;
  const tail: string[] = [];
  for (;;) {
    try {
      return isSecretPath(path.join(realpathSync(current), ...tail));
    } catch {
      const parent = path.dirname(current);
      if (parent === current) return false;
      tail.unshift(path.basename(current));
      current = parent;
    }
  }
}

const GIT_PATTERNS = [
  ".env*", "*.env", "*.env.*",
  ".cookie", "*.cookie", ".cookie.*",
  "bitcoin.conf", "bitcoin.conf.*",
  "receiving.local", "receiving.local.*",
  "wallet", "wallet.dat", "*wallet*.dat", "*wallet*.json", "*wallet*.bak",
  "*wallet*.backup", "*wallet*.key", "*wallet*.keys", "*wallet*.sqlite",
  "*wallet*.db", "*wallet*.enc", "*wallet*.aes", "*wallet*.txt",
  "wallet-*", "wallet_*", "wallet.*",
  "*private*key*",
  "keys", "key-custody", "private-keys", "private_keys", "secrets", "wallets",
  ".ssh", ".aws", ".gnupg", "gdpr-agent",
  "id_rsa*", "id_dsa*", "id_ecdsa*", "id_ed25519*",
  "*.pem", "*.key", "*.p12", "*.pfx", "*.jks", "*.keystore", "*.kdbx", "*.ppk",
  "credentials", "credentials.*",
  "secret", "secret.json", "secret.yaml", "secret.yml", "secret.toml",
  "secret.txt", "secret.ini", "secret.conf", "secret.xml", "secret.csv", "secret.bak",
  "secrets.json", "secrets.yaml", "secrets.yml", "secrets.toml",
  "secrets.txt", "secrets.ini", "secrets.conf", "secrets.xml", "secrets.csv", "secrets.bak",
  ".npmrc", ".pypirc", ".netrc", ".git-credentials",
];

/** Git pathspecs that keep secret paths out of git grep, log, and diff. */
export const SECRET_GIT_EXCLUDES: readonly string[] = [
  ...new Set(GIT_PATTERNS.flatMap((p) => [
    `:(exclude,icase)${p}`,
    ...(p.startsWith("*") ? [] : [`:(exclude,icase)*/${p}`]),
  ])),
];
