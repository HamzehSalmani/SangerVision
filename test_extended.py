import pytest
from test_zygosity import ref, mixed_read, calls, trace
from analysis import mixed_event, locate


@pytest.mark.parametrize("reverse", [False, True])
@pytest.mark.parametrize("length", [13, 21, 28])
def test_long_copy(reverse, length):
    p = ref.code[45]
    alt = ref.s[p - length : p]
    d = mixed_read(alt, 0, reverse)
    event = mixed_event(ref, d, locate(d, [ref]))
    assert event and event["extended"]
    expected = ref.edit(p, p, alt)
    assert ref.edit(event["p"], event["r"], event["alt"])["g"] == expected["g"]


def test_uneven_deletion():
    d = mixed_read("", 15)
    for t in d["t"].values():
        for i, x in enumerate(d["x"]):
            if i % 2 and t[x] == 670:
                t[x] = 180
    e = mixed_event(ref, d, locate(d, [ref]))
    assert e and e["r"] - e["p"] == 15
    for t in d["t"].values():
        for i, x in enumerate(d["x"]):
            if i > 110 and t[x] < 1000:
                t[x] = 0
    assert not mixed_event(ref, d, locate(d, [ref]))


def test_lower_called_peak():
    d = trace("T", secondary=("A", 1200), quality=13)
    assert calls(d)[0]["zygosity"]["call"] == "Compatible HET"
    assert calls(d, mode="Somatic")[0]["zygosity"]["call"] == "Not assessed"
    d["t"]["G"][d["x"][75]] = 450
    assert calls(d)[0]["zygosity"]["call"] == "Indeterminate"
