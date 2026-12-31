// Advisory metadata for existing doc-drift entries. Never index or read the targets.
import {promises as fs} from "node:fs";
import path from "node:path";
import {secretSkipReason} from "./security.mjs";

async function present(root, parts) {
  let current = root;
  try {
    for (let i = 0; i < parts.length; i++) {
      current = path.join(current, parts[i]);
      const info = await fs.lstat(current);
      if (info.isSymbolicLink()) return "blocked";
      if (i === parts.length - 1) return info.isFile() ? "present" : "not-file";
      if (!info.isDirectory()) return "absent";
    }
  } catch (e) {
    return e.code === "ENOENT" || e.code === "ENOTDIR" ? "absent" : "unknown";
  }
}

export async function referenceStatus(root, issues, extra) {
  const roots = [await fs.realpath(root)];
  if (extra !== undefined) {
    if (!extra.trim()) throw new Error("Empty reference root");
    const dir = await fs.realpath(extra);
    if (dir === path.parse(dir).root || !(await fs.stat(dir)).isDirectory())
      throw new Error("Choose a reference directory below the filesystem root");
    if (path.relative(roots[0], dir)) roots.push(dir);
  }
  const counts = {}, rows = [], memo = new Map();
  async function classify(target) {
    if (typeof target !== "string" || target.length > 1024) return "blocked";
    const parts = target.split(/[\\/]/);
    if (parts.length > 48 || parts.some(p => !p || /[:\x00-\x1f]|[. ]$|^\.git$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p))
        || secretSkipReason(parts.join("/"))) return "blocked";
    const local = await present(roots[0], parts);
    if (local === "present") return "local-unindexed";
    if (local !== "absent") return local;
    if (roots.length === 2) {
      const external = await present(roots[1], parts);
      if (external === "present") return "external-candidate";
      if (external !== "absent") return external;
    }
    return "not-found";
  }
  for (const issue of issues) {
    if (issue.kind !== "broken-doc-ref") continue;
    if (!memo.has(issue.target)) memo.set(issue.target, await classify(issue.target));
    const status = memo.get(issue.target);
    counts[status] = (counts[status] || 0) + 1;
    rows.push({doc: issue.doc, line: issue.line, target: issue.target, status});
  }
  return {counts, rows};
}
