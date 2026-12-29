// Typed facade over the shared JavaScript GPU runtime.
// @ts-ignore -- the runtime is plain JavaScript shared with mycomap.
import * as rt from "./gpu-runtime.js";

export type GpuMode = "auto" | "on" | "off";
export interface RuntimeSettings { gpu: GpuMode; memoryBudgetMb: number; memoryBudgetBytes: number; blockSizeMb: number; blockBytes: number; blockFiles: number; }
export interface GpuFilter { patterns: Buffer[]; fold: boolean; }
export interface GpuReport { mode: GpuMode; backend: string; api: string | null; device: string | null; batches: number; scannedBytes: number; reason: string; }
export interface GpuSessionLike {
  mode: GpuMode;
  note(reason: string): void;
  init(): Promise<boolean>;
  eligible(bytes: number): boolean;
  prepare(filter: GpuFilter | null, bytes: number): Promise<boolean>;
  scan(records: Buffer[]): Promise<Uint8Array | null>;
  statusLine(): Promise<string>;
  report(): GpuReport;
  describe(): string;
  close(): void;
}
const r = rt as unknown as {
  resolveRuntime(flags?: { gpu?: string | undefined; memoryBudget?: string | undefined; blockSize?: string | undefined }, env?: NodeJS.ProcessEnv): RuntimeSettings;
  makeFilter(literals: string[], fold: boolean): GpuFilter | null;
  cpuScan(records: Buffer[], patterns: Buffer[], fold: boolean): Uint8Array;
  verifyBridge(exe: string, expected: string): void;
  GpuSession: new (mode?: GpuMode, opts?: Record<string, unknown>) => GpuSessionLike;
};
export const resolveRuntime = r.resolveRuntime;
export const makeFilter = r.makeFilter;
export const cpuScan = r.cpuScan;
export const verifyBridge = r.verifyBridge;
export const GpuSession = r.GpuSession;
