// Main-thread owner for the isolated regex worker. Each operation has a hard
// deadline. A timeout destroys the worker; no later input is treated as checked.
import { Worker } from "node:worker_threads";

export interface RegexScanResult {
  hits: Array<{ col: number; length: number }>;
  lineTruncated: boolean;
  hitLimitReached: boolean;
  timedOut: boolean;
}

type WorkerResult = Omit<RegexScanResult, "timedOut">;
interface ScanResponse extends Partial<WorkerResult> {
  id: number;
  results?: WorkerResult[];
}

/** Upper bounds for one batched worker message. */
export const REGEX_BATCH_LINES = 2000;
export const REGEX_BATCH_CHARS = 256 * 1024;

const timedOut = (lineTruncated = false): RegexScanResult => ({ hits: [], lineTruncated, hitLimitReached: false, timedOut: true });

export class RegexExecutor {
  private worker: Worker;
  private nextId = 1;
  private stopped = false;
  private readonly pattern: string;
  private readonly flags: string;

  constructor(pattern: string, flags: string) {
    this.pattern = pattern;
    this.flags = flags;
    this.worker = this.start();
  }

  private start(): Worker {
    const workerUrl = new URL("./regex-worker.js", import.meta.url);
    return new Worker(workerUrl, { workerData: { pattern: this.pattern, flags: this.flags } });
  }

  /** Resolves null on timeout or worker failure, after stopping the worker. */
  private call(body: Record<string, unknown>, timeoutMs: number): Promise<ScanResponse | null> {
    if (this.stopped) return Promise.resolve(null);
    const id = this.nextId++;
    const worker = this.worker;
    return new Promise((resolve) => {
      let settled = false;
      const finish = (result: ScanResponse | null): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        worker.off("message", onMessage);
        worker.off("error", onError);
        resolve(result);
      };
      const onMessage = (message: ScanResponse): void => {
        if (message.id === id) finish(message);
      };
      const onError = (): void => {
        this.stopped = true;
        finish(null);
      };
      const timer = setTimeout(() => {
        this.stopped = true;
        void worker.terminate();
        finish(null);
      }, Math.max(1, timeoutMs));
      worker.on("message", onMessage);
      worker.once("error", onError);
      worker.postMessage({ id, ...body });
    });
  }

  async scan(line: string, maxLineLength: number, maxHits: number, timeoutMs: number): Promise<RegexScanResult> {
    if (this.stopped) return timedOut();
    const res = await this.call({ line, maxLineLength, maxHits }, timeoutMs);
    return res ? { ...(res as unknown as WorkerResult), timedOut: false } : timedOut(line.length > maxLineLength);
  }

  /**
   * Scan many lines in one worker message. Stops after the line on which the
   * running hit total reaches stopAt. If the batch overruns its deadline it is
   * replayed line by line, so the per-line deadline and partial results hold.
   */
  async scanBatch(lines: string[], maxLineLength: number, maxHits: number, stopAt: number, timeoutMs: number): Promise<RegexScanResult[]> {
    if (lines.length === 0) return [];
    if (lines.length === 1 || this.stopped) return [await this.scan(lines[0]!, maxLineLength, Math.max(1, maxHits), timeoutMs)];
    const res = await this.call({ lines, maxLineLength, maxHits, stopAt }, timeoutMs);
    if (res?.results) return res.results.map((r) => ({ ...r, timedOut: false }));
    this.worker = this.start();
    this.stopped = false;
    const out: RegexScanResult[] = [];
    let total = 0;
    for (const line of lines) {
      const r = await this.scan(line, maxLineLength, Math.max(1, maxHits - total), timeoutMs);
      out.push(r);
      total += r.hits.length;
      if (r.timedOut || r.hitLimitReached || total >= stopAt) break;
    }
    return out;
  }

  async close(): Promise<void> {
    if (this.stopped) return;
    this.stopped = true;
    await this.worker.terminate();
  }
}
