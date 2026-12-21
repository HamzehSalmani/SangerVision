"""Blind comparison with a user-supplied list of control alleles."""

import csv
import io
import re
from collections import Counter

HEADER = ["File", "Reference", "GenomicHGVS", "Expected"]


def read_table(text):
    if not isinstance(text, str) or not text.strip() or len(text) > 500000:
        raise ValueError("Invalid control table")
    rows = csv.reader(
        io.StringIO(text.lstrip("\ufeff")),
        delimiter="\t" if "\t" in text.partition("\n")[0] else ",",
    )
    header = next(rows, [])
    if header not in (HEADER, HEADER + ["Zygosity", "TranscriptHGVS"]):
        raise ValueError("Invalid control table")
    entries = []
    seen = set()
    for n, row in enumerate(rows, 2):
        if not any(row) or (len(row) >= 4 and not row[2] and not row[3]):
            continue
        if (
            len(row) != len(header)
            or not all(row[:4])
            or (len(row) == 6 and row[4] not in ("", "HET", "HOM"))
            or row[3] not in ("present", "absent")
            or tuple(row[:3]) in seen
        ):
            raise ValueError(f"Invalid control row {n}")
        seen.add(tuple(row[:3]))
        entries.append(row)
    if not 1 <= len(entries) <= 500:
        raise ValueError("Invalid control table")
    return entries


def check(r, result, hgvs, expected):
    if not r or not r.nc or result.get("ref", {}).get("key") != r.key:
        return "reference"
    if not hgvs.startswith(r.nc + ":g."):
        return "format"
    m = re.fullmatch(
        r"(\d{1,9})(?:_(\d{1,9}))?([ACGT]>[ACGT]|del|dup|inv|(?:delins|ins)[ACGT]{1,60})",
        hgvs.split(":g.")[1],
    )
    if not m:
        return "format"
    start, end, change = m.groups()
    start, end = int(start), int(end or start)
    if not r.a["offset"] < start <= end <= r.a["offset"] + len(r.s):
        return "format"
    if change.startswith("ins") and end != start + 1:
        return "format"
    if ">" in change:
        if (
            start != end
            or change[0] == change[2]
            or r.a["dna"][start - 1 - r.a["offset"]] != change[0]
        ):
            return "format"
    elif expected == "absent":
        # Exact absence requires a callable reference position. Do not infer
        # absence of an indel from a lack of a matching name.
        return "unsupported"
    if any(
        v.get("g") == hgvs
        and v.get("syntax")
        and v["status"] != "No call"
        and not v.get("overlapMixed")
        for v in result["variants"]
    ):
        return "flagged"
    cols = {x["g"]: x for x in result["cols"]}
    if start not in cols or end not in cols or end - start > 4000:
        return "coverage"
    if any(v.get("g") == hgvs for v in result["variants"]):
        return "uncertain"
    for j in range(start, end + 1):
        col = cols.get(j)
        if not col or not col["one"] or col["one"]["q"] < 20:
            return "coverage"
        if expected == "absent":
            for k in ("one", "two"):
                x = col[k]
                if (
                    not x
                    or x["q"] < 20
                    or not x["primary"]
                    or x["ratio"] >= 0.12
                    or x["b"] != col["base"]
                ):
                    return "uncertain"
    return "unflagged"


def metrics(rows):
    out = Counter()
    for r in rows:
        flag = r["status"]
        if flag not in ("flagged", "unflagged"):
            out["unresolved"] += 1
            continue
        positive = r["expected"] == "present"
        out[
            ("TP" if positive else "FP")
            if flag == "flagged"
            else ("FN" if positive else "TN")
        ] += 1
        for k in ["genotype", "naming"]:
            if r.get(k) is not None:
                out[k + "Total"] += 1
                out[k + "Correct"] += int(r[k])

    def rate(x, y):
        return round(100 * out[x] / out[y], 1) if out[y] else None

    out["positive"] = out["TP"] + out["FN"]
    out["negative"] = out["TN"] + out["FP"]
    return dict(
        out,
        sensitivity=rate("TP", "positive"),
        specificity=rate("TN", "negative"),
        zygosity=rate("genotypeCorrect", "genotypeTotal"),
        hgvs=rate("namingCorrect", "namingTotal"),
    )


def compare(text, reads, refs, inspect, threshold=None):
    rows = []
    # Keep one trace in memory when the same file has several known sites.
    last_id = None
    result = None
    for name, key, hgvs, expected, *extra in read_table(text):
        details = {}
        hits = [r for r in reads if r["filename"] == name]
        status = "file"
        if len(hits) == 1:
            try:
                if last_id != hits[0]["id"]:
                    result = inspect({"id": hits[0]["id"], "threshold": threshold})
                    last_id = hits[0]["id"]
                status = check(refs.get(key), result, hgvs, expected)
                if status in ("flagged", "unflagged", "uncertain", "coverage"):
                    hit = next(
                        (v for v in result["variants"] if v.get("g") == hgvs), {}
                    )
                    call = hit.get("zygosity", {}).get("call")
                    p = int(re.search(r":g\.(\d+)", hgvs)[1])
                    col = next((x for x in result["cols"] if x.get("g") == p), {})
                    q = (col.get("one") or {}).get("q", -1)
                    details.update(
                        call=call,
                        q=q,
                        band="Q30+"
                        if q >= 30
                        else "Q20–29"
                        if q >= 20
                        else "Q<20"
                        if q >= 0
                        else "—",
                        name=hit.get("c") or hit.get("flankAlias"),
                        flagged=bool(hit),
                    )
                    if expected == "present" and extra:
                        genotype, expected_name = extra
                        if genotype and call in ("Possible HET", "Possible HOM"):
                            details["genotype"] = call == "Possible " + genotype
                        if expected_name and hit:
                            details["naming"] = expected_name in [
                                hit.get("c"),
                                hit.get("flankAlias"),
                            ]
            except ValueError:
                status = "error"
        rows.append(
            dict(
                file=name,
                ref=key,
                hgvs=hgvs,
                expected=expected,
                status=status,
                **details,
            )
        )
    return dict(
        rows=rows,
        metrics=metrics(rows),
        bands={
            k: metrics([r for r in rows if r.get("band") == k])
            for k in ("Q30+", "Q20–29", "Q<20")
        },
        counts=Counter(
            (
                "match"
                if (r["expected"] == "present") == (r["status"] == "flagged")
                else "different"
            )
            if r["status"] in ("flagged", "unflagged")
            else "unresolved"
            for r in rows
        ),
    )
