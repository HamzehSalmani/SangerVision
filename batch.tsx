import { targetSheet } from "./reference-manager";
import { zygosityColumns, zygosityValues } from "./zygosity";
import React, { useRef, useState } from "react";
export default function Batch({ reads, t, api, load, save, close }) {
  const [done, set] = useState([]),
    [running, start] = useState(false),
    stop = useRef(false);
  async function run() {
    start(true);
    set([]);
    stop.current = false;
    for (const row of reads) {
      if (stop.current) break;
      try {
        const data = await api("summary", { id: row.id });
        set((old) => [...old, { row, ...data }]);
      } catch (e) {
        set((old) => [...old, { row, ref: "Error", variants: [] }]);
      }
    }
    start(false);
  }
  async function exportAll() {
    const head = [
      "Batch",
      "Group",
      "Read",
      "Well",
      "Panel",
      "Matched gene",
      "Build",
      "Direction",
      "Identity %",
      "Label mismatch",
      "Transcript",
      "Aligned",
      "Overlap",
      "Status",
      "Genomic",
      "Transcript HGVS",
      "Protein",
      "Reason",
      "Equivalent interval (non-preferred)",
      "Mixed trace overlap",
      "Flanking alias (gene strand)",
      ...zygosityColumns,
    ];
    let table = [head];
    for (let x of done) {
      let z = x.row;
      for (let v of x.variants.length
        ? x.variants
        : [
            {
              status:
                x.ref === "Error"
                  ? "Error"
                  : x.ref
                    ? "No flags"
                    : x.ambiguous?.length
                      ? "Ambiguous"
                      : "Unmapped",
            },
          ]) {
        table.push([
          z.batch,
          z.group,
          z.gene + "-" + z.dir,
          z.well,
          z.choice?.name,
          x.gene,
          x.build,
          x.direction,
          x.identity,
          x.filenameMismatch ? "Check label" : "",
          x.ref,
          x.aligned,
          x.paired,
          v.status,
          v.g,
          v.c,
          v.protein,
          v.reason,
          v.equivalent,
          v.overlapMixed ? "Review together" : "",
          v.flankAlias,
          ...zygosityValues(v.zygosity),
        ]);
      }
    }
    save(
      "batch-review.xlsx",
      await api("excel", { Batch: table, ...targetSheet(done) }, true),
    );
  }
  return (
    <section>
      <h4>
        {t(
          "Batch analysis · filtered reads",
          "تحلیل گروهی · خوانش‌های فیلترشده",
        )}
      </h4>
      <button
        disabled={running || !reads.length}
        className="primary"
        onClick={run}
      >
        {t("Analyze", "تحلیل")} {reads.length}
      </button>
      {running && (
        <button onClick={() => (stop.current = true)}>
          {t("Stop", "توقف")}
        </button>
      )}
      {done.length > 0 && (
        <button onClick={exportAll}>Excel · {done.length}</button>
      )}
      {running && <progress value={done.length} max={reads.length} />}
      {done.length > 0 && (
        <div style={{ maxHeight: 310, overflow: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Read</th>
                <th>Well</th>
                <th>RefSeq</th>
                <th>Flags</th>
              </tr>
            </thead>
            <tbody>
              {done.map(
                ({
                  row,
                  ref,
                  variants,
                  targets,
                  gene,
                  direction,
                  identity,
                  ambiguous,
                  filenameMismatch,
                }) => (
                  <tr
                    key={row.id}
                    onClick={() => {
                      load(row.id);
                      close();
                    }}
                  >
                    <td>
                      <button className="batchRead">
                        <bdi className="filename" dir="ltr">
                          {row.filename}
                        </bdi>
                        <small>
                          {row.gene}-{row.dir}
                        </small>
                      </button>
                    </td>
                    <td>{row.well}</td>
                    <td>
                      <bdi>
                        {gene} {direction} {identity != null && identity + "%"}
                      </bdi>
                      <small>
                        {ref ||
                          (ambiguous?.length
                            ? t("Ambiguous", "مبهم")
                            : t("Unmapped", "بدون تطابق"))}
                      </small>
                      {filenameMismatch && (
                        <small style={{ color: "var(--warn)" }}>
                          {t("Check label", "بررسی نام فایل")}
                        </small>
                      )}
                      {targets?.map((x) => (
                        <small
                          key={x.exon}
                          dir="ltr"
                          style={{
                            display: "block",
                            color: x.covered === 0 ? "var(--warn)" : undefined,
                          }}
                        >
                          Ex {x.exon} · {x.covered}/{x.total}
                        </small>
                      ))}
                    </td>
                    <td>{ref && ref !== "Error" ? variants.length : "—"}</td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
