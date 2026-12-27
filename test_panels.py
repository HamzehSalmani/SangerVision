import json
import os
from uuid import uuid4

os.environ["VISION_DB"] = ":memory:"
import pytest
from fastapi.testclient import TestClient
from server import app, refs
from scf_fixture import scf_bytes

HBB = "hg38_NM_000518.5"
KRAS = "hg38_NM_004985.5"


@pytest.fixture
def page():
    with TestClient(
        app, headers={"x-vision": "local", "x-workspace": uuid4().hex}
    ) as c:
        yield c
        c.post("/api/close")


def upload(c, key, choice=None):
    r = refs[key]
    i = r.code[30]
    return c.post(
        "/api/import",
        files={
            "files": (
                "test-BRAF-1F_A01_001.scf",
                scf_bytes(r.s[i - 70 : i + 80]),
            )
        },
        data={"choice": json.dumps(choice or {"kind": "auto"})},
    ).json()["first"]


def make(c):
    p = {
        "name": "Check " + uuid4().hex[:8],
        "mode": "Germline",
        "targets": [
            {
                "key": HBB,
                "exons": [1, 2],
                "primers": [
                    {
                        "name": "pair 1",
                        "forward": "lab F",
                        "reverse": "lab R",
                        "exon": 1,
                    }
                ],
            }
        ],
    }
    result = c.post("/api/panels", json=p)
    assert result.is_success, result.text
    return result.json()


def test_assignments(page):
    c = page
    p = make(c)
    choice = {"kind": "panel", "id": p["id"]}
    a = upload(c, HBB, choice)
    b = upload(c, KRAS)

    def check(k):
        return c.post("/api/inspect", json={"id": k}).json()

    out = check(a)
    assert out["ref"]["key"] == HBB and out["mode"] == "Germline"
    assert out["filenameMismatch"]
    assert out["targets"][0]["covered"] > 0 and out["targets"][1]["covered"] == 0
    assert out["targets"][0]["primers"] == ["pair 1"]
    assert check(b)["ref"]["key"] == KRAS
    assert (
        c.post(
            "/api/choose", json={"ids": [b, "missing"], "choice": choice}
        ).status_code
        == 400
    )
    assert check(b)["ref"]["key"] == KRAS
    assert c.post("/api/choose", json={"ids": [a, b], "choice": choice}).is_success
    assert "ref" not in check(b)
    assert c.post("/api/summary", json={"id": b}).json()["ref"] == ""
    assert c.post(
        "/api/choose", json={"ids": [b], "choice": {"kind": "single", "ref": KRAS}}
    ).is_success
    assert check(b)["ref"]["key"] == KRAS
    assert c.post(
        "/api/choose", json={"ids": [a], "choice": {"kind": "auto"}}
    ).is_success
    assert not check(a)["targets"]
    assert not c.post(
        "/api/choose", json={"ids": [a], "choice": {"kind": "single", "ref": "bad"}}
    ).is_success


def test_persist_and_edit_panel(page):
    panel = make(page)
    with TestClient(
        app, headers={"x-vision": "local", "x-workspace": uuid4().hex}
    ) as c:
        data = c.get("/api/project").json()
        assert data["reads"] == [] and panel in data["panels"]
        for targets in (
            [],
            [{"key": "missing"}],
            [{"key": HBB, "exons": [99]}],
            [{"key": HBB}] * 2,
        ):
            assert not c.post(
                "/api/panels", json={**panel, "targets": targets}
            ).is_success
        panel["name"] += " v2"
        assert c.post("/api/panels", json=panel).json()["name"] == panel["name"]
        assert c.post("/api/panels/remove", json={"id": panel["id"]}).is_success
        assert panel["id"] not in [
            p["id"] for p in c.get("/api/project").json()["panels"]
        ]


def test_local_download_reuse(page, monkeypatch):
    import reference

    monkeypatch.setattr(
        reference, "fetch", lambda url: pytest.fail("offline reference fetched")
    )
    assert (
        page.post("/api/reference", json={"term": "HBB", "build": "hg38"}).json()["key"]
        == HBB
    )
    assert (
        page.post("/api/reference", json={"term": "NM_000518.5"}).json()["key"] == HBB
    )


def test_template_and_bounds(page):
    p = next(x for x in page.get("/api/project").json()["panels"] if x["name"] == "RAS")
    k = upload(page, KRAS, {"kind": "panel", "id": p["id"]})
    out = page.post("/api/summary", json={"id": k}).json()
    assert out["mode"] == "Germline"
    assert out["gene"] == "KRAS" and len(out["targets"]) == 3
    assert page.post("/api/meta", json={"id": k, "mode": "Somatic"}).is_success
    choice = {"kind": "panel", "id": p["id"]}
    assert page.post("/api/choose", json={"ids": [k], "choice": choice}).is_success
    assert page.post("/api/summary", json={"id": k}).json()["mode"] == "Somatic"
    assert not page.post("/api/meta", json={"id": k, "mode": "RAS"}).is_success
    assert not page.post("/api/panels/remove", json={"id": p["id"]}).is_success


def test_private_fasta_lifetime(page):
    r = refs[HBB]
    custom = page.post("/api/reference", json={"dna": ">test\n" + r.s[:3000]}).json()
    assert custom["build"] == "local"
    k = upload(page, HBB, {"kind": "single", "ref": custom["key"]})
    assert (
        page.post("/api/inspect", json={"id": k}).json()["ref"]["key"] == custom["key"]
    )
    with TestClient(
        app, headers={"x-vision": "local", "x-workspace": uuid4().hex}
    ) as other:
        assert custom not in other.get("/api/project").json()["refs"]
        assert (
            other.post(
                "/api/edit", json={"ref": custom["key"], "l": 2, "r": 3, "alt": "G"}
            ).status_code
            == 400
        )
    page.post("/api/close")
    assert custom not in page.get("/api/project").json()["refs"]


def test_public_download_fallback(page, monkeypatch, tmp_path):
    import reference

    monkeypatch.setattr(reference, "ROOT", tmp_path)

    def offline():
        raise OSError("MANE offline")

    monkeypatch.setattr(reference, "mane", offline)
    monkeypatch.setattr(
        reference,
        "table",
        lambda build, track: [
            "0\tNM_999999999.1\tchr1\t+\t1200\t1300\t1200\t1299\t1\t1200,\t1300,\t0\tDEMO"
        ],
    )
    monkeypatch.setattr(
        reference,
        "fetch",
        lambda url: json.dumps(
            {"chrom": "chr1", "start": 0, "dna": "ACGT" * 625}
        ).encode(),
    )
    key = "hg38_NM_999999999.1"
    try:
        result = page.post("/api/reference", json={"term": "DEMO", "save": True})
        assert (
            result.is_success
            and result.json()["key"] == key
            and not result.json()["mane"]
        )
        assert (tmp_path / (key + ".json.gz")).is_file()
        monkeypatch.setattr(reference, "table", lambda *args: pytest.fail("offline"))
        assert (
            page.post("/api/reference", json={"term": "NM_999999999"}).json()["key"]
            == key
        )
    finally:
        refs.pop(key, None)


def test_applied_panel_frozen(page):
    p = make(page)
    k = upload(page, HBB, {"kind": "panel", "id": p["id"]})
    p["targets"][0]["exons"] = [3]
    assert page.post("/api/panels", json=p).is_success
    assert page.post("/api/panels/remove", json={"id": p["id"]}).is_success
    out = page.post("/api/summary", json={"id": k}).json()
    assert [x["exon"] for x in out["targets"]] == [1, 2]


def test_single_gene_replaces_panel_without_restricting_the_locus(page, monkeypatch):
    import reference

    monkeypatch.setattr(
        reference, "fetch", lambda url: pytest.fail("unexpected download")
    )
    panel = make(page)
    panel["targets"] = [{"key": HBB, "exons": [3], "primers": []}]
    assert page.post("/api/panels", json=panel).is_success
    r = refs[HBB]
    positions = [(a + b) // 2 for a, b in r.exons]
    positions.append((r.exons[1][1] + r.exons[2][0]) // 2)
    ids = []
    for i, pos in enumerate(positions):
        res = page.post(
            "/api/import",
            files={
                "files": (
                    f"part{i}.scf",
                    scf_bytes(r.s[pos - 60 : pos + 60]),
                )
            },
            data={"choice": json.dumps({"kind": "panel", "id": panel["id"]})},
        )
        ids.append(res.json()["first"])
    assert (
        page.post("/api/inspect", json={"id": ids[0]}).json()["targets"][0]["exon"] == 3
    )
    assert page.post(
        "/api/choose", json={"ids": ids, "choice": {"kind": "single", "ref": HBB}}
    ).is_success
    for k, pos in zip(ids, positions):
        result = page.post("/api/inspect", json={"id": k}).json()
        assert result["ref"]["key"] == HBB and not result["targets"]
        assert any(col["one"] and col["p"] == pos for col in result["cols"])
    assert panel in page.get("/api/project").json()["panels"]


def test_reopen_same_file_with_correct_reference(page):
    k = upload(page, HBB, {"kind": "single", "ref": KRAS})
    assert not page.post("/api/inspect", json={"id": k}).json().get("ref")
    assert upload(page, HBB, {"kind": "single", "ref": HBB}) == k
    result = page.post("/api/inspect", json={"id": k}).json()
    assert result["ref"]["key"] == HBB
    assert not result["filenameMismatch"]
    assert not page.post("/api/summary", json={"id": k}).json()["filenameMismatch"]
    assert len(page.get("/api/project").json()["reads"]) == 1
    assert upload(page, HBB, {"kind": "auto"}) == k
    result = page.post("/api/inspect", json={"id": k}).json()
    assert result["choice"]["kind"] == "auto"
    assert result["ref"]["key"] == HBB and result["filenameMismatch"]


def test_late_pair(page):
    from nomenclature import rc

    anchor = upload(page, HBB)
    ref = refs[HBB]
    i = ref.code[30]
    seq = ref.s[i - 70 : i + 80]
    form = {"anchor": anchor, "ref": HBB}

    def send(s, **fields):
        return page.post(
            "/api/pair",
            data={**form, **fields},
            files={"trace": ("unrelated-name.scf", scf_bytes(s))},
        )

    def rows():
        return page.get("/api/project").json()["reads"]

    def inspect(k):
        return page.post("/api/inspect", json={"id": k}).json()

    assert send(seq).json()["detail"] == "Same read"
    assert send(seq[2:]).json()["detail"] == "Same direction"
    assert send(rc(ref.s[i + 70 : i + 200])).json()["detail"] == "Short overlap"
    preview = send(rc(seq)).json()
    assert preview["overlap"] == 150 and not preview["conflicts"]
    mate = preview["id"]
    assert len(rows()) == 1
    assert send(rc(seq), confirm="stale").status_code == 400
    assert len(rows()) == 1
    assert send(rc(seq), confirm=mate).is_success
    a, b = rows()
    assert a["batch"] != b["batch"]
    assert inspect(anchor)["other"]["id"] == mate
    assert inspect(mate)["other"]["id"] == anchor
    assert send(rc(seq), confirm=mate).status_code == 400
    assert page.post("/api/unpair", json={"id": mate, "mate": anchor}).is_success
    assert not inspect(anchor)["other"] and not inspect(mate)["other"]
    assert page.post(
        "/api/pair", data={**form, "candidate": mate, "confirm": mate}
    ).is_success
    assert len(rows()) == 2 and inspect(anchor)["other"]["id"] == mate
    key = page.post("/api/snapshots", json={"title": "pair test", "state": {}}).json()[
        "key"
    ]
    page.post("/api/close")
    assert page.post("/api/restore", json={"key": key}).is_success
    assert inspect(anchor)["other"]["id"] == mate
    assert inspect(mate)["other"]["id"] == anchor
    page.post("/api/forget", json={"key": key})


def test_public_symbol_choices(page, monkeypatch):
    import reference

    monkeypatch.setattr(
        reference,
        "table",
        lambda *_: [
            "\t".join(
                ["0", "NM_TEST" + str(i), "chrX"] + ["0"] * 9 + ["FRMPD" + str(i)]
            )
            for i in (3, 2, 1, 4)
        ],
    )
    monkeypatch.setattr(
        reference, "sequence", lambda *_: pytest.fail("Unselected gene")
    )
    response = page.post("/api/reference", json={"term": "frmpd", "save": True})
    assert response.status_code == 409
    assert [x["gene"] for x in response.json()["suggestions"]] == [
        "FRMPD1",
        "FRMPD2",
        "FRMPD3",
        "FRMPD4",
    ]
    assert (
        page.post("/api/reference", json={"term": "XYZ"}).json()["detail"]
        == "No reference found"
    )


def test_windows_reference_fetch(monkeypatch):
    import reference
    from types import SimpleNamespace

    def fake(cmd, **kwargs):
        assert cmd[0] == "curl.exe" and kwargs["creationflags"] == 0x08000000
        reference.Path(cmd[cmd.index("-o") + 1]).write_bytes(b"test")
        reference.Path(cmd[cmd.index("-D") + 1]).write_bytes(b"Content-Length: 4\r\n")
        polls = iter([None, 0])
        return SimpleNamespace(poll=lambda: next(polls), wait=lambda timeout: 0, returncode=0)

    events = []
    monkeypatch.setattr(reference, "progress", SimpleNamespace(get=lambda: lambda *args: events.append(args)))
    monkeypatch.setattr(reference, "os", SimpleNamespace(name="nt"))
    monkeypatch.setattr(
        reference.subprocess, "CREATE_NO_WINDOW", 0x08000000, raising=False
    )
    monkeypatch.setattr(reference.subprocess, "Popen", fake)
    assert reference.fetch("https://example.org") == b"test"
    assert ("sequence", 4, 4) in events
