import os

"""Public references. Only assembly and coordinates from public annotations leave this module."""

import concurrent.futures
import csv
import datetime
import gzip
import json
import re
import subprocess
from pathlib import Path

import httpx

ROOT = Path(os.environ.get("VISION_REFS", Path(__file__).resolve().parent / "refs"))


import tempfile
import threading
import time
from functools import lru_cache
from contextvars import ContextVar

progress = ContextVar("progress",default=lambda *args:None)
INDEX = Path(__file__).parent / "index"
INDEX.mkdir(exist_ok=True)
index_lock = threading.Lock()

def fetch(url):
    stage = "index" if "goldenPath/" in url else "sequence"
    progress.get()(stage,0,None)
    cmd = ["curl.exe" if os.name=="nt" else "curl","-q","-fsS","--connect-timeout","10",
           "--speed-limit","100","--speed-time","20","--max-time","240","--retry","1","--retry-delay","1"]
    with tempfile.TemporaryDirectory() as tmp:
        target=Path(tmp)/"data"
        headers=Path(tmp)/"headers"
        try:
            proc=subprocess.Popen([*cmd,"-D",str(headers),"-o",str(target),url],
                stderr=subprocess.DEVNULL,creationflags=subprocess.CREATE_NO_WINDOW if os.name=="nt" else 0)
        except FileNotFoundError:
            with httpx.stream("GET",url,timeout=30) as res:
                res.raise_for_status()
                data=bytearray()
                for chunk in res.iter_bytes():
                    data.extend(chunk)
                    progress.get()(stage,len(data),None)
                return bytes(data)
        while proc.poll() is None:
            lengths=re.findall(rb"(?im)^content-length:\s*(\d+)",headers.read_bytes()) if headers.exists() else []
            progress.get()(stage,target.stat().st_size if target.exists() else 0,int(lengths[-1]) if lengths else None)
            try: proc.wait(timeout=.18)
            except subprocess.TimeoutExpired: pass
        if proc.returncode==28: raise ValueError("Reference timeout")
        if proc.returncode: raise ValueError("Reference service unavailable")
        return target.read_bytes()

def atomic(path,data):
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(data)
    Path(f.name).replace(path)

@lru_cache(maxsize=3)
def read_table(path,stamp):
    return gzip.decompress(path.read_bytes()).decode().splitlines()

def table(build, track):
    path=INDEX/f"{build}-{track}.gz"
    with index_lock:
        if not path.exists() or time.time()-path.stat().st_mtime>7*86400:
            data=fetch(f"https://hgdownload.soe.ucsc.edu/goldenPath/{build}/database/{track}.txt.gz")
            if gzip.decompress(data)[:500].count(b"\t")<12:raise ValueError("Reference mismatch")
            atomic(path,data)
        return read_table(path,path.stat().st_mtime_ns)


@lru_cache(maxsize=1)
def mane():
    url = "https://ftp.ncbi.nlm.nih.gov/refseq/MANE/MANE_human/current/MANE.GRCh38.v1.5.summary.txt.gz"
    return {
        r["RefSeq_nuc"]: r
        for r in csv.DictReader(
            gzip.decompress(fetch(url)).decode().splitlines(), delimiter="\t"
        )
        if r["MANE_status"] == "MANE Select"
    }


def sequence(build, a, annotation=None):
    chrom = a[2]
    off = max(0, int(a[4]) - 1200)
    end = int(a[5]) + 1200
    if not re.fullmatch(r"chr[0-9XY]+", chrom) or end - off > 4500000:
        raise ValueError("Unsupported interval")
    url = f"https://api.genome.ucsc.edu/getData/sequence?genome={build};chrom={chrom};start={off};end={end}"
    seq = json.loads(fetch(url))
    if seq["start"] != off or seq["chrom"] != chrom or len(seq["dna"]) != end - off:
        raise ValueError("Reference mismatch")
    exons = list(
        zip(map(int, a[9].strip(",").split(",")), map(int, a[10].strip(",").split(",")))
    )
    return dict(
        gene=a[12],
        tx=a[1],
        chrom=chrom,
        build=build,
        strand=a[3],
        offset=off,
        exons=exons,
        cds=[int(a[6]), int(a[7])],
        dna=seq["dna"].upper(),
        mane=bool(annotation),
        protein=(annotation or {}).get("RefSeq_prot", ""),
        date=str(datetime.date.today()),
        source="UCSC ncbiRefSeq",
    )


def save(ref):
    name = ref["build"] + "_" + ref["tx"]
    if not re.fullmatch(r"[a-zA-Z0-9._-]+", name):
        raise ValueError("Invalid accession")
    atomic(ROOT / (name + ".json.gz"),gzip.compress(json.dumps(ref).encode()))


def panel():
    targets = set(
        "HBB HBD KRAS NRAS BRAF GUSB SPEG CACNA1A COL6A1 COL6A2 COL6A3 ATP6V1B1 ATP6V0A4 MYO1H SH3TC2 KMT2B MEFV".split()
    )
    try:
        m = mane()
    except Exception as e:
        print(e)
        m = {}
    items = {}
    for line in table("hg38", "ncbiRefSeqSelect"):
        a = line.split("\t")
        if a[12] in targets and "_" not in a[2]:
            items[a[12]] = a

    def one(a):
        if (ROOT / ("hg38_" + a[1] + ".json.gz")).exists():
            return
        try:
            r = sequence("hg38", a, m.get(a[1]))
            save(r)
            print(r["gene"], r["tx"], r["mane"], flush=True)
        except Exception as e:
            print(a[12], e)

    print("Missing", targets - items.keys(), flush=True)
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        list(pool.map(one, items.values()))


if __name__ == "__main__":
    panel()
