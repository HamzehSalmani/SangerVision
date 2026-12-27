"""Conservative, review-only interpretation of human Sanger traces."""

from statistics import median

from nomenclature import normalize, rc

# Screening cutoffs, not validated limits of detection or allele fractions.
LOW = 0.12
REVIEW_RATIO = 0.25
WEAK_ALT = 0.15
HET_DEFAULT = 0.35
DIPLOID_MODES = ("Germline", "HBB", "Family")
FLANK = 6
AUTOSOMES = {f"chr{i}" for i in range(1, 23)}


def signal_at(d, reverse, i):
    c = rc(d["s"][i]) if reverse else d["s"][i]
    info = dict(
        i=i, b=c, q=d["q"][i], ratio=0, minor="", height=[], peak=False, primary=False
    )
    if not d["t"]:
        return info
    x = d["x"][i]
    if x < 6 or any(x + 6 >= len(t) for t in d["t"].values()):
        return info
    v = sorted(
        [
            (max(t[x - 2 : x + 3]), rc(b) if reverse else b, b)
            for b, t in d["t"].items()
        ],
        reverse=True,
    )

    def centered(row):
        h, _, k = row
        tr = d["t"][k]
        return (
            h > 0
            and h == max(tr[x - 5 : x + 6])
            and max(tr[x - 5], tr[x + 5]) < 0.82 * h
        )

    top, minor = v[:2]
    ratio = round(minor[0] / max(1, top[0]), 3)
    if ratio >= LOW:
        # Compare contiguous widths at half maximum in raw trace samples.
        def profile(row):
            h, _, channel = row
            tr = d["t"][channel]
            center = min(range(x - 2, x + 3), key=lambda j: (-tr[j], abs(j - x)))
            left = right = center
            while left > x - 5 and tr[left - 1] * 2 >= h:
                left -= 1
            while right < x + 5 and tr[right + 1] * 2 >= h:
                right += 1
            return center, right - left + 1

        main, w1 = profile(top)
        second, w2 = profile(minor)
        info.update(shift=abs(main - second), widths=[w1, w2])
        if not centered(minor):
            tr = d["t"][minor[2]]
            info["broadMinor"] = (
                w2 >= 8
                and tr[second - 1] < minor[0] > tr[second + 1]
                and min(tr[x - 5], tr[x + 5]) < 0.82 * minor[0]
            )
    info.update(
        height=[[u, n] for n, u, _ in v],
        minor=minor[1],
        ratio=ratio,
        primary=centered(top) and top[1] == c,
        peak=centered(minor) and top[1] == c,
        centeredPair=centered(top) and centered(minor),
    )
    return info


def clean(peak):
    return (
        peak["q"] >= 20
        and peak["primary"]
        and peak["ratio"] < LOW
        and not (peak["peak"] and peak["ratio"] >= 0.05)
    )


def stable_heights(peaks):
    heights = [peak["height"][0][1] for peak in peaks]
    return min(heights) >= 0.2 * median(heights)


def single_base(ref, alt, peak, evidence, single):
    if not peak or not peak["height"]:
        evidence["reason"] = "missing"
        return "missing"
    heights = dict(peak["height"])
    evidence.update(ref=heights[ref], refBase=ref, q=peak["q"])
    if alt:
        evidence.update(alt=heights[alt], altBase=alt)
    elif peak["b"] != ref or peak["ratio"] >= 0.05:
        # Describe an unassigned channel without converting it into a variant.
        channel = next(base for base, _ in peak["height"] if base != ref)
        evidence.update(otherBase=channel, otherHeight=heights[channel])
    if peak["q"] < (20 if single else 15):
        evidence["reason"] = "quality"
    elif not peak["primary"]:
        evidence["reason"] = "primary"
    elif clean(peak):
        if peak["b"] == ref:
            return "ref"
        if peak["b"] == alt:
            return "alt"
        evidence["reason"] = "different"
        return "other"
    elif peak["height"][2][1] >= LOW * peak["height"][0][1]:
        evidence["reason"] = "third"
    elif not peak["peak"] or peak["ratio"] < LOW:
        evidence["reason"] = "quality" if peak["q"] < 20 else "secondary"
    elif not alt:
        evidence["reason"] = "unassigned"
    elif {peak["b"], peak["minor"]} != {ref, alt}:
        evidence["reason"] = "different"
    elif peak["ratio"] >= REVIEW_RATIO:
        return "both"
    elif peak["b"] == ref and peak["q"] >= 20:
        return "weak"
    else:
        evidence["reason"] = "quality" if peak["q"] < 20 else "weakRef"
    return "noise"


def site_evidence(cols, offset, side, m, alt, row, single, het_limit, *, review=False):
    col = cols[offset]
    peak = col[side]
    state = single_base(col["base"], alt, peak, row, single)
    if peak and peak["height"]:
        row.update(local_background(cols, offset, side))
    if het_limit and alt and peak and peak["height"] and peak["height"][0][1]:
        row.update(
            peakRatio=peak["height"][1][1] / peak["height"][0][1], hetLimit=het_limit
        )
    if state not in ("alt", "ref", "both", "weak"):
        return state
    if state in ("both", "weak"):
        if single and "noiseLimit" not in row:
            row["reason"] = "short"
            return "noise"
        if peak["ratio"] <= row.get("noiseLimit", 0):
            row.update(backgroundWarning=True, reason="background")
            return "noise"
    around = []
    for j in (-2, -1, 1, 2):
        neighbor = cols[offset + j][side] if 0 <= offset + j < len(cols) else None
        if not neighbor or neighbor["i"] != peak["i"] + j * (-1 if m["rev"] else 1):
            row["reason"] = "gap"
            return "missing"
        around.append(neighbor)
    if review:
        # Only relax the neighboring-base veto, never the central signal checks.
        if (
            state not in ("alt", "both")
            or peak["q"] < 20
            or row.get("background", 1) >= LOW
            or not all(any(clean(x) for x in half) for half in (around[:2], around[2:]))
            or not all(
                x["height"]
                and x["primary"]
                and x["q"] >= 10
                and x["ratio"] < REVIEW_RATIO
                for x in around
            )
            or (
                state == "both"
                and (
                    peak["shift"] > 1
                    or peak["height"][1][1] < 0.20 * row["medianHeight"]
                )
            )
        ):
            return "noise"
    elif not all(clean(x) for x in around):
        row["reason"] = "flanks"
        return "noise"
    if not stable_heights([peak, *around]):
        row["reason"] = "height"
        return "noise"
    if het_limit and state in ("both", "weak"):
        ratio = row["peakRatio"]
        baseline = row.get("medianHeight") or median(x["height"][0][1] for x in around)
        relative = peak["height"][1][1] / max(1, baseline)
        w1, w2 = peak["widths"]
        row.update(
            relativeHeight=round(relative, 3), shift=peak["shift"], widths=[w1, w2]
        )
        if peak["shift"] > (1 if single else 2):
            row["reason"] = "offset"
        elif min(w1, w2) < 2 or max(w1, w2) > 2 * min(w1, w2):
            row["reason"] = "shape"
        elif state == "both" and relative < (0.20 if single else 0.12):
            row["reason"] = "localHeight"
        elif state == "both" and ratio < het_limit:
            row["reason"] = "borderline"
        elif state == "weak" and ratio < WEAK_ALT:
            row["reason"] = "secondary"
        if row.get("reason"):
            return "noise"
    if state == "weak" and max(x["ratio"] for x in around) * 2 >= peak["ratio"]:
        row["reason"] = "background"
        return "noise"
    return state


def junction(ref, edit, d, m, evidence):
    """Use actual peaks spanning the junction, including unaligned inserted bases.
    No peak is expected at a deleted reference column.
    """
    start, end, alt = edit
    step = -1 if m["rev"] else 1
    left = m["mp"].get(start - FLANK)
    right = m["mp"].get(end + FLANK - 1)
    if left is None or right is None or not d["t"]:
        return "missing"
    expected = ref.s[start - FLANK : start] + alt + ref.s[end : end + FLANK]
    if (right - left) * step + 1 != len(expected):
        return "other"
    peaks = [signal_at(d, m["rev"], i) for i in range(left, right + step, step)]
    if "".join(x["b"] for x in peaks) != expected:
        return "other"
    evidence["q"] = min(x["q"] for x in peaks)
    if (
        not alt
        and end > start
        and evidence["q"] >= 25
        and all(
            x["height"] and x["height"][0][0] == x["b"] and x["ratio"] < 0.35
            for x in peaks
        )
        and stable_heights(peaks)
    ):
        evidence["dominantDeletion"] = True
    return "alt" if all(clean(x) for x in peaks) and stable_heights(peaks) else "noise"


def local_background(cols, offset, side):
    neighbors = [
        cols[j][side]
        for j in range(max(0, offset - 20), min(len(cols), offset + 21))
        if abs(j - offset) > 2
    ]
    usable = [
        x for x in neighbors if x and x["height"] and x["primary"] and x["q"] >= 15
    ]
    ratios = [x["ratio"] for x in usable]
    if len(ratios) < 12:
        return {}
    baseline = median(ratios)
    mad = median(abs(r - baseline) for r in ratios)
    return dict(
        medianHeight=median(x["height"][0][1] for x in usable),
        background=round(baseline, 3),
        samples=len(ratios),
        noiseLimit=round(max(2 * baseline, baseline + 4 * mad), 3),
    )


def paired_pattern(cols, offset, pairs, rows, ref, alt, limit):
    """Recheck matching mixed channels independently of base-call Q, for review only."""
    checked = []
    if not any((cols[offset][side] or {}).get("peak") for side, *_ in pairs):
        return None
    for (side, _, m, _), row in zip(pairs, rows):
        peak = cols[offset][side]
        if (
            not peak
            or not peak["primary"]
            or not (peak["peak"] or peak.get("broadMinor"))
            or peak["q"] < 0
        ):
            return None
        if {peak["b"], peak["minor"]} != {ref, alt} or row["peakRatio"] < limit:
            return None
        if peak["ratio"] <= row.get("noiseLimit", 1) or peak["shift"] > 2:
            return None
        widths = peak["widths"]
        if min(widths) < 2 or max(widths) > 2 * min(widths):
            return None
        relative = peak["height"][1][1] / max(1, row["medianHeight"])
        third = peak["height"][2][1] / peak["height"][0][1]
        if relative < LOW or third >= 0.2:
            return None
        around = []
        for j in (-2, -1, 1, 2):
            if not 0 <= offset + j < len(cols):
                return None
            neighbor = cols[offset + j][side]
            if (
                not neighbor
                or not neighbor["height"]
                or neighbor["i"] != peak["i"] + j * (-1 if m["rev"] else 1)
            ):
                return None
            around.append(neighbor)
        if not stable_heights([peak, *around]) or not all(
            any(clean(x) for x in half) for half in (around[:2], around[2:])
        ):
            return None
        warning = (
            "broad"
            if not peak["peak"]
            else "third"
            if third >= LOW
            else "flanks"
            if not all(map(clean, around))
            else "quality"
            if peak["q"] < 15
            else None
        )
        checked.append(
            dict(
                row,
                state="both",
                reason=warning,
                relativeHeight=round(relative, 3),
                widths=widths,
                shift=peak["shift"],
            )
        )
    return checked


def dominant_review(cols, offset, pairs, rows, ref, alt):
    """Review-only rescue of clean centers with minor flank artifacts."""
    centers = []
    for (side, _, mapping, _), row in zip(pairs, rows):
        if row.get("reason") not in (None, "flanks", "secondary"):
            return None
        peak = cols[offset][side]
        if not peak or not peak["primary"] or peak["q"] < 25 or peak["ratio"] >= LOW:
            return None
        around = []
        for j in (-2, -1, 1, 2):
            if not 0 <= offset + j < len(cols):
                return None
            x = cols[offset + j][side]
            if (
                not x
                or x["i"] != peak["i"] + j * (-1 if mapping["rev"] else 1)
                or not x["primary"]
                or x["q"] < 20
                or x["ratio"] >= LOW
            ):
                return None
            around.append(x)
        if not stable_heights([peak, *around]):
            return None
        centers.append(peak)
    # Never dismiss a reproducible secondary peak or infer HOM from one noisy center.
    if not any(clean(x) for x in centers) or len({x["b"] for x in centers}) != 1:
        return None
    base = centers[0]["b"]
    if base != (alt or ref):
        return None
    return "ref" if base == ref else "alt"


def assess(ref, v, cols, pairs, mode, *, site=False, het_limit=HET_DEFAULT):
    """Interpret a finding, or evaluate a selected reference column without creating a finding."""
    p, r, alt = v["p"], v["r"], v["alt"]
    rows = []
    eligible = mode in DIPLOID_MODES and ref.a["chrom"] in AUTOSOMES
    snv = alt is not None and len(alt) == r - p == 1
    support = v.get("mixedDeletion") or v.get("mixedIndel")
    single = len(pairs) == 1
    offset = p - cols[0]["p"]
    reason = None
    if v.get("overlapMixed"):
        reason = "overlap"
    elif v.get("status") == "No call":
        reason = "noCall"
    elif not site and alt is None:
        reason = "qc"
    elif (
        (not site and not v.get("syntax"))
        or ref.s[p] not in "ACGT"
        or (snv and alt not in "ACGT")
    ):
        reason = "unverified"
    for side, d, m, edits in pairs:
        peak = cols[offset][side]
        row = dict(direction=d.get("dir") or ("RC" if m["rev"] else "→"))
        state = "missing"
        if support:
            if side in support:
                state = "mixed"
        elif (
            (snv or site or v.get("reason") == "Hotspot QC")
            and ref.s[p] in "ACGT"
            and (not snv or alt in "ACGT")
        ):
            state = site_evidence(
                cols, offset, side, m, alt, row, single, het_limit if eligible else None
            )
        elif not reason:
            edit = edits.get(normalize(ref.s, p, r, alt))
            if edit:
                state = junction(ref, edit, d, m, row)
            elif peak and peak["height"]:
                state = "other"
        if state in ("noise", "other", "missing") and "reason" not in row:
            row["reason"] = {
                "noise": "junction",
                "other": "different",
                "missing": "missing",
            }[state]
        row["state"] = state
        rows.append(row)

    if (
        single
        and eligible
        and not reason
        and support
        and support.get("one", {}).get("extended")
    ):
        return dict(
            call="Compatible HET",
            agreement="single",
            reads=rows,
            reason="pairRequired",
            dropout=False,
        )
    if (
        single
        and eligible
        and not reason
        and not support
        and not v.get("overlapMixed")
        and rows[0].get("dominantDeletion")
    ):
        return dict(
            call="Possible HOM",
            agreement="single",
            reads=[dict(rows[0], state="alt")],
            reason="pairRequired",
            dropout=True,
        )
    # A base caller may choose the lower of two well-centered peaks.
    # This is a review flag, never an accepted call or a somatic genotype.
    if (
        single
        and snv
        and eligible
        and not reason
        and not support
        and rows[0].get("reason") in ("quality", "primary")
    ):
        pk = cols[offset]["one"]
        row = rows[0]
        if (
            pk
            and pk.get("centeredPair")
            and pk["b"] == alt
            and pk["minor"] == alt
            and pk["height"][0][0] == ref.s[p]
            and pk["q"] >= 12
            and row.get("peakRatio", 0) >= max(0.5, het_limit or 0)
            and pk["shift"] <= 1
            and min(pk["widths"]) >= 2
            and max(pk["widths"]) <= 2 * min(pk["widths"])
            and pk["height"][2][1] < LOW * pk["height"][0][1]
            and row.get("noiseLimit", 1) < 0.20
            and pk["height"][1][1] >= 0.25 * row["medianHeight"]
            and 2 <= offset < len(cols) - 2
        ):
            neighbors = [cols[offset + j]["one"] for j in (-2, -1, 1, 2)]
            if all(
                x
                and x["primary"]
                and x["q"] >= 15
                and x["ratio"] < LOW
                and x["i"] == pk["i"] + j * (-1 if pairs[0][2]["rev"] else 1)
                for j, x in zip((-2, -1, 1, 2), neighbors)
            ) and stable_heights([pk, *neighbors]):
                return dict(
                    call="Compatible HET",
                    agreement="single",
                    reads=[dict(row, state="both")],
                    reason=row["reason"],
                    dropout=False,
                )
    states = [x["state"] for x in rows]
    if single:
        agreement = "single"
    elif pairs[0][2]["rev"] == pairs[1][2]["rev"]:
        agreement = "insufficient"
        reason = reason or "sameDirection"
    elif any(x in ("noise", "missing") for x in states):
        agreement = "insufficient"
    elif states[0] != states[1] or states[0] == "other":
        agreement = "discordant"
        reason = reason or "conflict"
    else:
        agreement = "concordant"
    if (
        eligible
        and snv
        and not reason
        and not support
        and alt != ref.s[p]
        and any(row.get("reason") == "flanks" for row in rows)
        and all(row.get("reason") in (None, "flanks") for row in rows)
    ):
        checked = []
        for original, (side, _, m, _) in zip(rows, pairs):
            row = dict(direction=original["direction"])
            state = site_evidence(
                cols, offset, side, m, alt, row, single, het_limit, review=True
            )
            if state not in ("both", "alt"):
                break
            if original.get("reason"):
                row["reason"] = "flanks"
            checked.append(dict(row, state=state))
        if len(checked) == len(rows) and len({row["state"] for row in checked}) == 1:
            mixed = checked[0]["state"] == "both"
            return dict(
                call="Possible HET" if mixed else "Possible HOM",
                agreement="single"
                if single
                else "pairedReview"
                if mixed
                else "dominantReview",
                reads=checked,
                reason="flanks",
                dropout=not mixed,
            )
    if (
        eligible
        and snv
        and not support
        and not reason
        and len(rows) == 2
        and agreement == "insufficient"
        and het_limit
        and alt != ref.s[p]
    ):
        checked = paired_pattern(cols, offset, pairs, rows, ref.s[p], alt, het_limit)
        if checked:
            warning = next(
                (
                    x["reason"]
                    for x in checked
                    if x["reason"] in ("third", "flanks", "broad")
                ),
                None,
            )
            return dict(
                call="Compatible HET" if warning else "Possible HET",
                agreement="pairedReview",
                reads=checked,
                reason=warning or "quality",
                dropout=False,
            )
        if all(
            (pk := cols[offset][side])
            and {b for b, h in pk["height"][:2]} == {ref.s[p], alt}
            and row.get("peakRatio", 0) >= het_limit
            for (side, *_), row in zip(pairs, rows)
        ):
            agreement = "channelsOnly"
    if (
        eligible
        and not reason
        and (site or snv)
        and not support
        and (agreement == "insufficient" or (single and states == ["noise"]))
    ):
        dominant = dominant_review(cols, offset, pairs, rows, ref.s[p], alt)
        if dominant:
            return dict(
                call="Possible HOM REF" if dominant == "ref" else "Possible HOM",
                agreement="single" if single else "dominantReview",
                reads=[dict(row, state=dominant) for row in rows],
                reason=next(row["reason"] for row in rows if row.get("reason")),
                dropout=True,
            )
    if not reason:
        if single and not (site or snv):
            reason = "pairRequired"
        elif all(state == "ref" for state in states) and not site:
            reason = "noAlt"
        elif agreement in ("insufficient", "channelsOnly") or states[0] in (
            "noise",
            "missing",
            "other",
        ):
            reason = next(row["reason"] for row in rows if row.get("reason"))
    call = "Indeterminate"
    if not eligible:
        call = "Not assessed"
    elif not reason:
        call = {
            "ref": "Possible HOM REF",
            "alt": "Possible HOM",
            "both": "Possible HET",
            "mixed": "Possible HET",
            "weak": "Low ALT",
        }[states[0]]
    return dict(
        call=call,
        agreement=agreement,
        reads=rows,
        reason=reason,
        dropout=eligible
        and (
            call == "Possible HOM REF"
            or ("alt" in states and not v.get("overlapMixed") and bool(v.get("syntax")))
        ),
    )


def trace_pair(ref, side, d, m):
    edits = {}
    for edit in m["edits"]:
        try:
            edits[normalize(ref.s, *edit)] = edit
        except ValueError:
            continue
    return side, d, m, edits
