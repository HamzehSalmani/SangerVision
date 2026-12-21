"""All internal edits use half-open coordinates in the transcript-oriented genomic window."""

from bisect import bisect_left

from Bio.Seq import Seq
from Bio.SeqUtils import seq3
from mutalyzer_hgvs_parser import parse


def rc(s):
    return str(Seq(s).reverse_complement())


versions = {
    "hg38": [
        11,
        12,
        12,
        12,
        10,
        12,
        14,
        11,
        12,
        11,
        10,
        12,
        11,
        9,
        10,
        10,
        11,
        10,
        10,
        11,
        9,
        11,
        11,
        10,
    ],
    "hg19": [
        10,
        11,
        11,
        11,
        9,
        11,
        13,
        10,
        11,
        10,
        9,
        11,
        10,
        8,
        9,
        9,
        10,
        9,
        9,
        10,
        8,
        10,
        10,
        9,
    ],
}


def normalize(seq, l, r, alt):
    while l < r and alt and seq[l] == alt[0]:
        l += 1
        alt = alt[1:]
    while l < r and alt and seq[r - 1] == alt[-1]:
        r -= 1
        alt = alt[:-1]
    if l == r and not alt:
        raise ValueError("No change")
    while r < len(seq) and (alt + seq[r])[0] == seq[l]:
        alt = (alt + seq[r])[1:]
        l += 1
        r += 1
    return l, r, alt


def describe(seq, l, r, alt, label):
    def span(i, j):
        return label(i) if j == i + 1 else label(i) + "_" + label(j - 1)

    if r == l:
        if l >= len(alt) and seq[l - len(alt) : l] == alt:
            return span(l - len(alt), l) + "dup"
        if not l or l >= len(seq):
            raise ValueError("Insertion outside reference")
        return label(l - 1) + "_" + label(l) + "ins" + alt
    if not alt:
        return span(l, r) + "del"
    if len(alt) == r - l == 1:
        return label(l) + seq[l] + ">" + alt
    if r - l > 1 and rc(seq[l:r]) == alt:
        return span(l, r) + "inv"
    return span(l, r) + "delins" + alt


class Ref:
    def __init__(self, a):
        self.a = a
        self.neg = a["strand"] == "-"
        self.s = rc(a["dna"]) if self.neg else a["dna"]
        self.tx = a["tx"]
        self.gene = a["gene"]
        self.key = a["build"] + "_" + self.tx
        self.nc = ""
        if a["build"] in versions:
            ch = a["chrom"][3:]
            n = {"X": 23, "Y": 24}.get(ch) or int(ch)
            self.nc = f"NC_{n:06d}.{versions[a['build']][n - 1]}"
        self.exons = []
        self.ep = []
        self.code = []
        for i, j in a["exons"][::-1] if self.neg else a["exons"]:
            st, en = sorted([self.orient(i), self.orient(j - 1)])
            self.exons.append((st, en))
            for p in range(st, en + 1):
                self.ep.append(p)
                if a["cds"][0] <= self.gen(p) - 1 < a["cds"][1]:
                    self.code.append(p)
        self.start = self.ep.index(self.code[0]) if self.code else 0
        self.index = {v: i for i, v in enumerate(self.code)}
        self.cds = "".join(self.s[i] for i in self.code)
        self.aa = (
            str(Seq(self.cds).translate())
            if self.cds and len(self.cds) % 3 == 0
            else ""
        )

    def orient(self, g):
        p = g - self.a["offset"]
        return len(self.s) - 1 - p if self.neg else p

    def gen(self, p):
        return self.a["offset"] + (len(self.s) - p if self.neg else p + 1)

    def location(self, p):
        if not self.ep or p < self.ep[0] or p > self.ep[-1]:
            return "", None, ""
        i = bisect_left(self.ep, p)
        if i > 0 and p - self.ep[i - 1] <= self.ep[i] - p:
            i -= 1
        shift = p - self.ep[i]
        n = i - self.start
        v = str(n + 1) if n >= 0 else str(n)
        if self.code and n >= len(self.code):
            v = "*" + str(n - len(self.code) + 1)
        e = next(j for j, (_, end) in enumerate(self.exons, 1) if p <= end)
        return (
            v + (f"{shift:+d}" if shift else ""),
            e - 1 if shift else e,
            "Intron" if shift else "Exon",
        )

    def flank_coordinate(self, p):
        """Extend spliced UTR numbering beyond the transcript for lookup only.

        A flanking base is absent from the transcript accession. Its authoritative
        HGVS description stays genomic, even when a familiar c. alias exists.
        """
        if not self.nc or not self.code or not 0 <= p < len(self.s):
            return ""
        if p < self.ep[0]:
            return str(p - self.ep[0] - self.start)
        if p > self.ep[-1]:
            utr3 = len(self.ep) - self.start - len(self.code)
            return "*" + str(utr3 + p - self.ep[-1])
        return ""

    def protein(self, l, r, alt):
        if not self.aa or self.aa[-1] != "*" or "*" in self.aa[:-1]:
            return ""
        if l not in self.index or (l == r and l - 1 not in self.index):
            return ""
        i = self.index[l]
        if r > l and self.index.get(r - 1) != i + r - l - 1:
            return ""
        if any(
            l <= a < r or l <= b < r or (l == r and l in [a, b + 1])
            for a, b in self.exons
            if a > self.code[0] or b < self.code[-1]
        ):
            return "p.?"
        d = self.cds[:i] + alt + self.cds[i + r - l :]
        new = (
            str(Seq(d[: len(d) // 3 * 3]).translate()).split("*")[0] + "*"
            if "*" in str(Seq(d[: len(d) // 3 * 3]).translate())
            else str(Seq(d[: len(d) // 3 * 3]).translate())
        )
        old = self.aa
        if new == old:
            return (
                f"p.({seq3(old[i // 3])}{i // 3 + 1}=)"
                if len(alt) == r - l == 1
                else "p.(=)"
            )
        a = next(
            (j for j, (u, v) in enumerate(zip(old, new)) if u != v),
            min(len(new), len(old)),
        )
        if a == 0 or a >= min(len(old), len(new)) or old[a] == "*":
            return "p.?"

        def pos(j):
            return seq3(old[j]) + str(j + 1)

        if new[a] == "*":
            return "p.(" + pos(a) + "Ter)"
        if len(d) % 3:
            return (
                "p.("
                + pos(a)
                + seq3(new[a])
                + "fsTer"
                + (str(len(new) - a) if new.endswith("*") else "?")
                + ")"
            )
        b, c = len(old), len(new)
        while b > a and c > a and old[b - 1] == new[c - 1]:
            b -= 1
            c -= 1
        text = pos(a) + (("_" + pos(b - 1)) if b > a + 1 else "")
        if b == a:
            if a >= c - a and old[a - (c - a) : a] == new[a:c]:
                text = (
                    pos(a - (c - a)) + ("_" + pos(a - 1) if c - a > 1 else "") + "dup"
                )
            else:
                text = pos(a - 1) + "_" + pos(a) + "ins" + seq3(new[a:c])
        elif c == a:
            text += "del"
        else:
            text += ("" if b == c == a + 1 else "delins") + seq3(new[a:c])
        return "p.(" + text + ")"

    def edit(self, l, r, alt):
        if not (0 <= l <= r <= len(self.s)) or set(alt + self.s[l:r]) - set("ACGT"):
            raise ValueError("Invalid allele")
        if not self.nc:
            return dict(
                g="",
                c="",
                protein="",
                syntax=False,
                vcf=None,
                local=f"{l + 1}..{r} {self.s[l:r] or '-'} > {alt or '-'}",
            )
        n = len(self.s)
        x, y, z = (n - r, n - l, rc(alt)) if self.neg else (l, r, alt)
        dna = self.a["dna"]
        x, y, z = normalize(dna, x, y, z)
        g = (
            self.nc
            + ":g."
            + describe(dna, x, y, z, lambda p: str(self.a["offset"] + p + 1))
        )
        l, r, alt = normalize(self.s, l, r, alt)
        c = protein = equivalent = flank_alias = ""

        def label(p):
            val = self.location(p)[0]
            if not val:
                raise ValueError("Outside transcript")
            return val

        try:
            tail = describe(self.s, l, r, alt, label)
            # Two exonic endpoints can enclose a whole intron. Check the
            # normalized interval, duplicated source or insertion anchors.
            if l < r:
                first, last = l, r - 1
            elif tail.endswith("dup"):
                first, last = l - len(alt), l - 1
            else:
                first, last = l - 1, l
            tx = self.tx
            if not any(a <= first <= last <= b for a, b in self.exons):
                tx = self.nc + "(" + self.tx + ")"
            c = tx + (":c." if self.code else ":n.") + tail
            protein = self.protein(l, r, alt)
            # A deletion may have identical sequence outcomes at both ends
            # of a repeat. Only the 3-prime representation above is HGVS.
            if not alt and r - l > 1:
                left = l
                while left and self.s[left - 1] == self.s[left - 1 + r - l]:
                    left -= 1
                if left != l:
                    equivalent = ("c." if self.code else "n.") + describe(
                        self.s, left, left + r - l, "", label
                    )
        except ValueError:
            pass
        if not c and self.code:

            def extended(p):
                return self.flank_coordinate(p) or label(p)

            try:
                flank_alias = self.gene + ":c." + describe(self.s, l, r, alt, extended)
            except ValueError:
                pass
        try:
            parse(g)
            if c:
                parse(c)
            ok = True
        except Exception:
            ok = False
        while x > 0 and (not z or x == y) and (dna[x - 1] + z)[-1] == dna[y - 1]:
            z = (dna[x - 1] + z)[:-1]
            x -= 1
            y -= 1
        if not z or x == y:
            if not x:
                raise ValueError("Outside reference")
            x -= 1
            z = dna[x] + z
        return dict(
            g=g,
            c=c,
            protein=protein,
            syntax=ok,
            equivalent=equivalent,
            flankAlias=flank_alias,
            vcf=[self.a["chrom"], self.a["offset"] + x + 1, dna[x:y], z],
        )
