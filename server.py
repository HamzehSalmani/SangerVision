import functools
import gzip
import io
import json
import os
import re
import sqlite3
import threading
import uuid
from contextvars import ContextVar
from pathlib import Path

import xlsxwriter
from fastapi import FastAPI, File, Form, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

import analysis
import annotation
import controls
import panels
import reads
import reference
from nomenclature import Ref

root = Path(__file__).parent.resolve()
os.umask(0o077)
db = sqlite3.connect(
    os.getenv("VISION_DB", root / "projects.sqlite"), check_same_thread=False
)
db.row_factory = sqlite3.Row
lock = threading.RLock()
# Only explicitly opened reads belong to this page. Leave legacy archives untouched.
workspace = ContextVar("workspace")
db.executescript("""
PRAGMA temp_store = MEMORY;
CREATE TABLE IF NOT EXISTS gene_panels(id TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TEMP TABLE opened(workspace TEXT, id TEXT, meta TEXT, data BLOB, PRIMARY KEY(workspace,id));
CREATE TABLE IF NOT EXISTS log(n INTEGER PRIMARY KEY, stamp DEFAULT CURRENT_TIMESTAMP, record TEXT);
""")
refs = {}
private_refs = {}
for p in reference.ROOT.glob("*.json.gz"):
    r = Ref(json.load(gzip.open(p)))
    refs[r.key] = r


def reference_bank():
    with lock:
        return refs | private_refs.get(workspace.get(), {})


def insert_reads(items, choice):
    added = 0
    for d in items:
        meta = {k: v for k, v in d.items() if k not in ["s", "q", "x", "t"]}
        meta.update(
            choice=choice,
            length=len(d["s"]),
            trace=bool(d["t"]),
            control=d["gene"] == "HIDI" or len(d["s"]) < 20,
        )
        added += db.execute(
            "insert or ignore into opened values(?,?,?,?)",
            (
                workspace.get(),
                d["id"],
                json.dumps(meta),
                gzip.compress(json.dumps(d).encode(), compresslevel=1),
            ),
        ).rowcount
    return added


def load(key):
    with lock:
        row = db.execute(
            "select data from opened where workspace=? and id=?", (workspace.get(), key)
        ).fetchone()
    if not row:
        raise ValueError("Unknown read")
    return json.loads(gzip.decompress(row[0]))


def metas():
    with lock:
        return [
            json.loads(x[0])
            for x in db.execute(
                "select meta from opened where workspace=? order by rowid",
                (workspace.get(),),
            )
        ]


def require(x, msg):
    if not x:
        raise ValueError(msg)


@functools.lru_cache(maxsize=256)
def mapped(page, key, refkey, build="hg38", keys=()):
    bank = reference_bank()
    available = [bank[k] for k in keys] if keys else list(bank.values())
    feedback = {}
    m = analysis.locate(load(key), available, refkey, build=build, feedback=feedback)
    return m, feedback


def pack(r):
    return (
        dict(nc=r.nc)
        | {k: v for k, v in r.a.items() if k not in ("exons", "dna", "cds")}
        | dict(
            key=r.key,
            exonCount=len(r.exons),
            positionPrefix="c." if r.code else "n." if r.ep else "",
        )
    )


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(
    TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"]
)


@app.middleware("http")
async def protect(req: Request, call_next):
    if req.url.path.startswith("/api/") and (
        req.headers.get("x-vision") != "local"
        or req.headers.get("sec-fetch-site", "same-origin") != "same-origin"
    ):
        return Response(status_code=403)
    if int(req.headers.get("content-length", 0)) > 260000000:
        return Response(status_code=413)
    page = req.headers.get("x-workspace", "")
    if req.url.path.startswith("/api/") and not re.fullmatch("[a-f0-9]{32}", page):
        return Response(status_code=403)
    token = workspace.set(page)
    try:
        resp = await call_next(req)
    finally:
        workspace.reset(token)
    resp.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; frame-ancestors 'none'",
        }
    )
    return resp


@app.exception_handler(ValueError)
async def bad(req, e):
    return JSONResponse({"detail": str(e)[:160]}, status_code=400)


@app.get("/")
def main():
    return FileResponse(root / "static/index.html")


@app.get("/favicon.ico")
def favicon():
    return FileResponse(root / "static/favicon.ico", media_type="image/x-icon")


app.mount("/static", StaticFiles(directory=root / "static"))


def list_panels():
    with lock:
        return list(panels.templates(reference_bank())) + [
            json.loads(row[0])
            for row in db.execute("select data from gene_panels order by rowid")
        ]


@app.post("/api/panels")
def save_panel(x: panels.Panel):
    with lock, db:
        item = x.validated(reference_bank())
        if x.id:
            require(
                db.execute("select 1 from gene_panels where id=?", (x.id,)).fetchone(),
                "Missing panel",
            )
        require(
            not any(
                p["name"].casefold() == item["name"].casefold()
                and p["id"] != item["id"]
                for p in list_panels()
            ),
            "Duplicate panel",
        )
        db.execute(
            "insert into gene_panels(id,data) values(?,?) on conflict(id) do update set data=excluded.data",
            (item["id"], json.dumps(item)),
        )
        return item


@app.post("/api/panels/remove")
def remove_panel(x: dict):
    with lock, db:
        require(
            db.execute("delete from gene_panels where id=?", (x.get("id"),)).rowcount,
            "Missing panel",
        )
    return {"ok": True}


@app.post("/api/choose")
def assign_reference(x: dict):
    with lock, db:
        ids = x.get("ids")
        require(
            isinstance(ids, list) and ids and all(isinstance(k, str) for k in ids),
            "Unknown read",
        )
        rows = {row["id"]: row for row in metas()}
        require(all(k in rows for k in ids), "Unknown read")
        spec = panels.choice(x.get("choice"), reference_bank(), list_panels())
        for key in set(ids):
            row = rows[key]
            row["choice"] = spec
            row.pop("ref", None)
            if spec.get("mode", "Auto") != "Auto":
                row.pop("mode", None)
            db.execute(
                "update opened set meta=? where workspace=? and id=?",
                (json.dumps(row), workspace.get(), key),
            )
    return {"count": len(set(ids))}


def partner(row, rows):
    if row.get("linked"):
        return row["linked"]
    if row.get("mate"):
        return "" if row["mate"] == "none" else row["mate"]
    direction = row["dir"]
    if not direction or direction[-1] not in "FR":
        return ""
    opposite = direction[:-1] + ("R" if direction[-1] == "F" else "F")
    candidates = [
        z["id"]
        for z in rows
        if not z.get("linked")
        and z.get("mate", "") in ("", row["id"])
        and all(z[i] == row[i] for i in ("batch", "group", "gene"))
        and z["dir"] == opposite
    ]
    return candidates[0] if len(candidates) == 1 else ""


def update_row(row):
    db.execute(
        "update opened set meta=? where workspace=? and id=?",
        (json.dumps(row), workspace.get(), row["id"]),
    )


@app.post("/api/unpair")
def unpair(x: dict):
    with lock, db:
        rows = {z["id"]: z for z in metas()}
        a = rows.get(x["id"])
        require(a and partner(a, rows.values()) == x.get("mate"), "Pair changed")
        b = rows.get(x["mate"])
        require(b, "Unknown read")
        for row in [a, b] if partner(b, rows.values()) == a["id"] else [a]:
            row.pop("linked", None)
            row["mate"] = "none"
            update_row(row)
    return {"ok": True}


@app.post("/api/pair")
def pair_reads(
    anchor: str = Form(...),
    ref: str = Form(...),
    candidate: str = Form(""),
    trace: UploadFile | None = File(None),
    confirm: str = Form(""),
):
    incoming = None
    if trace:
        require(
            not candidate
            and Path(trace.filename).suffix.lower() in (".ab1", ".abi", ".scf"),
            "Invalid trace",
        )
        items, errors = reads.import_files(
            [(trace.filename, trace.file.read())], "Run-" + uuid.uuid4().hex[:6]
        )
        require(len(items) == 1 and not errors, "Invalid trace")
        incoming = items[0]
        candidate = incoming["id"]
    require(candidate != anchor, "Same read")
    with lock:
        rows = {z["id"]: z for z in metas()}
        require(anchor in rows and (candidate in rows or incoming), "Unknown read")
        for key in (anchor, candidate):
            if key in rows:
                row = rows[key]
                require(not row.get("linked"), "Already linked")
                if key == candidate:
                    require(
                        partner(row, rows.values()) in ("", anchor), "Already linked"
                    )
        bank = reference_bank()
        require(ref in bank, "Unknown reference")
        r = bank[ref]
        d = load(anchor)
        other = load(candidate) if candidate in rows else incoming
        m = mapped(workspace.get(), anchor, ref)[0]
        om = analysis.locate(other, [r], ref)
        require(m and om, "No alignment")
        require(m["rev"] != om["rev"], "Same direction")
        overlap = len(m["mp"].keys() & om["mp"].keys())
        require(overlap >= 20, "Short overlap")
        qc = analysis.inspect(r, d, m, other, om)["qc"]
        info = dict(
            id=candidate,
            filename=other["filename"],
            overlap=overlap,
            reverse=bool(m["rev"]),
            paired=qc["paired"],
            conflicts=qc["conflicts"],
            warning=qc["pairWarning"],
        )
        if not confirm:
            return info
        require(confirm == candidate, "Pair changed")
        choice = panels.choice({"kind": "single", "ref": ref}, bank, [])
        with db:
            if candidate not in rows:
                insert_reads([incoming], choice)
                rows = {z["id"]: z for z in metas()}
            for key, opposite in ((anchor, candidate), (candidate, anchor)):
                row = rows[key]
                row["linked"] = opposite
                row.pop("mate", None)
                spec = row["choice"]
                targets = tuple(t["key"] for t in spec.get("targets", []))
                match = mapped(
                    workspace.get(), key, spec.get("ref", ""), spec["build"], targets
                )[0]
                if not match or match["key"] != ref:
                    row["choice"] = choice
                update_row(row)
        return info


@app.get("/api/project")
def project():
    with lock:
        rows = metas()
        for row in rows:
            row["partner"] = partner(row, rows)
        logs = (
            [
                json.loads(z["record"]) | dict(time=z["stamp"], n=z["n"])
                for z in db.execute(
                    """select log.* from log join opened
                on opened.id=json_extract(log.record,'$.id')
                where opened.workspace=? order by n desc""",
                    (workspace.get(),),
                )
            ]
            if rows
            else []
        )
    return dict(
        pairing=True,
        reads=rows,
        panels=list_panels(),
        refs=[pack(r) for r in reference_bank().values()],
        log=logs,
    )


@app.post("/api/close")
def close_files():
    with lock, db:
        db.execute("delete from opened where workspace=?", (workspace.get(),))
        private_refs.pop(workspace.get(), None)
        mapped.cache_clear()
    return {"ok": True}


@app.post("/api/import")
def ingest(files: list[UploadFile] = File(...), choice: str = Form("")):
    selection = panels.choice(
        json.loads(choice) if choice else {"kind": "auto"},
        reference_bank(),
        list_panels(),
    )
    batch = "Run-" + uuid.uuid4().hex[:6]
    ds, errors = reads.import_files([(f.filename, f.file.read()) for f in files], batch)
    require(ds, "No valid chromatograms")
    with lock, db:
        cnt = insert_reads(ds, selection)
    if cnt < len(ds) and choice:
        # Reapply an explicitly chosen reference to existing reads without
        # replacing their saved metadata, pairing or review history.
        assign_reference({"ids": [d["id"] for d in ds], "choice": selection})
    return dict(
        first=ds[0]["id"],
        added=cnt,
        duplicates=len(ds) - cnt,
        errors=errors[:30],
        rejected=len(errors),
        batch=batch,
    )


@app.post("/api/edit")
def edit(x: dict):
    r = reference_bank().get(x.get("ref"))
    require(r, "Choose a reference")
    l, h = int(x["l"]), int(x["r"])
    alt = x["alt"].upper()
    require(len(alt) <= 4000 and 0 <= h - l <= 4000, "Invalid range")
    return r.edit(l, h, alt)


@app.post("/api/meta")
def meta(x: dict):
    with lock, db:
        old = next((d for d in metas() if d["id"] == x["id"]), None)
        require(old, "Unknown read")
        for field in ("batch", "group", "gene", "dir", "ref", "mode", "mate", "note"):
            if field in x:
                old[field] = str(x[field])[:120]
        if "ref" in x:
            old["choice"] = panels.choice(
                {"kind": "single", "ref": x["ref"]} if x["ref"] else {"kind": "auto"},
                reference_bank(),
                list_panels(),
            )
            old.pop("ref", None)
        db.execute(
            "update opened set meta=? where workspace=? and id=?",
            (json.dumps(old), workspace.get(), x["id"]),
        )
    return old


@app.post("/api/inspect")
def inspect_read(x: dict):
    k = x["id"]
    with lock:
        d = load(k)
        ms = metas()
    a = next(z for z in ms if z["id"] == k)
    spec = a["choice"]
    if x.get("ref"):
        spec = panels.choice({"kind": "single", "ref": x["ref"]}, reference_bank(), [])
    keys = tuple(t["key"] for t in spec.get("targets", []))
    m, feedback = (
        (None, {})
        if x.get("raw")
        else mapped(workspace.get(), k, spec.get("ref", ""), spec["build"], keys)
    )
    matched = reference_bank()[m["key"]].gene if m else a["gene"]
    mode = x.get("mode") or a.get("mode") or spec.get("mode", "Auto")
    if mode == "Auto":
        mode = (
            "RAS"
            if matched in ("NRAS", "KRAS", "BRAF")
            else "HBB"
            if matched == "HBB"
            else "Germline"
        )
    details = dict(
        choice=spec,
        ambiguous=feedback.get("ambiguous", []),
        matchIssue=feedback.get("matchIssue"),
        filenameMismatch=bool(
            m
            and spec["kind"] != "single"
            and a["gene"] not in ("UNKNOWN", "HIDI", "", matched)
            and matched != "CUSTOM"
        ),
    )
    if not m:
        direct = {"mp": dict(enumerate(range(len(d["s"])))), "rev": 0}
        return dict(
            d=d,
            raw=bool(x.get("raw")),
            targets=[],
            **details,
            rev=0,
            mode=mode,
            variants=[],
            cols=[
                dict(p=i, base="·", c="", one=analysis.signal(d, direct, i))
                for i in range(len(d["s"]))
            ],
        )
    r = reference_bank()[m["key"]]
    mate = a.get("linked") or x.get("mate", partner(a, ms))
    om = None
    other = None
    warn = ""
    if mate and mate != "none":
        if not any(
            z["id"] == mate
            and (
                (a.get("linked") == mate and z.get("linked") == k)
                or (
                    not z.get("linked")
                    and z["batch"] == a["batch"]
                    and z["group"] == a["group"]
                )
            )
            for z in ms
        ):
            warn = "Mate group mismatch"
        else:
            om, _ = mapped(workspace.get(), mate, r.key)
        if (
            not om
            or om["rev"] == m["rev"]
            or len(om["mp"].keys() & m["mp"].keys()) < 20
        ):
            om = None
            warn = "Mate not aligned in opposite direction"
        else:
            other = load(mate)
    limit = x.get("threshold")
    if limit is not None:
        require(0.05 <= float(limit) <= 1, "Invalid threshold")
    result = analysis.inspect(r, d, m, other, om, mode, limit)
    return result | dict(
        **details,
        targets=panels.coverage(r, spec, result["cols"]),
        d=d,
        other=other,
        rev=m["rev"],
        rev2=om and om["rev"],
        identity=m["identity"],
        mode=mode,
        ref=pack(r),
        warn=warn,
    )


@app.post("/api/review")
def review(x: dict):
    load(x["id"])
    if x.get("state") == "Accepted":
        require(
            not x.get("manual") and x.get("ref") in refs,
            "Only computed findings can be accepted",
        )
        item = x["record"]
        verified = refs[x["ref"]].edit(item["p"], item["r"], item["alt"])
        require(
            verified["syntax"]
            and verified["g"] == item["g"]
            and item["status"] != "No call",
            "Review needs valid nomenclature",
        )
        item.update(verified)
    require(
        len(json.dumps(x)) < 75000
        and x["state"]
        in ("Accepted", "Rejected", "Noise", "Pending", "No call", "Hypothesis"),
        "Invalid review",
    )
    with lock, db:
        db.execute("insert into log(record) values(?)", (json.dumps(x),))
    return {"ok": True}


@app.post("/api/excel")
def excel(x: dict):
    b = io.BytesIO()
    with xlsxwriter.Workbook(
        b, {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False}
    ) as book:
        for name, rows in x.items():
            sh = book.add_worksheet(re.sub("[^a-zA-Z0-9 ]", "", name)[:30])
            sh.freeze_panes(1, 0)
            sh.set_column(0, 24, 24)
            for i, row in enumerate(rows):
                sh.write_row(i, 0, row)
    return Response(
        b.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


@app.post("/api/reference")
def add_ref(x: dict):
    build = x.get("build", "hg38")
    if "dna" in x:
        require(bool(x["dna"].strip()), "Invalid FASTA")
        lines = x["dna"].strip().splitlines()
        s = "".join(
            "".join(lines[1:] if lines[0].startswith(">") else lines).split()
        ).upper()
        require(20 <= len(s) <= 1000000 and not set(s) - set("ACTGN"), "Invalid FASTA")
        a = dict(
            tx="LOCAL" + uuid.uuid4().hex[:8],
            gene="CUSTOM",
            offset=0,
            dna=s,
            exons=[],
            cds=[0, 0],
            strand="+",
            chrom="local",
            build="local",
            source="FASTA",
            mane=False,
        )
    else:
        require(build in ("hg19", "hg38"), "Invalid build")
        term = x["term"].strip().upper()
        require(
            re.fullmatch(r"[A-Z0-9_.-]{2,32}", term),
            "Expected gene symbol or transcript accession",
        )
        existing = [
            r
            for r in reference_bank().values()
            if r.a["build"] == build and term in (r.tx, r.gene, r.tx.split(".")[0])
        ]
        if len(existing) == 1:
            if (
                x.get("save")
                and not (reference.ROOT / (existing[0].key + ".json.gz")).exists()
            ):
                reference.save(existing[0].a)
            return pack(existing[0])
        try:
            rows = (
                l.split("\t")
                for l in reference.table(
                    build,
                    "ncbiRefSeq"
                    if term.startswith(("NM_", "NR_"))
                    else "ncbiRefSeqSelect",
                )
            )
            hits = []
            suggestions = set()
            for row in rows:
                if "_" in row[2]:
                    continue
                if term in (row[1], row[12], row[1].split(".")[0]):
                    hits.append(row)
                elif row[12].upper().startswith(term):
                    suggestions.add((row[12], row[1], row[2]))
            if not hits:
                if not suggestions:
                    raise ValueError("No reference found")
                return JSONResponse(
                    {
                        "detail": "Choose a gene",
                        "suggestions": [
                            dict(gene=g, tx=tx, chrom=chrom)
                            for g, tx, chrom in sorted(suggestions)[:15]
                        ],
                    },
                    status_code=409,
                )
            if len(hits) != 1:
                raise ValueError(
                    "No unique match. Specify a versioned RefSeq transcript."
                )
            annotation = None
            if build == "hg38":
                try:
                    annotation = reference.mane().get(hits[0][1])
                except Exception:
                    # The optional MANE badge must not block a pinned UCSC RefSeq.
                    pass
            a = reference.sequence(build, hits[0], annotation)
        except ValueError:
            raise
        except Exception:
            raise ValueError("Reference service unavailable")
    r = Ref(a)
    with lock:
        if a["build"] == "local":
            private_refs.setdefault(workspace.get(), {})[r.key] = r
        else:
            if x.get("save"):
                reference.save(a)
            refs[r.key] = r
        mapped.cache_clear()
    return pack(r)


@app.post("/api/summary")
def summary(x: dict):
    result = inspect_read({"id": x["id"]})
    return dict(
        ref=result.get("ref", {}).get("tx", ""),
        gene=result.get("ref", {}).get("gene", ""),
        build=result.get("ref", {}).get("build", ""),
        identity=result.get("identity"),
        direction=("R" if result["rev"] else "F") if result.get("ref") else "",
        targets=result["targets"],
        ambiguous=result["ambiguous"],
        filenameMismatch=result["filenameMismatch"],
        mode=result["mode"],
        variants=result["variants"],
        aligned=sum(bool(c.get("one")) for c in result["cols"])
        if "ref" in result
        else 0,
        paired=sum(bool(c.get("two") and c.get("one")) for c in result["cols"]),
    )


@app.post("/api/annotation")
def annotate(x: dict):
    return annotation.lookup(reference_bank().get(x.get("ref")), x.get("g"))


@app.post("/api/controls")
def check_controls(x: dict):
    with lock:
        reads_open = metas()
    threshold = x.get("threshold")
    require(threshold in (None, 0.25, 0.30, 0.35, 0.40, 0.50), "Invalid trial")

    def run(opts):
        if threshold is not None:
            ordinary = inspect_read({"id": opts["id"]})
            if not ordinary.get("hetScreen") or threshold == ordinary.get(
                "defaultThreshold"
            ):
                return ordinary
        return inspect_read(opts)

    return controls.compare(x.get("text"), reads_open, reference_bank(), run, threshold)


@app.post("/api/nearby")
def nearby(x: dict):
    from evidence import similar

    bank = reference_bank()
    r = bank.get(x.get("ref"))
    require(
        r and isinstance(x.get("p"), int) and 0 <= x["p"] < len(r.s), "Invalid position"
    )
    return dict(
        matches=similar(r, x["p"], bank),
        count=len(
            {
                z.gene
                for z in bank.values()
                if z.a["build"] == r.a["build"] and z.gene != r.gene
            }
        ),
    )


@app.post("/api/validate")
def independent_check(x: dict):
    from datetime import date

    item = edit(x)
    name = item.get("c") or item.get("g")
    require(
        name and name == x.get("name") and item["syntax"] and len(name) < 450,
        "Invalid description",
    )
    return annotation.normalize_external(name, date.today())


# Explicit, local snapshots. Reopening never replaces a live workspace.
db.executescript("""
CREATE TABLE IF NOT EXISTS snapshots(
 id TEXT PRIMARY KEY, title TEXT NOT NULL, stamp DEFAULT CURRENT_TIMESTAMP,
 state TEXT NOT NULL, custom BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS snapshot_files(
 snapshot TEXT NOT NULL,id TEXT NOT NULL,meta TEXT NOT NULL,data BLOB NOT NULL,
 PRIMARY KEY(snapshot,id));
""")


@app.get("/api/snapshots")
def saved_projects():
    with lock:
        return [
            dict(r)
            for r in db.execute(
                "select id,title,stamp from snapshots order by rowid desc"
            )
        ]


@app.post("/api/snapshots")
def snapshot(x: dict):
    title = str(x.get("title", "")).strip()
    require(
        0 < len(title) <= 90 and isinstance(x.get("state"), dict), "Invalid project"
    )
    state = json.dumps(x["state"])
    require(len(state) < 15000000, "Project settings too large")
    k = uuid.uuid4().hex
    w = workspace.get()
    with lock, db:
        require(metas(), "Open files first")
        custom = gzip.compress(
            json.dumps([r.a for r in private_refs.get(w, {}).values()]).encode()
        )
        db.execute(
            "insert into snapshots(id,title,state,custom) values(?,?,?,?)",
            (k, title, state, custom),
        )
        db.execute(
            "insert into snapshot_files select ?,id,meta,data from opened where workspace=? order by rowid",
            (k, w),
        )
    return {"key": k}


@app.post("/api/restore")
def restore(x: dict):
    w = workspace.get()
    with lock, db:
        require(not metas(), "Open in an empty tab")
        k = x.get("key")
        row = db.execute("select * from snapshots where id=?", (k,)).fetchone()
        require(row, "Missing project")
        bank = [Ref(a) for a in json.loads(gzip.decompress(row["custom"]))]
        db.execute(
            "insert into opened select ?,id,meta,data from snapshot_files where snapshot=? order by rowid",
            (w, k),
        )
        private_refs[w] = {r.key: r for r in bank}
        return json.loads(row["state"])


@app.post("/api/forget")
def forget(x: dict):
    with lock, db:
        db.execute("delete from snapshot_files where snapshot=?", (x["key"],))
        db.execute("delete from snapshots where id=?", (x["key"],))
    return {"ok": True}
