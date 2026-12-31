"""Offline o200k_base worker. All received paths are already restricted by the project wrapper."""
import os,json,hashlib,sys
from pathlib import Path
def run():
    import tiktoken
    cache=Path(os.environ['TIKTOKEN_CACHE_DIR'])/'fb374d419588a4632f3f557e76b4b70aebbca790'
    if not cache.is_file() or hashlib.sha256(cache.read_bytes()).hexdigest()!='446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d':
        raise ValueError('Provide the verified local o200k_base vocabulary via TIKTOKEN_CACHE_DIR')
    enc=tiktoken.get_encoding('o200k_base')
    rows=[]
    for entry in json.load(sys.stdin):
        try:
            f=Path(entry['file'])
            with f.open('rb') as s:raw=s.read(entry['bytes']+1)
            if len(raw)!=entry['bytes'] or hashlib.sha256(raw).hexdigest()!=entry['sha256']:raise ValueError('input changed')
            txt=raw.decode('utf-8-sig')
            if '\0' in txt:raise ValueError('binary data')
            rows.append(len(enc.encode_ordinary(txt)))
        except (ValueError,OSError) as e:rows.append(type(e).__name__)
    print(json.dumps(rows))
if __name__=='__main__':run()
