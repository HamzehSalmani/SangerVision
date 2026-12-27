import React, { useEffect, useMemo, useRef } from "react";
import { ListFilter, X } from "lucide-react";
import { regionLabel } from "./coordinates";
import { qColor, signalLabel } from "./quality";
import { statusText, variantCategory, variantStatuses } from "./selection";
import { shortZygosityText } from "./zygosity";

function variantRegions(variant, cols, positions, t) {
  const hgvs = (variant.c || variant.flankAlias || variant.g)?.split(":").pop();
  const interval = hgvs?.match(
    /^([cng])\.([-*]?\d+(?:[+-]\d+)?)(?:_([-*]?\d+(?:[+-]\d+)?))?/,
  );
  let start, stop;
  if (interval) {
    const [, prefix, first, last = first] = interval;
    const coordinates =
      prefix === "g" ? positions.genomic : positions.transcript;
    const a = coordinates.get(first);
    const b = coordinates.get(last);
    if (a == null || b == null) return [];
    start = Math.min(a, b);
    stop = Math.max(a, b) + 1;
  } else {
    const offset = cols[0]?.p ?? 0;
    const insertion = variant.r === variant.p;
    start = Math.max(0, variant.p - offset - (insertion ? 1 : 0));
    stop = Math.max(variant.p + 1, variant.r ?? 0) - offset;
  }
  return [
    ...new Set(cols.slice(start, stop).map((col) => regionLabel(col, t))),
  ].filter(Boolean);
}

export function SuggestedVariants({
  t,
  fa,
  cols,
  items,
  total,
  current,
  reference,
  prior,
  status,
  setStatus,
  onClose,
  onSelect,
}) {
  const list = useRef<HTMLDivElement>(null);
  const positions = useMemo(() => {
    const transcript = new Map();
    const genomic = new Map();
    cols.forEach((col, index) => {
      if (col.c || col.flank) transcript.set(col.c || col.flank, index);
      if (col.g != null) genomic.set(String(col.g), index);
    });
    return { transcript, genomic };
  }, [cols]);
  useEffect(() => {
    const scroll = list.current;
    const row = scroll?.querySelector('[aria-current="true"]');
    if (!row || !scroll.clientHeight) return;
    const bounds = scroll.getBoundingClientRect();
    const target = row.getBoundingClientRect();
    if (target.top < bounds.top) scroll.scrollTop += target.top - bounds.top;
    else if (target.bottom > bounds.bottom)
      scroll.scrollTop += target.bottom - bounds.bottom;
  }, [current, total, status]);
  const title = t("Suggested variants", "واریانت‌های پیشنهادی");
  return (
    <section
      className="suggestedVariants"
      dir={fa ? "rtl" : "ltr"}
      aria-label={title}
    >
      <div className="variantsHeading">
        <h3>
          <ListFilter size={16} aria-hidden="true" />
          {title}
          <bdi className="count" dir="ltr">
            {status === "All" ? total : items.length + "/" + total}
          </bdi>
        </h3>
        <button
          className="icon"
          title={t("Close variants", "بستن واریانت‌ها")}
          aria-label={t("Close variants", "بستن واریانت‌ها")}
          onClick={onClose}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {total > 0 && (
        <select
          aria-label={t(
            "Filter variants by status",
            "فیلتر واریانت‌ها بر اساس وضعیت",
          )}
          value={status}
          onChange={(event) => setStatus(event.target.value)}
        >
          {Object.entries(variantStatuses).map(([name, labels]) => (
            <option key={name} value={name}>
              {t(...labels)}
            </option>
          ))}
        </select>
      )}
      <div className="variantList" ref={list}>
        {items.map((variant, index) => {
          const {
            p,
            r,
            c,
            g,
            flankAlias,
            protein,
            zygosity,
            reason,
            mixedDeletion,
            mixedIndel,
            overlapMixed,
          } = variant;
          const category = variantCategory(variant);
          const genotype = shortZygosityText(zygosity, fa);
          const regions = variantRegions(variant, cols, positions, t);
          const fullRegion = regions.join(" / ");
          const review = prior(variant)?.state;
          const position = cols[p - cols[0].p]?.one?.i;
          const genomic = g?.split(":").pop();
          const signal = mixedDeletion
            ? t(reason, "حذف احتمالی " + (r - p) + " بازی")
            : mixedIndel
              ? t(
                  reason,
                  r === p ? "درج مختلط احتمالی" : "حذف و درج مختلط احتمالی",
                )
              : (overlapMixed ? t("Mixed region · ", "ناحیهٔ مختلط · ") : "") +
                signalLabel(reason, fa);
          const details = [
            fullRegion,
            signal,
            review &&
              t("Saved review", "بازبینی ثبت‌شده") +
                " · " +
                statusText(review, fa),
          ]
            .filter(Boolean)
            .join("\n");
          return (
            <button
              key={index}
              className="variantRow"
              aria-current={variant === current || undefined}
              title={details || undefined}
              onClick={() => onSelect(variant)}
            >
              <span className="variantHeadline">
                <bdi dir="ltr">
                  {c?.split(":").pop() || flankAlias || genomic || "—"}
                </bdi>
                {position != null && (
                  <small title={t("Read base number", "شمارهٔ باز در خوانش")}>
                    <bdi dir="ltr">{position + 1}</bdi>
                  </small>
                )}
              </span>
              {flankAlias && genomic && (
                <small>
                  <bdi dir="ltr">{genomic}</bdi>
                </small>
              )}
              <span className="variantState">
                <span
                  className={
                    "pill " + (category === "No call" ? "Uncertain" : category)
                  }
                >
                  {t(...variantStatuses[category])}
                </span>
                {protein && (
                  <small>
                    <bdi dir="ltr">{protein}</bdi>
                  </small>
                )}
              </span>
              <small className="variantRegion">
                {regions.length > 2 ? (
                  <>
                    {regions.slice(0, 2).join(" / ")}{" "}
                    <bdi dir="ltr">+{regions.length - 2}</bdi>
                  </>
                ) : (
                  fullRegion || t("Region unknown", "ناحیه نامشخص")
                )}
              </small>
              {genotype && <small className="variantGenotype">{genotype}</small>}
            </button>
          );
        })}
        {!items.length && (
          <p>
            {!reference
              ? t("Choose a matching reference.", "مرجع مناسب انتخاب کن.")
              : total
                ? t(
                    "No variants match this filter.",
                    "واریانتی با این فیلتر پیدا نشد.",
                  )
                : t(
                    "No variants suggested in this read.",
                    "واریانتی برای این خوانش پیشنهاد نشده است.",
                  )}
          </p>
        )}
      </div>
    </section>
  );
}

export function Quality({ a, current, t, fa }) {
  const { cols, d, threshold } = a;
  const scored = d.q.filter((q) => q >= 0);
  const missing = d.s.length - scored.length;
  const paired = cols.filter((c) => c.one && c.two);
  const metrics = [
    [t("Read length", "طول خوانش"), d.s.length],
    [<bdi dir="ltr">Q ≥ 30</bdi>, scored.length ? current.q30 + "%" : "—", 30],
    [
      <bdi dir="ltr">Q20–29</bdi>,
      scored.length ? scored.filter((q) => q >= 20 && q < 30).length : "—",
      20,
    ],
    [
      <bdi dir="ltr">Q &lt; 20</bdi>,
      scored.length ? scored.filter((q) => q < 20).length : "—",
      0,
    ],
    [
      t("Unaligned bases", "بازهای هم‌ترازنشده"),
      a.ref ? d.s.length - cols.filter((c) => c.one).length : "—",
    ],
    [
      <>
        {t("Second peaks", "پیک دوم")}{" "}
        {threshold != null && (
          <bdi dir="ltr">≥ {+(threshold * 100).toFixed(1)}%</bdi>
        )}
      </>,
      current.trace && threshold != null
        ? cols.filter((c) => c.one?.peak && c.one.ratio >= threshold).length
        : "—",
    ],
    [t("Paired bases", "بازهای مشترک"), a.other ? paired.length : "—"],
    [
      t("F/R differences", "اختلاف دو جهت"),
      a.other ? paired.filter((c) => c.one.b !== c.two.b).length : "—",
    ],
  ];
  return (
    <div className="qualityReport" dir={fa ? "rtl" : "ltr"}>
      <dl className="resultMetrics">
        {metrics.map(([key, value, q], i) => (
          <div key={i}>
            <dt>
              {q != null && <i style={{ background: qColor(q) }} />}
              {key}
            </dt>
            <dd dir="ltr">{value}</dd>
          </div>
        ))}
      </dl>
      {a.qc && (
        <small>
          {t(
            "Q20 window limits · read / mate",
            "مرزهای تقریبی Q20 در خوانش و جهت مقابل",
          )}{" "}
          <bdi dir="ltr">
            {a.qc.span?.join("–") || "—"}
            {a.other && " / " + (a.qc.mateSpan?.join("–") || "—")}
          </bdi>{" "}
          · {t("Clean overlaps / conflicts", "هم‌پوشانی باکیفیت و اختلاف")}{" "}
          <bdi>
            {a.qc.paired} / {a.qc.conflicts}
          </bdi>
        </small>
      )}
      {missing > 0 && (
        <small>
          {t("Bases without Q", "بازهای بدون امتیاز کیفیت")} · {missing}
        </small>
      )}
      <details>
        <summary>
          {t("How to read these numbers", "راهنمای کیفیت و پیک‌ها")}
        </summary>
        <p>
          {t(
            "Q is the base-call score in the file. Q30 is the percentage of all bases scoring at least 30. The other ranges show counts. The overview shows the current read, and the marks under each row show that read’s scores. Grey means no score or no coverage.",
            "امتیاز Q از فایل خوانش گرفته می‌شود. درصد Q30 سهم بازهای با امتیاز ۳۰ یا بیشتر از کل خوانش است. دو بازهٔ دیگر تعداد بازها را نشان می‌دهند. نوار پایین مربوط به خوانش فعلی است و خط زیر هر باز کیفیت همان ردیف را نشان می‌دهد. خاکستری یعنی امتیاز یا پوشش در دسترس نیست.",
          )}
        </p>
        <p>
          {t(
            "Second peaks counts aligned positions in the active read where the strongest channel matches the call and a centered second peak meets the height ratio threshold. This ratio is not VAF. F/R differences compare calls only where both reads have a base, regardless of Q.",
            "شمارش پیک دوم مربوط به جایگاه‌های هم‌تراز خوانش فعلی است. کانال قوی‌تر باید با باز خوانده‌شده منطبق باشد و نسبت ارتفاع پیک دومِ نزدیک مرکز به پیک اول به آستانه برسد. این نسبت معادل VAF نیست. اختلاف دو جهت فقط در بازهای مشترک و بدون فیلتر کیفیت محاسبه می‌شود.",
          )}
        </p>
      </details>
    </div>
  );
}
