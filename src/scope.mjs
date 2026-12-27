// scope.mjs — Select which indexed planes a CLI search covers.
export function searchScope(opts = {}) {
  const plane = opts.plane ? String(opts.plane).toUpperCase() : null;
  if (plane && !["X", "Y", "Z", "ALL"].includes(plane)) {
    throw new Error("Invalid --plane: use X, Y, Z, or all");
  }
  return { ...opts, plane };
}

export function matchesScope(t, rawOpts = {}) {
  const opts = searchScope(rawOpts);
  const { plane, branch, worktree } = opts;
  const all = Boolean(opts.allPlanes || plane === "ALL");

  if (all) {
    // All planes, subject to any additional filters below.
  } else if (plane) {
    if (t.plane !== plane) return false;
  } else if (opts.includeBranches || opts.includeWorktrees) {
    const included =
      t.plane === "X" ||
      (t.plane === "Y" && Boolean(opts.includeBranches)) ||
      (t.plane === "Z" && Boolean(opts.includeWorktrees));
    if (!included) return false;
  } else if (branch || worktree) {
    if (worktree) {
      if (t.plane !== "Z") return false;
    } else if (t.plane !== "Y") {
      return false;
    }
  } else if (t.plane !== "X") {
    return false;
  }

  if (branch && (t.branch || "").toLowerCase() !== String(branch).toLowerCase()) return false;
  if (worktree && !(t.worktree || "").toLowerCase().includes(String(worktree).toLowerCase())) return false;
  return true;
}
