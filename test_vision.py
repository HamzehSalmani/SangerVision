import os

os.environ["VISION_DB"] = ":memory:"
import io
import zipfile
from pathlib import Path
from uuid import uuid4

import pytest

from fastapi.testclient import TestClient

from analysis import mixed_deletion
from nomenclature import normalize
from server import app, refs
from scf_fixture import scf_bytes


def new_page():
    return TestClient(app, headers={"x-vision": "local", "x-workspace": uuid4().hex})


@pytest.fixture
def client():
    with new_page() as page:
        yield page
        page.post("/api/close")


def test_open_only_selected(client):
    def project(page):
        return page.get("/api/project").json()

    assert project(client)["reads"] == []
    sample = {"files": ("example.scf", scf_bytes("ACTGACTG"))}
    first = client.post("/api/import", files=sample).json()["first"]
    assert [r["id"] for r in project(client)["reads"]] == [first]
    with new_page() as other:
        assert project(other)["reads"] == []
        assert other.post("/api/inspect", json={"id": first}).status_code == 400
        assert other.post("/api/import", files=sample).json()["added"] == 1
        assert client.post("/api/close").is_success
        assert project(client)["reads"] == []
        assert client.post("/api/inspect", json={"id": first}).status_code == 400
        assert other.post("/api/inspect", json={"id": first}).is_success
        other.post("/api/close")


def test_close_read_keeps_other_reads_and_reviews(client):
    first = {"files": ("first.scf", scf_bytes("ACTGACTG"))}
    second = {"files": ("second.scf", scf_bytes("TGCATGCA"))}
    one = client.post("/api/import", files=first).json()["first"]
    two = client.post("/api/import", files=second).json()["first"]
    assert client.post("/api/meta", json={"id": two, "mate": one}).is_success
    assert client.post(
        "/api/review", json={"id": one, "state": "Pending", "note": "Keep this review"}
    ).is_success

    with new_page() as other:
        assert other.post("/api/import", files=first).json()["first"] == one
        for _ in range(2):
            response = client.post("/api/close-read", json={"id": one})
            assert response.is_success
            reads = response.json()["reads"]
            assert [row["id"] for row in reads] == [two]
            assert not reads[0]["partner"]
        assert client.post("/api/inspect", json={"id": one}).status_code == 400
        assert client.post("/api/inspect", json={"id": two}).is_success
        assert other.post("/api/inspect", json={"id": one}).is_success
        other.post("/api/close")

    assert client.post("/api/import", files=first).json()["first"] == one
    log = client.get("/api/project").json()["log"]
    assert any(row["id"] == one and row["note"] == "Keep this review" for row in log)


def test_refs():
    r = refs["hg38_NM_004985.5"]
    p = r.code[34]
    x = r.edit(p, p + 1, "A")
    assert x["syntax"] and x["c"] == "NM_004985.5:c.35G>A"
    assert x["g"] == "NC_000012.12:g.25245350C>T" and x["protein"] == "p.(Gly12Asp)"
    assert x["vcf"] == ["chr12", 25245350, "C", "T"]
    r = refs["hg38_NM_000181.4"]
    p = r.orient(65974892 - 1)
    assert r.edit(p, p + 1, "G")["c"] == "NC_000007.14(NM_000181.4):c.1065+27C>G"
    assert normalize("ACCCG", 1, 2, "") == (3, 4, "")
    assert normalize("TACACG", 1, 1, "AC") == (5, 5, "AC")


def test_intronic_deletion_normalization():
    r = refs["hg38_NM_000518.5"]
    p = r.code[92] - 23
    edit = r.edit(p, p + 25, "")
    assert r.s[:p] + r.s[p + 25 :] == r.s[: p + 1] + r.s[p + 26 :]
    assert edit == r.edit(p + 1, p + 26, "")
    assert edit["syntax"] and edit["c"] == "NC_000011.10(NM_000518.5):c.93-22_95del"
    assert edit["equivalent"] == "c.93-23_94del"
    assert edit["g"] == "NC_000011.10:g.5226798_5226822del"
    assert edit["g"] != r.edit(p + 2, p + 27, "")["g"]


def test_mixed_trace_controls():
    r = refs["hg38_NM_000518.5"]
    pos = r.code[92] - 23
    start = pos - 40
    mapping = {"mp": {start + i: i for i in range(100)}, "rev": False}

    def simulate(shift, length):
        channels = {b: [0] * 1000 for b in "ACGT"}
        peaks = [10 * i + 5 for i in range(100)]
        for i, x in enumerate(peaks):
            if 40 <= i < 40 + length:
                channels[r.s[start + i + shift]][x] = 70
            channels[r.s[start + i]][x] = 100
        return mixed_deletion(r, {"t": channels, "x": peaks, "q": [35] * 100}, mapping)

    assert not simulate(0, 60)
    assert not simulate(-25, 60)
    assert not simulate(25, 9)
    for size in [17, 25, 29]:
        v = simulate(size, 60)
        assert v and (v["p"], v["r"], "") == normalize(r.s, pos, pos + size, "")


def test_complex():
    r = refs["hg38_NM_000518.5"]
    i = r.code[29]
    for start, end, b in [
        (i, i + 3, ""),
        (i, i, "GCT"),
        (i, i, r.s[i - 3 : i]),
        (i, i + 2, "AAAA"),
        (i, i + 1, ""),
    ]:
        x = r.edit(start, end, b)
        assert x["syntax"] and x["vcf"] and x["g"] and x["c"]


def test_security(client):
    assert TestClient(app).get("/api/project").status_code == 403
    assert (
        client.get("/api/project", headers={"Sec-Fetch-Site": "cross-site"}).status_code
        == 403
    )
    assert client.post("/api/edit", json={"ref": "unknown"}).status_code == 400


def test_archive(client):
    archives = sorted(Path("..").glob("Seq_*-Seq.rar"))
    if not archives:
        pytest.skip("Local archive fixtures not installed")
    for path in archives:
        assert client.post(
            "/api/import", files={"files": (path.name, path.read_bytes())}
        ).is_success
    rows = client.get("/api/project").json()["reads"]
    assert len(rows) == 40
    assert all(
        row["trace"] and row["filename"].lower().endswith(".ab1") for row in rows
    )
    for row in rows:
        res = client.post("/api/inspect", json={"id": row["id"]})
        assert res.status_code == 200
        a = res.json()
        if row["control"]:
            assert "ref" not in a
            continue
        assert a["ref"] and len(a["cols"]) > 100
        if row["gene"] == "HBB":
            assert (
                a["other"]["group"] == row["group"]
                and a["other"]["batch"] == row["batch"]
            )
            assert a["other"]["dir"][:-1] == row["dir"][:-1]
        if (
            row["gene"] == "HBB"
            and row["well"] in ("E09", "F09")
            and row["dir"] in ("1F", "1R")
        ):
            for raw in [
                a,
                client.post(
                    "/api/inspect", json={"id": row["id"], "mate": "none"}
                ).json(),
            ]:
                calls = [v for v in raw["variants"] if v.get("mixedDeletion")]
                assert len(calls) == 1
                call = calls[0]
                assert (
                    call["status"] == "Review" and call["equivalent"] == "c.93-23_94del"
                )
                assert call["c"].endswith("c.93-22_95del")
                assert call["mixedDeletion"]["one"]["readBase"] == (
                    534 if row["well"] == "E09" else 329
                )
                assert ("two" in call["mixedDeletion"]) == bool(raw.get("other"))
                assert call["zygosity"]["call"] == (
                    "Possible HET" if raw.get("other") else "Indeterminate"
                )
                assert all(
                    v["zygosity"]["call"] == "Indeterminate"
                    for v in raw["variants"]
                    if v.get("overlapMixed")
                )
        if row["gene"] == "HBB" and (row["well"], row["dir"]) in (
            ("A11", "1F"),
            ("B11", "1R"),
        ):
            i = 196 if row["dir"] == "1F" else 689
            col = next(x for x in a["cols"] if x["one"] and x["one"]["i"] == i - 1)
            assert col["g"] == 5227159 and col["flank"] == "-138"
            assert col["flankDistance"] == 88 and not col["utr"] and not col["c"]
            hit = next(
                v for v in a["variants"] if v.get("g") == "NC_000011.10:g.5227159G>A"
            )
            assert hit["flankAlias"] == "HBB:c.-138C>T" and not hit["c"]
            assert hit["zygosity"]["call"] == "Compatible HET"
            assert hit["zygosity"]["agreement"] == "pairedReview"
            assert hit["status"] == "Review"
        if row["gene"] == "GUSB" and row["dir"] == "F":
            assert any(v.get("c", "").endswith("1065+27C>G") for v in a["variants"])
        if row["gene"] == "KRAS" and row["dir"] == "3F":
            assert any(
                v["status"] == "No call"
                and a["cols"][v["p"] - a["cols"][0]["p"]]["c"] == "175"
                for v in a["variants"]
            )


def test_review_export(client):
    sample = {"files": ("example.scf", scf_bytes("GATATACA"))}
    client.post("/api/import", files=sample)
    row = client.get("/api/project").json()["reads"][0]
    assert client.post(
        "/api/review", json=dict(id=row["id"], state="Pending", note="check")
    ).is_success
    client.post("/api/close")
    assert client.get("/api/project").json()["log"] == []
    client.post("/api/import", files={"files": ("other.scf", scf_bytes("ACGT"))})
    assert client.get("/api/project").json()["log"] == []
    client.post("/api/import", files=sample)
    assert client.get("/api/project").json()["log"][0]["note"] == "check"
    assert (
        client.post("/api/excel", json={"QC": [["read", "q"], ["test", 23]]}).content[
            :2
        ]
        == b"PK"
    )


def test_upload(client):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w") as z:
        z.writestr("folder/other.phd.1", "BEGIN_SEQUENCE test")
        z.writestr("test.fa", ">test\nACTG")
        z.writestr("invalid.ab1", b">test\nACTG")
        z.writestr("folder/test.fast.a.scf", scf_bytes("ACGT" * 20))
    for i in (1, 0):
        response = client.post("/api/import", files={"files": ("x.zip", b.getvalue())})
        assert response.json()["added"] == i
    rows = client.get("/api/project").json()["reads"]
    assert [r["filename"] for r in rows] == ["test.fast.a.scf"]


def test_full_filenames(client):
    name = "نمونه  ۱۲۳.alpha-HBB-1F_E09_001.SCF"
    result = client.post(
        "/api/import", files={"files": (name, scf_bytes("ACGTGAT"))}
    ).json()
    row = client.get("/api/project").json()["reads"][0]
    assert row["filename"] == name
    assert (row["gene"], row["well"]) == ("HBB", "E09")
    data = client.post("/api/inspect", json={"id": result["first"]}).json()
    assert data["d"]["filename"] == name


def test_invalid_sample_import(client):
    seq = scf_bytes("ACGT" * 20)
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w") as z:
        z.writestr("text.fa", ">text\nACGT")
    for name, body in (
        ("example.phd.1", b"BEGIN_SEQUENCE test"),
        ("example.fa", b">test\nACGT"),
        ("sample.fastq", b"@q\nAT\n+\nII\n"),
        ("sample.txt", seq),
        ("sample.ab1", seq),
        ("sample.abi", b"ABIF"),
        ("sample.scf", b">test\nACTG"),
        ("blank.scf", scf_bytes("ACGT", blank=True)),
        ("truncated.scf", seq[:-12]),
        ("archive.rar", archive.getvalue()),
        ("archive.zip", archive.getvalue()),
    ):
        res = client.post("/api/import", files={"files": (name, body)})
        assert (
            res.status_code == 400 and res.json()["detail"] == "No valid chromatograms"
        )
    assert client.get("/api/project").json()["reads"] == []


def test_mixed_sample_import(client):
    files = [
        ("files", ("bad.ab1", b">test\nACGT")),
        ("files", ("text.fa", b">seq\nACGT")),
        ("files", ("good.ScF", scf_bytes("ACGT" * 12))),
    ]
    result = client.post("/api/import", files=files).json()
    assert result["added"] == 1 and result["rejected"] == 2
    rows = client.get("/api/project").json()["reads"]
    assert len(rows) == 1 and rows[0]["trace"] and rows[0]["filename"] == "good.ScF"
    assert rows[0]["group"] == "01"


def test_utr_and_flanking_hgvs():
    ref = refs["hg38_NM_000518.5"]
    for g, alt, name, alias in [
        (5227159, "T", "", "HBB:c.-138C>T"),
        (5227071, "C", "NM_000518.5:c.-50A>C", ""),
        (5227022, "T", "NM_000518.5:c.-1C>T", ""),
        (5227021, "C", "NM_000518.5:c.1A>C", ""),
        (5225598, "C", "NM_000518.5:c.444A>C", ""),
        (5225597, "C", "NM_000518.5:c.*1G>C", ""),
        (5225488, "C", "NM_000518.5:c.*110T>C", ""),
        (5225464, "C", "NM_000518.5:c.*134A>C", ""),
        (5225463, "C", "", "HBB:c.*135T>C"),
    ]:
        p = ref.orient(g - 1)
        result = ref.edit(p, p + 1, alt)
        assert (
            result["syntax"] and result["c"] == name and result["flankAlias"] == alias
        )
        if alias or ":c.-" in name or ":c.*" in name:
            assert not result["protein"]
    ref = refs["hg38_NM_004004.6"]
    p = ref.orient(20192782 - 1)
    result = ref.edit(p, p + 1, "A")
    assert result["c"] == "NC_000013.11(NM_004004.6):c.-23+1G>A"
    assert not result["flankAlias"]


def test_spliced_utr_both_strands():
    for ref in refs.values():
        if not ref.code or not ref.nc:
            continue
        assert ref.location(ref.code[0])[0] == "1"
        assert ref.location(ref.code[-1])[0] == str(len(ref.code))
        for i, p in enumerate(ref.ep):
            assert not ref.flank_coordinate(p)
            if p < ref.code[0]:
                assert ref.location(p)[0] == str(i - ref.start)
            if p > ref.code[-1]:
                assert ref.location(p)[0] == "*" + str(
                    i + 1 - ref.start - len(ref.code)
                )
        if ref.ep[0] > 0:
            assert ref.flank_coordinate(ref.ep[0] - 1) == str(-1 - ref.start)
        if ref.ep[-1] + 1 < len(ref.s):
            assert ref.flank_coordinate(ref.ep[-1] + 1) == "*" + str(
                1 + len(ref.ep) - ref.start - len(ref.code)
            )
