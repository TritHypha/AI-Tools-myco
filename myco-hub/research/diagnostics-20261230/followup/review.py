"""Check a local snapshot against original Git blobs. No donor execution."""
from pathlib import Path
import csv, hashlib, json, subprocess
here=Path(__file__).resolve().parent
base=Path(r'D:\temporay-gits')
first={json.loads(line)['repo'] for line in (here.parent/'sources.jsonl').read_text().splitlines()}
skip={'NoMoreXOR','XOR-Files','xor','pentest-ai','Xray-Fragment-Finder','workers-tunnel','RustiveDump'}
focus={
'deep-searcher':'evaluation/jev_stopping/replay_results.py:16-40',
'axum':'axum-extra/src/extract/cached.rs:90-101',
'diagnostics':'src/Microsoft.Diagnostics.DebugServices.Implementation/Target/MemoryCache.cs:110-120',
'yellowbrick':'tests/base.py:84-96',
'codemap-diagnostic':'src/lib.rs:122-131',
'azure-functions-python-worker':'workers/tests/unittests/test_dispatcher.py:54-72',
'workers-rs':'benchmark/run.js:50-70',
'diagnostic':'scripts/import_smoke.py:25-37',
'rust-cpu-intensive-api':'src/main.rs:13-31',
'core-affinity':'src/lib.rs:12-23',
'MatrixMultiplication':'MatrixMultiplication_Go/main.go:20-30',
'strategy-workbench-ml':'tests/test_pine_optimizer.py:14-78'}
groups={'execution':'core-affinity MatrixMultiplication multicpu rust-cpu-intensive-api python-workers-examples workers-rs rustwasm-worker-template pyrust-bt lua-resty-ffi',
'data':'PiML-Toolbox structuredlight wrf-python xorfilter crc-any rasqal search-plugins',
'observability':'BugStalker PyMunin diagnostic ecu_diagnostics featherbar kbdgen-archived netlink-packet-route pyroute2 routes trophy-case'}
def git(p,*args):
    return subprocess.check_output(['git','--no-optional-locks','-C',str(p),*args])
with (here.parent/'inventory.csv').open(encoding='utf8') as f:
    rows=list(csv.DictReader(f))
for row in rows:
    p=base/row['repository']
    if p.parent.name!='diagnostics' or p.name in first:continue
    name=p.name
    res=dict(repo=name,revision=row['head'])
    if name in skip:
        print(json.dumps(dict(res,scope='inventory only')))
        continue
    files=git(p,'ls-tree','-r','--name-only',row['head']).decode().splitlines()
    tests=[k for k in files if 'test' in k.lower() and k.endswith(('.py','.rs','.go','.cs','.js','.cpp'))]
    sources=[k for k in files if k.endswith(('.py','.rs','.go','.cs','.js','.cpp','.ts','.lua','.java')) and k not in tests]
    sources.sort(key=lambda k:(k.count('/'),len(k),k))
    select=[next((k for k in files if k.lower().startswith('readme')),None)]
    if name in focus:select.append(focus[name].split(':')[0])
    elif sources:select.append(sources[0])
    if tests:select.append(tests[0])
    anchors=[]
    for k in dict.fromkeys(select):
        if not k:continue
        path=p/k
        if path.is_symlink() or not path.is_file() or path.stat().st_size>1500000:continue
        raw=path.read_bytes()
        blob=git(p,'show',row['head']+':'+k)
        if raw.replace(b'\r\n',b'\n')!=blob.replace(b'\r\n',b'\n'):raise ValueError(path)
        anchors.append(dict(path=k,sha256=hashlib.sha256(raw).hexdigest(),lines=len(raw.splitlines())))
    scope='manual' if name in focus else next((g for g,x in groups.items() if name in x.split()),'other')
    print(json.dumps(dict(res,scope=scope,tracked=len(files),testPathCandidates=len(tests),anchors=anchors,reviewed=focus.get(name))))
