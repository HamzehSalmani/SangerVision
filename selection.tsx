import React from "react";
import { Copy, Check } from "lucide-react";

import { coordinate, regionLabel } from "./coordinates";

export const variantStatuses = {
  All: ["All", "همه"],
  Candidate: ["Suggested", "پیشنهاد"],
  Review: ["Review", "بررسی"],
  Artifact: ["Possible artifact", "آرتیفکت؟"],
  "No call": ["Uncertain", "نامشخص"],
};

export function variantCategory({ status, priority }) {
  if (status === "No call" || priority === "Unusable") return "No call";
  if (priority === "Artifact") return "Artifact";
  if (status === "Review" || priority === "Check") return "Review";
  if (status === "Candidate" || priority === "Strong") return "Candidate";
  return "No call";
}

export function statusText(status, fa) {
  return fa
    ? {
        Strong: "شواهد قوی",
        Check: "نیازمند بازبینی",
        Artifact: "احتمال آرتیفکت",
        Unusable: "غیرقابل ارزیابی",
        Candidate: "پیشنهاد",
        Review: "نیاز به بررسی",
        "No call": "نامشخص",
        Accepted: "پذیرفته‌شده",
        Rejected: "ردشده",
        Noise: "نویز",
        Pending: "در انتظار",
        All: "همه",
        Hypothesis: "فرضی",
      }[status] || status
    : status;
}
export function Selection({
  t,
  fa,
  a,
  cols,
  idx,
  end,
  kind,
  proposed,
  msg,
  openRef,
  showAligned,
}) {
  const r = a.ref,
    manual = kind !== "Auto",
    c = cols[idx],
    span = Math.abs(idx - end) + 1;
  const selection = cols.slice(Math.min(idx, end), Math.max(idx, end) + 1);
  const [copied, setCopied] = React.useState("");
  const rows = [
    [t("Transcript", "رونوشت"), proposed?.c],
    [t("Genome", "ژنوم"), proposed?.g],
    [t("Protein", "پروتئین"), proposed?.protein],
    [
      t("Flanking alias · gene strand", "نام خارج رونوشت در جهت ژن"),
      proposed?.flankAlias,
    ],
    [t("Local", "محلی"), proposed?.local],
  ].filter(([, v]) => !!v);
  async function copy(value) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(value);
      setTimeout(() => setCopied((old) => (old === value ? "" : old)), 1400);
    } catch {
      msg(t("Select text to copy", "متن را برای کپی انتخاب کن"));
    }
  }
  function copyRow([label, value]) {
    return (
      <button
        title={t("Copy ", "کپی ") + value}
        key={value}
        onClick={() => copy(value)}
      >
        <span>
          <small>{label}</small>
          <bdi dir="ltr">{value}</bdi>
        </span>
        {copied === value ? <Check size={15} /> : <Copy size={14} />}
      </button>
    );
  }
  const displayCoordinate = (column) =>
    column.flank && column.g ? "g." + column.g : coordinate(column, r);
  const pos =
    displayCoordinate(selection[0]) +
    (span > 1 ? " – " + displayCoordinate(selection.at(-1)) : "");
  const refText =
    proposed && proposed.r === proposed.p
      ? "–"
      : proposed && proposed.r > proposed.p
        ? cols
            .filter((x) => x.p >= proposed.p && x.p < proposed.r)
            .map((x) => x.base)
            .join("")
        : selection.map((x) => x.base).join("");
  const category = proposed && variantCategory(proposed);
  const tag = manual
    ? t("Hypothesis", "تغییر فرضی")
    : category
      ? t(...variantStatuses[category])
      : t("Selected", "انتخاب‌شده");
  const tagClass = manual
    ? "hypo"
    : category === "No call"
      ? "Uncertain"
      : category || "";
  return (
    <section className="choice">
      <div className="titleline">
        <strong dir="ltr">{pos}</strong>
        <span className={"pill " + tagClass}>{tag}</span>
      </div>
      {!r ? (
        <div className="desc">
          {a.raw
            ? t(
                "Switch to alignment to see HGVS.",
                "برای دیدن HGVS به نمای هم‌تراز برگرد.",
              )
            : t("No mapped reference.", "مرجع منطبق پیدا نشد.")}{" "}
          <button onClick={a.raw ? showAligned : openRef}>
            {a.raw
              ? t("Align", "هم‌ترازی")
              : t("Choose reference", "انتخاب مرجع")}
          </button>
        </div>
      ) : (
        <>
          <div className="svSiteContext">
            <bdi dir="ltr">
              {r.gene} · {r.tx}
            </bdi>
            {regionLabel(c, t) && <span>{regionLabel(c, t)}</span>}
          </div>
          {c.flankDistance != null && span === 1 && (
            <p className="svFlankNote">
              {c.flankDistance}{" "}
              {c.flankSide === "upstream" || c.flank?.startsWith("-")
                ? t("bases before the transcript", "باز پیش از شروع رونوشت")
                : t("bases after the transcript", "باز پس از پایان رونوشت")}
            </p>
          )}
          <div
            className={rows.length ? "hgvsBox" : "hgvsBox emptyHgvs"}
            aria-live="polite"
          >
            <div className="resultHeader">
              <b>{r.nc ? "HGVS" : t("Local", "محلی")}</b>
              {proposed?.alt != null && (
                <code dir="ltr" title={refText + " → " + (proposed.alt || "–")}>
                  {refText} → {proposed.alt || "–"}
                </code>
              )}
              {rows.length > 1 && (
                <button
                  className="plain"
                  onClick={() => copy(rows.map((x) => x[1]).join("\n"))}
                >
                  {copied.includes("\n") ? "✓" : t("Copy all", "کپی همه")}
                </button>
              )}
            </div>
            {rows.length > 0 ? (
              <div className="names">
                {copyRow(rows[0])}
                {rows.length > 1 && (
                  <details className="svExtraNames">
                    <summary>{t("Other names", "نام‌گذاری‌های دیگر")}</summary>
                    {rows.slice(1).map(copyRow)}
                  </details>
                )}
              </div>
            ) : (
              <small className="desc">
                {kind === "Insertion"
                  ? t(
                      "No valid insertion sequence was provided.",
                      "توالی درج معتبری وارد نشده است.",
                    )
                  : kind === "Delins"
                    ? t(
                        "No valid replacement sequence was provided.",
                        "توالی جایگزین معتبری وارد نشده است.",
                      )
                    : manual
                      ? t(
                          "Check the range and alternative sequence.",
                          "بازه و توالی جایگزین را بررسی کنید.",
                        )
                      : span > 1
                        ? t(
                            "No suggested change in this range.",
                            "در این بازه تغییری پیشنهاد نشده است.",
                          )
                        : proposed?.status === "No call"
                          ? t(
                              "Unresolved at this site.",
                              "نتیجهٔ این جایگاه نامشخص است.",
                            )
                          : t(
                              "No suggested change at this site.",
                              "در این جایگاه تغییری پیشنهاد نشده است.",
                            )}
              </small>
            )}
            {proposed?.equivalent && (
              <div className="equivalent">
                <small>
                  {t(
                    "Equivalent interval before 3′ normalization",
                    "بازهٔ معادل پیش از اعمال قاعدهٔ ۳′",
                  )}
                </small>
                <button
                  className="plain"
                  dir="ltr"
                  onClick={() => copy(proposed.equivalent)}
                >
                  {proposed.equivalent}{" "}
                  {copied === proposed.equivalent ? (
                    <Check size={13} />
                  ) : (
                    <Copy size={13} />
                  )}
                </button>
              </div>
            )}
            {proposed?.overlapMixed && (
              <small className="desc">
                {t(
                  "Overlaps a possible indel. Review with the mixed trace before treating it as a separate change.",
                  "با حذف یا درج احتمالی هم‌پوشانی دارد. پیش از ثبت به‌عنوان تغییر مستقل، پیک‌های مختلط را بررسی کنید.",
                )}
              </small>
            )}
            {manual && rows.length > 0 && (
              <small className="desc">
                {t(
                  "Manual preview only · not a detected finding.",
                  "این پیش‌نمایش بر اساس انتخاب دستی توست.",
                )}
              </small>
            )}
            {rows.length > 0 && r.nc && !proposed?.syntax && (
              <small className="desc">
                {t("HGVS format unverified", "قالب HGVS تأیید نشده")}
              </small>
            )}
          </div>
        </>
      )}
    </section>
  );
}
