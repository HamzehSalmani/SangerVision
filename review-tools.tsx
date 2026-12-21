import React, { useState } from "react";
import { Database, FileCheck2, Printer } from "lucide-react";
import { zygosityText } from "./zygosity";
import { statusText } from "./selection";
import "./review-tools.css";

export function Annotation({ v, r, fa, t, api }) {
  const [result, set] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [expanded, show] = useState(false);
  if (!v?.g || !v.syntax || !r?.nc) return null;
  const historical =
    r.tx === "NM_000518.5"
      ? { "c.20A>T": "Hb S · β6 Glu→Val", "c.315+1G>A": "IVS-II-1 G>A" }[
          v.c?.split(":").pop()
        ]
      : null;
  const empty = t("No data available", "اطلاعات موجود نیست");
  const rows = [
    [
      "ClinVar",
      result?.clinvar,
      "https://www.ncbi.nlm.nih.gov/clinvar/variation/",
    ],
    [t("Classification", "طبقه‌بندی"), result?.significance],
    ["dbSNP", result?.dbsnp, "https://www.ncbi.nlm.nih.gov/snp/"],
    ["gnomAD exome AF", result?.exome],
    ["gnomAD genome AF", result?.genome],
    ...[
      [t("Other names", "نام‌های دیگر"), result?.names],
      [t("Protein", "پروتئین"), result?.proteins],
      [t("Origin", "منشأ گزارش‌شده"), result?.origins],
      ["COSMIC", result?.cosmic],
      ["CIViC", result?.civic, "https://civicdb.org/variants/"],
    ].filter(([, values]) => values?.length),
  ].map(([label, values, url]) => ({
    label,
    url,
    values: (values ?? []).filter(
      (x) =>
        x != null && !/^(?:[-–—]|n\/a|null|none)?$/i.test(String(x).trim()),
    ),
  }));
  async function lookup() {
    if (busy) return;
    if (result) return show(!expanded);
    show(true);
    wait(true);
    fail("");
    try {
      set(await api("annotation", { ref: r.key, g: v.g }));
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="reviewTool variantLookup" dir={fa ? "rtl" : "ltr"}>
      <button
        type="button"
        disabled={busy}
        onClick={lookup}
        aria-expanded={expanded}
        title={t(
          "Online lookup sends only the genomic identifier and assembly.",
          "فقط شناسهٔ ژنومی و نسخهٔ ژنوم برای جست‌وجوی آنلاین ارسال می‌شود.",
        )}
      >
        <Database size={15} />
        {busy
          ? t("Looking up…", "در حال جست‌وجو…")
          : error
            ? t("Retry lookup", "تلاش دوباره")
            : result
              ? t("Variant databases", "پایگاه‌های واریانت")
              : t("Search variant databases online", "جست‌وجوی آنلاین واریانت")}
        {result && <span aria-hidden="true">{expanded ? "−" : "+"}</span>}
      </button>
      {error && (
        <p role="alert">
          {error === "Unsupported HGVS"
            ? t("Unsupported HGVS format.", "این قالب HGVS پشتیبانی نمی‌شود.")
            : error === "Annotation mismatch"
              ? t(
                  "Different allele returned.",
                  "پاسخ با واریانت انتخابی مطابقت ندارد.",
                )
              : t(
                  "Lookup failed. Check your connection.",
                  "جست‌وجو ناموفق بود. اتصال را بررسی کنید.",
                )}
        </p>
      )}
      {expanded && result && (
        <div role="status">
          {historical && (
            <small>
              {t("Legacy name", "نام رایج")} · <bdi>{historical}</bdi>
            </small>
          )}
          {!result.found ||
          (!rows.some((row) => row.values.length) &&
            !result.reports?.length) ? (
            <p>{empty}</p>
          ) : (
            <>
              {result.reports?.some((x) => x.conflict) && (
                <strong className="qcAlert">
                  {t(
                    "Conflicting classifications reported",
                    "طبقه‌بندی متناقض ثبت شده است",
                  )}
                </strong>
              )}
              {result.reports?.length > 0 && (
                <details>
                  <summary>
                    {t(
                      "ClinVar review by condition",
                      "وضعیت بازبینی ClinVar به تفکیک بیماری",
                    )}
                  </summary>
                  {result.reports.map((x, i) => (
                    <div className="annotationRow" dir="ltr" key={i}>
                      <span>
                        {x.id} {x.condition.join(", ")} ·{" "}
                        {x.classification.join(", ")}
                        <small>
                          {x.stars != null && x.stars + " ★ "}
                          {x.status || empty}
                        </small>
                      </span>
                    </div>
                  ))}
                </details>
              )}
              {rows.map(({ label, values, url }) => (
                <div className="annotationRow" key={label}>
                  <small>{label}</small>
                  {values.length ? (
                    <div dir="ltr">
                      {values.map((x) =>
                        url ? (
                          <a
                            key={x}
                            target="_blank"
                            rel="noreferrer"
                            href={url + encodeURIComponent(x)}
                          >
                            {x} ↗{" "}
                          </a>
                        ) : (
                          <div key={x}>{x}</div>
                        ),
                      )}
                    </div>
                  ) : (
                    <span>{empty}</span>
                  )}
                </div>
              ))}
              <small>
                {t("Verify the source record.", "رکورد اصلی را بررسی کنید.")}{" "}
                {result.date?.slice(0, 10)}
              </small>
            </>
          )}
          {["HBA1", "HBA2", "HBB", "HBD"].includes(r.gene) && (
            <a
              href="https://globin.bx.psu.edu/hbvar/"
              target="_blank"
              rel="noreferrer"
            >
              HbVar ↗
            </a>
          )}
        </div>
      )}
    </section>
  );
}

const controlLabels = {
  flagged: ["Flagged", "علامت‌گذاری شد"],
  unflagged: ["Not flagged", "علامت‌گذاری نشد"],
  format: ["Check HGVS", "بررسی HGVS"],
  coverage: ["Insufficient coverage", "پوشش ناکافی"],
  file: ["Missing or duplicate file", "فایل ناموجود یا تکراری"],
  reference: ["Reference mismatch", "مرجع نامنطبق"],
  uncertain: ["Unresolved", "نامشخص"],
  error: ["Analysis failed", "خطای تحلیل"],
  unsupported: [
    "Negative control requires SNV",
    "کنترل منفی فقط برای جایگزینی تک‌بازی",
  ],
};
export function Controls({ t, fa, api, reads, save }) {
  const [file, setFile] = useState(null),
    [result, set] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [trials, updateTrials] = useState([]);
  const head = "File,Reference,GenomicHGVS,Expected,Zygosity,TranscriptHGVS";
  const template = () =>
    save(
      "control-template.csv",
      [
        head,
        ...reads.map(
          (r) =>
            '"' +
            (/^[=+@-]/.test(r.filename) ? "'" : "") +
            r.filename.replaceAll('"', '""') +
            '",' +
            (r.choice?.ref || "") +
            ",,,,",
        ),
      ].join("\r\n"),
    );
  async function run(sweep = false) {
    updateTrials([]);
    wait(true);
    fail("");
    set(null);
    try {
      if (file.size > 500000) throw Error();
      const text = await file.text();
      const base = await api("controls", { text });
      set(base);
      if (sweep) {
        for (const threshold of [0.25, 0.3, 0.35, 0.4, 0.5]) {
          const res =
            threshold === 0.35
              ? base
              : await api("controls", { text, threshold });
          updateTrials((old) => [
            ...old,
            {
              threshold,
              metrics: res.metrics,
              het: res.rows.filter((z) => z.call === "Possible HET").length,
            },
          ]);
        }
      }
    } catch (e) {
      fail(
        t(
          "Check the file, headers and duplicate rows. Limit 500 tests.",
          "فایل، عنوان ستون‌ها و ردیف‌های تکراری را بررسی کنید. حداکثر ۵۰۰ آزمون.",
        ) +
          " " +
          (e.message?.match(/row (\d+)/)?.[1] || ""),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="reviewTool controls" dir={fa ? "rtl" : "ltr"}>
      <summary>
        <FileCheck2 size={16} />
        {t("Compare with independent controls", "مقایسه با جواب‌های تأییدشده")}
      </summary>
      <p>
        {t(
          "Use independent results for open files. This local template and its export contain filenames.",
          "جواب مستقل فایل‌های باز را وارد کنید. الگو و خروجی این قسمت نام فایل‌ها را دارند و روی همین دستگاه تهیه می‌شوند.",
        )}
      </p>
      <button onClick={template}>
        {t("Download template", "دریافت الگوی کنترل")}
      </button>
      <p>
        {t(
          "Enter the assembly and transcript key, exact genomic HGVS and present or absent. Negative controls require SNVs and two good reads.",
          "کلید مرجع، نام دقیق ژنومی و present برای مثبت یا absent برای منفی را وارد کنید. کنترل منفی فقط برای تغییر تک‌بازی با دو خوانش مناسب است.",
        )}
      </p>
      <code dir="ltr">
        hg38_NM_000518.5 · NC_000011.10:g.5227002T&gt;A · present
      </code>
      <input
        type="file"
        aria-label="Controls CSV"
        accept=".csv,.tsv"
        disabled={busy}
        onChange={(e) => {
          set(null);
          fail("");
          updateTrials([]);
          setFile(e.target.files[0]);
        }}
      />
      <button
        className="primary"
        disabled={busy || !file}
        onClick={() => run()}
      >
        {busy
          ? t("Comparing…", "در حال مقایسه…")
          : t("Compare controls", "بررسی کنترل‌ها")}
      </button>
      <button disabled={busy || !file} onClick={() => run(true)}>
        {t("Compare HET cutoffs", "مقایسهٔ آستانه‌های هتروزیگوت")}
      </button>
      <small>
        {t(
          "Optional columns: HET/HOM and full transcript HGVS. Use one row per independent control site.",
          "ستون‌های اختیاری برای HET یا HOM و نام کامل HGVS هستند. هر جایگاه هر نمونه را یک بار وارد کنید.",
        )}
      </small>
      {error && <p role="alert">{error}</p>}
      {result && (
        <div role="status">
          <strong>
            {t("Matched", "منطبق")} {result.counts.match || 0} ·{" "}
            {t("Different", "متفاوت")} {result.counts.different || 0} ·{" "}
            {t("Unresolved", "نامشخص")} {result.counts.unresolved || 0}
          </strong>
          <p>
            {t(
              "Counts reflect screening flags under default analysis settings. Unresolved results stay separate.",
              "شمارش براساس پیشنهادهای برنامه با آستانهٔ پیش‌فرض است. موارد نامشخص جدا می‌مانند.",
            )}
          </p>
          <div dir="ltr">
            {" "}
            {["TP", "FP", "TN", "FN"]
              .map((k) => k + " " + (result.metrics[k] || 0))
              .join(" · ")}{" "}
          </div>
          {[
            [
              t("Flag sensitivity", "حساسیت علامت‌گذاری"),
              "sensitivity",
              "positive",
            ],
            [t("Specificity", "ویژگی"), "specificity", "negative"],
            [
              t("Genotype agreement", "تطابق زیگوسیتی"),
              "zygosity",
              "genotypeTotal",
            ],
            [t("HGVS agreement", "تطابق نام‌گذاری"), "hgvs", "namingTotal"],
          ].map(([label, k, n]) => (
            <div className="annotationRow" key={k}>
              {label}
              <bdi>
                {result.metrics[k] == null
                  ? t("Insufficient data", "داده کافی نیست")
                  : result.metrics[k] + "% (n=" + result.metrics[n] + ")"}
              </bdi>
            </div>
          ))}
          <details>
            <summary>
              {t("By Q at genomic start", "تفکیک براساس Q در آغاز بازهٔ ژنومی")}
            </summary>
            {Object.entries(result.bands).map(([key, m]) => (
              <p dir="ltr" key={key}>
                {key} ·{" "}
                {["TP", "FP", "TN", "FN", "unresolved"]
                  .map((k) => k + " " + (m[k] || 0))
                  .join(" · ")}
              </p>
            ))}
          </details>
          {trials.map((z) => (
            <div className="trial" dir="ltr" key={z.threshold}>
              {Math.round(z.threshold * 100)}% · HET {z.het} · TP{" "}
              {z.metrics.TP || 0} · FP {z.metrics.FP || 0} · FN{" "}
              {z.metrics.FN || 0} · TN {z.metrics.TN || 0}
            </div>
          ))}
          <small>
            {t(
              "Only evaluable rows enter each metric. A flag is not a confirmed diagnosis.",
              "هر شاخص فقط ردیف‌های قابل ارزیابی را می‌شمارد. پیشنهاد تغییر نیاز به بازبینی دارد.",
            )}
          </small>
          {result.rows.map((r, i) => (
            <div className="annotationRow" key={i}>
              <bdi>{r.file}</bdi>
              <small dir="ltr">
                {r.hgvs} · {r.expected}
              </small>
              {t(...controlLabels[r.status])}
            </div>
          ))}
          <button
            onClick={async () =>
              save(
                "controls.xlsx",
                await api(
                  "excel",
                  {
                    Metrics: [
                      ["Metric", "Value"],
                      ...Object.entries(result.metrics),
                    ],
                    Thresholds: [
                      [
                        "Threshold",
                        "HET",
                        "TP",
                        "FP",
                        "TN",
                        "FN",
                        "Unresolved",
                      ],
                      ...trials.map((z) => [
                        z.threshold,
                        z.het,
                        ...["TP", "FP", "TN", "FN", "unresolved"].map(
                          (k) => z.metrics[k] || 0,
                        ),
                      ]),
                    ],
                    Controls: [
                      [
                        "File",
                        "Reference",
                        "GenomicHGVS",
                        "Expected",
                        "Screen",
                        "Q",
                        "Genotype",
                        "Name",
                        "Genotype match",
                        "Name match",
                      ],
                      ...result.rows.map((x) => [
                        x.file,
                        x.ref,
                        x.hgvs,
                        x.expected,
                        x.status,
                        x.q,
                        x.call,
                        x.name,
                        x.genotype,
                        x.naming,
                      ]),
                    ],
                  },
                  true,
                ),
              )
            }
          >
            Excel · {result.rows.length}
          </button>
        </div>
      )}
    </details>
  );
}

export function Report({ a, current, lab, logo, log, t, fa, settings, notes }) {
  const r = a.ref;
  const latest = log.filter(
    (x, i) => x.ref === r?.key && log.findIndex((z) => z.key === x.key) === i,
  );
  const rows = latest.filter(
    (x) => settings.scope === "all" || x.state === "Accepted",
  );
  return (
    <article className="reportPage" dir={fa ? "rtl" : "ltr"}>
      <div className="reportTop">
        {logo && <img src={logo} alt="" />}
        <div>
          <b>{lab}</b>
          <h2>
            {settings.title ||
              t("Sanger sequencing review", "گزارش بازبینی توالی‌یابی سنگر")}
          </h2>
        </div>
        <time>{new Date().toLocaleDateString(fa ? "fa-IR" : "en-GB")}</time>
      </div>
      <div className="reportMeta">
        <div>
          <small>{t("Sample code", "کد نمونه")}</small>
          <bdi>
            {notes.code ||
              [current.batch, current.group, current.well].join(" / ")}
          </bdi>
        </div>
        <div>
          <small>{t("Reference", "مرجع")}</small>
          <bdi>{r ? [r.gene, r.tx, r.build].join(" · ") : "—"}</bdi>
        </div>
        <div>
          <small>{t("Analysis", "تحلیل")}</small>
          <bdi>
            {a.mode} · {a.other ? "F + R" : t("Single read", "تک‌خوانش")}
          </bdi>
        </div>
        <div>
          <small>{t("Reviewer", "بازبین")}</small>
          {settings.reviewer || "—"}
        </div>
      </div>
      {settings.qc && (
        <p dir="ltr">
          <bdi dir="ltr">
            Q30 {a.d.q.some((q) => q >= 0) ? current.q30 + "%" : "—"}
          </bdi>{" "}
          ·{" "}
          <bdi>
            {t("Aligned bases", "باز هم‌تراز")}{" "}
            {r ? a.cols.filter((x) => x.one).length : 0}
          </bdi>{" "}
          ·{" "}
          <bdi>
            {t("Identity", "تطابق")}{" "}
            <bdi dir="ltr">{a.identity == null ? "—" : a.identity + "%"}</bdi>
          </bdi>
        </p>
      )}
      {(!r || a.filenameMismatch || a.warn) && (
        <p className="reportWarn">
          {!r
            ? t("No aligned reference", "مرجع هم‌تراز موجود نیست")
            : a.filenameMismatch
              ? t(
                  "Check file label against reference",
                  "نام فایل و مرجع هم‌خوان نیستند",
                )
              : a.warn}
        </p>
      )}
      <h4>
        {settings.scope === "all"
          ? t("Latest review decisions", "آخرین تصمیم‌های بازبینی")
          : t("Accepted findings", "موارد پذیرفته‌شده")}{" "}
        · {rows.length}
      </h4>
      {!rows.length && (
        <p>
          {t(
            "No saved items in this section. Variation is not excluded.",
            "موردی در این بخش ثبت نشده است. وجود تغییر رد نمی‌شود.",
          )}
        </p>
      )}
      {rows.map((x) => (
        <section key={x.n}>
          <b>{statusText(x.state, fa)}</b> ·{" "}
          {zygosityText(x.record.zygosity, fa)}{" "}
          {x.manual && t(" · Manual hypothesis", " · فرضیهٔ دستی")}
          <small>
            {" "}
            ·{" "}
            <bdi>
              {x.mode} · {x.time?.slice(0, 10)}
            </bdi>
          </small>
          <div dir="ltr">
            {x.record.flankAlias && (
              <div>
                {t("Flanking alias", "نام رایج خارج رونوشت")} ·{" "}
                <bdi>{x.record.flankAlias}</bdi>
              </div>
            )}
            {[x.record.c, x.record.g, x.record.protein]
              .filter(Boolean)
              .join(" · ") || x.gPos}
          </div>
          {settings.comments && x.note && <p>{x.note}</p>}
        </section>
      ))}
      {notes.summary && (
        <>
          <h4>{t("Reviewer notes", "یادداشت بازبین")}</h4>
          <p>{notes.summary}</p>
        </>
      )}
      <div className="reportEnd">
        {t(
          "Research review only. The result is limited to the sequenced region and requires expert verification.",
          "صرفاً برای بازبینی پژوهشی. نتیجه محدود به ناحیهٔ خوانده‌شده است و نیاز به بررسی کارشناس دارد.",
        )}
      </div>
    </article>
  );
}
export function Builder({ report, update, write }) {
  const { settings, notes, t, fa } = report;
  return (
    <div dir={fa ? "rtl" : "ltr"} className="builder">
      <div className="reportFields">
        {["title", "reviewer", "code"].map((k, i) => (
          <label key={k}>
            {
              [
                t("Report title", "عنوان گزارش"),
                t("Reviewer", "بازبین"),
                t("Sample code", "کد نمونه"),
              ][i]
            }
            <input
              maxLength={100}
              aria-label={k}
              value={(k === "code" ? notes : settings)[k] || ""}
              onChange={(e) =>
                (k === "code" ? write : update)({ [k]: e.target.value })
              }
            />
          </label>
        ))}
        <label>
          {t("Include", "محتوای گزارش")}
          <select
            value={settings.scope}
            onChange={(e) => update({ scope: e.target.value })}
          >
            <option value="accepted">
              {t("Accepted only", "فقط موارد پذیرفته‌شده")}
            </option>
            <option value="all">
              {t("All latest decisions", "همهٔ تصمیم‌های نهایی هر مورد")}
            </option>
          </select>
        </label>
      </div>
      <label>
        {t("Reviewer notes", "یادداشت بازبین")}
        <textarea
          rows={2}
          maxLength={4000}
          value={notes.summary || ""}
          onChange={(e) => write({ summary: e.target.value })}
        />
      </label>
      {["qc", "comments"].map((k, i) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={settings[k]}
            onChange={(e) => update({ [k]: e.target.checked })}
          />
          {
            [
              t("Quality summary", "خلاصهٔ کیفیت"),
              t("Review comments", "یادداشت‌های بازبینی"),
            ][i]
          }
        </label>
      ))}
      <small>
        {t(
          "Template settings stay on this device. Sample code and report notes last until reload.",
          "تنظیمات قالب روی دستگاه می‌ماند. کد نمونه و یادداشت گزارش تا بازخوانی صفحه حفظ می‌شوند.",
        )}
      </small>
      <h4>{t("Print preview", "پیش‌نمایش چاپ")}</h4>
      <Report {...report} />
      <button className="primary" onClick={() => window.print()}>
        <Printer size={16} /> PDF · {t("Print report", "چاپ گزارش")}
      </button>
    </div>
  );
}
