"""Optional exact cross-checks. Accept bounded JSON, never Python/SymPy/Lean source."""
from fractions import Fraction as F
from math import isqrt, factorial, prod
import json, sys, os, re, hashlib
from pathlib import Path

def check(ok,msg):
    if not ok: raise ValueError(msg)

def number(x):
    check(type(x) is str and len(x)<=500 and re.fullmatch(r'-?[0-9]+(?:\.[0-9]+|/[0-9]+)?',x),'Invalid number')
    return F(x)

def tokens(data):
    import tiktoken
    key='fb374d419588a4632f3f557e76b4b70aebbca790'
    f=Path(os.environ['TIKTOKEN_CACHE_DIR'])/key
    check(f.is_file() and hashlib.sha256(f.read_bytes()).hexdigest()=='446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d','Install the o200k_base vocabulary first')
    enc=tiktoken.get_encoding('o200k_base')
    counts={name:len(enc.encode_ordinary(s)) for name,s in data.items()}
    return dict(encoding=enc.name,counts=counts,saved=counts['full']-counts['compact'])

def symbolic(q):
    import sympy as s
    symbols={}
    remaining=128
    def walk(x,depth=0):
        nonlocal remaining
        remaining-=1
        check(remaining>=0 and depth<15,'Expression too large')
        if isinstance(x,str):
            if re.fullmatch(r'\$[A-Za-z][A-Za-z0-9_]{0,31}',x):
                check(x in symbols or len(symbols)<4,'Too many symbols')
                return symbols.setdefault(x,s.Symbol(x[1:])),1
            check(len(x)<=40,'Constant too long')
            return s.Rational(number(x)),0
        check(isinstance(x,list) and len(x)==3,'Expected binary expression')
        op,a,b=x
        av,ad=walk(a,depth+1)
        if op=='power':
            check(type(b) is int and 1<=b<=8 and max(1,ad)*b<=12,'Unsupported degree')
            return av**b,max(1,ad)*b
        bv,bd=walk(b,depth+1)
        if op=='sum':return av+bv,max(ad,bd)
        if op=='difference':return av-bv,max(ad,bd)
        check(op=='product' and ad+bd<=12,'Unknown operation or degree above 12')
        return av*bv,ad+bd
    left=walk(q['left'])[0]
    right=walk(q['right'])[0]
    delta=s.expand(left-right)
    return dict(equivalent=delta==0,normalForm=str(s.expand(left)),difference=str(delta),engine='SymPy '+s.__version__)

def bounds(q):
    digits=q.get('digits',30)
    check(type(digits) is int and 1<=digits<=250,'Expected 1–250 places')
    scale=10**digits
    budget=256
    def walk(x,depth=0):
        nonlocal budget
        budget-=1
        check(depth<=24 and budget>=0,'Interval expression too large')
        if type(x) is str:return number(x),number(x)
        check(type(x) is list and len(x) in (2,3),'Malformed interval')
        op=x[0]
        if op=='range':
            check(len(x)==3,'Two endpoints required')
            a,b=map(number,x[1:])
            check(a<=b,'Reversed endpoints')
            return a,b
        a,b=walk(x[1],depth+1)
        if op=='sqrt':
            check(len(x)==2 and a>=0,'Square root domain')
            low=isqrt(a*scale**2//1)
            high=isqrt(b*scale**2//1)
            return F(low,scale),F(high+(high**2<b*scale**2),scale)
        check(len(x)==3,'Two operands required')
        c,d=walk(x[2],depth+1)
        if op=='sum':return a+c,b+d
        if op=='difference':return a-d,b-c
        if op=='divide':
            check(not c<=0<=d,'Divisor includes zero')
            c,d=1/d,1/c
        else:check(op=='product','Unsupported interval operation')
        values=[a*c,a*d,b*c,b*d]
        return min(values),max(values)
    lo,hi=walk(q['expression'])
    def fmt(n):
        s=str(abs(n)).zfill(digits+1)
        return ('-' if n<0 else '')+s[:-digits]+'.'+s[-digits:]
    return dict(lower=fmt(lo*scale//1),upper=fmt(-(-hi*scale//1)),digits=digits,scope='outward bounds on supplied expression')

def audit(data):
    import sympy as s
    env={k:number(v) for k,v in data['record'].get('variables',{}).items()}
    def arg(x):return env[x[1:]] if x.startswith('$') else number(x)
    differences=[]
    for step,js in zip(data['record']['steps'],data['result']['steps'],strict=True):
        op=step['op']
        if op=='det':
            mat=[[arg(v) for v in row] for row in step['args']]
            val=F(s.Matrix(mat).det(method='berkowitz'))
        else:
            vs=list(map(arg,step['args']))
            val={'sum':lambda:sum(vs),'product':lambda:prod(vs),'difference':lambda:vs[0]-vs[1],
                 'divide':lambda:vs[0]/vs[1],'factorial':lambda:F(factorial(int(vs[0]))),
                 'power':lambda:vs[0]**int(vs[1])}[op]()
        env[step['name']]=val
        if str(val)!=js['actual'] or (val==number(step['expected']))!=js['matched']:
            differences.append(step['name'])
    return dict(engine='Python Fraction + SymPy '+s.__version__,steps=len(env)-len(data['record'].get('variables',{})),differences=differences)

if __name__=='__main__':
    try:
        sys.stdin.reconfigure(encoding='utf-8')
        data=json.load(sys.stdin)
        result={'audit':audit,'tokens':tokens,'symbolic':symbolic,'interval':bounds}[sys.argv[1]](data)
        print(json.dumps(result))
    except Exception as e:
        sys.exit(str(e)[:240] or 'Invalid request')
