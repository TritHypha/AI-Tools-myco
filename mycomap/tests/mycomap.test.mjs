import test from "node:test";
import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

import {
  CATEGORIES,
  indexProject,
  loadIndex,
  checkStale,
  searchIndex,
  compareTargets,
  renderGraphMarkdown,
} from "../src/index.mjs";

function git(cwd, args) {
  return execFileSync("git", ["-C", cwd, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

async function createSampleRepo() {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-test-"));
  const repoDir = path.join(tmpBase, "app");
  const wtDir = path.join(tmpBase, "app-wt-cert");
  const outsideFile = path.join(tmpBase, "outside-secret.txt");
  await fs.mkdir(repoDir, { recursive: true });
  await fs.writeFile(outsideFile, "TOP_SECRET_OUTSIDE_DATA", "utf8");

  git(repoDir, ["init", "-b", "main"]);
  git(repoDir, ["config", "user.email", "test@example.com"]);
  git(repoDir, ["config", "user.name", "Test User"]);

  // Create diverse files: auth/cert, crypto, helper, eslint, math doc, engineering doc,
  // .fungi file, unwired module, deprecated module, planned stub, unknown file, test, secrets
  await fs.mkdir(path.join(repoDir, "src", "auth"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "src", "crypto"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "src", "utils"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "src", "legacy"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "docs"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "tests"), { recursive: true });
  await fs.mkdir(path.join(repoDir, "keys"), { recursive: true });

  await fs.writeFile(
    path.join(repoDir, "src", "main.mjs"),
    'import { verifyCertificate } from "./auth/cert-verifier.mjs";\nexport function main() { return verifyCertificate("x"); }\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "auth", "cert-verifier.mjs"),
    'import { sha256Digest } from "../crypto/cipher.mjs";\nexport function verifyCertificate(cert) { return sha256Digest(cert); }\nexport function checkRevocationList() { return true; }\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "crypto", "cipher.mjs"),
    'import { createHash } from "node:crypto";\nexport function sha256Digest(v) { return createHash("sha256").update(v).digest("hex"); }\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "utils", "format-helper.mjs"),
    'export function formatTimestamp(ts) { return String(ts); }\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "auth", "unwired-delegator.fungi"),
    'secure flow delegateCertificateIssuer(rootCert) {\n  return rootCert;\n}\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "legacy", "old-login.mjs"),
    '// @deprecated use cert-verifier\nexport function oldLogin() { return false; }\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "src", "planned-stub.mjs"),
    '// TODO implement\n// FIXME stub\nexport function pendingFeature() {}\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "notes.bin.txt"),
    'plain misc line\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, ".eslintrc.json"),
    '{"extends": ["eslint:recommended"]}\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "docs", "k3-proof.md"),
    '# Theorem 1: Kleene K3 Monotonicity\n\n## Proof\n\n$$\\forall x \\in \\{-1, 0, +1\\}$$\n\nReferences `src/auth/cert-verifier.mjs` and missing `src/deleted/ghost.mjs`.\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "docs", "thermal-budget.md"),
    '# Hardware Thermal Budget & Runbook\n\nCPU ceiling: 75 °C, power budget 95 W, tolerance ±2 mV, PCB schematic rev 2.\n',
    "utf8",
  );
  await fs.writeFile(
    path.join(repoDir, "tests", "cert-verifier.test.mjs"),
    'import { verifyCertificate } from "../src/auth/cert-verifier.mjs";\nverifyCertificate("ok");\n',
    "utf8",
  );

  // Secret files that MUST NEVER be read or indexed
  await fs.writeFile(path.join(repoDir, ".env"), "API_SECRET=DO_NOT_READ_12345\n", "utf8");
  await fs.writeFile(path.join(repoDir, "keys", "root.pem"), "PRIVATE KEY MATERIAL\n", "utf8");
  await fs.writeFile(path.join(repoDir, "bitcoin.conf"), "rpcpassword=secret\n", "utf8");
  await fs.writeFile(path.join(repoDir, "receiving.local"), "address=bc1qsecret\n", "utf8");

  // Symlink escaping outside root (skip on Windows if symlink privilege unavailable)
  let createdSymlink = false;
  try {
    await fs.symlink(outsideFile, path.join(repoDir, "escape-link.txt"));
    createdSymlink = true;
  } catch {
    createdSymlink = false;
  }

  git(repoDir, ["add", "src", "docs", "tests", ".eslintrc.json", "notes.bin.txt"]);
  git(repoDir, ["commit", "-m", "initial commit"]);

  // Create a second branch (Y) with a feature NOT in main
  git(repoDir, ["checkout", "-b", "feature-pki-branch"]);
  await fs.writeFile(
    path.join(repoDir, "src", "auth", "branch-only-issuer.mjs"),
    'export function issueDelegatedCert() { return "cert"; }\n',
    "utf8",
  );
  git(repoDir, ["add", "src/auth/branch-only-issuer.mjs"]);
  git(repoDir, ["commit", "-m", "add branch-only issuer"]);
  git(repoDir, ["checkout", "main"]);

  // Create a worktree (Z) with BOTH a committed worktree-branch file AND an uncommitted file missing from main!
  git(repoDir, ["worktree", "add", "-b", "wt-cert-audit", wtDir, "main"]);
  await fs.writeFile(
    path.join(wtDir, "src", "auth", "worktree-only-revoker.mjs"),
    'export function revokeExpiredCert() { return true; }\n',
    "utf8",
  );
  git(wtDir, ["add", "src/auth/worktree-only-revoker.mjs"]);
  git(wtDir, ["commit", "-m", "add worktree-only revoker"]);

  // Uncommitted file only in the worktree!
  await fs.writeFile(
    path.join(wtDir, "src", "auth", "worktree-uncommitted-draft.mjs"),
    'export function draftPermissionGate() { return true; }\n',
    "utf8",
  );

  return { tmpBase, repoDir, wtDir, createdSymlink };
}

test("mycomap: categories, evidence, status, wiring, secrets, stale, synonyms, and X/Y/Z worktree search", async () => {
  const { tmpBase, repoDir, wtDir, createdSymlink } = await createSampleRepo();
  try {
    assert.equal(CATEGORIES.length, 17);

    const beforeStatus = git(repoDir, ["status", "--porcelain"]);
    const beforeBranch = git(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]);

    // 1. Index X, Y, Z
    const { manifest, targets } = await indexProject(repoDir);
    assert.equal(manifest.isGit, true);
    assert.equal(manifest.primaryBranch, "main");
    assert.ok(targets.some((t) => t.plane === "X"), "X plane indexed");
    assert.ok(targets.some((t) => t.plane === "Y" && t.branch === "main"), "Y main indexed");
    assert.ok(targets.some((t) => t.plane === "Y" && t.branch === "feature-pki-branch"), "Y feature branch indexed");
    assert.ok(targets.some((t) => t.plane === "Z" && t.branch === "wt-cert-audit"), "Z worktree indexed");

    // Verify branch was NOT switched and nothing outside .mycomap was modified
    assert.equal(git(repoDir, ["rev-parse", "--abbrev-ref", "HEAD"]), beforeBranch);
    const afterStatus = git(repoDir, ["status", "--porcelain"])
      .split(/\r?\n/)
      .filter((l) => l && !l.includes(".mycomap"))
      .join("\n");
    assert.equal(afterStatus, beforeStatus);

    const xTarget = targets.find((t) => t.plane === "X");
    const byPath = new Map(xTarget.files.map((f) => [f.path, f]));

    // 2. Classifications + evidence + unknown + status + wiring
    const certFile = byPath.get("src/auth/cert-verifier.mjs");
    assert.equal(certFile.primaryCategory, "service-auth");
    assert.ok(certFile.evidence.length > 0, "has classification evidence");
    assert.equal(certFile.status, "unverified");
    assert.equal(certFile.wiring, "connected");
    assert.ok(certFile.relations.dependents.includes("src/main.mjs"));
    assert.ok(certFile.relations.dependencies.some((d) => d.target === "src/crypto/cipher.mjs"));
    assert.ok(certFile.relations.testedBy.some((t) => t.target === "tests/cert-verifier.test.mjs" && t.basis === "ASSERTED"));

    assert.equal(byPath.get("src/crypto/cipher.mjs").primaryCategory, "service-crypto");
    assert.equal(byPath.get("src/utils/format-helper.mjs").primaryCategory, "helper");
    assert.equal(byPath.get(".eslintrc.json").primaryCategory, "self-correction");
    assert.equal(byPath.get(".eslintrc.json").basis, "ASSERTED");
    assert.equal(byPath.get("docs/k3-proof.md").primaryCategory, "doc-math");
    assert.equal(byPath.get("docs/thermal-budget.md").primaryCategory, "doc-engineering");
    assert.equal(byPath.get("notes.bin.txt").primaryCategory, "unknown");
    assert.equal(byPath.get("src/legacy/old-login.mjs").status, "deprecated");
    assert.equal(byPath.get("src/planned-stub.mjs").status, "planned");
    assert.equal(byPath.get("src/auth/unwired-delegator.fungi").primaryCategory, "service-auth");
    assert.equal(byPath.get("src/auth/unwired-delegator.fungi").wiring, "unwired");

    // 3. Secret exclusions & symlink containment & locator-only check
    assert.equal(byPath.has(".env"), false);
    assert.equal(byPath.has("keys/root.pem"), false);
    assert.equal(byPath.has("bitcoin.conf"), false);
    assert.equal(byPath.has("receiving.local"), false);
    assert.ok(xTarget.skipped.secret >= 3, "secrets counted in skipped.secret");
    if (createdSymlink) {
      assert.equal(byPath.has("escape-link.txt"), false);
      assert.equal(xTarget.skipped.symlinkOutside, 1);
    }
    const rawIndexJson = await fs.readFile(path.join(repoDir, ".mycomap", "targets", xTarget.token, "index.json"), "utf8");
    assert.equal(rawIndexJson.includes("DO_NOT_READ_12345"), false);
    assert.equal(rawIndexJson.includes("TOP_SECRET_OUTSIDE_DATA"), false);

    // 4. Stale & broken doc-ref detection
    const stale1 = await checkStale(repoDir);
    assert.ok(stale1.docDrift.some((d) => d.kind === "broken-doc-ref" && d.target === "src/deleted/ghost.mjs"));

    // 5. Incremental refresh reuses unchanged files
    const inc = await indexProject(repoDir);
    const xInc = inc.targets.find((t) => t.plane === "X");
    assert.equal(xInc.incremental.reparsed, 0);
    assert.equal(xInc.incremental.reused, xTarget.files.length);

    // 6. Synonym search ("auth" finds certificates, signing, permissions, revocation)
    const loaded = await loadIndex(repoDir);
    const authRes = searchIndex(loaded, "auth");
    assert.ok(authRes.hits.some((h) => h.path === "src/auth/cert-verifier.mjs"));

    // 7. Search finds item MISSING from main but present in another WORKTREE (both committed & uncommitted!)
    const wtSearch = searchIndex(loaded, "revokeExpiredCert");
    assert.ok(wtSearch.hits.length >= 1, "found worktree-only committed function");
    const wtHit = wtSearch.hits.find((h) => h.plane === "Z");
    assert.ok(wtHit, "hit labeled as plane Z");
    assert.equal(wtHit.branch, "wt-cert-audit");
    assert.equal(wtHit.onlyInTarget, true);
    assert.equal(wtHit.worktree, path.resolve(wtDir));
    assert.ok(wtHit.commit && wtHit.commit.length >= 7);

    // Uncommitted file in worktree found via synonym ("auth" -> "permission" -> draftPermissionGate)!
    const uncommSearch = searchIndex(loaded, "auth", { worktree: "app-wt-cert" });
    const draftHit = uncommSearch.hits.find((h) => h.path === "src/auth/worktree-uncommitted-draft.mjs");
    assert.ok(draftHit, "found uncommitted worktree file via synonym search with worktree filter");
    assert.equal(draftHit.uncommitted, true);
    assert.equal(draftHit.onlyInTarget, true);
    assert.equal(draftHit.plane, "Z");

    // Branch-only search with --branch filter
    const brSearch = searchIndex(loaded, "issueDelegatedCert", { branch: "feature-pki-branch" });
    assert.equal(brSearch.hits.length, 1);
    assert.equal(brSearch.hits[0].plane, "Y");
    assert.equal(brSearch.hits[0].onlyInTarget, true);

    // 8. Compare main vs worktree
    const mainTarget = loaded.targets.find((t) => t.plane === "Y" && t.branch === "main");
    const zTarget = loaded.targets.find((t) => t.plane === "Z");
    const diff = compareTargets(mainTarget, zTarget);
    assert.equal(diff.summary.onlyInB, 2);

    // 9. Visual graph covers X, Y, and Z
    const graphMd = renderGraphMarkdown("app", loaded.manifest, loaded.targets);
    assert.ok(graphMd.includes("subgraph X_Working"));
    assert.ok(graphMd.includes("subgraph Y_Branches"));
    assert.ok(graphMd.includes("subgraph Z_Worktrees"));
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});

test("mycomap: non-git directory indexing and CLI commands", async () => {
  const tmpBase = await fs.mkdtemp(path.join(os.tmpdir(), "mycomap-nongit-"));
  try {
    await fs.mkdir(path.join(tmpBase, "gpu-worker"), { recursive: true });
    await fs.writeFile(
      path.join(tmpBase, "gpu-worker", "sha256d.cu"),
      '__global__ void sha256d_kernel(unsigned int *out) { out[0] = 1; }\n',
      "utf8",
    );
    await fs.writeFile(
      path.join(tmpBase, "main.mjs"),
      'export function main() { return 0; }\n',
      "utf8",
    );
    await fs.writeFile(path.join(tmpBase, ".cookie"), "secretcookie", "utf8");

    const { manifest, targets } = await indexProject(tmpBase);
    assert.equal(manifest.isGit, false);
    assert.equal(targets.length, 1);
    assert.equal(targets[0].plane, "X");
    assert.equal(targets[0].files.length, 2);
    assert.equal(targets[0].skipped.secret, 1);
    const cu = targets[0].files.find((f) => f.path === "gpu-worker/sha256d.cu");
    assert.equal(cu.primaryCategory, "service-compute");

    // Verify CLI runs cleanly
    const cliPath = path.resolve("bin/mycomap.mjs");
    const out = execFileSync(process.execPath, [cliPath, "search", "kernel", tmpBase, "--json"], { encoding: "utf8" });
    const parsed = JSON.parse(out);
    assert.ok(parsed.totalHits >= 1);
    assert.equal(parsed.hits[0].path, "gpu-worker/sha256d.cu");
  } finally {
    await fs.rm(tmpBase, { recursive: true, force: true });
  }
});
