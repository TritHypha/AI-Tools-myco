import { test } from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import { execFileSync } from "node:child_process";
import * as os from "node:os";
import * as path from "node:path";

import { buildIndex, DEFAULT_INDEX_OPTIONS } from "../src/ingest/indexer.ts";
import { SearchGraph } from "../src/graph/model.ts";
import { INDEX_DIR, INDEX_FILE, loadGraph } from "../src/graph/store.ts";
import { search, searchFile, isError } from "../src/query/search.ts";
import { searchTree, compareTree } from "../src/query/branches.ts";
import { isSecretPath, isSecretSegment, SECRET_FILE_ERROR } from "../src/util/secret-files.ts";

const DEFAULT_SEARCH_OPTS = {
  mode: "word" as const,
  caseSensitive: undefined,
  files: false,
  context: 0,
  limit: 100,
};

test("isSecretSegment and isSecretPath match secret paths and Windows variants", () => {
  const excluded = [
    ".env",
    ".env.local",
    ".env.production",
    "app.env",
    "sub/config.env.local",
    ".ENV",
    ".env.",
    ".env::$DATA",
    ".cookie",
    "bitcoin.cookie",
    "bitcoin.conf",
    "receiving.local",
    "wallet.dat",
    "my-wallet.dat",
    "wallet-backup.json",
    "wallets/main.txt",
    "private-key.txt",
    "private_key.pem",
    "id_rsa",
    "id_ed25519",
    "server.pem",
    "tls.key",
    "cert.p12",
    "keys/root.txt",
    "secrets/api.txt",
    ".ssh/config",
    "credentials.json",
    ".npmrc",
    "gdpr-agent/notes.md",
  ];
  for (const p of excluded) {
    assert.equal(isSecretPath(p), true, `expected excluded: ${p}`);
  }
  assert.equal(isSecretSegment(".env.local"), true);
  assert.equal(isSecretSegment("keys"), true);

  const allowed = [
    "src/app.ts",
    "src/secret-guard.ts",
    "src/util/secret-files.ts",
    "docs/environment.md",
    "src/cookie-parser.ts",
    "README.md",
  ];
  for (const p of allowed) {
    assert.equal(isSecretPath(p), false, `expected allowed: ${p}`);
  }
});

test("buildIndex, search, and searchFile unconditionally exclude secret files", async (t) => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-sec-")));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  await fs.mkdir(path.join(dir, "src"), { recursive: true });
  await fs.mkdir(path.join(dir, "keys"), { recursive: true });
  await fs.mkdir(path.join(dir, "wallets"), { recursive: true });

  await fs.writeFile(path.join(dir, "src", "app.ts"), "export const visibleToken = 'VISIBLE_SYNTHETIC_001';\n");
  await fs.writeFile(path.join(dir, ".env"), "SYNTHETIC_ENV_TOKEN_991=placeholder_value\n");
  await fs.writeFile(path.join(dir, ".env.local"), "SYNTHETIC_ENV_LOCAL_992=placeholder_value\n");
  await fs.writeFile(path.join(dir, ".cookie"), "SYNTHETIC_COOKIE_993\n");
  await fs.writeFile(path.join(dir, "bitcoin.conf"), "rpcpassword=SYNTHETIC_BTC_994\n");
  await fs.writeFile(path.join(dir, "receiving.local"), "SYNTHETIC_RECV_995\n");
  await fs.writeFile(path.join(dir, "wallet.dat"), "SYNTHETIC_WALLET_996\n");
  await fs.writeFile(path.join(dir, "private-key.pem"), "SYNTHETIC_PRIVKEY_997\n");
  await fs.writeFile(path.join(dir, "id_ed25519"), "SYNTHETIC_SSHKEY_998\n");
  await fs.writeFile(path.join(dir, "keys", "signing.txt"), "SYNTHETIC_KEYSDIR_999\n");
  await fs.writeFile(path.join(dir, "wallets", "backup.txt"), "SYNTHETIC_WALLETSDIR_1000\n");

  const { graph } = await buildIndex(dir, { ...DEFAULT_INDEX_OPTIONS, useGitignore: false });
  assert.deepEqual([...graph.files()].map((f) => f.path), ["src/app.ts"]);

  const okRes = await search(dir, graph, "VISIBLE_SYNTHETIC_001", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(okRes), false);
  if (!isError(okRes)) assert.equal(okRes.matches.length, 1);

  const envRes = await search(dir, graph, "SYNTHETIC_ENV_TOKEN_991", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(envRes), false);
  if (!isError(envRes)) assert.equal(envRes.matches.length, 0);

  // Direct single-file search on secret paths must be refused.
  const directEnv = await searchFile(path.join(dir, ".env"), "SYNTHETIC_ENV_TOKEN_991", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(directEnv), true);
  if (isError(directEnv)) assert.equal(directEnv.error, SECRET_FILE_ERROR);

  const directKeys = await searchFile(path.join(dir, "keys", "signing.txt"), "SYNTHETIC_KEYSDIR_999", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(directKeys), true);
  if (isError(directKeys)) assert.equal(directKeys.error, SECRET_FILE_ERROR);

  // Indexing a keys/ directory directly must reject.
  await assert.rejects(buildIndex(path.join(dir, "keys")), /MYCO-SECRET-FILE/);
});

test("existing stored index and in-memory graph hide legacy secret entries", async (t) => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-sec-legacy-")));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  await fs.writeFile(path.join(dir, "keep.txt"), "KEEP_LEGACY_TOKEN\n");
  await fs.writeFile(path.join(dir, ".env"), "LEGACY_ENV_TOKEN=placeholder\n");

  // Build a real stored index first, then inject a legacy .env entry into it.
  await buildIndex(dir, { ...DEFAULT_INDEX_OPTIONS, useGitignore: false });
  const keepStat = await fs.stat(path.join(dir, "keep.txt"));
  const envStat = await fs.stat(path.join(dir, ".env"));

  const idxPath = path.join(dir, INDEX_DIR, INDEX_FILE);
  const raw = JSON.parse(await fs.readFile(idxPath, "utf8")) as { files: unknown[] };
  raw.files.push({ p: ".env", m: envStat.mtimeMs, s: envStat.size, t: [["legacy_env_token", 1]] });
  await fs.writeFile(idxPath, JSON.stringify(raw), "utf8");

  const loaded = await loadGraph(dir);
  assert.ok(loaded, "expected legacy index to load");
  assert.deepEqual([...loaded.graph.files()].map((f) => f.path), ["keep.txt"]);

  const envSearch = await search(dir, loaded.graph, "LEGACY_ENV_TOKEN", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(envSearch), false);
  if (!isError(envSearch)) assert.equal(envSearch.matches.length, 0);

  // Even an in-memory graph with .env injected directly must not return it.
  const mem = new SearchGraph();
  mem.setFile("keep.txt", keepStat.mtimeMs, keepStat.size, new Map([["keep_legacy_token", 1]]));
  mem.setFile(".env", envStat.mtimeMs, envStat.size, new Map([["legacy_env_token", 1]]));
  const memRes = await search(dir, mem, "LEGACY_ENV_TOKEN", DEFAULT_SEARCH_OPTS);
  assert.equal(isError(memRes), false);
  if (!isError(memRes)) assert.equal(memRes.matches.length, 0);
});

test("Git branch searchTree and compareTree exclude committed secret files", async (t) => {
  const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "myco-sec-git-")));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));

  const git = (args: string[]) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "Test",
        GIT_AUTHOR_EMAIL: "test@example.invalid",
        GIT_COMMITTER_NAME: "Test",
        GIT_COMMITTER_EMAIL: "test@example.invalid",
      },
    });

  git(["init", "-b", "main"]);
  await fs.mkdir(path.join(dir, "keys"), { recursive: true });
  await fs.writeFile(path.join(dir, "visible.txt"), "BRANCH_VISIBLE_881\n");
  await fs.writeFile(path.join(dir, ".env"), "BRANCH_SECRET_ENV_882=placeholder\n");
  await fs.writeFile(path.join(dir, "keys", "key.txt"), "BRANCH_SECRET_KEYS_883\n");
  git(["add", "visible.txt", ".env", "keys/key.txt"]);
  git(["commit", "-m", "initial"]);

  const vis = await searchTree(dir, dir, "BRANCH_VISIBLE_881", { mode: "word", caseSensitive: false, untracked: true });
  assert.equal(vis.results.some((r) => r.hits > 0), true);

  const secEnv = await searchTree(dir, dir, "BRANCH_SECRET_ENV_882", { mode: "word", caseSensitive: false, untracked: true });
  assert.equal(secEnv.results.every((r) => r.hits === 0), true);

  const secKeys = await searchTree(dir, dir, "BRANCH_SECRET_KEYS_883", { mode: "word", caseSensitive: false, untracked: true });
  assert.equal(secKeys.results.every((r) => r.hits === 0), true);

  await assert.rejects(compareTree(dir, dir, ".env", {}), /MYCO-SECRET-FILE/);
});
