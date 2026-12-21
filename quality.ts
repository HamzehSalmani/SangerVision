// The same bins drive the overview, individual base marks and QC key.
export function qColor(q) {
  return q == null || q < 0
    ? "var(--line)"
    : q < 20
      ? "#e77939"
      : q < 30
        ? "#d9ac3a"
        : "#51bca9";
}
export function qText(q) {
  return q != null && q >= 0 ? "Q" + q : "—";
}
export function readScores(a, col) {
  return [
    [a.d, col.one],
    [a.other, col.two],
  ]
    .filter(([read]) => read)
    .map(
      ([read, signal], i) =>
        (read.dir || (i ? "2" : "1")) + " " + qText(signal?.q),
    )
    .join(" · ");
}
export function signalLabel(value, fa) {
  if (!fa) return value;
  return (
    {
      "Mixed signal": "سیگنال مختلط",
      "Low ALT screen": "سیگنال ضعیف ALT",
      "Hotspot QC": "کنترل کیفیت نقطهٔ حساس",
      "Mate conflict": "اختلاف دو جهت",
      "Mixed SNV": "SNV مختلط",
      "Complex / MNV": "تغییر پیچیده / MNV",
      "Mate indel": "حذف یا درج در خوانش مقابل",
      Indel: "حذف یا درج",
    }[value] || value?.replace("Mixed register", "جابجایی پیک‌ها")
  );
}
