"""Verify selected source anchors against the recorded checkout and local Git blobs."""
from pathlib import Path
import csv,subprocess,json,hashlib
here=Path(__file__).resolve().parent
base=Path(r'D:\temporay-gits')
with (here/'inventory.csv').open(encoding='utf8') as f:
    versions={r['repository']:r['head'] for r in csv.DictReader(f)}
anchors={
'codespan':('line_starts',['codespan-reporting/src/files.rs:251-275,356-361']),
'cargo-mutants':('timeout',['src/outcome.rs:91-101','tests/main.rs:316-327,693-715,779-787','book/src/timeouts.md:1-14']),
'BugsInPy':('buggy_commit',['framework/bin/bugsinpy-checkout:116-134','projects/black/bugs/1/bug.info:1-4']),
'xorq':('fingerprint',['python/xorq/common/utils/fingerprint_utils.py:83-96','python/xorq/tests/test_cache_key_identity.py:192-212,242-267']),
'python-bugspots':('hotspot',['bugspots/__init__.py:108-124']),
'bugsnag-python':('keyword_filters',['bugsnag/event.py:428-435','tests/test_utils.py:22-49'])}
for name,(term,items) in anchors.items():
    repo=base/'diagnostics'/name
    sha=versions['diagnostics/'+name]
    cmd=['node',str(here.parents[2]/'mycomap/bin/mycomap.mjs'),'search',term,str(repo),'--all','--verbose','--limit','10','--gpu','off']
    result=subprocess.run(cmd,capture_output=True,check=True).stdout.decode('utf8')
    for item in items:
        rel,lines=item.split(':')
        data=(repo/rel).read_bytes()
        blob=subprocess.check_output(['git','-C',str(repo),'show',sha+':'+rel])
        same=data.replace(b'\r\n',b'\n')==blob.replace(b'\r\n',b'\n')
        assert same and len(data.splitlines())>=int(lines.split('-')[-1]),rel
        print(json.dumps(dict(repo=name,commit=sha,path=rel,lines=lines,sha256=hashlib.sha256(data).hexdigest(),gitMatchIgnoringCRLF=same,term=term,inTopTen=rel in result)))
