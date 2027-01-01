"""Run one explicitly trusted q32-pairs adapter in a fresh interpreter."""
import hashlib,sys,json,types
from pathlib import Path

def main(filename,expected):
    source=Path(filename).read_bytes()
    if hashlib.sha256(source).hexdigest()!=expected:raise ValueError('adapter pin mismatch')
    import numpy as np
    mod=types.ModuleType('selected_device')
    mod.__file__=filename
    # Only source supplied explicitly on the CLI can run. Ignore bytecode caches.
    exec(compile(source,filename,'exec'),mod.__dict__)
    dev=mod.Plugin()
    try:
        if dev.api!='q32-pairs/v1':raise ValueError('unsupported adapter')
        results=[dev.calculate(np.ascontiguousarray(p,dtype=np.uint32)) for p in json.load(sys.stdin)]
        print(json.dumps(dict(device=str(dev.device)[:160],metrics=results),allow_nan=False))
    finally:dev.close()
if __name__=='__main__':main(*sys.argv[1:])
