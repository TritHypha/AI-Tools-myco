"""Sample a single process tree. Do not collect process names or command lines."""
import os, sys, json, time
from pathlib import Path

def tree(rows, root):
    children = {}
    for pid, ppid in rows:
        children.setdefault(ppid, []).append(pid)
    todo, seen = [root], set()
    while todo:
        p = todo.pop()
        if p not in seen:
            seen.add(p)
            todo.extend(children.get(p, ()))
            yield p

if sys.platform == "win32":
    import ctypes as c
    from ctypes import wintypes as w
    class Entry(c.Structure):
        _fields_ = [("size",w.DWORD),("usage",w.DWORD),("pid",w.DWORD),
                    ("heap",c.c_size_t),("module",w.DWORD),("threads",w.DWORD),
                    ("ppid",w.DWORD),("base",w.LONG),("flags",w.DWORD),("name",w.WCHAR*260)]
    class Memory(c.Structure):
        _fields_ = [("cb",w.DWORD),("faults",w.DWORD),("peak",c.c_size_t),
                    ("resident",c.c_size_t),("unused",c.c_size_t*6)]
    def api(name, ret, *args):
        lib = "psapi" if name=="GetProcessMemoryInfo" else "kernel32"
        f = getattr(c.WinDLL(lib,use_last_error=True),name)
        f.argtypes, f.restype = args, ret
        return f
    snapshot = api("CreateToolhelp32Snapshot",w.HANDLE,w.DWORD,w.DWORD)
    first = api("Process32FirstW",w.BOOL,w.HANDLE,c.POINTER(Entry))
    follow = api("Process32NextW",w.BOOL,w.HANDLE,c.POINTER(Entry))
    close = api("CloseHandle",w.BOOL,w.HANDLE)
    open_process = api("OpenProcess",w.HANDLE,w.DWORD,w.BOOL,w.DWORD)
    clock = api("GetProcessTimes",w.BOOL,w.HANDLE,*([c.POINTER(c.c_ulonglong)]*4))
    memory = api("GetProcessMemoryInfo",w.BOOL,w.HANDLE,c.POINTER(Memory),w.DWORD)
    def scan(root):
        handle = snapshot(2,0)
        if handle == c.c_void_p(-1).value:
            raise c.WinError(c.get_last_error())
        rows = []
        try:
            rec = Entry()
            rec.size = c.sizeof(rec)
            ok = first(handle,c.byref(rec))
            while ok:
                rows.append((rec.pid,rec.ppid))
                ok = follow(handle,c.byref(rec))
        finally:
            close(handle)
        for pid in tree(rows,root):
            proc = open_process(0x1000,False,pid)
            if not proc:
                if pid==root and c.get_last_error()==5:
                    raise PermissionError("Cannot read target process")
                continue
            try:
                times = [c.c_ulonglong() for _ in range(4)]
                m = Memory()
                m.cb = c.sizeof(m)
                if clock(proc,*(c.byref(t) for t in times)) and not times[1].value:
                    rss = m.resident if memory(proc,c.byref(m),m.cb) else None
                    yield pid,times[0].value,times[3].value/1e7,times[2].value/1e7,rss
            finally:
                close(proc)
elif sys.platform.startswith("linux"):
    hz, page = os.sysconf("SC_CLK_TCK"), os.sysconf("SC_PAGE_SIZE")
    def scan(root):
        stats = {}
        for item in Path("/proc").iterdir():
            if not item.name.isdigit():
                continue
            try:
                f = (item/"stat").read_bytes().rsplit(b") ",1)[1].split()
                if f[0]!=b"Z":
                    stats[int(item.name)]=(int(f[1]),int(f[19]),int(f[11])/hz,int(f[12])/hz,int(f[21])*page)
            except (OSError,ValueError,IndexError):
                continue
        for pid in tree(((p,v[0]) for p,v in stats.items()),root):
            if pid in stats:
                yield pid,*stats[pid][1:]
else:
    raise SystemExit("Sampling requires Windows or Linux")

def main(root, interval):
    start = time.monotonic()
    last, identity, user, kernel = {}, None, 0., 0.
    while True:
        now = time.monotonic()
        rows = list(scan(root))
        if not rows or rows[0][0]!=root:
            break
        born = rows[0][1]
        if identity is not None and identity!=born:
            break
        current = {(p,b):(u,k) for p,b,u,k,rss in rows if b>=born}
        if identity is not None:
            user += sum(max(0,t[0]-last.get(key,(0,0))[0]) for key,t in current.items())
            kernel += sum(max(0,t[1]-last.get(key,(0,0))[1]) for key,t in current.items())
        last, identity = current, born
        values = [rss for p,b,u,k,rss in rows if b>=born]
        rss = None if None in values else round(sum(values)/1048576,3)
        print(json.dumps(dict(elapsed=now-start,cpu_s=user+kernel,user_s=user,kernel_s=kernel,memory_mib=rss,processes=len(current))),flush=True)
        time.sleep(max(.01,interval-(time.monotonic()-now)))

if __name__=="__main__":
    target = sys.argv[1]
    if target == "prepare":
        print("ready", flush=True)
        target = sys.stdin.readline().strip()
        if not target:
            sys.exit(0)
    main(int(target), int(sys.argv[2])/1000)
