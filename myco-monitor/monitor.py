"""Compare two aligned integer tables. Report every transition, including recovery."""
import argparse,csv,datetime,hashlib,io,json,os,re,subprocess,sys,tempfile,time
from pathlib import Path

MAX=100000
def check(c,msg):
    if not c:raise ValueError(msg)
def sha(data):return hashlib.sha256(data).hexdigest()
def path(root,name):
    check(isinstance(name,str) and name and '\\' not in name,'relative slash path required')
    p=root
    for x in name.split('/'):
        check(x and ':' not in x and not x.endswith(('.',' ')) and x not in ['.','..'] and
              not re.match(r'^(con|prn|nul|aux|com\d|lpt\d)(\.|$)',x,re.I),'invalid project path')
        p=p/x
        check(not p.is_symlink() and not getattr(p,'is_junction',lambda:False)(),'linked project path')
    check(p.resolve().is_relative_to(root),'outside project')
    return p
def read(p,limit=16<<20):
    check(p.is_file() and p.stat().st_size<=limit,'missing or oversized '+p.name)
    with p.open('rb') as f:b=f.read(limit+1)
    check(len(b)<=limit,'input grew beyond limit')
    return b
def unique(items):
    r=dict(items)
    check(len(r)==len(items),'duplicate JSON key')
    return r
def parse(b):return json.loads(b,object_pairs_hook=unique,parse_constant=lambda _:check(False,'nonfinite'))
def table(b,key,cols,n):
    stream=csv.reader(io.StringIO(b.decode('utf-8-sig'),newline=''),strict=True)
    names=next(stream,[])
    check(key in names and len(set(names))==len(names)<=128 and all(names),'CSV header')
    select=[names.index(c) for c in cols]
    j=names.index(key)
    ids={};values=[]
    for i,row in enumerate(stream):
        check(i<n and len(row)==len(names) and row[j] and row[j] not in ids,'duplicate ID or malformed row')
        ids[row[j]]=None
        picked=[]
        for pos in select:
            s=row[pos]
            check(re.fullmatch(r'0|[1-9][0-9]{0,9}',s) and int(s)<2**32,'expected canonical uint32 row '+str(i+1))
            picked.append(int(s))
        values.append(picked)
    check(len(values)==n,'row count')
    return list(ids),values
def stats(pairs):
    ds=[y-x for x,y in pairs]
    return dict(first=next((j for j,d in enumerate(ds,1) if d),None),count=sum(d!=0 for d in ds),
                maximum=max(map(abs,ds)),absolute=sum(map(abs,ds)),signed=sum(ds))
def compare(a,b):
    check(a and b and json.dumps(a,sort_keys=True)==json.dumps(b,sort_keys=True),'CPU and device disagreement')
def run_gpu(config,batches,report):
    file,digest=config
    check(sha(read(Path(file)))==digest,'GPU adapter pin mismatch')
    worker=Path(__file__).with_name('device.py')
    report['deviceWorker']=sha(read(worker))
    r=subprocess.run([sys.executable,'-I','-B',worker,file,digest],input=json.dumps(batches).encode(),
                     capture_output=True,timeout=30)
    check(r.returncode==0,'GPU failed, check device, dependencies and adapter pin')
    reply=parse(r.stdout)
    report['device']=reply['device']
    report['adapter']=digest
    return reply['metrics']
def examine(root,plan,gpu,report):
    raw=read(path(root,plan),1<<20)
    report['planSHA256']=sha(raw)
    cfg=parse(raw)
    check(set(cfg)=={'schema','left','right','checks','rows'} and cfg['schema']==1,'schema')
    n=cfg['rows'];checks=cfg['checks']
    check(type(n)==int and 0<n<=MAX and isinstance(checks,list) and 1<=len(checks)<=16 and n*len(checks)<=200000,'table budget')
    tables=[]
    for side in ('left','right'):
        d=cfg[side]
        check(set(d)=={'file','key','sha256'} and re.fullmatch('[0-9a-f]{64}',d['sha256']),'descriptor')
        raw=read(path(root,d['file']))
        report[side+'SHA256']=sha(raw)
        if sha(raw)!=d['sha256']:report['issues'].append(side+' file changed')
        tables.append(table(raw,d['key'],[c[side] for c in checks],n))
    (ids,left),(keys,right)=tables
    check(ids==keys,'ordered IDs differ')
    batches=[[[a[j],b[j]] for a,b in zip(left,right)] for j in range(len(checks))]
    metrics=[stats(q) for q in batches]
    report.update(rows=n,metrics=metrics)
    for j,(rule,result) in enumerate(zip(checks,metrics)):
        check(set(rule)=={'left','right','expected'},'check definition')
        if json.dumps(rule['expected'],sort_keys=True)!=json.dumps(result,sort_keys=True):
            report['issues'].append('check '+str(j+1)+' differs')
    # A deliberate one-sided offset and a sign reversal must both be visible.
    control=[[0,4294967295],[2,1],[1,1]]
    reference=dict(first=1,count=2,maximum=4294967295,absolute=4294967296,signed=4294967294)
    compare([reference],[stats(control)])
    if gpu:
        compare([reference,*metrics],run_gpu(gpu,[control,*batches],report))
        report['gpu']='matched'
    report['state']='review' if report['issues'] else 'pass'

def store(p,report):
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=p.parent,delete=False) as f:
        json.dump(report,f,indent=1,allow_nan=False)
        f.flush();os.fsync(f.fileno())
    os.replace(f.name,p)
def sources(root,name):
    content=read(path(root,name),4<<20)
    entries=parse(content)['sources']
    check(type(entries)==list and 0<len(entries)<=512,'invalid sources')
    bad=[];seen=set();size=0
    for d in entries:
        f=d['file']
        check(f not in seen,'duplicate source')
        seen.add(f)
        data=read(path(root,f))
        size+=len(data)
        check(size<=128<<20,'source budget')
        if sha(data)!=d['sha256']:bad.append(f)
    return dict(manifest=sha(content),files=len(entries),bytes=size,changed=bad[:12])
def sample(root,plan,gpu=None,pins=None):
    scope=json.dumps([plan,pins,bool(gpu)],separators=(',',':')).encode()
    folder='.myco-hub/monitor-'+sha(scope)[:16]
    path(root,folder).mkdir(parents=True,exist_ok=True)
    p=path(root,folder+'/latest.json')
    report=dict(schema=1,utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),state='error',
        python=sys.version.split()[0],tool=sha(read(Path(__file__))),gpu='requested' if gpu else 'off',issues=[],cache=folder)
    previous={}
    if p.exists():
        previous=parse(read(p,1<<20))
        check(previous.get('schema')==1 and previous.get('state') in ['pass','review','error'],'invalid history')
    try:
        examine(root,plan,gpu,report)
        if pins:
            report['sources']=sources(root,pins)
            if report['sources']['changed']:
                report['issues'].append('source digest changed')
                report['state']='review'
    except Exception as e:report['issues'].append(str(e)[:200] or type(e).__name__)
    if report['issues'] and report['state']=='pass':report['state']='error'
    identity=[report.get('planSHA256'),report.get('sources',{}).get('manifest')]
    report['baseline']=previous.get('baseline') or (identity if report['state']=='pass' else None)
    if report['baseline'] and identity!=report['baseline'] and report['state']=='pass':
        report['issues'].append('plan or source manifest changed, review a new plan path')
        report['state']='review'
    report['samples']=previous.get('samples',0)+1
    report['recoveries']=previous.get('recoveries',0)+int(previous.get('state') in ('review','error') and report['state']=='pass')
    report['lastFailure']=previous.get('lastFailure')
    event={k:report[k] for k in ('utc','state','issues','gpu','samples')}
    if report['state']!='pass':report['lastFailure']=event
    transitions=previous.get('transitions',[])
    if previous.get('state')!=report['state']:transitions.append(event)
    report['transitions']=transitions[-64:]
    store(p,report)
    return report
def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('root',type=Path)
    ap.add_argument('--plan',default='.myco-records/monitor.json')
    ap.add_argument('--pins',help='Optional project source manifest with a sources array')
    ap.add_argument('--watch',action='store_true')
    ap.add_argument('--cycles',type=int)
    ap.add_argument('--interval',type=int,default=60)
    ap.add_argument('--gpu-file')
    ap.add_argument('--gpu-sha256')
    ap.add_argument('--json',action='store_true')
    a=ap.parse_args()
    if bool(a.gpu_file)!=bool(a.gpu_sha256):ap.error('GPU requires a trusted adapter and SHA-256')
    if not 1<=a.interval<=86400 or a.cycles is not None and (a.cycles<1 or not a.watch):ap.error('check interval and cycles')
    root=a.root.resolve(strict=True)
    check(root.is_dir() and root.parent!=root,'project directory required')
    gpu=(a.gpu_file,a.gpu_sha256) if a.gpu_file else None
    status=0
    tick=0
    try:
        while True:
            r=sample(root,a.plan,gpu,a.pins)
            status=max(status,{'pass':0,'review':1,'error':2}[r['state']])
            print(json.dumps(r) if a.json else ' '.join([r['utc'],r['state'],'GPU',r['gpu'],r['cache'],*r['issues']]),flush=True)
            tick+=1
            if not a.watch or a.cycles==tick:break
            time.sleep(a.interval)
    except KeyboardInterrupt:pass
    return status
if __name__=='__main__':
    try:sys.exit(main())
    except Exception as e:
        print(str(e),file=sys.stderr)
        sys.exit(2)
