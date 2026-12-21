"""Reproducible, synthetic software challenge set. No patient data."""

from collections import Counter
import json
from test_zygosity import trace, mixed_read, calls, pos, ref


def challenge():
    for height in [260, 350, 500, 700]:
        for floor in [0, 60, 130, 190, 230, 260]:
            pair = []
            for rev in [False, True]:
                d = trace("A", secondary=("T", height), reverse=rev)
                center = len(d["s"]) - 76 if rev else 75
                for j in range(center - 20, center + 21):
                    if abs(j - center) > 2:
                        b = next(b for b in "ACGT" if b != d["s"][j])
                        d["t"][b][d["x"][j]] = floor
                pair.append(d)
            yield (
                ("isolated" if not floor else "background"),
                pair,
                ref.edit(pos, pos + 1, "T")["g"],
            )
    for delta in [0, 2, 6, 9, 13, 16]:
        for inserted, deleted in [("GCT", 0), ("CT", 5), ("", 7)]:
            p = ref.code[45] + delta
            yield (
                (
                    "deletion"
                    if not inserted
                    else "insertion"
                    if not deleted
                    else "delins"
                ),
                [
                    mixed_read(inserted, deleted, rev, shift=delta)
                    for rev in (False, True)
                ],
                ref.edit(p, p + deleted, inserted)["g"],
            )


def run():
    data = {}
    for kind, pair, expected in challenge():
        counts = data.setdefault(kind, Counter())
        result = calls(*pair)
        v = next((v for v in result if v.get("g") == expected), None)
        counts["cases"] += 1
        counts["exact_flag"] += int(bool(v and v["status"] != "No call"))
        counts["possible_het"] += int(
            bool(v and v["zygosity"]["call"] == "Possible HET")
        )
        counts["other_mixed_events"] += sum(
            bool(x.get("mixedIndel") or x.get("mixedDeletion"))
            and x.get("g") != expected
            for x in result
        )
    return data


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
