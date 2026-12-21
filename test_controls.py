import os

os.environ["VISION_DB"] = ":memory:"
import httpx
import annotation
import controls
import pytest
from server import refs
from test_zygosity import trace, ref, pos
import analysis


def test_annotation_minimal_exact(monkeypatch):
    example = refs["hg38_NM_004333.6"]
    annotation.retrieve.cache_clear()

    def get(url, params, timeout):
        assert url == "https://myvariant.info/v1/variant/chr7:g.140753336A%3ET"
        assert set(params) == {"fields", "assembly"} and params["assembly"] == "hg38"
        return httpx.Response(
            200,
            request=httpx.Request("GET", url),
            json={
                "_id": "chr7:g.140753336A>T",
                "dbsnp": {"rsid": "rs113488022"},
                "clinvar": {"rcv": [{"clinical_significance": "value"}]},
                "gnomad_exome": {"af": {"af": 0}},
            },
        )

    monkeypatch.setattr(annotation.httpx, "get", get)
    v = annotation.lookup(example, example.nc + ":g.140753336A>T")
    assert (
        v["dbsnp"] == ["rs113488022"]
        and v["exome"] == ["0"]
        and v["significance"] == ["value"]
    )
    with pytest.raises(ValueError):
        annotation.lookup(example, "https://invalid.org")
    annotation.retrieve.cache_clear()


def test_controls_and_no_calls():
    samples = []
    results = {}
    for name, b in (("positive", "T"), ("negative", "A"), ("single", "A")):
        d = trace(b)
        other = trace(b, reverse=True) if name != "single" else None
        m = analysis.locate(d, [ref])
        om = analysis.locate(other, [ref]) if other else None
        results[name] = dict(
            ref={"key": ref.key}, **analysis.inspect(ref, d, m, other, om)
        )
        samples.append(dict(filename=name, id=name))
    g = ref.edit(pos, pos + 1, "T")["g"]
    text = (
        ",".join(controls.HEADER)
        + "\n"
        + "\n".join(
            f"{n},{ref.key},{g},{expected}"
            for n, expected in [
                ("positive", "present"),
                ("negative", "absent"),
                ("single", "absent"),
                ("missing", "present"),
            ]
        )
    )
    result = controls.compare(text, samples, refs, lambda x: results[x["id"]])
    assert result["counts"] == {"match": 2, "unresolved": 2}
    assert [r["status"] for r in result["rows"]] == [
        "flagged",
        "unflagged",
        "uncertain",
        "file",
    ]
    with pytest.raises(ValueError):
        controls.read_table(text + "\n" + text.splitlines()[1])


@pytest.mark.parametrize(
    "code,outcome", [(404, "missing"), (200, "mismatch"), (503, "unavailable")]
)
def test_lookup_does_not_substitute_other_alleles(monkeypatch, code, outcome):
    annotation.retrieve.cache_clear()

    def get(url, params, timeout):
        return httpx.Response(
            code, request=httpx.Request("GET", url), json={"_id": "different"}
        )

    monkeypatch.setattr(annotation.httpx, "get", get)
    if outcome == "missing":
        assert not annotation.retrieve("hg38", "chr7:g.140753336A>T", 1)["found"]
    else:
        with pytest.raises(ValueError, match=outcome):
            annotation.retrieve("hg38", "chr7:g.140753336A>T", 1)
    annotation.retrieve.cache_clear()
