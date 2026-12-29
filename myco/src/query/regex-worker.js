// Isolated JavaScript RegExp execution. This file intentionally remains plain
// JavaScript so source-mode tests and the compiled package can start it without
// a TypeScript loader. tsc copies it to dist via allowJs.
import { parentPort, workerData } from "node:worker_threads";

const port = parentPort;
if (port === null) throw new Error("regex worker requires parentPort");

const matcher = new RegExp(workerData.pattern, workerData.flags);

function scanOne(line, maxLineLength, maxHits) {
  const hay = line.length > maxLineLength ? line.slice(0, maxLineLength) : line;
  const hits = [];
  let hitLimitReached = false;
  matcher.lastIndex = 0;

  let match;
  while ((match = matcher.exec(hay)) !== null) {
    if (hits.length >= maxHits) {
      hitLimitReached = true;
      break;
    }
    hits.push({ col: match.index + 1, length: match[0].length });
    if (match[0].length === 0) matcher.lastIndex++;
  }
  return { hits, lineTruncated: line.length > maxLineLength, hitLimitReached };
}

port.on("message", (request) => {
  if (request.lines === undefined) {
    port.postMessage({ id: request.id, ...scanOne(request.line, request.maxLineLength, request.maxHits) });
    return;
  }
  // Batched scan: same per-line semantics as one message per line.
  const results = [];
  let total = 0;
  for (const line of request.lines) {
    const r = scanOne(line, request.maxLineLength, Math.max(1, request.maxHits - total));
    results.push(r);
    total += r.hits.length;
    if (r.hitLimitReached || total >= request.stopAt) break;
  }
  port.postMessage({ id: request.id, results });
});
