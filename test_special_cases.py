"""Regression checks for HGVS coordinates on genomic Sanger alignments."""

import os

os.environ["VISION_DB"] = ":memory:"

import pytest
from nomenclature import Ref, normalize, rc
from server import refs

hbb = refs["hg38_NM_000518.5"]


@pytest.mark.parametrize(
    "g,alt,coordinate,genomic",
    [
        (5227172, "T", "-151C>T", "G>A"),
        (5227159, "T", "-138C>T", "G>A"),
        (5227099, "G", "-78A>G", "T>C"),
        (5226929, "A", "92+1G>A", "C>T"),
        (5226820, "A", "93-21G>A", "C>T"),
    ],
)
def test_hbb_reverse_strand(g, alt, coordinate, genomic):
    p = hbb.orient(g - 1)
    edit = hbb.edit(p, p + 1, alt)
    assert edit["syntax"] and edit["g"] == f"NC_000011.10:g.{g}{genomic}"
    if coordinate.startswith("-"):
        assert edit["flankAlias"] == "HBB:c." + coordinate and not edit["c"]
    else:
        assert edit["c"] == "NC_000011.10(NM_000518.5):c." + coordinate
        assert not edit["flankAlias"]
    assert not edit["protein"]


def test_spanning_intron_requires_genomic_context():
    start, end = hbb.code[88], hbb.code[96]
    for l, r, alt, name in [
        (start + 1, end, "", "91_97del"),
        (start, end, "AT", "89_96delinsAT"),
        (end, end, hbb.s[start:end], "89_96dup"),
        (hbb.code[92], hbb.code[92], "TG", "93-1_93insTG"),
        (hbb.code[92] - 1, hbb.code[92] - 1, "ACTC", "93-2_93-1insACTC"),
    ]:
        edit = hbb.edit(l, r, alt)
        assert edit["syntax"] and edit["c"] == "NC_000011.10(NM_000518.5):c." + name
    # A long inserted sequence does not extend the interval into a nearby intron.
    p = hbb.code[93]
    edit = hbb.edit(p, p, "AACC")
    assert edit["c"] == "NM_000518.5:c.93_94insAACC"


def test_boundary_edits():
    first, last = hbb.code[0], hbb.code[-1]
    for l, r, alt, name in [
        (first - 1, first + 1, "", "-1_1del"),
        (first, first, "TCT", "-1_1insTCT"),
        (first, first + 3, "CAT", "1_3inv"),
        (first + 3, first + 3, "ATG", "1_3dup"),
        (last, last + 2, "", "444_*1del"),
    ]:
        edit = hbb.edit(l, r, alt)
        assert edit["syntax"] and edit["c"] == "NM_000518.5:c." + name
    for p, name in [(hbb.ep[0] - 1, "-51_-50del"), (hbb.ep[-1], "*134_*135del")]:
        edit = hbb.edit(p, p + 2, "")
        assert not edit["c"] and edit["flankAlias"] == "HBB:c." + name
        assert edit["syntax"] and edit["g"] and not edit["protein"]


def test_utr_introns():
    ref = refs["hg38_NM_002524.5"]
    seen = set()
    for (_, e), (b, _) in zip(ref.exons, ref.exons[1:]):
        if ref.location(e)[0].startswith(("-", "*")):
            for p in (e + 1, b - 1):
                edit = ref.edit(p, p + 1, "T")
                assert edit["syntax"] and not edit["flankAlias"] and not edit["protein"]
                seen.add(edit["c"])
    assert seen == {
        "NC_000001.11(NM_002524.5):c." + x + "G>T"
        for x in ("-18+1", "-17-1", "*4+1", "*5-1", "*43+1", "*44-1")
    }


@pytest.mark.parametrize("key", sorted(refs))
def test_each_splice_boundary_and_intron_midpoint(key):
    ref = refs[key]
    for i, ((_, end), (start, _)) in enumerate(zip(ref.exons, ref.exons[1:]), 1):
        donor, acceptor = ref.location(end)[0], ref.location(start)[0]
        middle = (start + end) // 2
        assert end < middle < start
        for p in {end + 1, middle, middle + 1, start - 1}:
            if p >= start:
                continue
            label = f"{donor}+{p - end}" if p <= middle else f"{acceptor}-{start - p}"
            assert ref.location(p) == (label, i, "Intron")
            assert ref.orient(ref.gen(p) - 1) == p
            assert not ref.flank_coordinate(p)


@pytest.mark.parametrize("strand", ["+", "-"])
def test_non_coding_transcript_and_vcf_roundtrip(strand):
    sequence = "GACTAGTGTTACTACGGTCGAT"
    ref = Ref(
        dict(
            build="hg38",
            chrom="chr1",
            tx="NR_000001.1",
            gene="TEST",
            strand=strand,
            offset=100,
            cds=[0, 0],
            exons=[[102, 106], [116, 120]],
            dna=sequence if strand == "+" else rc(sequence),
        )
    )
    assert ref.location(2)[0] == "1" and ref.location(19)[0] == "8"
    assert ref.edit(6, 7, "A")["c"] == "NC_000001.11(NR_000001.1):n.4+1T>A"
    assert not ref.edit(1, 2, "G")["flankAlias"]
    for l in range(2, 18):
        for width, alt in [(1, ""), (2, ""), (0, "AG"), (0, "C"), (3, "AC"), (2, "CG")]:
            r = l + width
            if sequence[l:r] == alt:
                continue
            result = ref.edit(l, r, alt)
            assert result["syntax"] and not result["protein"]
            dna = ref.a["dna"]
            _, pos, before, after = result["vcf"]
            x = pos - 101
            assert dna[x : x + len(before)] == before
            expected = sequence[:l] + alt + sequence[r:]
            assert dna[:x] + after + dna[x + len(before) :] == (
                expected if strand == "+" else rc(expected)
            )
            norm = normalize(sequence, l, r, alt)
            assert normalize(sequence, *norm) == norm


def test_gjb2_repeated_base_on_reverse_strand():
    ref = refs["hg38_NM_004004.6"]
    for g in range(20189547, 20189553):
        p = ref.orient(g - 1)
        edit = ref.edit(p, p + 1, "")
        assert edit["syntax"] and edit["c"] == "NM_004004.6:c.35del"
        # HGVS shifts 3' on each strand independently. VCF shifts left.
        assert edit["g"] == "NC_000013.11:g.20189552del"
        assert edit["vcf"] == ["chr13", 20189546, "AC", "A"]
