import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { atomic, here } from "./core.mjs";

// Only counters go to the desktop. Keep file names, inputs and exceptions local.
export function alertFor(run) {
  const parts=[];
  if (run.regressions?.events.length) parts.push(run.regressions.events.length+" changes against baseline");
  if (run.state==="failed") parts.push("capture or command failed");
  if (run.issues.length) parts.push(run.issues.length+" event records");
  const waits=run.analysis.entries.filter(e=>e.section!=="supervisor" && (e.bins>=2 || e.wait>=100));
  if (waits.length) parts.push(waits.length+" worker waits");
  if (run.analysis.counters.throttles>0) parts.push("CPU quota reached");
  return parts.length?"Review requested · "+parts.join(", "):null;
}
export function notify(store,run,desktop) {
  const text=alertFor(run);
  if (!text) return;
  const target=path.join(store.runs,run.id+".alert.json");
  if (fs.existsSync(target)) return;
  const note={id:run.id,at:Date.now(),text,desktop:"off"};
  if (desktop) {
    const windows=process.platform==="win32";
    const tool=windows?path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"):"notify-send";
    const args=windows?["-NoProfile","-NonInteractive","-File",path.join(here,"toast.ps1")]:["Myco Diagnostics",text];
    const res=spawnSync(tool,args,{windowsHide:true,timeout:5000,env:{...process.env,MYCO_NOTICE:text}});
    note.desktop=res.status===0?"requested":"unavailable";
  }
  atomic(target,JSON.stringify(note));
  console.error("Myco Diagnostics · "+text+" · desktop "+note.desktop);
}
