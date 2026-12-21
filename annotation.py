"""Optional, exact genomic identifier lookup. Never accept a URL or a read."""

from datetime import datetime, timezone
from functools import lru_cache
import re
from urllib.parse import quote

import httpx

FIELDS = "clinvar.variant_id,clinvar.rcv.clinical_significance,dbsnp.rsid,gnomad_exome.af.af,gnomad_genome.af.af,clinvar.rcv.review_status,clinvar.rcv.accession,clinvar.rcv.preferred_name,clinvar.rcv.conditions.name,clinvar.rcv.origin,clinvar.cosmic,civic.id,clinvar.hgvs.protein"


def values(x, path):
    if isinstance(x, list):
        for item in x:
            yield from values(item, path)
    elif not path:
        yield x
    elif isinstance(x, dict):
        yield from values(x.get(path[0]), path[1:])


def select(data, path):
    return sorted(
        {
            str(v)[:150]
            for v in values(data, path.split("."))
            if isinstance(v, (str, float, int)) and v != ""
        }
    )[:24]


def records(data):
    stars = {
        "practice guideline": 4,
        "reviewed by expert panel": 3,
        "criteria provided, multiple submitters, no conflicts": 2,
        "criteria provided, multiple submitters, no conflicts in classifications": 2,
        "criteria provided, single submitter": 1,
        "criteria provided, conflicting classifications": 1,
        "criteria provided, conflicting interpretations": 1,
        "no assertion criteria provided": 0,
        "no assertion provided": 0,
        "no classification provided": 0,
    }
    for item in values(data, ["clinvar", "rcv"]):
        if not isinstance(item, dict):
            continue
        status = str(item.get("review_status") or "")
        sig = select(item, "clinical_significance")
        if not status and not item.get("accession"):
            continue
        yield dict(
            id=item.get("accession"),
            status=status,
            stars=stars.get(status.lower()),
            condition=select(item, "conditions.name"),
            classification=sig,
            conflict="conflicting" in (status + " " + " ".join(sig)).lower(),
        )


def lookup(ref, query):
    if (
        not ref
        or not ref.nc
        or not isinstance(query, str)
        or not query.startswith(ref.nc + ":g.")
    ):
        raise ValueError("Invalid reference")
    tail = query.partition(":")[2]
    if not re.fullmatch(
        r"g\.[1-9]\d{0,8}(?:[ACGT]>[ACGT]|(?:_[1-9]\d{0,8})?(?:del|dup|inv|(?:delins|ins)[ACGT]{1,60}))",
        tail,
    ):
        raise ValueError("Unsupported HGVS")
    numbers = [int(n) for n in re.findall(r"\d+", tail)]
    if not all(ref.a["offset"] < n <= ref.a["offset"] + len(ref.s) for n in numbers):
        raise ValueError("Outside reference")
    return retrieve(
        ref.a["build"],
        ref.a["chrom"] + ":" + tail,
        int(datetime.now(timezone.utc).timestamp() // 3600),
    )


@lru_cache(maxsize=256)
def retrieve(build, identifier, hour):
    url = "https://myvariant.info/v1/variant/" + quote(identifier, safe=":.")
    try:
        response = httpx.get(
            url, params={"assembly": build, "fields": FIELDS}, timeout=10
        )
        info = dict(
            identifier=identifier,
            build=build,
            date=datetime.now(timezone.utc).isoformat(timespec="minutes"),
        )
        if response.status_code == 404:
            return dict(info, found=False)
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise ValueError("Annotation service unavailable") from exc
    if not isinstance(data, dict) or data.get("_id") != identifier:
        raise ValueError("Annotation mismatch")
    return dict(
        info,
        found=True,
        reports=list(records(data))[:24],
        names=select(data, "clinvar.rcv.preferred_name"),
        origins=select(data, "clinvar.rcv.origin"),
        cosmic=select(data, "clinvar.cosmic"),
        civic=select(data, "civic.id"),
        proteins=select(data, "clinvar.hgvs.protein"),
        clinvar=select(data, "clinvar.variant_id"),
        significance=select(data, "clinvar.rcv.clinical_significance"),
        dbsnp=select(data, "dbsnp.rsid"),
        exome=select(data, "gnomad_exome.af.af"),
        genome=select(data, "gnomad_genome.af.af"),
    )


@lru_cache(maxsize=256)
def normalize_external(hgvs, day):
    try:
        res = httpx.get(
            "https://mutalyzer.nl/api/normalize/" + quote(hgvs, safe=""),
            timeout=18,
            follow_redirects=True,
        )
        res.raise_for_status()
        data = res.json()
        name = data.get("normalized_description")
        if data.get("errors") or not isinstance(name, str) or not name:
            raise ValueError()
        return dict(normalized=name, same=name == hgvs)
    except (ValueError, httpx.HTTPError, AttributeError) as exc:
        raise ValueError("Independent validation unavailable") from exc
