"""Descriptive trace QC, independent of allele calls and control labels."""

from statistics import median


def usable_range(q):
    # First and last clean 20-base window, not an assertion about internal gaps.
    n = min(20, len(q))
    if n < 10:
        return None
    good = [int(v >= 20) for v in q]
    total = sum(good[:n])
    edges = []
    for start in range(len(q) - n + 1):
        if start:
            total += good[start + n - 1] - good[start - 1]
        if total >= 0.9 * n:
            edges.append(start)
    return [edges[0] + 1, edges[-1] + n] if edges else None


def artifact(read, signal):
    if not signal or not signal["height"]:
        return None
    x = read["x"][signal["i"]]
    main = signal["height"][0][1]
    for tr in read["t"].values():
        if x < 10 or x + 10 >= len(tr):
            continue
        k = max(range(x - 2, x + 3), key=tr.__getitem__)
        h = tr[k]
        if h <= 0 or h < main * 0.2:
            continue
        if max(tr[k - 1], tr[k + 1]) < 0.15 * h:
            return "spike"
        if min(tr[k - 7 : k + 8]) > 0.55 * h:
            return "broad"
    if signal.get("shift") == 0 and signal["height"][2][1] >= 0.15 * main and main > 0:
        return "channels"


def profile(cols, variants, read, mate):
    span = usable_range(read["q"])
    pairs = conflicts = mixed = clean = 0
    bypos = {col["p"]: col for col in cols}
    for col in cols:
        x, y = col["one"], col["two"]
        if x:
            col["outsideQC"] = not span or not span[0] <= x["i"] + 1 <= span[1]
            if not col["outsideQC"] and x["q"] >= 20 and x["primary"]:
                clean += 1
                mixed += int(x["peak"] and x["ratio"] >= 0.2)
        if (
            x
            and y
            and all(z["q"] >= 25 and z["primary"] and z["ratio"] < 0.12 for z in (x, y))
        ):
            pairs += 1
            conflicts += int(x["b"] != y["b"])
    pair_warning = pairs >= 20 and conflicts >= 3 and conflicts / pairs >= 0.03
    mixture = clean >= 50 and mixed >= 0.15 * clean
    for v in variants:
        col = bypos[v["p"]]
        z = v["zygosity"]
        artifact_flags = set()
        if not (v.get("mixedIndel") or v.get("mixedDeletion")):
            for side, d in [("one", read), ("two", mate)]:
                if d:
                    flag = artifact(d, col[side])
                    if flag:
                        artifact_flags.add(flag)
        v["artifacts"] = sorted(artifact_flags)
        if v["status"] == "No call":
            priority = "Unusable"
        elif artifact_flags or z.get("reason") in (
            "shape",
            "offset",
            "background",
            "third",
        ):
            priority = "Artifact"
        elif (
            v["status"] == "Candidate"
            and z["agreement"] == "concordant"
            and not (col.get("outsideQC") or pair_warning or mixture)
        ):
            priority = "Strong"
        else:
            priority = "Check"
        v["priority"] = priority
        if priority != "Strong" and v["status"] == "Candidate":
            v["status"] = "Review"
    return dict(
        span=span,
        mateSpan=usable_range(mate["q"]) if mate else None,
        paired=pairs,
        conflicts=conflicts,
        pairWarning=pair_warning,
        mixed=mixed,
        clean=clean,
        mixture=mixture,
    )


def similar(ref, p, bank):
    from nomenclature import rc

    q = ref.s[p - 20 : p + 21]
    if len(q) != 41 or set(q) - set("ACGT"):
        raise ValueError("Incomplete window")
    matches = []
    for other in bank.values():
        if other.a["build"] != ref.a["build"] or other.gene == ref.gene:
            continue
        for query in (q, rc(q)):
            # With <=2 mismatches at least one of three disjoint seeds survives.
            for offset in (0, 13, 26):
                seed = query[offset : offset + 13]
                i = other.s.find(seed)
                while i >= 0:
                    start = i - offset
                    part = other.s[start : start + 41]
                    if (
                        len(part) == 41
                        and sum(a != b for a, b in zip(query, part)) <= 2
                    ):
                        matches.append(other.key)
                        break
                    i = other.s.find(seed, i + 1)
                if other.key in matches:
                    break
            if other.key in matches:
                break
    return matches
