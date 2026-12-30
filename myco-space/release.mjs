import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
import {check} from '../myco-hub/core.mjs';

const sensitive=/^(?:\.git|\.myco(?:-.*)?|\.mycomap|\.docgen|\.lookup-?cache(?:-pending)?|\.project-cache(?:-config)?|\.ssh|\.gnupg|\.env(?:\..*)?|id_(?:rsa|ed25519)|secrets?(?:\..*)?|credentials(?:\..*)?|.*\.(?:key|pem|pfx|kdbx)|.*[-_.]private(?:\..*)?)$/i;
function entries(rows){
  check(Array.isArray(rows)&&rows.length<=100000,'Expected a list of up to 100000 entries');
  const map=new Map(),seen=new Set();
  for(const row of rows){
    const {file,sha256}=typeof row==='string'?{file:row}:row;
    check(typeof file==='string'&&file.length<=4096&&file.split('/').every(part=>
      part&&!/[\\:\x00-\x1f<>?"*|]|[. ]$/.test(part)&&!/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)),'Unsafe or non-portable manifest path');
    check(sha256===undefined||typeof sha256==='string'&&/^[a-f0-9]{64}$/i.test(sha256),'Invalid SHA-256');
    const key=file.normalize('NFC').toLowerCase();
    check(!seen.has(key),'Duplicate or ambiguous manifest path');
    seen.add(key);map.set(file,sha256?.toLowerCase());
  }
  return map;
}
function readList(w,rel){
  const raw=w.read(rel),text=raw.toString('utf8').replace(/^\uFEFF/,'');
  if(text.trimStart().startsWith('['))return entries(JSON.parse(text));
  return entries(text.split(/\r?\n/).filter(Boolean).map(line=>{
    const m=/^([a-f0-9]{64}) [ *](.+)$/i.exec(line);
    check(m,'Expected a JSON array or SHA256SUMS lines');
    return {file:m[2],sha256:m[1]};
  }));
}
function zip(w,rel){
  const file=w.local(rel),stat=fs.statSync(file);
  check(stat.isFile()&&stat.size<=512*1024*1024,'Expected a ZIP up to 512 MiB');
  const script=fileURLToPath(new URL('./zipcheck.py',import.meta.url));
  const run=spawnSync(process.env.MYCO_SPACE_PYTHON||'python',['-I','-B',script,file],
    {encoding:'utf8',windowsHide:true,timeout:60000,maxBuffer:32*1024*1024});
  check(!run.error&&run.status===0,run.error?.message||run.stderr.trim()||'ZIP check failed');
  return JSON.parse(run.stdout);
}
export function release(w,expected,actual){
  check(expected!==actual,'Supply separate intended and observed inputs');
  const want=readList(w,expected);
  check(want.size,'Empty expected manifest');
  const archive=/\.zip$/i.test(actual)?zip(w,actual):null;
  const got=archive?entries(archive.rows):readList(w,actual);
  const missing=[],unexpected=[],privatePaths=[],mismatched=[];
  let verified=0;
  for(const [file,digest] of want){
    if(!got.has(file))missing.push(file);
    else if(digest&&digest!==got.get(file))mismatched.push(file);
    else if(digest)verified++;
  }
  for(const file of got.keys()){
    if(!want.has(file))unexpected.push(file);
    if(file.split('/').some(part=>sensitive.test(part)))privatePaths.push(file);
  }
  const passed=![missing,unexpected,privatePaths,mismatched].some(list=>list.length);
  return {expected,actual,kind:archive?'ZIP':'manifest',passed,required:want.size,observed:got.size,
    verified,missing,unexpected,privatePaths,mismatched,
    ...(archive?{archiveBytes:archive.bytes,archiveSha256:archive.sha256}:{})};
}
