"""Inspect ordinary ZIP files locally without extracting or running entries."""
import hashlib
import json
import os
import stat
import sys
import zipfile


def inspect(stream):
    start = os.fstat(stream.fileno())
    archive = hashlib.sha256()
    while chunk := stream.read(1024 * 1024):
        archive.update(chunk)
    rows = []
    with zipfile.ZipFile(stream) as z:
        items = z.infolist()
        if len(items) > 100000 or sum(i.file_size for i in items) > 1024**3:
            raise ValueError("ZIP exceeds entry or expanded size limit")
        for i in items:
            kind = stat.S_IFMT(i.external_attr >> 16)
            if i.orig_filename != i.filename or i.flag_bits & 1 or kind not in (0, stat.S_IFREG, stat.S_IFDIR):
                raise ValueError("Ambiguous, encrypted or special ZIP entry")
            if i.is_dir():
                if i.file_size or kind == stat.S_IFREG or any(
                    p in ('', '.', '..') or ':' in p or '\\' in p for p in i.filename[:-1].split('/')
                ):
                    raise ValueError("Invalid ZIP directory")
                continue
            if kind == stat.S_IFDIR:
                raise ValueError("Ambiguous ZIP entry")
            digest = hashlib.sha256()
            with z.open(i) as entry:
                while chunk := entry.read(1024 * 1024):
                    digest.update(chunk)
            rows.append(dict(file=i.filename, sha256=digest.hexdigest()))
    end = os.fstat(stream.fileno())
    if (start.st_size, start.st_mtime_ns) != (end.st_size, end.st_mtime_ns):
        raise ValueError("ZIP changed during inspection")
    return dict(rows=rows, bytes=start.st_size, sha256=archive.hexdigest())


if __name__ == '__main__':
    try:
        with open(sys.argv[1], 'rb') as source:
            print(json.dumps(inspect(source)))
    except Exception as error:
        sys.exit(str(error)[:300] or 'Invalid ZIP')
