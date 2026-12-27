const STOP = new Set(("so source sources evidence review reviews frame frames one two three four five six seven eight nine ten first second also only both same other others such via etc yes none non authorizing authorising draft pending supplied caption captions transcript transcripts intake sha256 hash hashes file files item items part parts section sections see see also a an and are as at be been by for from has have in into is it its of on or that the their this to was were will with without not no yes can may should must use used using also than then these those which when where who what how all any each other only more most such if but do does did we our you your they them there here about after before between through over under per via rd private md https http www true false none null").split(" "));

const QUERY_STOP = new Set("a an and are as at be been by for from has have in into is it its of on or that the their this to was were will with without not no yes can may should must use used using also than then these those which when where who what how all any each other only more most such if but do does did we our you your they them there here about after before between through over under per via rd private md https http www true false none null".split(" "));

export function singular(word) {
  let w = word.toLowerCase();
  if (w.length <= 3 || /\d/.test(w)) return w;
  if (w.endsWith("ies") && w.length > 4) return w.slice(0, -3) + "y";
  if (/(?:ches|shes|sses|xes|zes)$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("ss") || w.endsWith("us") || w.endsWith("is")) return w;
  if (w.endsWith("s")) return w.slice(0, -1);
  return w;
}

export function tokens(text) {
  const s = String(text).replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return (s.match(/[\p{L}\p{N}]+/gu) || []).map(singular);
}
export function queryTerms(input) {
  const all = tokens(Array.isArray(input) ? input.join(" ") : input);
  const useful = all.filter((t) => !QUERY_STOP.has(t));
  return [...new Set(useful.length ? useful : all)];
}
export function frequencies(text) {
  const m = new Map();
  for (const t of tokens(text)) {
    if (t.length < 2 || STOP.has(t) || /^\d+$/.test(t)) continue;
    m.set(t, (m.get(t) || 0) + 1);
  }
  return m;
}
export function top(map, n = 12) {
  return [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([k]) => k);
}
export function slug(s) {
  return String(s).toLowerCase().trim().replace(/[\s_]+/g, "-");
}
export function clip(s, n = 180) {
  s = String(s || "").replace(/\s+/g, " ").trim();
  return s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…";
}
export function rdId(s) {
  const m = String(s).match(/(?:^|[^a-z0-9])rd[-_ ]?(\d{1,8})(?!\d)/i);
  return m ? "RD-" + m[1].padStart(4, "0") : null;
}
export function cell(s) {
  return String(s ?? "").replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
export function link(rel) {
  const encoded = rel.split("/").map((p) => encodeURIComponent(p).replace(/[()']/g, (c) => "%" + c.charCodeAt(0).toString(16))).join("/");
  return "[" + rel.replace(/[\[\]]/g, "") + "](" + encoded + ")";
}
