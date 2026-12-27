export function transcriptPrefix(ref) {
  return ref?.positionPrefix ?? (ref?.tx?.startsWith("NR_") ? "n." : "c.");
}

export function coordinate(col, r) {
  if (!col) return "—";
  if (col.flank) return "c." + col.flank;
  if (col.c) return transcriptPrefix(r) + col.c;
  if (col.g) return (r?.nc ? "g." : "#") + col.g;
  return "#" + (col.one?.i + 1);
}

export function matchCoordinate(col, prefix, value) {
  if (!prefix) return col.one?.i + 1 === Number(value);
  if (prefix === "g.") return col.g === Number(value);
  return col.c === value || (prefix === "c." && col.flank === value);
}

export function compatibleReference(ref, accession, prefix) {
  if (!prefix) return !accession;
  if (!ref) return false;
  if (prefix === "g." ? !ref.nc : prefix !== transcriptPrefix(ref))
    return false;
  if (!accession) return true;
  const ids =
    prefix === "g."
      ? [ref.nc, ref.gene]
      : [
          ref.gene,
          ref.tx,
          ref.tx + "(" + ref.gene + ")",
          ref.nc && ref.nc + "(" + ref.tx + ")",
        ];
  return ids.some((id) => id && id.toUpperCase() === accession.toUpperCase());
}

export function validPosition(prefix, value) {
  if (prefix === "c.") return /^[-*]?[1-9]\d*(?:[+-][1-9]\d*)?$/.test(value);
  if (prefix === "n.") return /^[1-9]\d*(?:[+-][1-9]\d*)?$/.test(value);
  return /^[1-9]\d*$/.test(value);
}

export function reverseComplement(sequence) {
  return sequence
    .split("")
    .reverse()
    .map((base) => ({ A: "T", T: "A", C: "G", G: "C" })[base] ?? base)
    .join("");
}

export function regionLabel(column, t) {
  if (!column) return "";
  if (column.region === "Intron")
    return t("Intron ", "اینترون ") + (column.e ?? "");
  if (column.region === "Exon") {
    const exon = t("Exon ", "اگزون ") + (column.e ?? "");
    // Keep the numeral, prime and UTR abbreviation together in RTL labels.
    return column.utr ? exon + " · \u2066" + column.utr + "\u2069" : exon;
  }
  if (column.flankSide === "upstream" || column.flank?.startsWith("-"))
    return t("Upstream of transcript", "بالادست رونوشت");
  if (column.flankSide === "downstream" || column.flank?.startsWith("*"))
    return t("Downstream of transcript", "پایین‌دست رونوشت");
  return "";
}

export function regionColor(column) {
  if (column?.utr) return "var(--sv-utr)";
  if (column?.region === "Exon") return "var(--sv-exon)";
  if (column?.region === "Intron") return "var(--sv-intron)";
  return "var(--sv-flank)";
}

export function peakPosition(column, ref, variant?) {
  if (!column) return "";
  const allele = variant?.c || variant?.g;
  return allele?.split(":").at(-1) || coordinate(column, ref);
}
