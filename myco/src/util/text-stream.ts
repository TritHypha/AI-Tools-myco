// text-stream.ts — chunked reads so one large file never has to be held whole.

import { promises as fs } from "node:fs";
import { StringDecoder } from "node:string_decoder";

/** Files above this size are sniffed first and read in chunks. */
export const STREAM_THRESHOLD_BYTES = 8 * 1024 * 1024;
const CHUNK_BYTES = 1024 * 1024;

export async function readHead(abs: string, n = 8000): Promise<Buffer> {
  const h = await fs.open(abs, "r");
  try {
    const buf = Buffer.alloc(n);
    let got = 0;
    while (got < n) {
      const r = await h.read(buf, got, n - got, got);
      if (r.bytesRead === 0) break;
      got += r.bytesRead;
    }
    return buf.subarray(0, got);
  } finally { await h.close(); }
}

/**
 * Yield decoded text blocks. Every block except the last ends with "\n",
 * so concatenating them equals fs.readFile(abs, "utf8").
 * maxBlock bounds a single unterminated line.
 */
export async function* textBlocks(abs: string, maxBlock = 256 * 1024 * 1024, chunkBytes = CHUNK_BYTES): AsyncGenerator<{ text: string; last: boolean }> {
  const h = await fs.open(abs, "r");
  try {
    const dec = new StringDecoder("utf8");
    const buf = Buffer.allocUnsafe(chunkBytes);
    let carry: string[] = [];
    let carryLen = 0;
    for (;;) {
      const { bytesRead } = await h.read(buf, 0, chunkBytes, null);
      if (bytesRead === 0) break;
      const s = dec.write(buf.subarray(0, bytesRead));
      const nl = s.lastIndexOf("\n");
      if (nl < 0) {
        carry.push(s); carryLen += s.length;
        if (carryLen > maxBlock) throw new Error("MYCO-LINE-TOO-LONG");
        continue;
      }
      const text = carry.join("") + s.slice(0, nl + 1);
      const rest = s.slice(nl + 1);
      carry = rest ? [rest] : [];
      carryLen = rest.length;
      yield { text, last: false };
    }
    yield { text: carry.join("") + dec.end(), last: true };
  } finally { await h.close(); }
}

/** Detach a substring so it does not keep its parent text alive. */
export function detach(s: string): string {
  return s.length < 13 ? s : Buffer.from(s, "utf16le").toString("utf16le");
}
