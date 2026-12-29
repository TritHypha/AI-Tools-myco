// gpu-runtime.js - optional GPU prefilter and runtime settings shared by myco and mycomap.
//
// The canonical copy is myco/src/gpu/gpu-runtime.js; mycomap/src/gpu-runtime.mjs is an
// identical copy so each app stays self-contained (scripts/sync-gpu-runtime.mjs).
//
// The GPU only answers "might this record contain any of these literals?".
// Exact matching always stays on the CPU, so results are identical either way.
// No mandatory dependencies: Windows uses the installed OpenCL driver through a
// small built-in bridge; elsewhere the optional "webgpu" package is used if present.

import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { getHeapStatistics } from "node:v8";

const MiB = 1024 * 1024;
export const DEFAULT_MEMORY_BUDGET_MB = 1024;
export const MIN_MEMORY_BUDGET_MB = 64;
export const MAX_MEMORY_BUDGET_MB = 1024 * 1024;
export const GPU_MIN_VRAM = 512 * MiB;
/** Trivially small jobs skip GPU startup in auto mode. This is not a speed gate. */
export const GPU_AUTO_MIN_BYTES = 64 * 1024;
const MAX_BATCH_BYTES = 64 * MiB;
const MAX_BATCH_RECORDS = 1 << 20;
const SEGMENT = 1024;
const INIT_TIMEOUT_MS = 20000;
const SCAN_TIMEOUT_MS = 30000;

/** Per-user config file. Never read from the searched tree. */
export function userConfigPath(env = process.env) {
  if (env.MYCO_CONFIG) return path.resolve(env.MYCO_CONFIG);
  if (process.platform === "win32") return path.join(env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "myco", "config.json");
  return path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "myco", "config.json");
}

function readUserConfig(env) {
  const file = userConfigPath(env);
  let text;
  try {
    const st = fs.statSync(file);
    if (!st.isFile() || st.size > 64 * 1024) throw new Error("config must be a regular file under 64 KiB");
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    if (e && e.code === "ENOENT" && !env.MYCO_CONFIG) return {};
    throw new Error("cannot read runtime config: " + (e && e.message));
  }
  let v;
  try { v = JSON.parse(text); } catch { throw new Error("runtime config is not valid JSON"); }
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("runtime config must be a JSON object");
  return v;
}

/** Resolve settings. Precedence: flag > environment > user config > default. */
export function resolveRuntime(flags = {}, env = process.env, prefix = "MYCO") {
  const cfg = readUserConfig(env);
  const pick = (flag, key, cfgKey) => {
    if (flag !== undefined) return flag;
    const e = env[prefix + "_" + key] ?? env["MYCO_" + key];
    if (e !== undefined && e !== "") return e;
    return cfg[cfgKey];
  };
  const gpu = String(pick(flags.gpu, "GPU", "gpu") ?? "auto").toLowerCase();
  if (gpu !== "auto" && gpu !== "on" && gpu !== "off") throw new Error("--gpu must be one of auto, on, off");
  const rawMem = pick(flags.memoryBudget, "MEMORY_BUDGET", "memoryBudgetMb");
  let memoryBudgetMb;
  if (rawMem === undefined) {
    const heap = Math.floor(getHeapStatistics().heap_size_limit / MiB);
    memoryBudgetMb = Math.max(MIN_MEMORY_BUDGET_MB, Math.min(DEFAULT_MEMORY_BUDGET_MB, Math.floor(heap / 2)));
  } else {
    memoryBudgetMb = /^\d+$/.test(String(rawMem)) ? Number(rawMem) : NaN;
    if (!(memoryBudgetMb >= MIN_MEMORY_BUDGET_MB && memoryBudgetMb <= MAX_MEMORY_BUDGET_MB)) {
      throw new Error("--memory-budget must be a whole number of MiB between " + MIN_MEMORY_BUDGET_MB + " and " + MAX_MEMORY_BUDGET_MB);
    }
  }
  const rawBlock = pick(flags.blockSize, "BLOCK_SIZE", "blockSizeMb");
  let blockSizeMb;
  if (rawBlock === undefined) blockSizeMb = Math.max(1, Math.min(64, Math.floor(memoryBudgetMb / 32)));
  else {
    blockSizeMb = /^\d+$/.test(String(rawBlock)) ? Number(rawBlock) : NaN;
    if (!(blockSizeMb >= 1 && blockSizeMb <= 1024)) throw new Error("--block-size must be a whole number of MiB between 1 and 1024");
    if (blockSizeMb > memoryBudgetMb) throw new Error("--block-size cannot exceed --memory-budget");
  }
  return { gpu, memoryBudgetMb, memoryBudgetBytes: memoryBudgetMb * MiB, blockSizeMb, blockBytes: blockSizeMb * MiB, blockFiles: Math.min(8192, blockSizeMb * 64) };
}

// ---------------------------------------------------------------- CPU reference

function foldBytes(b, fold) {
  if (!fold) return b;
  const o = Buffer.from(b);
  for (let i = 0; i < o.length; i++) if (o[i] >= 65 && o[i] <= 90) o[i] += 32;
  return o;
}

/** CPU reference for the GPU kernel. */
export function cpuScan(records, patterns, fold) {
  const pats = patterns.map((p) => foldBytes(Buffer.from(p), fold));
  const out = new Uint8Array(records.length);
  for (let i = 0; i < records.length; i++) {
    const r = foldBytes(records[i], fold);
    for (const p of pats) if (r.indexOf(p) !== -1) { out[i] = 1; break; }
  }
  return out;
}

/**
 * Build a conservative prefilter for literal strings, or null when it cannot be
 * guaranteed safe. fold = ASCII case-insensitive matching.
 */
export function makeFilter(literals, fold) {
  if (!literals.length || literals.length > 256) return null;
  const pats = [];
  let hasS = false, hasK = false;
  for (const lit of literals) {
    if (!lit || lit.length > 4096) return null;
    if (fold) {
      if (!/^[\x00-\x7f]+$/.test(lit)) return null;
      if (/s/i.test(lit)) hasS = true;
      if (/k/i.test(lit)) hasK = true;
    } else if (/[\ud800-\udfff]/.test(lit) && Buffer.from(lit, "utf8").toString("utf8") !== lit) return null;
    pats.push(Buffer.from(lit, "utf8"));
  }
  // The only non-ASCII code points that case-fold onto ASCII letters in JS regexes.
  if (hasS) pats.push(Buffer.from("\u017f", "utf8"));
  if (hasK) pats.push(Buffer.from("\u212a", "utf8"));
  return { patterns: pats, fold: Boolean(fold) };
}

function encodePatterns(patterns, fold) {
  const pats = patterns.map((p) => foldBytes(Buffer.from(p), fold)).sort((a, b) => a[0] - b[0]);
  const table = new Uint32Array(257 + pats.length * 2);
  let off = 0;
  const counts = new Uint32Array(256);
  pats.forEach((p, i) => { counts[p[0]]++; table[257 + 2 * i] = off; table[258 + 2 * i] = p.length; off += p.length; });
  for (let c = 0; c < 256; c++) table[c + 1] = table[c] + counts[c];
  return { table, bytes: Buffer.concat(pats), fold: fold ? 1 : 0 };
}

function encodeBatch(records) {
  let total = 0, nseg = 0;
  for (const r of records) { total += r.length; nseg += Math.ceil(r.length / SEGMENT); }
  const data = Buffer.allocUnsafe(total);
  const seg = new Uint32Array(nseg * 4);
  let off = 0, k = 0;
  records.forEach((r, i) => {
    data.set(r, off);
    const end = off + r.length;
    for (let s = off; s < end; s += SEGMENT) { seg[k++] = s; seg[k++] = Math.min(s + SEGMENT, end); seg[k++] = end; seg[k++] = i; }
    off = end;
  });
  return { data, seg, nseg };
}

// ---------------------------------------------------------------- OpenCL bridge

const BRIDGE_SOURCE = String.raw`// myco-gpu.cs - dependency-free OpenCL bridge for Windows.
// Compiled on demand by the .NET Framework compiler that ships with Windows.
// It talks only to the installed GPU driver's OpenCL.dll and to its parent
// process over stdin/stdout. No network, no file access.
//
// Protocol (little endian):
//   startup reply : "OK <vramBytes> <device name>\n" or "ERR <reason>\n"
//   request       : u32 cmd
//     1 = set patterns : u32 fold, u32 tableWords, u32 patBytes, table[], pats[]  -> u32 0
//     2 = scan         : u32 dataBytes, u32 segs, u32 recs, data[], seg[4*segs] -> recs bytes
//     0 = quit
using System;
using System.IO;
using System.Text;
using System.Runtime.InteropServices;

static class MycoGpu {
  const string L = "OpenCL.dll";
  [DllImport("kernel32.dll")] static extern bool SetDefaultDllDirectories(uint f);
  [DllImport(L)] static extern int clGetPlatformIDs(uint n, IntPtr[] p, out uint c);
  [DllImport(L)] static extern int clGetDeviceIDs(IntPtr p, ulong t, uint n, IntPtr[] d, out uint c);
  [DllImport(L)] static extern int clGetDeviceInfo(IntPtr d, uint k, UIntPtr s, byte[] v, out UIntPtr r);
  [DllImport(L)] static extern IntPtr clCreateContext(IntPtr props, uint n, IntPtr[] d, IntPtr cb, IntPtr u, out int e);
  [DllImport(L)] static extern IntPtr clCreateCommandQueue(IntPtr c, IntPtr d, ulong p, out int e);
  [DllImport(L)] static extern IntPtr clCreateProgramWithSource(IntPtr c, uint n, string[] s, IntPtr len, out int e);
  [DllImport(L)] static extern int clBuildProgram(IntPtr p, uint n, IntPtr[] d, string o, IntPtr cb, IntPtr u);
  [DllImport(L)] static extern IntPtr clCreateKernel(IntPtr p, string n, out int e);
  [DllImport(L)] static extern IntPtr clCreateBuffer(IntPtr c, ulong f, UIntPtr s, IntPtr h, out int e);
  [DllImport(L)] static extern int clReleaseMemObject(IntPtr m);
  [DllImport(L)] static extern int clSetKernelArg(IntPtr k, uint i, UIntPtr s, ref IntPtr v);
  [DllImport(L)] static extern int clSetKernelArg(IntPtr k, uint i, UIntPtr s, ref uint v);
  [DllImport(L)] static extern int clEnqueueWriteBuffer(IntPtr q, IntPtr m, uint b, UIntPtr o, UIntPtr s, byte[] p, uint n, IntPtr w, IntPtr e);
  [DllImport(L)] static extern int clEnqueueReadBuffer(IntPtr q, IntPtr m, uint b, UIntPtr o, UIntPtr s, byte[] p, uint n, IntPtr w, IntPtr e);
  [DllImport(L)] static extern int clEnqueueNDRangeKernel(IntPtr q, IntPtr k, uint dim, IntPtr off, UIntPtr[] g, IntPtr l, uint n, IntPtr w, IntPtr e);

  // table[0..256] = bucket offsets by first byte; then (offset,length) pairs.
  const string SRC = @"
inline uint fold(uint c, uint f) { return (f && c >= 65 && c <= 90) ? c + 32 : c; }
__kernel void scan(__global const uchar* d, __global const uint* seg, __global const uint* tab,
                   __global const uchar* pat, __global uchar* outp, uint nseg, uint f) {
  uint i = get_global_id(0);
  if (i >= nseg) return;
  uint s = seg[4*i], e = seg[4*i+1], end = seg[4*i+2], rec = seg[4*i+3];
  for (uint p = s; p < e; p++) {
    uint c = fold(d[p], f);
    uint a = tab[c], b = tab[c+1];
    for (uint k = a; k < b; k++) {
      uint o = tab[257 + 2*k], n = tab[258 + 2*k];
      if (p + n > end) continue;
      uint j = 1;
      while (j < n && fold(d[p+j], f) == pat[o+j]) j++;
      if (j == n) { outp[rec] = 1; return; }
    }
  }
}";

  static IntPtr ctx, q, kern;
  static void Check(int e, string what) { if (e != 0) throw new Exception(what + " failed (" + e + ")"); }
  static byte[] Info(IntPtr d, uint k) { var b = new byte[512]; UIntPtr r; Check(clGetDeviceInfo(d, k, (UIntPtr)512, b, out r), "device info"); return b; }
  static IntPtr Buf(long n) { int e; var m = clCreateBuffer(ctx, 1, (UIntPtr)(ulong)Math.Max(n, 4), IntPtr.Zero, out e); Check(e, "gpu alloc"); return m; }
  static void Up(IntPtr m, byte[] b) { if (b.Length > 0) Check(clEnqueueWriteBuffer(q, m, 1, UIntPtr.Zero, (UIntPtr)b.Length, b, 0, IntPtr.Zero, IntPtr.Zero), "gpu write"); }
  static void Arg(uint i, IntPtr m) { Check(clSetKernelArg(kern, i, (UIntPtr)IntPtr.Size, ref m), "arg"); }
  static void Arg(uint i, uint v) { Check(clSetKernelArg(kern, i, (UIntPtr)4, ref v), "arg"); }
  static byte[] Read(Stream s, int n) {
    var b = new byte[n]; int o = 0;
    while (o < n) { int r = s.Read(b, o, n - o); if (r <= 0) throw new EndOfStreamException(); o += r; }
    return b;
  }
  static int U32(Stream s, int max) { uint v = BitConverter.ToUInt32(Read(s, 4), 0); if (v > (uint)max) throw new Exception("request too large"); return (int)v; }

  static int Main(string[] args) {
    Stream inp = new BufferedStream(Console.OpenStandardInput(), 1 << 20);
    Stream outp = Console.OpenStandardOutput();
    long limit = 512L << 20;
    if (args.Length > 0) long.TryParse(args[0], out limit);
    try {
      SetDefaultDllDirectories(0x800); // load DLLs from System32 only
      uint np; Check(clGetPlatformIDs(0, null, out np), "no OpenCL platform");
      var plats = new IntPtr[np]; Check(clGetPlatformIDs(np, plats, out np), "platforms");
      IntPtr dev = IntPtr.Zero; ulong best = 0;
      foreach (var p in plats) {
        uint nd; if (clGetDeviceIDs(p, 4, 0, null, out nd) != 0 || nd == 0) continue;
        var ds = new IntPtr[nd]; if (clGetDeviceIDs(p, 4, nd, ds, out nd) != 0) continue;
        foreach (var d in ds) {
          if (BitConverter.ToUInt32(Info(d, 0x1027), 0) == 0 || BitConverter.ToUInt32(Info(d, 0x1028), 0) == 0) continue;
          ulong mem = BitConverter.ToUInt64(Info(d, 0x101F), 0);
          if (mem > best) { best = mem; dev = d; }
        }
      }
      if (dev == IntPtr.Zero) throw new Exception("no usable OpenCL GPU");
      ulong maxAlloc = BitConverter.ToUInt64(Info(dev, 0x1010), 0);
      if ((long)best < limit || (long)maxAlloc < (128L << 20)) throw new Exception("insufficient GPU memory");
      string name = Encoding.ASCII.GetString(Info(dev, 0x102B)).Split('\0')[0].Replace("\n", " ");
      int e; var one = new[] { dev };
      ctx = clCreateContext(IntPtr.Zero, 1, one, IntPtr.Zero, IntPtr.Zero, out e); Check(e, "context");
      q = clCreateCommandQueue(ctx, dev, 0, out e); Check(e, "queue");
      var prog = clCreateProgramWithSource(ctx, 1, new[] { SRC }, IntPtr.Zero, out e); Check(e, "program");
      Check(clBuildProgram(prog, 1, one, "", IntPtr.Zero, IntPtr.Zero), "kernel build");
      kern = clCreateKernel(prog, "scan", out e); Check(e, "kernel");
      var hello = Encoding.ASCII.GetBytes("OK " + best + " " + name + "\n");
      outp.Write(hello, 0, hello.Length); outp.Flush();
    } catch (Exception ex) {
      var msg = Encoding.ASCII.GetBytes("ERR " + (ex is DllNotFoundException ? "OpenCL driver not installed" : ex.Message.Replace("\r", " ").Replace("\n", " ")) + "\n");
      outp.Write(msg, 0, msg.Length); outp.Flush();
      return 1;
    }
    IntPtr tab = IntPtr.Zero, pat = IntPtr.Zero, dB = IntPtr.Zero, sB = IntPtr.Zero, oB = IntPtr.Zero;
    long dCap = 0, sCap = 0, oCap = 0; uint fold = 0;
    const int MAX = 128 << 20;
    try {
      while (true) {
        int cmd = U32(inp, 2);
        if (cmd == 0) return 0;
        if (cmd == 1) {
          fold = (uint)U32(inp, 1);
          int tw = U32(inp, 1 << 20), pb = U32(inp, 1 << 22);
          if (tw < 257) throw new Exception("bad table");
          var t = Read(inp, tw * 4); var pbytes = Read(inp, pb);
          if (tab != IntPtr.Zero) { clReleaseMemObject(tab); clReleaseMemObject(pat); }
          tab = Buf(t.Length); pat = Buf(pbytes.Length); Up(tab, t); Up(pat, pbytes);
          outp.Write(new byte[4], 0, 4); outp.Flush();
          continue;
        }
        int dn = U32(inp, MAX), ns = U32(inp, 4 << 20), nr = U32(inp, 4 << 20);
        if ((long)dn + ns * 16L + nr > limit) throw new Exception("batch exceeds GPU memory limit");
        var data = Read(inp, dn); var segs = Read(inp, ns * 16);
        var res = new byte[nr];
        if (ns > 0 && nr > 0) {
          if (dn > dCap) { if (dB != IntPtr.Zero) clReleaseMemObject(dB); dCap = dn; dB = Buf(dCap); }
          if (segs.Length > sCap) { if (sB != IntPtr.Zero) clReleaseMemObject(sB); sCap = segs.Length; sB = Buf(sCap); }
          if (nr > oCap) { if (oB != IntPtr.Zero) clReleaseMemObject(oB); oCap = nr; oB = Buf(oCap); }
          Up(dB, data); Up(sB, segs); Up(oB, res);
          Arg(0, dB); Arg(1, sB); Arg(2, tab); Arg(3, pat); Arg(4, oB); Arg(5, (uint)ns); Arg(6, fold);
          Check(clEnqueueNDRangeKernel(q, kern, 1, IntPtr.Zero, new[] { (UIntPtr)ns }, IntPtr.Zero, 0, IntPtr.Zero, IntPtr.Zero), "kernel run");
          Check(clEnqueueReadBuffer(q, oB, 1, UIntPtr.Zero, (UIntPtr)nr, res, 0, IntPtr.Zero, IntPtr.Zero), "gpu read");
        }
        outp.Write(res, 0, nr); outp.Flush();
      }
    } catch (EndOfStreamException) { return 0; }
    catch (Exception) { return 3; }
  }
}
`;

// Zero trust: no previously built helper is reused. Each session compiles the
// embedded source into a fresh private directory, records the SHA-256 of the
// output, and verifies that digest again immediately before launching it.
const sha256File = (f) => createHash("sha256").update(fs.readFileSync(f)).digest("hex");

export function verifyBridge(exe, expected) {
  const st = fs.lstatSync(exe);
  if (!st.isFile() || st.isSymbolicLink() || !/^[0-9a-f]{64}$/.test(String(expected)) || sha256File(exe) !== expected) {
    throw new Error("GPU bridge hash verification failed");
  }
}

function bridgeExecutable() {
  const sys = process.env.SystemRoot || process.env.windir;
  if (!sys || !path.isAbsolute(sys)) throw new Error("Windows system directory unknown");
  if (!fs.existsSync(path.join(sys, "System32", "OpenCL.dll"))) throw new Error("OpenCL driver not installed");
  const csc = path.join(sys, "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  if (!fs.existsSync(csc)) throw new Error(".NET Framework compiler not available");
  const base = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
  const root = path.join(base, "myco", "gpu-bridge");
  fs.mkdirSync(root, { recursive: true });
  for (const d of [path.dirname(root), root]) if (fs.lstatSync(d).isSymbolicLink()) throw new Error("GPU bridge directory is a link");
  for (const name of fs.readdirSync(root)) {
    if (!name.startsWith("run-")) continue;
    try { // leftovers from interrupted runs
      const old = path.join(root, name);
      if (Date.now() - fs.lstatSync(old).mtimeMs > 24 * 3600 * 1000) fs.rmSync(old, { recursive: true, force: true });
    } catch { /* in use */ }
  }
  const dir = fs.mkdtempSync(path.join(root, "run-"));
  const cleanup = () => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 }); } catch { /* swept later */ } };
  const src = path.join(dir, "myco-gpu.cs");
  const exe = path.join(dir, "myco-gpu-" + randomBytes(6).toString("hex") + ".exe");
  try {
    fs.writeFileSync(src, BRIDGE_SOURCE, { flag: "wx" });
    const r = spawnSync(csc, ["/nologo", "/noconfig", "/optimize+", "/platform:x64", "/out:" + exe, src], { windowsHide: true, timeout: INIT_TIMEOUT_MS, cwd: dir, encoding: "utf8" });
    if (r.status !== 0) throw new Error("GPU bridge build failed");
    fs.rmSync(src, { force: true });
    const digest = sha256File(exe);
    return { exe, digest, dir, cleanup };
  } catch (e) { cleanup(); throw e; }
}

async function openBridge() {
  const built = bridgeExecutable();
  let child;
  try {
    verifyBridge(built.exe, built.digest);
    child = spawn(built.exe, [String(GPU_MIN_VRAM)], { windowsHide: true, cwd: built.dir, stdio: ["pipe", "pipe", "ignore"] });
  } catch (e) { built.cleanup(); throw e; }
  child.once("exit", built.cleanup);
  child.once("error", built.cleanup);
  let chunks = [], have = 0, waiter = null, dead = null;
  const pump = () => {
    if (!waiter) return;
    if (dead && have < waiter.n) { const w = waiter; waiter = null; w.reject(dead); return; }
    if (waiter.line) {
      const all = Buffer.concat(chunks);
      const nl = all.indexOf(10);
      if (nl < 0) { if (dead) { const w = waiter; waiter = null; w.reject(dead); } return; }
      const w = waiter; waiter = null;
      chunks = [all.subarray(nl + 1)]; have = all.length - nl - 1;
      w.resolve(all.subarray(0, nl).toString("ascii"));
      return;
    }
    if (have >= waiter.n) {
      const all = chunks.length === 1 ? chunks[0] : Buffer.concat(chunks);
      const w = waiter; waiter = null;
      chunks = all.length > w.n ? [all.subarray(w.n)] : []; have = all.length - w.n;
      w.resolve(all.subarray(0, w.n));
    }
  };
  const die = (e) => { if (!dead) dead = e; pump(); };
  child.stdout.on("data", (c) => { chunks.push(c); have += c.length; pump(); });
  child.on("error", die);
  child.stdin.on("error", die);
  child.on("close", () => die(new Error("GPU bridge exited")));
  const wait = (n, ms, line = false) => new Promise((resolve, reject) => {
    const t = setTimeout(() => { child.kill(); die(new Error("GPU timed out")); }, ms);
    waiter = { n, line, resolve: (v) => { clearTimeout(t); resolve(v); }, reject: (e) => { clearTimeout(t); reject(e); } };
    pump();
  });
  const u32 = (...v) => { const b = Buffer.alloc(v.length * 4); v.forEach((x, i) => b.writeUInt32LE(x, i * 4)); return b; };
  const close = () => {
    try { child.stdin.end(); } catch { /* gone */ }
    child.kill();
    process.once("exit", built.cleanup);
    child.unref(); child.stdout.unref?.(); child.stdin.unref?.();
  };
  try {
    const hello = await wait(0, INIT_TIMEOUT_MS, true);
    const m = /^OK (\d+) (.*)$/.exec(hello);
    if (!m) throw new Error(hello.replace(/^ERR /, "") || "GPU bridge failed");
    return {
      api: "opencl", device: m[2].trim(), vramBytes: Number(m[1]),
      async setPatterns(enc) {
        child.stdin.write(u32(1, enc.fold, enc.table.length, enc.bytes.length));
        child.stdin.write(Buffer.from(enc.table.buffer));
        child.stdin.write(enc.bytes);
        await wait(4, SCAN_TIMEOUT_MS);
      },
      async scan(batch, n) {
        child.stdin.write(u32(2, batch.data.length, batch.nseg, n));
        child.stdin.write(batch.data);
        child.stdin.write(Buffer.from(batch.seg.buffer));
        return new Uint8Array(await wait(n, SCAN_TIMEOUT_MS));
      },
      close,
    };
  } catch (e) { close(); throw e; }
}

// ---------------------------------------------------------------- optional WebGPU

const WGSL = `
@group(0) @binding(0) var<storage, read> d: array<u32>;
@group(0) @binding(1) var<storage, read> seg: array<u32>;
@group(0) @binding(2) var<storage, read> tab: array<u32>;
@group(0) @binding(3) var<storage, read> pat: array<u32>;
@group(0) @binding(4) var<storage, read_write> outp: array<atomic<u32>>;
@group(0) @binding(5) var<uniform> cfg: vec4<u32>;
fn byteAt(i: u32) -> u32 {
  let c = (d[i >> 2u] >> ((i & 3u) * 8u)) & 255u;
  if (cfg.y == 1u && c >= 65u && c <= 90u) { return c + 32u; }
  return c;
}
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) g: vec3<u32>) {
  let i = g.x + g.y * 4194240u;
  if (i >= cfg.x) { return; }
  let s = seg[4u*i]; let e = seg[4u*i+1u]; let end = seg[4u*i+2u]; let rec = seg[4u*i+3u];
  for (var p = s; p < e; p++) {
    let c = byteAt(p);
    for (var k = tab[c]; k < tab[c+1u]; k++) {
      let o = tab[257u + 2u*k]; let n = tab[258u + 2u*k];
      if (p + n > end) { continue; }
      var j = 1u;
      loop {
        if (j >= n) { break; }
        let q = o + j;
        if (byteAt(p + j) != ((pat[q >> 2u] >> ((q & 3u) * 8u)) & 255u)) { break; }
        j++;
      }
      if (j == n) { atomicStore(&outp[rec], 1u); return; }
    }
  }
}
`;

async function openWebGpu() {
  let mod;
  const name = "webgpu";
  try { mod = await import(name); } catch { throw new Error("no GPU runtime (optional 'webgpu' package not installed)"); }
  Object.assign(globalThis, mod.globals);
  const gpu = mod.create([]);
  const adapter = await gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("no WebGPU adapter");
  const info = adapter.info || {};
  if (adapter.isFallbackAdapter || info.isFallbackAdapter || /swiftshader|llvmpipe|software|basic render/i.test(String(info.description || "") + String(info.architecture || ""))) {
    throw new Error("only a software GPU adapter is available");
  }
  if (adapter.limits.maxStorageBufferBindingSize < MAX_BATCH_BYTES) throw new Error("insufficient GPU memory");
  const device = await adapter.requestDevice();
  let lost = null;
  device.lost.then((l) => { lost = new Error("GPU device lost: " + l.message); });
  const U = globalThis.GPUBufferUsage;
  const pipeline = device.createComputePipeline({ layout: "auto", compute: { module: device.createShaderModule({ code: WGSL }), entryPoint: "main" } });
  const upload = (bytes, usage = U.STORAGE) => {
    const view = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const padded = new Uint8Array(Math.max(4, Math.ceil(view.length / 4) * 4));
    padded.set(view);
    const b = device.createBuffer({ size: padded.length, usage: usage | U.COPY_DST });
    device.queue.writeBuffer(b, 0, padded);
    return b;
  };
  let tab = null, pat = null, fold = 0;
  return {
    api: "webgpu", device: String(info.description || info.device || info.vendor || "WebGPU adapter"), vramBytes: null,
    async setPatterns(enc) {
      if (tab) { tab.destroy(); pat.destroy(); }
      tab = upload(enc.table); pat = upload(enc.bytes); fold = enc.fold;
    },
    async scan(batch, n) {
      if (lost) throw lost;
      const out = new Uint8Array(n);
      if (batch.nseg === 0) return out;
      device.pushErrorScope("out-of-memory");
      device.pushErrorScope("validation");
      const d = upload(batch.data), s = upload(batch.seg);
      const o = device.createBuffer({ size: n * 4, usage: U.STORAGE | U.COPY_SRC });
      const r = device.createBuffer({ size: n * 4, usage: U.MAP_READ | U.COPY_DST });
      const c = upload(new Uint32Array([batch.nseg, fold, 0, 0]), U.UNIFORM);
      try {
        const bind = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [d, s, tab, pat, o, c].map((buffer, binding) => ({ binding, resource: { buffer } })) });
        const enc = device.createCommandEncoder();
        const pass = enc.beginComputePass();
        pass.setPipeline(pipeline); pass.setBindGroup(0, bind);
        const groups = Math.ceil(batch.nseg / 64);
        pass.dispatchWorkgroups(Math.min(groups, 65535), Math.ceil(groups / 65535));
        pass.end();
        enc.copyBufferToBuffer(o, 0, r, 0, n * 4);
        device.queue.submit([enc.finish()]);
        await r.mapAsync(globalThis.GPUMapMode.READ);
        const words = new Uint32Array(r.getMappedRange());
        for (let i = 0; i < n; i++) out[i] = words[i] ? 1 : 0;
        r.unmap();
      } finally {
        for (const b of [d, s, o, r, c]) b.destroy();
      }
      const err = (await device.popErrorScope()) || (await device.popErrorScope());
      if (err) throw new Error("GPU error: " + err.message);
      if (lost) throw lost;
      return out;
    },
    close() { device.destroy(); },
  };
}

async function openDefault() {
  if (process.env.MYCO_GPU_BACKEND === "none") throw new Error("GPU runtime disabled by MYCO_GPU_BACKEND=none");
  if (process.env.MYCO_GPU_BACKEND === "webgpu") return openWebGpu();
  if (process.platform === "win32") {
    try { return await openBridge(); } catch (e) {
      try { return await openWebGpu(); } catch { throw e; }
    }
  }
  return openWebGpu();
}

async function rawScan(dev, records, limit = MAX_BATCH_BYTES) {
  const out = new Uint8Array(records.length);
  let i = 0;
  while (i < records.length) {
    let j = i, bytes = 0;
    while (j < records.length && j - i < MAX_BATCH_RECORDS && (j === i || bytes + records[j].length <= limit)) bytes += records[j++].length;
    const part = records.slice(i, j);
    if (bytes > MAX_BATCH_BYTES) out[i] = 1; // oversized single record: let the CPU decide
    else {
      const res = await dev.scan(encodeBatch(part), part.length);
      if (!res || res.length !== part.length) throw new Error("GPU returned a malformed result");
      out.set(res, i);
    }
    i = j;
  }
  return out;
}

async function selfTest(dev) {
  const recs = ["hello World", "nothing here", "x".repeat(SEGMENT - 2) + "WoRLD tail", "", "wor", "ld", "caf\u00e9 NEEDLE"].map((s) => Buffer.from(s));
  const pats = [Buffer.from("world"), Buffer.from("needle")];
  await dev.setPatterns(encodePatterns(pats, true));
  const got = await rawScan(dev, recs);
  const want = cpuScan(recs, pats, true);
  if (want.some((v, i) => (got[i] ? 1 : 0) !== v)) throw new Error("GPU self-test failed");
}

const clean = (s) => String(s).replace(/[\u0000-\u001f\u007f-\u009f]/g, " ");

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([promise, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error("GPU timed out")), ms); })]).finally(() => clearTimeout(timer));
}

/**
 * One GPU session per command. mode: auto | on | off.
 * auto prefers the GPU for every GPU-capable operation, whatever the relative speed.
 * openDevice is injectable for tests.
 */
export class GpuSession {
  constructor(mode = "auto", opts = {}) {
    this.mode = mode;
    this.openDevice = opts.openDevice || openDefault;
    this.minBytes = opts.minBytes ?? GPU_AUTO_MIN_BYTES;
    this.blockBytes = opts.blockBytes ?? MAX_BATCH_BYTES;
    this.dev = null;
    this.tried = false;
    this.failed = false;
    this.filter = null;
    this.batches = 0;
    this.scannedBytes = 0;
    this.device = null;
    this.api = null;
    this.reason = mode === "off" ? "GPU disabled (--gpu off)" : "no GPU-capable work in this command";
  }

  /** Record why an operation stays on the CPU, unless something more specific happened. */
  note(reason) {
    if (this.mode !== "off" && !this.failed && !this.batches) this.reason = reason;
  }

  /** Open the device and run the self-test. Throws only in "on" mode. */
  async init() {
    if (this.mode === "off" || this.tried) return this.dev !== null;
    this.tried = true;
    let dev = null;
    try {
      dev = await withTimeout(Promise.resolve().then(() => this.openDevice()), INIT_TIMEOUT_MS * 2);
      await withTimeout(selfTest(dev), SCAN_TIMEOUT_MS);
      this.dev = dev; this.device = clean(dev.device); this.api = dev.api;
      this.reason = "GPU self-test passed; no GPU-capable work in this command";
      return true;
    } catch (e) {
      try { if (dev) dev.close(); } catch { /* ignore */ }
      this.fail(e);
      return false;
    }
  }

  fail(e) {
    const msg = clean((e && e.message) || e);
    this.failed = true;
    this.filter = null;
    this.close();
    if (this.mode === "on") throw new Error("GPU required (--gpu on) but unavailable: " + msg);
    this.reason = "CPU fallback: " + msg;
  }

  /** Whether a workload is worth preparing a filter for. */
  eligible(estimatedBytes) {
    if (this.mode === "off" || this.failed) return false;
    if (this.mode === "auto" && estimatedBytes < this.minBytes) {
      this.note("trivially small job (under " + Math.round(this.minBytes / 1024) + " KiB); GPU startup skipped");
      return false;
    }
    return true;
  }

  /** Prepare a filter. Returns whether the GPU will be used. */
  async prepare(filter, estimatedBytes) {
    this.filter = null;
    if (this.mode === "off" || this.failed) return false;
    if (!filter) { this.note("pattern has no safe GPU prefilter; exact CPU matching"); return false; }
    if (!this.eligible(estimatedBytes)) return false;
    if (!(await this.init())) return false;
    try {
      await withTimeout(this.dev.setPatterns(encodePatterns(filter.patterns, filter.fold)), SCAN_TIMEOUT_MS);
      this.filter = filter;
      return true;
    } catch (e) { this.fail(e); return false; }
  }

  /** Candidate mask (1 = CPU must check), or null when the CPU should handle everything. */
  async scan(records) {
    if (!this.dev || !this.filter) return null;
    if (records.length === 0) return new Uint8Array(0);
    try {
      // Each dispatch fits the block size and at most an eighth of VRAM.
      const vram = this.dev.vramBytes ? Math.floor(this.dev.vramBytes / 8) : MAX_BATCH_BYTES;
      const mask = await withTimeout(rawScan(this.dev, records, Math.max(MiB, Math.min(MAX_BATCH_BYTES, this.blockBytes, vram))), SCAN_TIMEOUT_MS * 4);
      // Zero trust: re-check a sample of every batch on the CPU.
      const step = Math.max(1, Math.floor(records.length / 8));
      for (let i = (this.batches * 7919) % step; i < records.length; i += step) {
        if (records[i].length > MAX_BATCH_BYTES) continue;
        const want = cpuScan([records[i]], this.filter.patterns, this.filter.fold)[0];
        if ((mask[i] ? 1 : 0) !== want) throw new Error("GPU result disagreed with CPU spot check");
      }
      this.batches++;
      for (const r of records) this.scannedBytes += r.length;
      this.reason = this.mode === "on" ? "GPU required (--gpu on); self-test passed" : "GPU preferred (--gpu auto); self-test passed";
      return mask;
    } catch (e) { this.fail(e); return null; }
  }

  /** Policy line for status commands. */
  async statusLine() {
    if (this.mode !== "off" && (await this.init())) {
      return "backend: gpu (gpu=" + this.mode + ") [" + this.api + ": " + this.device + "] - GPU self-test passed; GPU-capable searches use the GPU";
    }
    return this.describe();
  }

  report() {
    return {
      mode: this.mode,
      backend: this.batches > 0 ? (this.failed ? "gpu+cpu" : "gpu") : "cpu",
      api: this.api, device: this.device, batches: this.batches, scannedBytes: this.scannedBytes, reason: this.reason,
    };
  }

  describe() {
    const r = this.report();
    const dev = r.device ? " [" + r.api + ": " + r.device + "]" : "";
    const work = r.batches ? ", " + r.batches + " batch(es), " + (r.scannedBytes / MiB).toFixed(1) + " MiB prefiltered" : "";
    return "backend: " + r.backend + " (gpu=" + r.mode + ")" + dev + work + " - " + r.reason;
  }

  close() {
    if (this.dev) { try { this.dev.close(); } catch { /* ignore */ } this.dev = null; }
  }
}
