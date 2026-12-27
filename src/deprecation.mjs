// Only explicit statements about the file itself make the whole file deprecated.
// Domain values (state: 'RETIRED'), incidental prose, and annotations on individual
// functions are not evidence that the containing file is deprecated.
const W = "(?:deprecated|obsolete|retired)";
const STATUS = new RegExp("^(?:status|lifecycle)\\s*[:=]\\s*[\\[\\x60\"']?" + W + "\\b", "i");
const WHOLE = new RegExp("\\bthis\\s+(?:file|module|document|package|script|page|specification)\\s+(?:is|has\\s+been|was)\\s+(?:now\\s+|hereby\\s+|officially\\s+)?" + W + "\\b", "i");
const CONDITIONAL = /\b(?:if|when|unless|whether)\s+this\s+(?:file|module|document|package|script|page|specification)\b/i;
const BANNER = new RegExp("^(?:\\[|\\()?" + W + "(?:\\]|\\))?\\s*(?:$|[:.!\\-–—]|\\s+(?:file|module|document|package)\\b)", "i");
const NAMED = new RegExp("^(?:file|module|document)\\s+(?:is\\s+)?" + W + "\\b", "i");
const TITLE = new RegExp("(?:\\[|\\(|\\s[-–—:]\\s*)" + W + "(?:\\]|\\))?\\s*$", "i");

export function fileDeprecationLine(content, language, isDoc) {
  const lines = content.split(/\r?\n/);
  const isData = ["yaml", "toml", "ini"].includes(language);

  if (language === "json") {
    try {
      const obj = JSON.parse(content.replace(/^\uFEFF/, ""));
      if (obj && typeof obj === "object" && !Array.isArray(obj)) {
        for (const k of ["status", "lifecycle"]) {
          if (typeof obj[k] === "string" && new RegExp("^" + W + "$", "i").test(obj[k].trim())) {
            const i = lines.findIndex((l) => l.includes('"' + k + '"'));
            return i >= 0 ? i + 1 : 1;
          }
        }
      }
    } catch {
      // JSONC or invalid JSON: inspect comments below.
    }
  }

  let leading = true;
  let fence = false;
  let firstHeading = true;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t) continue;
    if (isDoc && (t.startsWith(String.fromCharCode(96).repeat(3)) || t.startsWith("~~~"))) {
      fence = !fence;
      leading = false;
      continue;
    }
    if (fence) continue;

    const comment = /^(?:\/\/|\/\*|\*|#(?!#)|;;|<!--|--(?:\s|$))/.test(t);
    const heading = isDoc && /^#{1,6}\s+/.test(t);
    if (!isDoc && !comment) leading = false;

    let body = t;
    for (let n = 0; n < 4; n++) {
      const next = body.replace(/^(?:\/\/+|\/\*+|\*+\/?|;;+|<!--|--\s|#+\s*|>\s*)\s*/, "");
      if (next === body) break;
      body = next;
    }
    body = body.replace(/(?:\*\/|-->)\s*$/, "").replace(/\*\*|__/g, "").trim();

    const header = isDoc ? i < 30 && (leading || (heading && firstHeading)) : leading;
    const context = isDoc || comment || (isData && !/^\s/.test(raw));
    if (context) {
      const status = body.match(STATUS);
      if (status && (!isDoc || i < 40) && (isDoc || leading || (isData && !/^\s/.test(raw)))) {
        if (!/^\s*[|\/]/.test(body.slice(status[0].length))) return i + 1;
      }
      // Quoted examples describe deprecation syntax; they do not deprecate this file.
      const unquoted = body
        .replace(/\x60[^\x60]*\x60/g, " ")
        .replace(/"[^"]*"/g, " ")
        .replace(/“[^”]*”/g, " ");
      if (WHOLE.test(unquoted) && !CONDITIONAL.test(body)) return i + 1;
    }
    if (header && (isDoc || comment)) {
      if (BANNER.test(body) || NAMED.test(body)) return i + 1;
      if (isDoc && heading && firstHeading && TITLE.test(body)) return i + 1;
      if (!isDoc && /^@deprecated\b.*\b(?:file|module|package)\b/i.test(body)) return i + 1;
    }
    if (isDoc && heading) {
      firstHeading = false;
      leading = false;
    }
  }
  return null;
}
