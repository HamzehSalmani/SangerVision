from evidence import profile
from collections import Counter

from Bio.Align import PairwiseAligner

from nomenclature import normalize, rc
from zygosity import (
    LOW,
    REVIEW_RATIO,
    WEAK_ALT,
    HET_DEFAULT,
    DIPLOID_MODES,
    assess,
    signal_at,
    trace_pair,
)


def locate(read, refs, chosen="", *, build="hg38", feedback=None):
    if len(read["s"]) < 20 or read["gene"] == "HIDI":
        return None
    hits = []
    for ref in refs:
        if (chosen and ref.key != chosen) or (not chosen and ref.a["build"] != build):
            continue
        for rev, s in enumerate((read["s"], rc(read["s"]))):
            counts = Counter()
            for i in range(0, len(s) - 12, 13):
                j = ref.s.find(s[i : i + 13])
                if j >= 0:
                    counts[j - i] += 1
            if counts:
                o, n = counts.most_common(1)[0]
                hits.append((n, ref.key, rev, o, ref, s))
    if not hits:
        return None
    hits.sort(reverse=True, key=lambda h: (h[0], bool(h[4].a.get("mane"))))
    n, _, rev, o, ref, s = hits[0]
    if n < 2 and not chosen:
        return None
    if not chosen:
        close = [hit[4] for hit in hits if n < 1.2 * hit[0]]
        # Multiple transcripts of one gene must not hide an equally good
        # match to another locus. Prefer MANE only within the same gene.
        if any(candidate.gene != ref.gene for candidate in close) or (
            len({candidate.key for candidate in close}) > 1 and not ref.a.get("mane")
        ):
            if feedback is not None:
                feedback["ambiguous"] = list(
                    dict.fromkeys(candidate.key for candidate in close)
                )
            return None
    st = max(0, o - 150)
    end = min(len(ref.s), o + len(s) + 150)
    al = PairwiseAligner(
        mode="local",
        match_score=2,
        mismatch_score=-4,
        open_gap_score=-7,
        extend_gap_score=-2,
    )
    if end - st > 4500 or len(s) > 4000:
        raise ValueError("Read longer than 4000 bases")
    a = al.align(ref.s[st:end], s)[0]
    if a.score < max(35, len(s) * 0.55):
        if feedback is not None:
            feedback["matchIssue"] = "weak"
        return None
    mp = {}
    edits = []
    last = 0
    start = None
    alt = ""
    for x, y in a.indices.T.tolist():
        p = x + st if x >= 0 else last + 1
        if x >= 0:
            last = p
        if x >= 0 and y >= 0:
            mp[p] = len(s) - y - 1 if rev else y
        if x < 0 or y < 0 or ref.s[p] != s[y]:
            if start is None:
                start = p
            if y >= 0:
                alt += s[y]
        elif start is not None:
            edits.append((start, p, alt))
            start = None
            alt = ""
    return dict(
        key=ref.key,
        rev=rev,
        mp=mp,
        edits=edits,
        identity=round(100 * a.counts().identities / a.shape[1], 1),
    )


def signal(d, m, p):
    i = m["mp"].get(p)
    if i is None:
        return None
    return signal_at(d, m["rev"], i)


def mixed_deletion(ref, d, m):
    return mixed_event(ref, d, m, False)


def shifted_insert(ref, observed, start, step):
    """Fit the shift on held-out downstream peaks before inferring the junction."""
    if len(observed) < 40:
        return None

    def base(j):
        return ref.s[start + step * j]

    fits = []
    for delta in range(-8, 13):
        if not all(
            0 <= start + step * j < len(ref.s) for j in (8 + delta, 39 + delta, 39)
        ):
            continue
        matched = [j for j in range(8, 40) if observed[j] == {base(j), base(j + delta)}]
        fits.append((len(matched), delta, sum(len(observed[j]) == 2 for j in matched)))
    if len(fits) < 2:
        return None
    fits.sort(reverse=True)
    score, delta, dual = fits[0]
    if not delta or score < 30 or dual < 15 or score - fits[1][0] < 6:
        return None
    # The unshifted allele must explain one channel at every junction peak.
    other = []
    for j in range(8):
        obs = observed[j]
        if base(j) not in obs or len(obs) > 2:
            return None
        other.append(next(iter(obs - {base(j)}), base(j)))
    for length in range(max(0, -delta), 9):
        if not all(other[j] == base(j + delta) for j in range(length, 8)):
            continue
        if not length:
            return None
        deleted = length + delta
        l = start if step == 1 else start + 1 - deleted
        alt = "".join(other[:length][::step])
        if l < 0 or l + deleted > len(ref.s) or set(alt) - set("ACGT"):
            return None
        l, h, alt = normalize(ref.s, l, l + deleted, alt)
        if not alt:
            return None
        return dict(p=l, r=h, alt=alt, matched=score + 8, window=40, dual=dual)
    return None


def extended_shift(ref, d, m, mapped, peaks, step, ratios):
    """Review-only second pass for long tandem copies and imbalanced deletions."""
    n = 48
    for i in range(14, len(peaks) - n + 1):
        if (
            len(peaks[i]) != 2
            or sum(v >= 0.23 for v in ratios[i : i + n]) < 12
        ):
            continue
        anchors = Counter(
            mapped[j] + step * (i - j)
            for j in range(i - 14, i)
            if j in mapped and d["q"][j] >= 20 and len(peaks[j]) == 1
        )
        if not anchors:
            continue
        pos, count = anchors.most_common(1)[0]
        if (
            count < 11
            or min(pos, pos + step * (n - 1), pos - 14 * step) < 0
            or max(pos, pos + step * (n - 1), pos - 14 * step) >= len(ref.s)
        ):
            continue
        if any(peaks[i - j] != {ref.s[pos - j * step]} for j in range(1, 7)):
            continue
        positions = [pos + j * step for j in range(n)]
        scores = []
        for delta in range(-60, 61):
            shift = delta * step
            if min(positions) + shift < 0 or max(positions) + shift >= len(ref.s):
                continue
            matches = [
                obs == {ref.s[k], ref.s[k + shift]}
                for obs, k in zip(peaks[i : i + n], positions)
            ]
            dual = sum(ok and len(peaks[i + j]) == 2 for j, ok in enumerate(matches))
            scores.append((sum(matches), delta, dual, matches[0], sum(matches[24:])))
        scores.sort(reverse=True)
        if len(scores) < 2:
            continue
        score, delta, dual, first, tail = scores[0]
        if (
            not first
            or score < 40
            or dual < 17
            or tail < 19
            or score - scores[1][0] < 8
        ):
            continue
        if delta > 0:
            l = pos if step == 1 else pos + 1 - delta
            h = l + delta
            alt = ""
        elif -n <= delta < -8:
            l = h = pos if step == 1 else pos + 1
            alt = ref.s[l + delta : l] if step == 1 else ref.s[l : l - delta]
            if len(alt) != -delta:
                continue
        else:
            continue
        l, h, alt = normalize(ref.s, l, h, alt)
        if min(m["mp"]) <= l <= h <= max(m["mp"]) + 1 and (
            not alt or ref.s[l - len(alt) : l] == alt
        ):
            return dict(
                p=l,
                r=h,
                alt=alt,
                readBase=i + 1,
                matched=score,
                window=n,
                dual=dual,
                extended=True,
            )
    return None


def mixed_event(ref, d, m, include_insert=True, retry_junction=False):
    """Screen for one abrupt, sustained two-register trace. Work in raw
    peak order: the single-sequence alignment can already have gaps here.
    """
    if not d["t"] or not ref.nc:
        return None
    direction = -1 if m["rev"] else 1
    mapped = {i: p for p, i in m["mp"].items()}
    # Compare unordered channel sets, since the higher allele can alternate.
    peaks = []
    sensitive = []
    ratios = []
    comp = str.maketrans("ACGT", "TGCA")
    for x in d["x"]:
        heights = [
            (max(t[x - 2 : x + 3]), b) for b, t in d["t"].items() if 2 <= x < len(t) - 2
        ]
        top = max(heights, default=(0, ""))[0]
        if include_insert:
            sensitive.append(
                {
                    b.translate(comp) if m["rev"] else b
                    for h, b in heights
                    if top and h >= 0.15 * top
                }
            )
            ratios.append(sorted(heights)[-2][0] / top if top else 0)
        peaks.append(
            {
                b.translate(comp) if m["rev"] else b
                for h, b in heights
                if top and h >= 0.23 * top
            }
        )
    window = 32
    for i in range(14, len(peaks) - window + 1):
        if len(peaks[i]) != 2 or len(peaks[i - 1]) != 1:
            continue
        if sum(len(x) == 2 for x in peaks[i : i + window]) < 15:
            continue
        # Infer the junction from the clean flank, not from a single gap.
        anchors = Counter(
            mapped[j] + direction * (i - j)
            for j in range(i - 14, i)
            if j in mapped and d["q"][j] >= 20 and len(peaks[j]) == 1
        )
        if not anchors:
            continue
        start, count = anchors.most_common(1)[0]
        if count < 11:
            continue
        if any(not 0 <= start + direction * j < len(ref.s) for j in (-14, window - 1)):
            continue
        if any(peaks[i - j] != {ref.s[start - direction * j]} for j in range(1, 7)):
            continue
        positions = [start + direction * j for j in range(window)]
        observed = peaks[i : i + window]
        scores = []
        # Opposite shifts compete as decoys. Ambiguous fits remain unresolved.
        for size in range(-60, 61):
            shift = direction * size
            if min(positions) + shift < 0 or max(positions) + shift >= len(ref.s):
                continue
            matches = [
                obs == {ref.s[k], ref.s[k + shift]}
                for k, obs in zip(positions, observed)
            ]
            scores.append(
                (
                    sum(matches),
                    size,
                    matches[0],
                    sum(ok and len(obs) == 2 for ok, obs in zip(matches, observed)),
                )
            )
        scores.sort(reverse=True)
        if len(scores) < 2:
            continue
        score, size, junction, dual = scores[0]
        if include_insert and (
            size <= 0
            or not junction
            or score < 28
            or (retry_junction and size <= 12 and score < window)
        ):
            event = shifted_insert(ref, peaks[i : i + 40], start, direction)
            if event and min(m["mp"]) <= event["p"] <= event["r"] <= max(m["mp"]):
                return dict(**event, readBase=i + 1)
        if not (
            size > 0
            and junction
            and dual >= 15
            and score >= 28
            and score - scores[1][0] >= 5
        ):
            continue
        l = start if direction == 1 else start + 1 - size
        l, h, _ = normalize(ref.s, l, l + size, "")
        if min(m["mp"]) <= l < h <= max(m["mp"]) + 1:
            return dict(
                p=l, r=h, readBase=i + 1, matched=score, window=window, dual=dual
            )
    if include_insert and not retry_junction:
        return extended_shift(ref, d, m, mapped, sensitive, direction, ratios)
    return None


def mixed_shifts(cols):
    # Evidence of a second sequence with shifted register, not phased genotype.
    hits = []
    for side in ["one", "two"]:
        for i in range(14, len(cols) - 44, 10):
            win = [
                j
                for j in range(i, i + 30)
                if cols[j][side]
                and cols[j][side]["ratio"] >= 0.2
                and cols[j][side]["peak"]
            ]
            if len(win) < 8:
                continue
            scores = sorted(
                [
                    (
                        sum(
                            cols[j][side]["minor"] == cols[j + shift]["base"]
                            for j in win
                        ),
                        shift,
                    )
                    for shift in range(-12, 13)
                    if shift
                ],
                reverse=True,
            )
            if scores[0][0] >= 0.78 * len(win) and scores[0][0] - scores[1][0] >= 2:
                if not hits or i - hits[-1][0] >= 30:
                    hits.append((i, scores[0][1]))
    return hits


def inspect(ref, d, m, other=None, om=None, mode="Germline", threshold=None):
    diploid = mode in DIPLOID_MODES
    default = (
        HET_DEFAULT if diploid else LOW if mode in ("Somatic", "RAS") else REVIEW_RATIO
    )
    limit = default if threshold is None else float(threshold)
    if diploid and not REVIEW_RATIO <= limit <= 1:
        raise ValueError("Invalid heterozygote threshold")
    # Keep borderline observations visible even when the HET threshold rises.
    screen = REVIEW_RATIO if diploid else limit
    cols = []
    variants = []
    lo = min(m["mp"])
    hi = max(m["mp"])
    for p in range(lo, hi + 1):
        c, e, region = ref.location(p)
        flank = ref.flank_coordinate(p) if not c else ""
        flank_side = ""
        if ref.nc and ref.ep:
            if p < ref.ep[0]:
                flank_side = "upstream"
            elif p > ref.ep[-1]:
                flank_side = "downstream"
        idx = ref.index.get(p)
        cod = idx // 3 + 1 if idx != None else None
        aa = ref.aa[cod - 1] if cod and ref.aa else ""
        hot = bool(
            (ref.gene in ("KRAS", "NRAS") and cod in (12, 13, 59, 61, 117, 146))
            or (ref.gene == "BRAF" and cod == 600)
        )
        cols.append(
            dict(
                p=p,
                g=ref.gen(p),
                base=ref.s[p],
                c=c,
                e=e,
                region=region,
                flank=flank,
                flankSide=flank_side,
                flankDistance=(ref.ep[0] - p if p < ref.ep[0] else p - ref.ep[-1])
                if flank
                else None,
                utr=(
                    "5′ UTR"
                    if c.startswith("-")
                    else "3′ UTR"
                    if c.startswith("*")
                    else ""
                )
                if region == "Exon"
                else "",
                cod=cod,
                aa=aa,
                hot=hot,
                one=signal(d, m, p),
                two=signal(other, om, p) if om else None,
            )
        )

    def flag(p, r, alt, reason, status):
        if not lo <= p <= hi:
            return
        try:
            h = ref.edit(p, r, alt) if alt != None else {}
        except ValueError:
            h = {}
        variants.append(dict(p=p, r=r, alt=alt, reason=reason, status=status, **h))

    # Group matching forward and reverse hypotheses after 3-prime normalization.
    mixed = {}
    for side, read, alignment in (("one", d, m), ("two", other, om)):
        if not alignment:
            continue
        evidence = mixed_event(ref, read, alignment)
        if evidence and lo <= evidence["p"] <= hi and evidence["r"] <= hi + 1:
            key = (evidence.pop("p"), evidence.pop("r"), evidence.pop("alt", ""))
            mixed.setdefault(key, {})[side] = evidence
    # A short delins can superficially fit a simple deletion on one strand.
    # Retry that junction without supplying the other strand's bases. Replace
    # the simpler hypothesis only if the independent fits agree exactly.
    if len(mixed) == 2:
        simple = next((k for k in mixed if not k[2]), None)
        complex_key = next((k for k in mixed if k[2]), None)
        if simple and complex_key:
            side = next(iter(mixed[simple]))
            sample, alignment = (d, m) if side == "one" else (other, om)
            trial = mixed_event(ref, sample, alignment, retry_junction=True)
            if (
                trial
                and (trial.pop("p"), trial.pop("r"), trial.pop("alt", ""))
                == complex_key
            ):
                mixed[complex_key][side] = trial
                del mixed[simple]

    for (p, r, alt), support in mixed.items():
        reason = (
            ("Possible mixed delins" if r > p else "Possible mixed insertion")
            if alt
            else f"Possible deletion · {r - p} bp"
        )
        flag(p, r, alt, reason, "Review")
        v = variants[-1]
        v["mixedIndel" if alt else "mixedDeletion"] = support
        left, right = ref.s[max(0, p - 10) : p], ref.s[r : r + 10]
        v["reconstruction"] = dict(
            reference=left + ref.s[p:r].ljust(max(r - p, len(alt)), "-") + right,
            alternate=left + alt.ljust(max(r - p, len(alt)), "-") + right,
        )

    mate_span = range(min(om["mp"]), max(om["mp"]) + 1) if om else range(0)
    for col in cols:
        supported = [
            v["b"]
            for v in (col["one"], col["two"])
            if v and v["q"] >= 20 and v["b"] in "ACGT"
        ]
        col["consensus"] = supported[0] if len(set(supported)) == 1 else "N"
        p = col["p"]
        b = col["base"]
        vals = [x for x in (col["one"], col["two"]) if x]
        candidates = set()
        for v in vals:
            if v["peak"] and v["ratio"] >= screen and v["minor"] != b:
                candidates.add(v["minor"])
        # A separate low-ALT screen for covered directions. An explicit threshold overrides it.
        weak = (
            threshold is None
            and diploid
            and col["one"] is not None
            and (p not in mate_span or col["two"] is not None)
            and len({x["minor"] for x in vals}) == 1
            and all(
                v["b"] == b and v["peak"] and WEAK_ALT <= v["ratio"] < REVIEW_RATIO
                for v in vals
            )
        )
        if weak:
            candidates.add(vals[0]["minor"])
        for alt in sorted(candidates):
            concord = len(vals) == 2 and all(
                v["peak"] and v["minor"] == alt and v["ratio"] >= limit and v["b"] == b
                for v in vals
            )
            flag(
                p,
                p + 1,
                alt,
                "Low ALT screen" if weak else "Mixed signal",
                "Candidate"
                if concord and min(v["q"] for v in vals) >= 15
                else "Review",
            )
        if col["hot"] and (
            len(vals) < 2
            or any(v["q"] < 20 for v in vals)
            or len({v["b"] for v in vals}) > 1
        ):
            flag(
                p,
                p + 1,
                None,
                "Hotspot QC",
                "No call" if not any(v["q"] >= 20 for v in vals) else "Review",
            )
        elif (
            len(vals) == 2
            and vals[0]["b"] != vals[1]["b"]
            and vals[0]["b"] == b
            and vals[1]["q"] >= 15
        ):
            if vals[1]["b"] in "ACGT":
                flag(p, p + 1, vals[1]["b"], "Mate conflict", "Review")
    for p, r, alt in m["edits"]:
        region = cols[max(0, p - lo - 2) : r - lo + 2]
        if not region:
            continue
        q = [v["one"]["q"] for v in region if v["one"]]
        simple = r - p == len(alt) == 1
        ok = (
            bool(q)
            and min(q) >= 20
            and om
            and (p, r, alt) in om["edits"]
            and all(x["two"] and x["two"]["q"] >= 20 for x in region)
        )
        reason = "SNV" if simple else "Complex / MNV" if alt and r > p else "Indel"
        if (
            simple
            and region
            and any(
                x["one"] and x["one"]["ratio"] >= limit for x in region if x["p"] == p
            )
        ):
            reason = "Mixed SNV"
            ok = False
        flag(
            p,
            r,
            alt,
            reason,
            "Candidate" if ok else "No call" if q and max(q) < 15 else "Review",
        )
    if om:
        for p, r, alt in om["edits"]:
            if (p, r, alt) not in m["edits"] and r <= hi + 1 and r - p != len(alt):
                flag(p, r, alt, "Mate indel", "Review")
    mixed_columns = set()
    for i, delta in mixed_shifts(cols):
        mixed_columns.update(range(i + lo, i + lo + 30))
        flag(
            i + lo,
            i + lo + 30,
            None,
            "Mixed register ±" + str(abs(delta)) + " bp",
            "Review",
        )
    for (p, r, _), support in mixed.items():
        for col in cols:
            if p - 1 <= col["p"] < r or any(
                col[side] and 0 <= col[side]["i"] + 1 - h["readBase"] < h["window"]
                for side, h in support.items()
            ):
                mixed_columns.add(col["p"])

    unique = {}
    for v in variants:
        col = cols[v["p"] - lo]
        observed = [u for u in (col["one"], col["two"]) if u]
        if (
            v["alt"] is not None
            and v["p"] in mixed_columns
            and not (v.get("mixedDeletion") or v.get("mixedIndel"))
        ):
            v["overlapMixed"] = True
            if v["status"] == "Candidate":
                v["status"] = "Review"
        if col["hot"] and not any(u["q"] >= 20 for u in observed):
            v["status"] = "No call"
        key = v.get("g") or (v["p"], v["r"], v["alt"])
        if key not in unique:
            unique[key] = v
        elif unique[key]["status"] != v["status"]:
            unique[key]["status"] = (
                "No call"
                if "No call" in (v["status"], unique[key]["status"])
                else "Review"
            )
    pairs = [trace_pair(ref, "one", d, m)]
    if om:
        pairs.append(trace_pair(ref, "two", other, om))

    # An uncovered end of the mate is different from an internal gap or a bad trace.
    def covered(p):
        return pairs if p in mate_span else pairs[:1]

    findings = []
    occupied = set()
    for v in unique.values():
        snv = v["r"] - v["p"] == 1 and v["alt"] is not None and len(v["alt"]) == 1
        z = assess(
            ref, v, cols, covered(v["p"]) if snv else pairs, mode, het_limit=limit
        )
        if v["reason"] == "Low ALT screen" and z["call"] != "Low ALT":
            # Keep the specific failed quality check available on click.
            if z["call"] == "Indeterminate":
                cols[v["p"] - lo]["siteZygosity"] = z
            continue
        v["zygosity"] = z
        if v["status"] == "Candidate" and (
            z["agreement"] != "concordant" or z["call"] in ("Low ALT", "Indeterminate")
        ):
            v["status"] = "Review"
        findings.append(v)
        occupied.add(v["p"])
        if v["alt"] is not None:
            occupied.update(range(v["p"], v["r"]))
    # Position evidence is separate from actionable variants and review records.
    for col in cols:
        p = col["p"]
        if p in occupied or "siteZygosity" in col:
            continue
        site = dict(p=p, r=p + 1, alt=None, overlapMixed=p in mixed_columns)
        col["siteZygosity"] = assess(
            ref, site, cols, covered(p), mode, site=True, het_limit=limit
        )
    return dict(
        qc=profile(cols, findings, d, other),
        threshold=limit,
        defaultThreshold=default,
        hetScreen=diploid,
        cols=cols,
        variants=sorted(findings, key=lambda v: v["p"]),
    )
