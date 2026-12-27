import { reverseComplement } from "./coordinates";

// Return coordinates in the chromatogram, even for reverse and gapped reads.
export function findSequence(record, query, corrections = {}, scope = "all") {
  const pattern = query.toUpperCase().replace(/[\s\u200e\u200f]/g, "");
  if (!/^[ACGTN]+$/.test(pattern)) return [];
  const reverse = reverseComplement(pattern);
  const hits = new Map();
  function scan(source, sequence, indexes) {
    if (scope !== "all" && scope !== source) return;
    for (const word of new Set([pattern, reverse])) {
      if (word.length > sequence.length) continue;
      // Input is restricted to DNA letters. A lookahead retains overlapping hits.
      const re = new RegExp("(?=" + word.replaceAll("N", "[ACGTN]") + ")", "g");
      for (const match of sequence.matchAll(re)) {
        const start = indexes[match.index],
          end = indexes[match.index + word.length - 1];
        if (start == null || end == null) continue;
        const key = start + ":" + end + ":" + word;
        if (!hits.has(key))
          hits.set(key, { start, end, reverse: word !== pattern, sources: [] });
        hits.get(key).sources.push(source);
      }
    }
  }
  const cols = record.cols;
  if (record.ref)
    scan(
      "ref",
      cols.map((c) => c.base).join(""),
      cols.map((_, i) => i),
    );
  for (const [side, read, rev] of [
    ["one", record.d, record.rev],
    ["two", record.other, record.rev2],
  ]) {
    if (!read || (scope !== "all" && scope !== side)) continue;
    const seq = read.s.split("");
    if (side === "one")
      for (const [i, b] of Object.entries(corrections)) seq[Number(i)] = b;
    const indexes = new Array(seq.length);
    cols.forEach((col, k) => {
      if (col[side]) indexes[col[side].i] = k;
    });
    if (rev) indexes.reverse();
    scan(side, rev ? reverseComplement(seq.join("")) : seq.join(""), indexes);
  }
  return [...hits.values()].sort((a, b) => a.start - b.start || a.end - b.end);
}
