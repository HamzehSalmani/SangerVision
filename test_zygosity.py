"""End-to-end alignment checks with controlled in-memory traces."""

import gzip
import json
from pathlib import Path

import pytest
import analysis
from nomenclature import Ref, rc

with gzip.open(Path(__file__).parent / "refs/hg38_NM_000518.5.json.gz") as f:
    ref = Ref(json.load(f))
pos = ref.code[19]


def trace(alt="T", length=1, reverse=False, secondary=None, quality=40):
    s = ref.s[pos - 75 : pos] + alt + ref.s[pos + length : pos + 100]
    i = 75
    if reverse:
        s = rc(s)
        i = len(s) - 1 - i
    x = [12 * j + 10 for j in range(len(s))]
    t = {b: [0] * (x[-1] + 12) for b in "ACGT"}
    for j, b in enumerate(s):
        t[b][x[j] - 1 : x[j] + 2] = [600, 1000, 600]
    if secondary:
        base, height = secondary
        t[rc(base) if reverse else base][x[i] - 1 : x[i] + 2] = [
            int(height * 0.6),
            height,
            int(height * 0.6),
        ]
    q = [40] * len(s)
    q[i] = quality
    return dict(s=s, q=q, x=x, t=t, gene="HBB", dir="1R" if reverse else "1F")


def calls(d, mate=None, mode="Germline", threshold=None):
    m = analysis.locate(d, [ref])
    om = analysis.locate(mate, [ref]) if mate else None
    return analysis.inspect(ref, d, m, mate, om, mode, threshold)["variants"]


def test_no_trace_not_hom():
    d = trace()
    d.update(t={}, x=[])
    v = calls(d)[0]
    assert v["reason"] != "Possible HOM"
    assert v["zygosity"]["call"] == "Indeterminate"


@pytest.mark.parametrize("alt,n", [("T", 1), ("", 3), ("GCT", 0), ("", 25), ("TC", 2)])
def test_clean_both_directions(alt, n):
    v = calls(trace(alt, n), trace(alt, n, True))[0]
    assert v["zygosity"]["call"] == "Possible HOM"
    assert v["zygosity"]["agreement"] == "concordant"
    assert v["zygosity"]["dropout"]
    assert [row["direction"] for row in v["zygosity"]["reads"]] == ["1F", "1R"]


@pytest.mark.parametrize("alt,n", [("T", 1), ("", 3), ("GCT", 0)])
def test_insufficient_or_discordant(alt, n):
    d = trace(alt, n)
    for mate in (
        None,
        trace(alt, n),
        trace("A", 1, True),
        trace(alt, n, True, quality=4),
    ):
        v = calls(d, mate)[0]
        if mate is None and (n == 1 or not alt):
            assert v["zygosity"]["call"] == "Possible HOM"
        else:
            assert v["zygosity"]["call"] == "Indeterminate"
            assert v["zygosity"]["reason"]
        assert v["status"] != "Candidate"


@pytest.mark.parametrize("mode", ["RAS", "Somatic", "Custom", "NGS"])
def test_no_diploid_inference(mode):
    assert (
        calls(trace(), trace(reverse=True), mode)[0]["zygosity"]["call"]
        == "Not assessed"
    )


def test_allele_specific_ratios_in_both_orientations():
    d = trace("A", secondary=("T", 650))
    mate = trace("T", reverse=True, secondary=("A", 700))
    z = calls(d, mate)[0]["zygosity"]
    assert z["call"] == "Possible HET"
    assert [(x["ref"], x["alt"]) for x in z["reads"]] == [(1000, 650), (700, 1000)]


def test_weak_or_noisy_signals():
    d = trace("A", secondary=("T", 180))
    mate = trace("A", reverse=True, secondary=("T", 170))
    v = calls(d, mate)[0]
    assert v["zygosity"]["call"] == "Low ALT" and v["status"] == "Review"
    assert calls(d, None)[0]["zygosity"]["call"] == "Low ALT"
    assert not calls(d, mate, threshold=0.45)
    mate["t"]["C"][mate["x"][len(mate["s"]) - 76]] = 160
    assert all(v["zygosity"]["call"] == "Indeterminate" for v in calls(d, mate))
    flat = trace()
    flat["t"]["T"] = [1000] * len(flat["t"]["T"])
    assert calls(flat, trace(reverse=True))[0]["zygosity"]["call"] == "Indeterminate"


def test_noise_after_deletion_and_in_insert():
    for alt, n in [("", 3), ("GCT", 0)]:
        d = trace(alt, n)
        j = 76 if alt else 79
        d["t"][next(b for b in "ACTG" if b != d["s"][j])][d["x"][j]] = 550
        assert calls(d, trace(alt, n, True))[0]["zygosity"]["call"] == "Indeterminate"


def test_weak_ref_peak_excludes_hom():
    d = trace("T", secondary=("A", 90))
    mate = trace("T", reverse=True, secondary=("A", 90))
    assert calls(d, mate)[0]["zygosity"]["call"] == "Indeterminate"


def test_trace_scale_collapse_is_not_alt_only():
    d = trace()
    d["t"]["T"][d["x"][75] - 1 : d["x"][75] + 2] = [0, 1, 0]
    assert calls(d, trace(reverse=True))[0]["zygosity"]["call"] == "Indeterminate"


def mixed_read(insert, deleted, reverse=False, length=95, shift=0):
    start = ref.code[45] + shift
    seq = ref.s[start - length : start + deleted + length]
    other = (
        ref.s[start - length : start]
        + insert
        + ref.s[start + deleted : start + deleted + length]
    )
    if reverse:
        seq, other = rc(seq), rc(other)
    x = [10 + 12 * j for j in range(len(seq))]
    t = {b: [0] * (x[-1] + 12) for b in "ACGT"}
    for j, b in enumerate(other[: len(seq)]):
        t[b][x[j]] = 670
    for j, b in enumerate(seq):
        t[b][x[j]] = 1000
    return dict(
        s=seq, q=[38] * len(seq), x=x, t=t, gene="HBB", dir="R" if reverse else "F"
    )


@pytest.mark.parametrize("insert,deleted", [("GCT", 0), ("TTAG", 2), ("CT", 5)])
def test_mixed_indel_both(insert, deleted):
    start = ref.code[45]
    expected = ref.edit(start, start + deleted, insert)
    result = calls(mixed_read(insert, deleted), mixed_read(insert, deleted, True))
    found = [v for v in result if v.get("g") == expected["g"]]
    assert len(found) == 1
    v = found[0]
    assert v["status"] == "Review"
    assert len(v["mixedIndel"]) == 2 and v["zygosity"]["call"] == "Possible HET"
    assert v["reconstruction"]["alternate"] != v["reconstruction"]["reference"]


def test_background_warning():
    d = trace("A", secondary=("T", 320))
    mate = trace("A", reverse=True, secondary=("T", 320))
    for j in range(55, 96):
        if abs(j - 75) > 2:
            d["t"][next(b for b in "ACGT" if b != d["s"][j])][d["x"][j]] = 280
    v = next(x for x in calls(d, mate) if x["p"] == pos)
    assert v["zygosity"]["reads"][0]["background"] == 0.28
    assert v["status"] == "Review" and v["zygosity"]["call"] == "Indeterminate"


def test_mixed_delins_recheck_requires_matching_alleles():
    for delta in [2, 9]:
        v = calls(
            mixed_read("CT", 5, False, shift=delta),
            mixed_read("CT", 5, True, shift=delta),
        )
        hits = [x for x in v if x.get("mixedIndel") or x.get("mixedDeletion")]
        assert len(hits) == 1 and hits[0]["zygosity"]["call"] == "Possible HET"
    v = calls(mixed_read("CT", 5, False, shift=2), mixed_read("AC", 5, True, shift=2))
    assert not any(
        x["zygosity"]["call"] == "Possible HET"
        for x in v
        if x.get("mixedIndel") or x.get("mixedDeletion")
    )


def test_single_mixed_insertion_and_unshifted_noise():
    v = calls(mixed_read("GCT", 0))
    assert (
        next(x for x in v if x.get("mixedIndel"))["zygosity"]["call"] == "Indeterminate"
    )
    d = trace("A")
    for j in range(75, 125):
        d["t"]["C"][d["x"][j]] = 600
    assert not any(x.get("mixedIndel") or x.get("mixedDeletion") for x in calls(d))


def inspect_site(d, mate=None, mode="Germline", threshold=None):
    result = analysis.inspect(
        ref,
        d,
        analysis.locate(d, [ref]),
        mate,
        analysis.locate(mate, [ref]) if mate else None,
        mode,
        threshold,
    )
    assert not result["variants"]
    return next(c["siteZygosity"] for c in result["cols"] if c["p"] == pos)


@pytest.mark.parametrize("reverse", [False, True])
def test_single_direction_calls(reverse):
    z = inspect_site(trace("A", reverse=reverse))
    assert (
        z["call"] == "Possible HOM REF" and z["dropout"] and z["agreement"] == "single"
    )
    assert z["reads"][0]["ref"] == 1000 and "alt" not in z["reads"][0]
    for primary, secondary, expected in [
        ("T", None, "Possible HOM"),
        ("A", ("T", 650), "Possible HET"),
        ("T", ("A", 620), "Possible HET"),
        ("A", ("T", 180), "Low ALT"),
    ]:
        v = calls(trace(primary, reverse=reverse, secondary=secondary))[0]
        z = v["zygosity"]
        assert v["status"] == "Review"
        assert z["call"] == expected and z["agreement"] == "single" and not z["reason"]


def test_reference_and_somatic_site():
    z = inspect_site(trace("A"), trace("A", reverse=True))
    assert z["call"] == "Possible HOM REF" and z["agreement"] == "concordant"
    for mode in ("Somatic", "RAS"):
        z = inspect_site(trace("A"), mode=mode)
        assert z["call"] == "Not assessed" and z["reads"][0]["state"] == "ref"
        z = calls(trace("A", secondary=("T", 600)), mode=mode)[0]["zygosity"]
        assert z["call"] == "Not assessed" and z["reads"][0]["alt"] == 600
        assert not z["dropout"]


def test_site_filters():
    assert inspect_site(trace("A", quality=18))["reason"] == "quality"
    z = inspect_site(trace("A", secondary=("T", 180)), threshold=0.4)
    assert z["call"] == "Indeterminate" and z["reason"] == "unassigned"
    d = trace("A")
    d["q"][74] = 4
    assert inspect_site(d)["reason"] == "flanks"
    d.update(t={}, x=[])
    assert inspect_site(d)["reason"] == "missing"


def test_single_direction_quality_and_conflicts():
    for d, reason in [
        (trace(quality=18), "quality"),
        (trace(secondary=("A", 90)), "secondary"),
    ]:
        z = calls(d)[0]["zygosity"]
        assert z["call"] == "Indeterminate" and z["reason"] == reason
    d = trace("A", secondary=("T", 600))
    d["t"]["C"][d["x"][75]] = 180
    assert calls(d)[0]["zygosity"]["reason"] == "third"
    assert (
        calls(trace(), trace("A", reverse=True))[0]["zygosity"]["reason"] == "conflict"
    )
    assert calls(trace(), trace())[0]["zygosity"]["reason"] == "sameDirection"
    assert calls(trace("", 3))[0]["zygosity"]["reason"] == "pairRequired"


def test_mate_coverage_ends_are_not_internal_gaps():
    d = trace()
    mate = trace("A", reverse=True)
    om = analysis.locate(mate, [ref])
    del om["mp"][pos]

    def assess():
        return analysis.inspect(ref, d, analysis.locate(d, [ref]), mate, om)[
            "variants"
        ][0]["zygosity"]

    assert assess()["call"] == "Indeterminate"
    om["mp"] = {p: i for p, i in om["mp"].items() if p > pos + 10}
    z = assess()
    assert z["agreement"] == "single" and z["call"] == "Possible HOM"


def test_rejected_weak_signal_retains_reason_without_adding_variant():
    d = trace("A", secondary=("T", 175))
    d["q"][76] = 5
    z = inspect_site(d)
    assert z["call"] == "Indeterminate" and z["reason"] == "flanks"


def test_same_alt_under_noise_and_manual_limit():
    d = trace("A", secondary=("T", 300))
    for j in range(55, 96):
        if abs(j - 75) > 2:
            d["t"][next(b for b in "ACGT" if b != d["s"][j])][d["x"][j]] = 165
    z = next(v for v in calls(d) if v["p"] == pos)["zygosity"]
    assert z["call"] == "Indeterminate" and z["reason"] == "background"
    assert (
        next(v for v in calls(d, threshold=0.4) if v["p"] == pos)["zygosity"]["call"]
        == "Indeterminate"
    )


@pytest.mark.parametrize("primary,minor", [("A", "T"), ("T", "A")])
@pytest.mark.parametrize("reverse", [True, False])
def test_cutoff_controls_both_snv_paths(primary, minor, reverse):
    def check(h, limit=None):
        v = calls(
            trace(primary, reverse=reverse, secondary=(minor, h)), threshold=limit
        )[0]
        assert v["status"] == "Review"
        return v["zygosity"]

    assert check(250)["reason"] == "borderline"
    assert check(349)["reason"] == "borderline"
    assert check(350)["call"] == "Possible HET"
    assert check(350, 0.40)["reason"] == "borderline"
    assert check(300, 0.30)["call"] == "Possible HET"
    assert check(350, 0.40)["reads"][0]["hetLimit"] == 0.40


def test_shape_local_height_and_center():
    for reason, shape in [
        ("shape", [0, 0, 500, 0, 0]),
        ("offset", [0, 0, 0, 300, 500]),
    ]:
        d = trace("A", secondary=("T", 500))
        x = d["x"][75]
        d["t"]["T"][x - 2 : x + 3] = shape
        assert calls(d)[0]["zygosity"]["reason"] == reason
    d = trace("A", secondary=("T", 170))
    x = d["x"][75]
    d["t"]["A"][x - 1 : x + 2] = [200, 340, 200]
    assert calls(d)[0]["zygosity"]["reason"] == "localHeight"
    assert (
        calls(d, trace("A", reverse=True, secondary=("T", 500)))[0]["zygosity"]["call"]
        == "Possible HET"
    )


def test_paired_threshold_and_low_alt_screen():
    d = trace("A", secondary=("T", 420))
    mate = trace("A", reverse=True, secondary=("T", 310))
    assert calls(d, mate)[0]["zygosity"]["reason"] == "borderline"
    assert calls(d, mate, threshold=0.30)[0]["zygosity"]["call"] == "Possible HET"
    assert not calls(trace("A", secondary=("T", 149)))
    assert calls(trace("A", secondary=("T", 150)))[0]["zygosity"]["call"] == "Low ALT"
    for mode in ("RAS", "Somatic"):
        assert (
            calls(trace("A", secondary=("T", 120)), mode=mode)[0]["zygosity"]["call"]
            == "Not assessed"
        )


def test_rounded_low_peak_cannot_trigger_call():
    d = trace("A", secondary=("T", 120))
    d["t"]["A"][d["x"][75]] = 1003
    mate = trace("A", reverse=True, secondary=("T", 500))
    z = calls(d, mate)[0]["zygosity"]
    assert z["call"] == "Indeterminate" and z["reason"] == "secondary"


def test_low_q_mixed_requires_independent_matching_peaks():
    def mixed(rev, height=620, base="T"):
        return trace("A", reverse=rev, secondary=(base, height), quality=10)

    d, mate = mixed(False), mixed(True)
    v = calls(d, mate)[0]
    assert v["status"] == "Review"
    assert v["zygosity"]["call"] == "Possible HET"
    assert v["zygosity"]["agreement"] == "pairedReview"
    for other in (
        None,
        mixed(False),
        mixed(True, 349),
        mixed(True, base="C"),
        trace("A", reverse=True),
    ):
        assert calls(d, other)[0]["zygosity"]["call"] == "Indeterminate"
    assert calls(d, mate, threshold=0.65)[0]["zygosity"]["call"] == "Indeterminate"
    assert calls(d, mate, mode="Somatic")[0]["zygosity"]["call"] == "Not assessed"
    d["t"]["C"][d["x"][75]] = 150
    assert calls(d, mate)[0]["zygosity"]["call"] == "Compatible HET"
    d["t"]["C"][d["x"][75]] = 260
    assert calls(d, mate)[0]["zygosity"]["call"] == "Indeterminate"


def test_broad_minor_needs_a_clear_opposite_peak():
    d = trace("T", secondary=("A", 650), quality=11)
    mate = trace("T", reverse=True, secondary=("A", 630), quality=10)
    for sample, b, i in ((d, "A", 75), (mate, "T", len(mate["s"]) - 76)):
        x = sample["x"][i]
        sample["t"]["T" if b == "A" else "A"][x - 3 : x + 4] = [
            550,
            700,
            900,
            1000,
            900,
            700,
            550,
        ]
        sample["t"][b][x - 5 : x + 6] = [
            710,
            660,
            605,
            610,
            630,
            650,
            630,
            610,
            550,
            420,
            280,
        ]
        z = calls(d, mate)[0]["zygosity"]
        if sample is d:
            assert z["call"] == "Compatible HET" and z["reason"] == "broad"
        else:
            assert z["call"] == "Indeterminate" and z["agreement"] == "channelsOnly"


def test_dominant_review_requires_consistent_clean_evidence():
    d = trace()
    j = 74
    channel = next(b for b in "ACGT" if b != d["s"][j])
    d["t"][channel][d["x"][j] - 1 : d["x"][j] + 2] = [50, 90, 50]
    v = calls(d)[0]
    assert v["zygosity"]["call"] == "Possible HOM" and v["status"] == "Review"
    assert v["zygosity"]["reason"] == "flanks"
    assert calls(d, trace("A", reverse=True))[0]["zygosity"]["call"] == "Indeterminate"
    d["q"][j] = 5
    assert calls(d)[0]["zygosity"]["call"] == "Indeterminate"
    d = trace(secondary=("A", 90))
    mate = trace(reverse=True)
    z = calls(d, mate)[0]["zygosity"]
    assert z["agreement"] == "dominantReview" and z["call"] == "Possible HOM"
    assert calls(d, mate, mode="Somatic")[0]["zygosity"]["call"] == "Not assessed"
    mate = trace(reverse=True, secondary=("A", 90))
    assert calls(d, mate)[0]["zygosity"]["call"] == "Indeterminate"


@pytest.mark.parametrize("reverse", [True, False])
@pytest.mark.parametrize("mixed", [True, False])
def test_clear_snv_with_one_poor_neighbor(reverse, mixed):
    def make(rev):
        d = trace(
            "A" if mixed else "T", reverse=rev, secondary=("T", 600) if mixed else None
        )
        i = len(d["s"]) - 76 if rev else 75
        d["q"][i + 1] = 12
        return d

    for mate in (None, make(not reverse)):
        v = calls(make(reverse), mate)[0]
        assert v["status"] == "Review"
        assert v["zygosity"]["call"] == ("Possible HET" if mixed else "Possible HOM")
        assert v["zygosity"]["reason"] == "flanks"
    d = make(reverse)
    assert (
        calls(d, trace("A", reverse=not reverse))[0]["zygosity"]["call"]
        == "Indeterminate"
    )
    if mixed:
        assert calls(d, threshold=0.65)[0]["zygosity"]["call"] == "Indeterminate"
