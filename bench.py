import gzip
import json
from pathlib import Path

from analysis import inspect, locate
from nomenclature import Ref
from reads import import_files

refs = [Ref(json.load(gzip.open(p))) for p in Path("refs").glob("*.gz")]
for p in sorted(Path("..").glob("*.rar")):
    ds, errors = import_files([(p.name, p.read_bytes())], p.stem)
    for d in ds:
        m = locate(d, refs)
        if m:
            r = next(r for r in refs if r.key == m["key"])
            a = inspect(r, d, m)
            print(d["gene"], d["well"], r.gene, m["identity"], len(a["variants"]))
        else:
            print("?", d["gene"], d["well"])
