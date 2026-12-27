// describe.mjs — Short, sanitized descriptions for displayed search results only.
import { promises as fs } from "node:fs";
import * as path from "node:path";
import { execFile } from "node:child_process";
import { detectLanguage, isCodeLanguage, isDocLanguage } from "./parser.mjs";
import { CATEGORY_MAP } from "./taxonomy.mjs";
import { DEFAULT_MAX_FILE_BYTES, isCachePath, isInsideRoot, looksBinaryBuffer, secretSkipReason, SKIP_DIRS, toPosix, sha256Hex } from "./security.mjs";

export function cleanText(value, max = 180) {
  let s = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    /-----BEGIN .*PRIVATE KEY|\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/.test(s) ||
    /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|private[_-]?key|seed[_ -]?phrase|mnemonic)\b\s*[:=]\s*\S+/i.test(s)
  ) return "[redacted]";
  s = s.replace(/\b[A-Za-z0-9_+/=-]{48,}\b/g, "[redacted]");
  if (s.length > max) s = s.slice(0, max - 1).trimEnd() + "…";
  return s;
}

export function extractDescription(relPath, content) {
  const language = detectLanguage(relPath);
  const lines = content.slice(0, 16000).replace(/^\uFEFF/, "").split(/\r?\n/);

  if (language === "json") {
    try {
      const obj = JSON.parse(content);
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        for (const k of ["description", "summary", "title"]) {
          if (typeof obj[k] === "string" && obj[k].trim()) return cleanText(obj[k]);
        }
      }
    } catch {}
    return "";
  }

  if (isDocLanguage(language)) {
    let i = 0;
    if (lines[0]?.trim() === "---") {
      const end = lines.findIndex((l, n) => n > 0 && l.trim() === "---");
      if (end > 0) {
        for (const l of lines.slice(1, end)) {
          const m = l.match(/^(?:description|summary)\s*:\s*(.+)$/i);
          if (m) return cleanText(m[1].replace(/^["']|["']$/g, ""));
        }
        i = end + 1;
      }
    }
    let title = "";
    let fence = false;
    for (; i < Math.min(lines.length, 100); i++) {
      const t = lines[i].trim();
      if (t.startsWith(String.fromCharCode(96).repeat(3)) || t.startsWith("~~~")) { fence = !fence; continue; }
      if (fence || !t) continue;
      if (/^#{1,6}\s/.test(t)) {
        if (!title) title = t.replace(/^#{1,6}\s+/, "");
        continue;
      }
      if (/^(?:<|!\[|\||---|\*\*\*|===)/.test(t)) continue;
      const body = t.replace(/^>\s*/, "").replace(/^[-*+]\s+/, "");
      if (body.length < 12) continue;
      const text = title && !body.toLowerCase().includes(title.toLowerCase()) ? title + " — " + body : body;
      return cleanText(text);
    }
    return cleanText(title);
  }

  if (language === "yaml" || language === "toml") {
    for (const l of lines.slice(0, 40)) {
      const m = l.match(/^(?:description|summary|title)\s*[:=]\s*["']?(.+?)["']?\s*$/i);
      if (m) return cleanText(m[1]);
    }
  }

  const comments = [];
  let inBlock = false;
  for (let i = 0; i < Math.min(lines.length, 60); i++) {
    const t = lines[i].trim();
    if (!t) {
      if (comments.length) break;
      continue;
    }
    if (t.startsWith("#!")) continue;
    if (language === "python" && (t.startsWith('"""') || t.startsWith("'''"))) {
      const q = t.slice(0, 3);
      let body = t.slice(3);
      if (!body.trim()) body = (lines[i + 1] || "").trim();
      body = body.split(q)[0].trim();
      if (body) return cleanText(body);
      break;
    }
    let body = null;
    if (inBlock) {
      body = t.replace(/^\*\s?/, "");
      if (body.includes("*/")) {
        body = body.slice(0, body.indexOf("*/"));
        inBlock = false;
      }
    } else if (t.startsWith("/*") || t.startsWith("<!--")) {
      const close = t.startsWith("/*") ? "*/" : "-->";
      body = t.slice(t.startsWith("/*") ? 2 : 4).replace(/^\*+/, "");
      if (body.includes(close)) body = body.slice(0, body.indexOf(close));
      else inBlock = true;
    } else if (t.startsWith("//")) {
      body = t.replace(/^\/+!?/, "");
    } else if (t.startsWith("#") && (!isCodeLanguage(language) || ["python", "ruby", "shell", "powershell"].includes(language))) {
      body = t.replace(/^#+/, "");
    } else if (language === "sql" && t.startsWith("--")) {
      body = t.slice(2);
    } else {
      if (comments.length) break;
      if (/^(?:import\b|from\b|use\b|package\b|["']use strict["']|@)/.test(t)) continue;
      break;
    }
    body = (body || "").trim();
    if (!body) {
      if (comments.length) break;
      continue;
    }
    if (/^(?:eslint|prettier|tslint|@ts-|@flow|-\*-|coding[:=]|SPDX-|Copyright\b|Licensed under|license\b)/i.test(body)) continue;
    if (/^[=\-*_#/]{3,}$/.test(body)) continue;
    if (/^@\w+/.test(body) && comments.length) break;
    comments.push(body);
    if (comments.join(" ").length >= 160 || /[.!?]$/.test(body)) break;
  }
  return cleanText(comments.join(" "));
}

export function fallbackDescription(file) {
  const headings = (file.headings || []).map((h) => h.text).filter(Boolean);
  if (headings.length) return cleanText(headings.slice(0, 3).join("; "));
  const symbols = [...(file.symbols || [])].sort((a, b) => Number(Boolean(b.exported)) - Number(Boolean(a.exported)));
  const cat = CATEGORY_MAP.get(file.primaryCategory);
  if (symbols.length) return cleanText((cat && cat.id !== "unknown" ? cat.label + ": " : "") + "defines " + symbols.slice(0, 5).map((s) => s.name).join(", "));
  if (file.artifactKind) return cleanText("Artifact: " + file.artifactKind);
  return cleanText(cat && cat.id !== "unknown" ? cat.description : "No description recorded");
}

function excluded(rel) {
  const parts = rel.split("/");
  return !rel || rel.startsWith("../") || rel === ".." || path.isAbsolute(rel) ||
    Boolean(secretSkipReason(rel)) || isCachePath(rel) ||
    parts.slice(0, -1).some((p) => SKIP_DIRS.has(p.toLowerCase()));
}

function gitBlob(root, spec) {
  return new Promise((resolve) => {
    execFile("git", ["--no-optional-locks", "-C", root, "cat-file", "blob", spec], {
      encoding: "buffer", maxBuffer: DEFAULT_MAX_FILE_BYTES + 1024, windowsHide: true,
    }, (err, stdout) => resolve(err ? null : stdout));
  });
}

export async function describeHit(root, hit, file) {
  if (!file) return { description: "No description recorded", descriptionBasis: "INFERRED" };
  let buf = null;
  try {
    const rel = toPosix(file.path);
    if (!excluded(rel) && !file.artifact && file.size <= DEFAULT_MAX_FILE_BYTES) {
      if (hit.plane === "Y") {
        if (/^[a-f0-9]{7,64}$/i.test(hit.commit || "")) {
          buf = await gitBlob(root, hit.commit + ":" + rel);
        }
      } else {
        const base = await fs.realpath(hit.worktree || root);
        const inside = await isInsideRoot(base, path.resolve(base, rel));
        if (inside.ok) {
          const resolved = toPosix(path.relative(base, inside.resolved));
          if (!excluded(resolved)) {
            const st = await fs.lstat(path.resolve(base, rel));
            if (st.isFile() && st.size <= DEFAULT_MAX_FILE_BYTES) {
              const h = await fs.open(inside.resolved, "r");
              try {
                const actual = await h.stat();
                if (actual.isFile() && actual.size <= DEFAULT_MAX_FILE_BYTES) buf = await h.readFile();
              } finally {
                await h.close();
              }
            }
          }
        }
      }
    }
  } catch {
    buf = null;
  }
  if (buf && buf.length <= DEFAULT_MAX_FILE_BYTES && !looksBinaryBuffer(buf)) {
    // Do not describe content that differs from the indexed snapshot.
    const matches = !file.sha256 || String(file.sha256).startsWith("git:") || sha256Hex(buf) === file.sha256;
    if (matches) {
      let description = extractDescription(file.path, buf.toString("utf8"));
      const base = path.posix.basename(toPosix(file.path));
      if (description.startsWith(base)) {
        const rest = description.slice(base.length);
        if (/^\s*[—–:-]\s*/.test(rest)) description = rest.replace(/^\s*[—–:-]\s*/, "");
      }
      description = description.replace(/\*\*/g, "");
      if (description) return { description: cleanText(description), descriptionBasis: "ASSERTED" };
    }
  }
  return { description: fallbackDescription(file), descriptionBasis: "INFERRED" };
}
