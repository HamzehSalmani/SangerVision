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


def fetch(url):
    # Use the system trust store. A GUI launch on Windows must not open a console.
    optional = "ftp.ncbi.nlm.nih.gov" in url
    timeout = 10 if optional else 60
    try:
        return subprocess.check_output(
            [
                "curl.exe" if os.name == "nt" else "curl",
                "-q",
                "-fsS",
                "--connect-timeout",
                "10",
                "--max-time",
                str(timeout),
                url,
            ],
            stderr=subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
        )
    except FileNotFoundError:
        response = httpx.get(url, timeout=timeout)
        response.raise_for_status()
        return response.content
    except subprocess.CalledProcessError as exc:
        if exc.returncode == 28:
            raise ValueError("Reference timeout") from exc
        raise


def table(build, track):
    url = f"https://hgdownload.soe.ucsc.edu/goldenPath/{build}/database/{track}.txt.gz"
    return gzip.decompress(fetch(url)).decode().splitlines()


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
    (ROOT / (name + ".json.gz")).write_bytes(gzip.compress(json.dumps(ref).encode()))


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
