from test_vision import new_page, scf_bytes, refs
from test_zygosity import trace
from evidence import usable_range, artifact, profile, similar
from zygosity import signal_at
from annotation import records
from controls import metrics
from nomenclature import Ref


def test_snapshot_isolation_restore():
    with new_page() as c:
        key = c.post(
            "/api/import", files={"files": ("test.scf", scf_bytes("AGTCTGAA"))}
        ).json()["first"]
        state = {"id": key, "marks": [2]}
        k = c.post("/api/snapshots", json={"title": "demo", "state": state}).json()[
            "key"
        ]
        assert c.post("/api/restore", json={"key": k}).status_code == 400
        c.post("/api/close")
        assert c.get("/api/project").json()["reads"] == []
        assert c.post("/api/restore", json={"key": k}).json() == state
        assert c.post("/api/inspect", json={"id": key}).json()["d"]["s"] == "AGTCTGAA"
        c.post("/api/forget", json={"key": k})
        c.post("/api/close")
        assert c.post("/api/restore", json={"key": k}).status_code == 400


def test_qc_independent():
    assert usable_range([5] * 5 + [25] * 20 + [8] * 5) == [4, 27]
    d = trace()
    p = d["x"][75]
    d["t"]["T"][p - 1 : p + 2] = [0, 1000, 0]
    peak = signal_at(d, False, 75)
    assert artifact(d, peak) == "spike"
    d["t"]["T"][p - 11 : p + 12] = [1000] * 23
    assert artifact(d, signal_at(d, False, 75)) == "broad"
    d = trace()
    x = signal_at(d, False, 75)
    cols = [dict(one=x, two=dict(x, b="A"), p=i) for i in range(30)]
    assert profile(cols, [], d, d)["pairWarning"]
    assert not profile(cols[:4], [], d, d)["pairWarning"]
    assert profile(
        [dict(one=dict(x, ratio=0.5, peak=True), two=None, p=i) for i in range(70)],
        [],
        d,
        None,
    )["mixture"]


def test_nearby_match():
    r = refs["hg38_NM_000518.5"]
    other = Ref(dict(r.a, tx="NM_000000.1", gene="Similar"))
    assert similar(r, r.code[25], {r.key: r, other.key: other}) == [other.key]


def test_metrics_keep_no_calls_separate():
    rows = [
        {"expected": e, "status": s}
        for e in ("present", "absent")
        for s in ("flagged", "unflagged", "uncertain")
    ]
    m = metrics(rows)
    assert m["sensitivity"] == m["specificity"] == 50 and m["unresolved"] == 2
    assert metrics([])["specificity"] is None
    assert metrics([dict(rows[0], genotype=False, naming=True)])["hgvs"] == 100


def test_rcv_keeps_diseases_separate():
    a, b = list(
        records(
            {
                "clinvar": {
                    "rcv": [
                        {
                            "review_status": "reviewed by expert panel",
                            "conditions": {"name": "A"},
                        },
                        {
                            "review_status": "criteria provided, conflicting classifications",
                            "conditions": {"name": "B"},
                        },
                    ]
                }
            }
        )
    )
    assert a["stars"] == 3 and a["condition"] == ["A"] and not a["conflict"]
    assert b["conflict"] and b["stars"] == 1

def test_controls_keep_filename_when_expected_name_supplied():
    from controls import compare
    from test_zygosity import ref, pos, calls
    v = calls(trace())[0]
    result = compare(
        "File,Reference,GenomicHGVS,Expected,Zygosity,TranscriptHGVS\n"
        + f"file1,{ref.key},{v['g']},present,HOM,{v['c']}",
        [{"filename":"file1","id":"x"}],{ref.key:ref},
        lambda x: {"ref":{"key":ref.key},"cols":[],"variants":[v]},
    )
    assert result["rows"][0]["file"]=="file1"
    assert result["metrics"]["hgvs"]==result["metrics"]["zygosity"]==100
