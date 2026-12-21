import hashlib
import io
import os
import re
import struct
import subprocess
import tempfile
from pathlib import Path

from Bio import SeqIO

TRACE_TYPES = {".ab1": b"ABIF", ".abi": b"ABIF", ".scf": b".scf"}
ARCHIVE_TYPES = {
    ".zip": (b"PK\x03\x04", b"PK\x05\x06"),
    ".rar": (b"Rar!\x1a\x07\x00", b"Rar!\x1a\x07\x01\x00"),
}


def archive(name, raw):
    extension = Path(name).suffix.lower()
    if extension in TRACE_TYPES:
        yield name, raw
        return
    if extension not in ARCHIVE_TYPES or not raw.startswith(ARCHIVE_TYPES[extension]):
        raise ValueError("Invalid input format")
    tar = "tar.exe" if os.name == "nt" else "bsdtar"
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "input"
        path.write_bytes(raw)
        paths = (
            subprocess.check_output(
                [tar, "-tf", str(path)], timeout=40, stdin=subprocess.DEVNULL
            )
            .decode()
            .splitlines()
        )
        if len(paths) > 2500:
            raise ValueError("Too many members")
        budget = 250000000
        for p in paths:
            if p.endswith("/") or Path(p).suffix.lower() not in TRACE_TYPES:
                continue
            if any(c in p for c in "*?["):
                raise ValueError("Archive pattern")
            with subprocess.Popen(
                [tar, "-xOf", str(path), "--", p],
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
            ) as proc:
                b = proc.stdout.read(10000001)
                budget -= len(b)
                if len(b) > 10000000 or budget < 0:
                    proc.kill()
                    raise ValueError("Archive size limit")
                if proc.wait(timeout=20):
                    raise ValueError("Invalid archive")
            yield Path(p).name, b


def scf(b):
    n, off, m, _, _, base, _, _, v, size = struct.unpack_from(">8I4sI", b, 4)
    if (
        not 0 < n <= 2000000
        or not (0 < m < 100000)
        or size not in (1, 2)
        or not v.startswith(b"3.")
        or off < 128
        or base < 128
        or off + n * size * 4 > len(b)
        or base + m * 12 > len(b)
        or not (off + n * size * 4 <= base or base + m * 12 <= off)
    ):
        raise ValueError("Requires SCF v3")
    t = {}
    for j, c in enumerate("ACGT"):
        arr = list(
            struct.unpack_from(
                ">" + str(n) + ("B" if size == 1 else "H"), b, off + j * n * size
            )
        )
        for _ in range(2):
            for i in range(1, n):
                arr[i] = (arr[i] + arr[i - 1]) % (256**size)
        t[c] = arr
    x = list(struct.unpack_from(">" + str(m) + "I", b, base))
    s = b[base + 8 * m : base + 9 * m].decode().upper()
    return (
        s,
        [
            b[base + (4 + "ACGT".index(c)) * m + i] if c in "ACGT" else 0
            for i, c in enumerate(s)
        ],
        x,
        t,
    )


def read(name, b):
    if len(b) > 10000000:
        raise ValueError("Read too large")
    magic = TRACE_TYPES.get(Path(name).suffix.lower())
    if not magic or not b.startswith(magic):
        raise ValueError("Expected a matching chromatogram")
    if magic == b"ABIF":
        rec = SeqIO.read(io.BytesIO(b), "abi")
        raw = rec.annotations["abif_raw"]
        t = {c: raw["DATA" + str(9 + i)] for i, c in enumerate(raw["FWO_1"].decode())}
        yield (
            str(rec.seq).upper(),
            rec.letter_annotations["phred_quality"],
            raw["PLOC2"],
            t,
        )
    else:
        yield scf(b)


def import_files(files, batch):
    samples = {}
    result = {}
    errors = []
    for name, raw in files:
        try:
            for p, b in archive(name, raw):
                try:
                    stem = Path(p).stem
                    match = re.match(
                        r"(.+?)[-_]([A-Za-z0-9]+)[-_](\d*[FR])(?:_([A-H]\d+)_\d+)?$",
                        stem,
                        re.I,
                    )
                    if match:
                        person, g, d, w = match.groups()
                    else:
                        person, g, d, w = stem, "Unknown", "", None
                    if "hidi" in stem.lower():
                        g = "HiDi"
                        w = stem.split("_")[-2]
                    for i, (s, q, x, t) in enumerate(read(p, b)):
                        if not (0 < len(s) <= 10000 and len(q) == len(s)) or set(
                            s
                        ) - set("ATGCUWSRMKYBDHVN-"):
                            raise ValueError("Sequence")
                        if (
                            set(t) != set("ACGT")
                            or len(x) != len(s)
                            or min(x) < 0
                            or max(x) >= min(map(len, t.values()))
                            or len({len(channel) for channel in t.values()}) != 1
                            or not any(any(channel) for channel in t.values())
                        ):
                            raise ValueError("Channels")
                        key = hashlib.sha256(b + str(i).encode()).hexdigest()
                        if key in result:
                            continue
                        group = samples.setdefault(person, f"{len(samples) + 1:02}")
                        result[key] = dict(
                            id=key,
                            filename=Path(p).name,
                            batch=batch,
                            group=group,
                            gene=g.upper(),
                            dir=d.upper(),
                            well=w or str(i + 1),
                            s=s,
                            q=q,
                            x=x,
                            t=t,
                            q30=round(100 * sum(v >= 30 for v in q) / len(s), 1),
                            source=p.split(".")[-1],
                        )
                except Exception as e:
                    errors.append(
                        "File " + str(len(result) + 1) + " " + type(e).__name__
                    )
        except Exception as e:
            errors.append("Archive " + type(e).__name__)
    return list(result.values()), errors
