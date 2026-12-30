"""Read-only local collection comparison. Outputs CSV on stdout."""
import csv, json, sys, subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
root=Path(r'D:\temporay-gits')
previous=Path(r'D:\challenges\maths-576003024878\documentation\research\frontieror-v2\inventory.csv')
def rows(p):
    with p.open(encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))
base={r['repository']:r['revision'] for r in rows(root/'MYCOMAP-COVERAGE.csv')}
base.update({'frontieror-v2/'+r['repo']:r['head'] for r in rows(previous)})
paths={p.relative_to(root).as_posix():p for p in root.glob('*/*') if p.is_dir()}
def scan(key):
    if key not in paths:return [key,'absent',base[key]]
    p=paths[key]
    def git(*args):
        return subprocess.check_output(['git','--no-optional-locks','-C',str(p),*args],text=True).strip()
    if not (p/'.git').exists():return [key,'not a checkout']
    head=git('rev-parse','HEAD')
    status='same' if base.get(key)==head else 'changed' if key in base else 'shared revision' if head in base.values() else 'new'
    m=p/'.mycomap/manifest.json'
    data=json.loads(m.read_bytes()) if m.is_file() else {}
    targets=data.get('targets',[])
    current=any(t['plane']=='X' and t.get('commit') and head.startswith(t['commit']) and t.get('status')=='ok' for t in targets)
    planes=' '.join(t['plane']+':'+str(t.get('totalFiles')) for t in targets)
    branches=trees=''
    if status!='same':
        branches=git('for-each-ref','--format=%(refname:short)=%(objectname)','refs/heads').replace('\n',' ')
        trees=git('worktree','list','--porcelain').count('worktree ')
    return [key,status,base.get(key,''),head,data.get('indexedAt',''),current,planes,branches,trees]
w=csv.writer(sys.stdout,lineterminator='\n')
w.writerow('repository status prior head indexed headMatchesWorkingIndex planes localHeads worktreesIncludingMain'.split())
with ThreadPoolExecutor(5) as pool:
    w.writerows(pool.map(scan,sorted(set(paths)|set(base))))
