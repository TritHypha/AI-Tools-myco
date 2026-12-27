import { parseArgs } from "node:util";
import { build, check, configure, configuration, search, renderSearch, sectionName, PROJECTS } from "./index.mjs";
import { clean } from "./safety.mjs";

export const HELP = [
  "project-cache — deterministic local cache for Galerina, SLIDE and lyth-weaver",
  "",
  "Usage: node project-cache/bin/project-cache.mjs <command> [options]",
  "",
  "  build [options]                 Build or incrementally refresh the cache",
  "  search <query...> [options]     Refresh and return compact ranked results",
  "  functions <query...> [options]  Search function signatures only",
  "  shared [query...] [options]     Search shared Fungi rules and cross-project GIR data",
  "  status [options]                Check freshness without writing",
  "  check [options]                 Same as status; exit 1 if missing or stale",
  "  config [options]                Show the effective configuration",
  "  configure [options]             Save cache location or project locations",
  "",
  "Options:",
  "  --cache-dir <dir>       Use this cache directory (saved only by configure)",
  "  --project <name>        Galerina, SLIDE, lyth-weaver or shared",
  "  --kind <kind>           function, syntax, security, gir or cross-project",
  "  --limit <n>             Maximum results, 1-50 (default 8)",
  "  --max-bytes <n>         Output budget in bytes, 512-100000 (default 3000)",
  "  --json                  Print JSON",
  "  --no-refresh            Fail instead of refreshing a missing or stale cache",
  "  --rebuild               Rebuild selected sections from source (build only)",
  "  --galerina <dir>        Save Galerina location (configure only)",
  "  --slide <dir>           Save SLIDE location (configure only)",
  "  --lyth-weaver <dir>     Save lyth-weaver location (configure only)",
  "  --default               Restore default cache location (configure only)",
  "  --help, -h              Show this help",
  "",
  "Exit codes: 0 success; 1 no search results or stale check; 2 error or refused unsafe/stale data.",
  "Cached data is reference information only and must never be used for authorization.",
].join("\n");

function integer(value, name) {
  if (value === undefined) return undefined;
  if (!/^\d+$/.test(value)) throw new Error(name + " must be a positive integer");
  return Number(value);
}

export function main(args, io = { out: (s) => process.stdout.write(s + "\n"), err: (s) => process.stderr.write(s + "\n") }, context = {}) {
  try {
    const { values: v, positionals } = parseArgs({
      args, allowPositionals: true, strict: true,
      options: {
        "cache-dir": { type: "string" }, project: { type: "string" }, kind: { type: "string" },
        limit: { type: "string" }, "max-bytes": { type: "string" }, json: { type: "boolean" },
        "no-refresh": { type: "boolean" }, rebuild: { type: "boolean" },
        galerina: { type: "string" }, slide: { type: "string" }, "lyth-weaver": { type: "string" },
        default: { type: "boolean" }, help: { type: "boolean", short: "h" },
      },
    });
    const command = positionals[0];
    if (!command || command === "help" || v.help) { io.out(HELP); return 0; }
    const allowed = {
      build: ["cache-dir", "project", "json", "rebuild"],
      search: ["cache-dir", "project", "kind", "limit", "max-bytes", "json", "no-refresh"],
      functions: ["cache-dir", "project", "limit", "max-bytes", "json", "no-refresh"],
      shared: ["cache-dir", "kind", "limit", "max-bytes", "json", "no-refresh"],
      status: ["cache-dir", "project", "json"],
      check: ["cache-dir", "project", "json"],
      config: ["cache-dir", "json"],
      configure: ["cache-dir", "json", "galerina", "slide", "lyth-weaver", "default"],
    };
    if (!Object.hasOwn(allowed, command)) throw new Error("Unknown command: " + clean(command, 80));
    for (const k of Object.keys(v)) if (!allowed[command].includes(k)) throw new Error("--" + k + " is not valid for " + command);
    const rest = positionals.slice(1);
    if (!["search", "functions", "shared"].includes(command) && rest.length) throw new Error("Unexpected argument: " + clean(rest[0], 80));
    const options = {
      ...context,
      cacheDir: v["cache-dir"],
      project: sectionName(command === "shared" ? "shared" : v.project),
      kind: command === "functions" ? "function" : v.kind,
      limit: integer(v.limit, "--limit"),
      maxBytes: integer(v["max-bytes"], "--max-bytes"),
      json: Boolean(v.json),
      noRefresh: Boolean(v["no-refresh"]),
      rebuild: Boolean(v.rebuild),
    };
    for (const k of Object.keys(options)) if (options[k] === undefined) delete options[k];

    if (command === "configure") {
      const projects = {};
      for (const p of PROJECTS) {
        const flag = p.toLowerCase();
        if (v[flag] !== undefined) projects[p] = v[flag];
      }
      if (v.default && v["cache-dir"] !== undefined) throw new Error("Use either --default or --cache-dir");
      if (!v.default && v["cache-dir"] === undefined && !Object.keys(projects).length) throw new Error("configure needs a setting to save");
      const c = configure(context, { cacheDir: v["cache-dir"], default: Boolean(v.default), projects });
      printConfig(c, v.json, io);
      return 0;
    }
    if (command === "config") {
      printConfig(configuration(options), v.json, io);
      return 0;
    }
    if (["search", "functions", "shared"].includes(command)) {
      const result = search(rest, options);
      io.out(renderSearch(result, v.json));
      return result.results.length ? 0 : 1;
    }
    const result = command === "build" ? build(options) : check(options);
    if (v.json) io.out(JSON.stringify(result));
    else {
      io.out("Cache: " + result.cacheDir);
      for (const [name, s] of Object.entries(result.sections)) {
        if (name === "shared") io.out("shared: " + s.status + ", " + s.entries + " entries");
        else io.out(name + ": " + s.status + ", " + s.files + " files, " + s.entries + " entries, " + s.kinds.function + " functions; parsed " + s.parsed + ", reused " + s.reused + ", removed " + s.removed);
      }
    }
    return command === "check" && Object.values(result.sections).some((s) => s.status !== "current") ? 1 : 0;
  } catch (e) {
    io.err("project-cache: " + clean(e.message, 1000));
    return 2;
  }
}

function printConfig(c, json, io) {
  const data = { cacheDir: c.cacheDir, defaultCacheDir: c.def.cacheDir, projects: c.projects, configFile: c.store.file };
  if (json) io.out(JSON.stringify(data));
  else {
    io.out("Cache: " + data.cacheDir);
    io.out("Default cache: " + data.defaultCacheDir);
    for (const p of PROJECTS) io.out(p + ": " + data.projects[p]);
    io.out("Saved configuration: " + data.configFile);
  }
}
