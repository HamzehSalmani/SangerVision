import React from "react";

const calls = {
  "Compatible HET": "سازگار با هتروزیگوت · نیازمند بازبینی",
  "Possible HOM": "هموزیگوت احتمالی ALT",
  "Possible HOM REF": "هموزیگوت احتمالی REF",
  "Possible HET": "هتروزیگوت احتمالی",
  "Low ALT": "سیگنال ضعیف ALT",
  Indeterminate: "نامشخص",
  "Not assessed": "ارزیابی نشده",
};
const agreements = {
  dominantReview: [
    "Matching dominant bases · review trace quality",
    "باز غالب در دو جهت یکسان است · کیفیت پیک‌ها را بازبینی کنید",
  ],
  channelsOnly: [
    "REF and ALT signals in both directions. Separate peaks could not be verified.",
    "سیگنال REF و ALT در هر دو جهت وجود دارد. تفکیک پیک‌ها قابل تأیید نیست.",
  ],
  pairedReview: [
    "Both reads show REF and ALT · review quality",
    "الگوی دو جهت با هم سازگار است · کیفیت را بررسی کنید",
  ],
  single: ["Single direction", "تک‌جهت"],
  concordant: ["Directions agree", "توافق دو جهت"],
  discordant: ["Directions disagree", "اختلاف دو جهت"],
  insufficient: ["Insufficient evidence", "شواهد ناکافی"],
};
const states = {
  alt: ["ALT dominant", "غلبهٔ ALT"],
  ref: ["REF dominant", "غلبهٔ REF"],
  both: ["REF and ALT", "هر دو پیک"],
  weak: ["Low ALT", "پیک ضعیف ALT"],
  noise: ["Noisy or low quality", "نویز یا کیفیت پایین"],
  mixed: ["Mixed indel pattern", "الگوی مختلط حذف یا درج"],
  missing: ["Insufficient trace", "سیگنال ناکافی"],
  other: ["Different pattern", "الگوی متفاوت"],
};

const reasons = {
  broad: [
    "Broad second peak. Review the trace.",
    "پیک دوم پهن است. نمودار را بازبینی کنید.",
  ],
  borderline: [
    "Below the HET threshold. Review both reads.",
    "نسبت پیک‌ها زیر آستانهٔ هتروزیگوت است. هر دو جهت را بررسی کنید.",
  ],
  localHeight: [
    "Second peak is small relative to nearby peaks.",
    "پیک دوم نسبت به پیک‌های اطراف کوتاه است.",
  ],
  shape: [
    "Peak widths are atypical or inconsistent.",
    "پهنای پیک‌ها نامتناسب یا بسیار کم است.",
  ],
  offset: [
    "The two peak centers are too far apart.",
    "فاصلهٔ مرکز دو پیک زیاد است.",
  ],
  quality: ["Base quality is too low.", "کیفیت این باز کافی نیست."],
  primary: [
    "The main peak is off-center or differs from the called base.",
    "پیک اصلی از مرکز فاصله دارد یا با باز خوانده‌شده متفاوت است.",
  ],
  third: [
    "A third channel is elevated.",
    "کانال سوم هم سیگنال قابل توجهی دارد.",
  ],
  secondary: [
    "The second signal is weak or off-center.",
    "سیگنال دوم ضعیف یا خارج از مرکز است.",
  ],
  weakRef: ["A weak REF peak remains.", "پیک ضعیف مرجع هنوز دیده می‌شود."],
  unassigned: [
    "A second signal did not pass the variant screen.",
    "سیگنال دوم از معیارهای پیشنهاد تغییر عبور نکرده است.",
  ],
  different: [
    "The trace does not match the proposed alleles.",
    "الگوی خوانش با آلل‌های پیشنهادی سازگار نیست.",
  ],
  missing: [
    "Trace or coverage is missing.",
    "کروماتوگرام یا پوشش کافی وجود ندارد.",
  ],
  short: [
    "Too few peaks for a local noise estimate.",
    "برای سنجش نویز محلی پیک کافی وجود ندارد.",
  ],
  background: [
    "The second peak is too close to background noise.",
    "ارتفاع پیک دوم به نویز زمینه نزدیک است.",
  ],
  gap: [
    "A gap or read boundary interrupts nearby bases.",
    "شکاف یا پایان خوانش در مجاورت این باز است.",
  ],
  flanks: [
    "Nearby peaks are mixed or low quality.",
    "پیک‌های مجاور مختلط یا کم‌کیفیت‌اند.",
  ],
  height: [
    "Peak height drops sharply here or nearby.",
    "ارتفاع پیک در این باز یا اطراف آن افت شدید دارد.",
  ],
  junction: [
    "Peaks across the edit are unclear.",
    "پیک‌ها در محل اتصال یا اطراف آن واضح نیستند.",
  ],
  overlap: [
    "Overlaps a shifted mixed trace.",
    "این جایگاه با ناحیهٔ جابه‌جایی پیک‌های مختلط هم‌پوشانی دارد.",
  ],
  noCall: [
    "Insufficient evidence for a variant call.",
    "برای پیشنهاد تغییر شواهد کافی نیست.",
  ],
  qc: [
    "Quality flag only. No specific ALT was assigned.",
    "این ردیف هشدار کیفیت است و آلل جایگزین مشخصی ندارد.",
  ],
  unverified: [
    "The allele or its reference coordinates are uncertain.",
    "باز یا مختصات تغییر در مرجع مشخص نیست.",
  ],
  sameDirection: [
    "Both reads have the same orientation.",
    "هر دو خوانش هم‌جهت‌اند.",
  ],
  conflict: [
    "The two reads show different patterns.",
    "الگوی پیک‌های دو جهت متفاوت است.",
  ],
  pairRequired: [
    "This change requires support in both directions.",
    "برای این نوع تغییر، شواهد هر دو جهت لازم است.",
  ],
  noAlt: [
    "Only REF is supported at this position.",
    "در این جایگاه فقط پیک مرجع پشتیبانی می‌شود.",
  ],
};
function readPattern(z, fa) {
  if (
    z.call !== "Indeterminate" ||
    z.agreement !== "insufficient" ||
    z.reads?.length !== 2
  )
    return "";
  const good = z.reads.filter((r) => ["both", "ref", "alt"].includes(r.state));
  const poor = z.reads.find((r) => ["noise", "missing"].includes(r.state));
  if (
    good.length !== 1 ||
    !poor ||
    ![
      "quality",
      "primary",
      "missing",
      "gap",
      "height",
      "flanks",
      "short",
    ].includes(poor.reason) ||
    z.reason !== poor.reason
  )
    return "";
  const r = good[0];
  if (!(r.q >= 20) || !r.refBase) return "";
  if (r.state === "both" && !(r.hetLimit && r.peakRatio >= r.hetLimit))
    return "";
  const signal =
    r.state === "both"
      ? [r.refBase, r.altBase].join("/")
      : r.state === "alt"
        ? r.altBase
        : r.refBase;
  if (!signal) return "";
  return fa
    ? "الگوی تک‌جهت " + signal + " · زیگوسیتی نامشخص"
    : "One read " + signal + " · indeterminate";
}
function label(z, fa) {
  if (z.agreement === "single" && z.reads[0]?.dominantDeletion) {
    if (z.call === "Possible HOM")
      return fa
        ? "هموزیگوت احتمالی · نیازمند خوانش مقابل"
        : "Possible HOM ALT · opposite read needed";
    return fa
      ? "حذف غالب · زیگوسیتی نامشخص"
      : "Dominant deletion · genotype unresolved";
  }
  const pattern = readPattern(z, fa);
  if (pattern) return pattern;
  if (z.agreement === "channelsOnly")
    return fa
      ? "دو سیگنال در هر دو جهت · زیگوسیتی نامشخص"
      : "Two signals in both reads · indeterminate";
  return fa
    ? calls[z.call]
    : z.call === "Possible HOM"
      ? "Possible HOM ALT"
      : z.call;
}
export function shortZygosityText(z, fa) {
  switch (z?.call) {
    case "Compatible HET":
      return fa ? "سازگار با هتروزیگوت" : "Compatible with HET";
    case "Possible HOM":
      return fa ? calls[z.call] : "Possible HOM ALT";
    case "Possible HOM REF":
    case "Possible HET":
      return fa ? calls[z.call] : z.call;
    default:
      return "";
  }
}

export function zygosityText(z, fa) {
  if (!z) return "—";
  if (z.reads[0]?.dominantDeletion || readPattern(z, fa)) return label(z, fa);
  if (z.call === "Indeterminate" && z.agreement !== "channelsOnly") {
    const notes = {
      overlap: ["Mixed indel region", "ناحیهٔ حذف یا درج مختلط"],
      quality: ["Low base quality", "کیفیت پایین باز"],
      conflict: ["Reads disagree", "اختلاف دو جهت"],
      flanks: ["Adjacent peaks", "پیک‌های مجاور"],
      background: ["Background noise", "نویز زمینه"],
      pairRequired: ["Opposite read needed", "نیاز به خوانش مقابل"],
      noCall: ["No call", "تغییر تأیید نشده"],
      qc: ["QC only", "فقط هشدار کیفیت"],
      third: ["Third signal", "سیگنال سوم"],
    };
    const note = notes[z.reason];
    if (note) return label(z, fa) + " · " + note[fa ? 1 : 0];
  }
  if (
    z.agreement === "dominantReview" ||
    (z.call.startsWith("Possible HOM") && z.reason)
  )
    return (
      label(z, fa) +
      (fa ? " · بازبینی" : " · review") +
      (z.agreement === "single" ? " · " + agreements.single[fa ? 1 : 0] : "")
    );
  const single =
    z.agreement === "single" &&
    (z.call.startsWith("Possible") || z.call === "Low ALT");
  return label(z, fa) + (single ? " · " + agreements.single[fa ? 1 : 0] : "");
}

function ratio(row) {
  if (row.alt == null || !row.ref) return "";
  return (row.alt / row.ref).toFixed(2);
}

export const zygosityColumns = [
  "Zygosity (provisional)",
  "Direction agreement",
  "Read evidence",
  "Allele dropout cannot be excluded",
  "Reason for uncertainty",
];
export function zygosityValues(z) {
  if (!z) return zygosityColumns.map(() => "");
  return [
    label(z, false),
    z.agreement,
    z.reads
      .map((row) =>
        [
          row.direction,
          states[row.state][0],
          row.background != null
            ? "Background " + row.background + " / " + row.samples + " peaks"
            : "",
          row.peakRatio != null
            ? "H2/H1 " +
              row.peakRatio.toFixed(3) +
              " / HET threshold " +
              row.hetLimit
            : "",
          reasons[row.reason]?.[0],
          row.q == null || row.q < 0 ? "" : "Q" + row.q,
          row.ref != null
            ? ["REF", row.refBase, row.ref].filter((x) => x != null).join(" ")
            : "",
          row.alt != null
            ? ["ALT", row.altBase, row.alt, "ALT/REF", ratio(row) || "–"]
                .filter((x) => x != null)
                .join(" ")
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      )
      .join(" / "),
    z.dropout ? "Review" : "",
    reasons[z.reason]?.[0] || "",
  ];
}

export function Zygosity({ z, fa, t }) {
  if (!z) return null;
  return (
    <section className="zygosity" dir={fa ? "rtl" : "ltr"}>
      <div className="zygoHead">
        <b>
          {z.call === "Not assessed"
            ? t("Peak pattern", "الگوی پیک")
            : t("Zygosity", "زیگوسیتی")}
        </b>
        <strong>
          {z.call === "Not assessed"
            ? t("No genotype", "بدون تعیین ژنوتیپ")
            : label(z, fa)}
        </strong>
      </div>
      <small>{t(...agreements[z.agreement])}</small>
      {reasons[z.reason] && !z.reads.some((row) => row.reason === z.reason) && (
        <small className="zygoWarn">{t(...reasons[z.reason])}</small>
      )}
      {z.reads.map((row, i) => (
        <div key={i} className="direction">
          <div>
            <bdi>{row.direction}</bdi>{" "}
            <span>
              {row.reason === "borderline"
                ? t("Borderline", "مرزی")
                : t(...states[row.state])}
            </span>
            {row.q != null && row.q >= 0 && <small dir="ltr">Q{row.q}</small>}
          </div>
          {row.peakRatio > 0 && (
            <small className="peakComparison">
              {t("Second / first", "پیک دوم به اول")}{" "}
              <bdi dir="ltr">{+(100 * row.peakRatio).toFixed(1)}%</bdi> ·{" "}
              {t("HET threshold", "آستانه")}{" "}
              <bdi dir="ltr">{Math.round(100 * row.hetLimit)}%</bdi>
            </small>
          )}
          {reasons[row.reason] && (
            <small className="zygoWarn">{t(...reasons[row.reason])}</small>
          )}
          {row.ref != null && (
            <small dir="ltr" className="amplitudes">
              REF {row.refBase} {row.ref}
              {row.alt != null && (
                <>
                  {" "}
                  · ALT {row.altBase} {row.alt} · ALT/REF {ratio(row) || "—"}
                </>
              )}
              {row.otherBase && (
                <>
                  {" "}
                  · {row.otherBase} {row.otherHeight}
                </>
              )}
            </small>
          )}
        </div>
      ))}
      {z.dropout && (
        <small className="zygoWarn">
          {t(
            "Allele dropout can mimic homozygosity, even with matching reads.",
            "تکثیر نشدن یک آلل می‌تواند حتی در دو خوانش منطبق، الگوی هموزیگوت ایجاد کند.",
          )}
        </small>
      )}
      {z.call === "Low ALT" && (
        <small className="zygoWarn">
          {t(
            "Review for possible mosaicism or artifact. Peak heights alone cannot distinguish them.",
            "موزاییسم یا خطای فنی را بررسی کنید. ارتفاع پیک به‌تنهایی برای تفکیک این دو کافی نیست.",
          )}
        </small>
      )}
      {z.call === "Not assessed" && (
        <small>
          {t(
            "No diploid inference in this mode or reference.",
            "برای این حالت یا مرجع، زیگوسیتی دیپلوئید تعیین نمی‌شود.",
          )}
        </small>
      )}
      {z.agreement === "single" && z.call !== "Not assessed" && (
        <small>
          {t(
            "Check the opposite direction before relying on this result.",
            "خوانش جهت مقابل را هم بررسی کنید.",
          )}
        </small>
      )}
      {z.reads.some((row) => row.alt != null) && (
        <small>
          {t(
            "Peak heights only · not VAF",
            "نسبت ارتفاع پیک‌ها معادل VAF نیست.",
          )}
        </small>
      )}
    </section>
  );
}
