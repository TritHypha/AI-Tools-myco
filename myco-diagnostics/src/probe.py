"""Optional CPython function observer. Records code identity, counts and time, never values."""
import ast, atexit, hashlib, io, json, os, runpy, sys, threading, time, tokenize, zipfile
from collections import Counter, defaultdict
from pathlib import Path

def definitions(path, source, classes=False):
    encoding, _ = tokenize.detect_encoding(io.BytesIO(source).readline)
    doc = ast.parse(source.decode(encoding), filename=path)
    digest = hashlib.sha256(source).hexdigest()
    index = {}
    def walk(node, prefix):
        for item in ast.iter_child_nodes(node):
            sub = prefix
            if isinstance(item,(ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                sub = prefix + [item.name]
                if classes and isinstance(item,ast.ClassDef):
                    index[f"{path}:{item.lineno}:{'.'.join(sub)}"]=None
                if not isinstance(item,ast.ClassDef):
                    start = min([item.lineno]+[d.lineno for d in item.decorator_list])
                    index[f"{path}:{start}:{'.'.join(sub)}"] = digest
            walk(item,sub)
    walk(doc,[])
    return index

def archive(filename, slug, expected):
    p = Path(filename)
    if p.stat().st_size>64000000 or hashlib.sha256(p.read_bytes()).hexdigest()!=expected:
        raise ValueError("Archive size or digest mismatch")
    index = {}
    with zipfile.ZipFile(p) as z:
        files = [f for f in z.infolist() if f.filename.startswith(slug+"/") and f.filename.endswith(".py")]
        if not files or sum(f.file_size for f in files)>32000000:
            raise ValueError("Missing or oversized module set")
        for f in files:
            index.update(definitions(f.filename[len(slug)+1:],z.read(f),True))
    return index

def install(root, out):
    root, out = Path(root).resolve(), Path(out)
    own_file = Path(__file__).resolve()
    mon = sys.monitoring
    tool = next(i for i in (3,4,5) if mon.get_tool(i) is None)
    ev = mon.events
    mon.use_tool_id(tool,"myco-diagnostics")
    names, sources = {}, {}
    stacks = defaultdict(list)
    active, caught, commits = Counter(), Counter(), Counter()
    stats = defaultdict(lambda: [0,0,0,0,0,0,0,0])
    problems = []
    curves = defaultdict(dict)
    period = 100_000_000
    origin = int(os.environ.get("MYCO_T0", time.monotonic_ns()))
    last_flush = origin
    partial = out.with_suffix(".partial")
    def snapshot():
        return {key:[[i,*v] for i,v in sorted(rows.items())] for key,rows in curves.items()}
    lock = threading.RLock()
    def locate(code):
        if id(code) not in names:
            if code.co_name.startswith("<") or code.co_filename.startswith("<"):
                return
            path = Path(code.co_filename).resolve()
            if not path.is_relative_to(root) or path == own_file:
                return
            rel = path.relative_to(root)
            if any(n in {".venv","venv",".myco-diagnostics","site-packages"} for n in rel.parts):
                return
            name = rel.as_posix()
            qual = code.co_qualname.replace("<locals>.","")
            key = f"{name}:{code.co_firstlineno}:{qual}"
            names[id(code)] = (code,key)
            sources[name] = path
            mon.set_local_events(tool,code,ev.PY_RETURN|ev.PY_YIELD|ev.PY_RESUME)
        return names[id(code)][1]
    def push(code, resumed):
        with lock:
            key = locate(code)
            if key is None:
                return mon.DISABLE
            tid = threading.get_ident()
            stats[key][int(resumed)] += 1
            active[tid,key] += 1
            stacks[tid].append([key,time.perf_counter_ns(),0,time.thread_time_ns(),0])
    def enter(code,offset):
        return push(code,False)
    def resume(code,offset,*unused):
        if id(code) in names:
            push(code,True)
    def pop(code,offset,value,failed=False):
        nonlocal last_flush, period
        cpu_now = time.thread_time_ns()
        now = time.perf_counter_ns()
        if id(code) not in names:
            return
        with lock:
            key = names[id(code)][1]
            tid = threading.get_ident()
            stack = stacks[tid]
            if not stack or stack[-1][0]!=key:
                if len(problems)<16:
                    problems.append("stack mismatch "+key)
                return
            _,start,child,cpu_start,cpu_child = stack.pop()
            cpu = max(0,cpu_now-cpu_start)
            duration = now-start
            if stack:
                stack[-1][2]+=duration
                stack[-1][4]+=cpu
            active[tid,key]-=1
            if code.co_qualname=="Search.try_plan":
                commits["saved" if value is True else "declined"]+=1
            row = stats[key]
            if not active[tid,key]:
                row[2]+=duration
                row[7]+=cpu
            row[6]+=max(0,cpu-cpu_child)
            row[3]+=duration-child
            row[4]=max(row[4],duration)
            row[5]+=int(failed)
            # Charge only completed own work. Never split a long call into fictional samples.
            ts = time.monotonic_ns()
            slot = (ts-origin)//period
            if slot>=1200:
                period *= 2
                for data in curves.values():
                    merged = {}
                    for old, cols in data.items():
                        acc=merged.setdefault(old//2,[0,0,0])
                        for j, val in enumerate(cols):
                            acc[j]+=val
                    data.clear()
                    data.update(merged)
                slot=(ts-origin)//period
            acc=curves[key].setdefault(slot,[0,0,0])
            acc[0]+=max(0,duration-child)
            acc[1]+=max(0,cpu-cpu_child)
            acc[2]+=1
            if ts-last_flush>=300_000_000 and os.environ.get("MYCO_LIVE")=="1":
                last_flush=ts
                try:
                    tmp=partial.with_suffix(".writing")
                    tmp.write_text(json.dumps(dict(period=period,curves=snapshot())),encoding="utf8")
                    tmp.replace(partial)
                except OSError:
                    pass
    def handled(code,offset,exc):
        if id(code) in names and not isinstance(exc,(GeneratorExit,StopIteration,StopAsyncIteration)):
            key=names[id(code)][1]
            loc=next((line for a,b,line in code.co_lines() if a<=offset<b and line),code.co_firstlineno)
            tb=exc.__traceback__
            while tb:
                if tb.tb_frame.f_code is code:
                    loc=tb.tb_lineno
                    break
                tb=tb.tb_next
            caught[key,loc,type(exc).__name__]+=1
    def finish():
        mon.set_events(tool,0)
        for c,_ in names.values():
            mon.set_local_events(tool,c,0)
        mon.free_tool_id(tool)
        index = {}
        for rel,path in sources.items():
            try:
                index.update(definitions(rel,path.read_bytes()))
            except (OSError, SyntaxError, UnicodeError):
                problems.append("No inventory for "+rel)
        # Do not report class constructors created by execution of a class body.
        result = dict(name=Path(sys.argv[0]).name, commits=dict(commits), inventory=index, calls={k:v for k,v in stats.items() if k in index},
                      pending=[r[0] for stack in stacks.values() for r in stack],
                      caught=[["handled",k.split(":")[0],k.split(":",2)[-1],line,exc,n] for (k,line,exc),n in caught.items()],
                      period=period, curves={k:v for k,v in snapshot().items() if k in index},
                      errors=problems, threads=len(stacks))
        out.write_text(json.dumps(result),encoding="utf8")
    atexit.register(finish)
    for event, fn in [(ev.PY_START,enter),(ev.PY_RESUME,resume),(ev.PY_RETURN,pop),
                      (ev.PY_YIELD,pop),(ev.PY_UNWIND,lambda c,o,v:pop(c,o,v,True)),
                      (ev.PY_THROW,resume),(ev.EXCEPTION_HANDLED,handled)]:
        mon.register_callback(tool,event,fn)
    mon.set_events(tool,ev.PY_START|ev.PY_THROW|ev.PY_UNWIND|ev.EXCEPTION_HANDLED)

if __name__=="__main__":
    if sys.argv[1]=="archive":
        print(json.dumps(archive(*sys.argv[2:])))
    else:
        _,_,root,out,script,*args=sys.argv
        if not hasattr(sys,"monitoring"):
            raise SystemExit("Use Python 3.12+ for function profiles")
        sys.argv=[script,*args]
        sys.path[0]=str(Path(script).resolve().parent)
        install(root,out)
        runpy.run_path(script,run_name="__main__")
