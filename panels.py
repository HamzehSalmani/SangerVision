"""Local lab panels, pinned RefSeq versions and expected coverage."""

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field
from uuid import uuid4


class Record(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Primer(Record):
    name: str = Field(min_length=1, max_length=80)
    forward: str = Field(min_length=1, max_length=160)
    reverse: str = Field(min_length=1, max_length=160)
    exon: int = Field(gt=0)


class Target(Record):
    key: str
    exons: list[int] = Field(default_factory=list, max_length=1000)
    primers: list[Primer] = Field(default_factory=list, max_length=100)


class Panel(Record):
    id: str = ""
    name: str = Field(min_length=1, max_length=64)
    mode: Literal["Auto", "Germline", "HBB", "Somatic", "RAS", "Family"] = "Auto"
    targets: list[Target] = Field(min_length=1, max_length=200)

    def validated(self, refs):
        genes = set()
        builds = set()
        for target in self.targets:
            r = refs.get(target.key)
            if not r or not r.nc or not r.exons:
                raise ValueError("Missing reference")
            if r.gene in genes:
                raise ValueError("Duplicate gene")
            genes.add(r.gene)
            builds.add(r.a["build"])
            target.exons = sorted(
                set(target.exons) | {pair.exon for pair in target.primers}
            )
            if any(not 1 <= e <= len(r.exons) for e in target.exons):
                raise ValueError("Invalid exon")
            if len({p.name.casefold() for p in target.primers}) != len(target.primers):
                raise ValueError("Duplicate pair")
        if len(builds) != 1:
            raise ValueError("Mixed builds")
        return {**self.model_dump(), "id": self.id or uuid4().hex}


def templates(refs):
    defaults = [
        (
            "ras",
            "RAS",
            "RAS",
            [
                ("hg38_NM_004985.5", [2, 3, 4]),
                ("hg38_NM_002524.5", [2, 3, 4]),
                ("hg38_NM_004333.6", [15]),
            ],
        ),
        (
            "globin",
            "HBB + HBD",
            "HBB",
            [("hg38_NM_000518.5", [1, 2, 3]), ("hg38_NM_000519.4", [1, 2, 3])],
        ),
    ]
    for key, name, mode, entries in defaults:
        if all(k in refs for k, _ in entries):
            yield dict(
                id=key,
                name=name,
                mode=mode,
                builtin=True,
                targets=[dict(key=k, exons=e, primers=[]) for k, e in entries],
            )


def choice(spec, refs, available):
    if not isinstance(spec, dict):
        raise ValueError("Invalid selection")
    kind = spec.get("kind")
    if kind == "auto":
        build = spec.get("build", "hg38")
        if build not in ("hg38", "hg19") or not any(
            r.a["build"] == build for r in refs.values()
        ):
            raise ValueError("Missing reference")
        return dict(kind=kind, build=build)
    if kind == "single":
        r = refs.get(str(spec.get("ref", "")))
        if not r:
            raise ValueError("Missing reference")
        return dict(kind=kind, ref=r.key, build=r.a["build"])
    if kind == "panel":
        panel = next((p for p in available if p["id"] == spec.get("id")), None)
        if not panel or not all(t["key"] in refs for t in panel["targets"]):
            raise ValueError("Missing panel")
        # Store the applied version with the open reads. Editing a saved panel
        # must not silently reinterpret a review in progress.
        return dict(
            kind=kind, build=refs[panel["targets"][0]["key"]].a["build"], **panel
        )
    raise ValueError("Invalid selection")


def coverage(r, selection, cols):
    """Counts are for the active read only, including UTR in exon lengths."""
    target = next((t for t in selection.get("targets", []) if t["key"] == r.key), None)
    if not target:
        return []
    out = []
    for e in target["exons"]:
        start, end = r.exons[e - 1]
        hits = [c for c in cols if start <= c["p"] <= end and c["one"]]
        out.append(
            dict(
                exon=e,
                total=end - start + 1,
                covered=len(hits),
                q20=sum(c["one"]["q"] >= 20 for c in hits),
                paired=sum(
                    bool(c["two"] and c["two"]["q"] >= 20 and c["one"]["q"] >= 20)
                    for c in hits
                ),
                first=hits[0]["p"] if hits else None,
                primers=[x["name"] for x in target["primers"] if x["exon"] == e],
            )
        )
    return out
