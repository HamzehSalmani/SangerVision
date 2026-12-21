import { Zygosity } from "./zygosity";
import React from "react";
import { Copy, Check, RotateCcw } from "lucide-react";
import { bases, color } from "./trace";

import { coordinate } from "./coordinates";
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
const types = {
  Auto: "پیشنهاد خودکار",
  Substitution: "جایگزینی",
  Deletion: "حذف",
  Insertion: "درج",
  Duplication: "تکرار",
  Inversion: "وارونگی",
  Delins: "حذف و درج",
};
export function Selection({
  t,
  fa,
  a,
  cols,
  idx,
  end,
  kind,
  alt,
  proposed,
  selectedZygosity,
  change,
  setAlt,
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
    [
      t("Flanking alias · gene strand", "نام رایج خارج رونوشت در جهت ژن"),
      proposed?.flankAlias,
    ],
    [t("Protein", "پروتئین"), proposed?.protein],
    [t("Genome", "ژنوم"), proposed?.g],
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
  const pos =
    coordinate(selection[0], r) +
    (span > 1 ? " – " + coordinate(selection.at(-1), r) : "");
  const refText =
    proposed && proposed.r === proposed.p
      ? "–"
      : proposed && proposed.r > proposed.p
        ? cols
            .filter((x) => x.p >= proposed.p && x.p < proposed.r)
            .map((x) => x.base)
            .join("")
        : selection.map((x) => x.base).join("");
  const tag = manual
    ? t("Hypothesis", "تغییر فرضی")
    : proposed
      ? statusText(proposed.status, fa)
      : t("Selected", "انتخاب‌شده");
  return (
    <section className="choice">
      <div className="titleline">
        <strong dir="ltr">{pos}</strong>
        <span
          className={
            "pill " + (manual ? "hypo" : proposed?.status?.split(" ")[0] || "")
          }
        >
          {tag}
        </span>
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
          <div className="context" dir="ltr">
            {r.gene} · {r.tx} {c.region && " · " + c.region + " " + c.e}
            {c.cod ? " · " + c.aa + c.cod : ""}
            {c.utr && <b className="utrLabel">{c.utr}</b>}
          </div>
          {c.flank && span === 1 && (
            <div className="flankContext" dir={fa ? "rtl" : "ltr"}>
              {c.flankDistance}{" "}
              {c.flank.startsWith("-")
                ? t(
                    "bases upstream of the transcript",
                    "باز پیش از آغاز رونوشت",
                  )
                : t(
                    "bases downstream of the transcript",
                    "باز پس از پایان رونوشت",
                  )}{" "}
              · <bdi dir="ltr">g.{c.g}</bdi>
              <small>
                {t(
                  "Outside the UTR. Use the genomic HGVS for reporting.",
                  "این جایگاه خارج از UTR است. برای گزارش HGVS از نام ژنومی استفاده کنید.",
                )}
              </small>
            </div>
          )}
          <div className="pickLabel">
            <span>
              {span === 1
                ? t("Alternative base", "باز جایگزین")
                : t("Selected range", "بازهٔ انتخابی")}
            </span>
            <button
              className="plain"
              onClick={() => change("Auto")}
              disabled={!manual}
            >
              <RotateCcw size={13} />
              {t("Reset", "بازنشانی")}
            </button>
          </div>
          {span === 1 ? (
            <div className="basepick">
              {bases.map((b) => (
                <button
                  key={b}
                  aria-label={b === c.base ? "REF " + b : "ALT " + b}
                  aria-pressed={
                    kind === "Substitution"
                      ? alt === b
                      : kind === "Auto" && proposed?.alt === b
                  }
                  disabled={c.base === b}
                  style={{ "--base": color(b) }}
                  onClick={() => change("Substitution", b)}
                >
                  {b}
                  {c.base === b && <small>REF</small>}
                </button>
              ))}
            </div>
          ) : (
            <div className="selection">
              {selection.map((x) => x.base).join("")}
            </div>
          )}
          <div className="edit">
            <select
              aria-label="Change"
              value={kind}
              onChange={(e) => change(e.target.value)}
            >
              {Object.keys(types).map((k) => (
                <option
                  key={k}
                  value={k}
                  disabled={
                    (span > 1 && k === "Substitution") ||
                    (span === 1 && k === "Inversion")
                  }
                >
                  {fa ? types[k] : k}
                </option>
              ))}
            </select>
            <input
              id="alternate"
              aria-label="Alternative sequence"
              placeholder="ALT"
              value={alt}
              disabled={["Deletion", "Duplication", "Inversion"].includes(kind)}
              onChange={(e) =>
                setAlt(e.target.value.toUpperCase().replace(/[^ACGT]/g, ""))
              }
            />
          </div>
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
                {rows.map(([label, v]) => (
                  <button
                    dir="ltr"
                    title={t("Copy ", "کپی ") + v}
                    key={v}
                    onClick={() => copy(v)}
                  >
                    <span>
                      <small>{label}</small>
                      <bdi>{v}</bdi>
                    </span>
                    {copied === v ? <Check size={15} /> : <Copy size={14} />}
                  </button>
                ))}
              </div>
            ) : (
              <small className="desc">
                {kind === "Insertion"
                  ? t(
                      "Type the sequence to insert after this position.",
                      "توالی بعد از باز انتخابی را در ALT وارد کنید.",
                    )
                  : kind === "Delins"
                    ? t(
                        "Enter the replacement sequence in ALT.",
                        "توالی جایگزین را در ALT وارد کنید.",
                      )
                    : manual
                      ? t(
                          "Check the range and alternative sequence.",
                          "بازه و توالی جایگزین را بررسی کنید.",
                        )
                      : span > 1
                        ? t(
                            "Choose a change for the selected range.",
                            "نوع تغییر را برای بازهٔ انتخابی مشخص کنید.",
                          )
                        : proposed?.status === "No call"
                          ? t(
                              "Unresolved. A manual change will be hypothetical.",
                              "جایگاه نامشخص است. انتخاب باز فقط یک فرضیه می‌سازد.",
                            )
                          : t(
                              "No suggested allele. Pick a base above to preview a hypothetical change.",
                              "برای پیش‌نمایش HGVS یک باز جایگزین انتخاب کنید.",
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
            {(proposed?.mixedDeletion || proposed?.mixedIndel) && (
              <div className="mixEvidence" dir={fa ? "rtl" : "ltr"}>
                <b>
                  {proposed.mixedIndel
                    ? t(
                        proposed.reason,
                        proposed.p === proposed.r
                          ? "درج مختلط احتمالی"
                          : "حذف و درج مختلط احتمالی",
                      )
                    : t(
                        "Possible " +
                          (proposed.r - proposed.p) +
                          " bp deletion",
                        "حذف احتمالی " + (proposed.r - proposed.p) + " بازی",
                      )}
                </b>
                {Object.entries(
                  proposed.mixedDeletion || proposed.mixedIndel,
                ).map(([side, h]: [string, any]) => (
                  <div key={side}>
                    {side === "one"
                      ? t("Current read", "خوانش فعال")
                      : t("Paired read", "خوانش مقابل")}
                    {t(" · from base ", " · از باز ")}
                    {h.readBase}
                    {t(" · matching peaks ", " · تطابق پیک‌ها ")}
                    <bdi dir="ltr">
                      {h.matched}/{h.window}
                    </bdi>
                  </div>
                ))}
                <small>
                  {t(
                    "Mixed peaks need review. Nearby differences may reflect the same shift.",
                    "پیک‌های مختلط نیاز به بررسی دارند. تغییرات نزدیک ممکن است از همین جابه‌جایی باشند.",
                  )}
                </small>
              </div>
            )}
            {proposed?.reconstruction && (
              <details className="reconstruction" dir={fa ? "rtl" : "ltr"}>
                <summary>
                  {t(
                    "Local allele hypothesis",
                    "بازسازی فرضی دو آلل در این ناحیه",
                  )}
                </summary>
                <small>{t("Reference", "مرجع")}</small>
                <code dir="ltr">{proposed.reconstruction.reference}</code>
                <small>{t("Proposed alternative", "آلل پیشنهادی")}</small>
                <code dir="ltr">{proposed.reconstruction.alternate}</code>
                <small>
                  {t(
                    "Reference-based preview. Phase is unknown.",
                    "پیش‌نمایش براساس مرجع است. فاز آلل‌ها مشخص نیست.",
                  )}
                </small>
              </details>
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
          {!manual && <Zygosity z={selectedZygosity} fa={fa} t={t} />}
        </>
      )}
    </section>
  );
}
