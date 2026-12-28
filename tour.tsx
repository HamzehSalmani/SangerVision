import React, { useLayoutEffect, useRef, useState } from "react";
import { GraduationCap } from "lucide-react";
import "./tour.css";

export function Tour({ workspace, fa, t, finish, switchLanguage }) {
  const steps = workspace
    ? [
        [
          ".navReads .readListToggle",
          "Choose a read",
          "انتخاب خوانش",
          "In Open reads, select the file you want to review. To add its other direction later, use Add opposite read above the chromatogram.",
          "فایل موردنظر را از «خوانش‌های باز» انتخاب کنید. برای افزودن جهت دیگر همان نمونه، از «افزودن خوانش مقابل» بالای کروماتوگرام استفاده کنید.",
        ],
        [
          ".refLaunch",
          "Check the reference",
          "بررسی مرجع",
          "Check the gene, transcript and genome build here. If the read did not align, open this menu to change the reference.",
          "ژن، رونوشت و نسخهٔ ژنوم را اینجا بررسی کنید. اگر توالی هم‌تراز نشد، از همین منو مرجع را تغییر دهید.",
        ],
        [
          ".plotScroll",
          "Read the peaks",
          "خواندن پیک‌ها",
          "Click a peak or drag to select a range. Compare REF with Sample. The ≠ symbol marks a called base that differs from the reference. Hover for the base and its position.",
          "روی پیک بزنید یا برای انتخاب بازه روی نمودار بکشید. ردیف REF را با نمونه مقایسه کنید. علامت ≠ تفاوت باز خوانده‌شده با مرجع را نشان می‌دهد. برای دیدن باز و جایگاه، ماوس را روی پیک نگه دارید.",
        ],
        [
          ".peakSearch",
          "Jump to a position",
          "رفتن به جایگاه",
          "Type a DNA sequence, a read number or HGVS such as c.20A>T and press Enter. A read number counts bases in the file, while c. uses the selected transcript.",
          "توالی DNA، شمارهٔ باز فایل یا عبارتی مثل c.20A>T را بنویسید و Enter بزنید. شمارهٔ باز از ابتدای فایل شمرده می‌شود و مختصات c. به رونوشت انتخابی وابسته است.",
        ],
        [
          ".traceModes",
          "Choose a display mode",
          "انتخاب حالت نمایش",
          "Use Normal for detailed review, Focus for more space, or Full sequence to see the chromatogram in rows. Double-click a peak in Full sequence to open it in Normal.",
          "برای بررسی دقیق از «معمولی» و برای فضای بیشتر از «تمرکز» استفاده کنید. «کل توالی» کروماتوگرام را در چند سطر نشان می‌دهد. با دوبار کلیک روی یک پیک، همان جایگاه در نمای معمولی باز می‌شود.",
        ],
        [
          ".pilotSummary",
          "Review a site",
          "بررسی جایگاه",
          "Select a peak and use Review site to see and copy its HGVS names. For a variant with a genomic name, you can look it up in ClinVar and population databases.",
          "بعد از انتخاب پیک، «بررسی جایگاه» را بزنید تا نام‌های HGVS را ببینید و کپی کنید. برای واریانت دارای نام ژنومی می‌توانید ClinVar و پایگاه‌های جمعیتی را جست‌وجو کنید.",
        ],
        [
          ".suggestedVariants .variantsHeading, .tools > .icon:first-child",
          "Suggested variants",
          "واریانت‌های پیشنهادی",
          "Open Suggested variants and choose a row to locate its peaks. Each row shows the region and, when available, a provisional zygosity.",
          "«واریانت‌های پیشنهادی» را باز کنید و روی یک ردیف بزنید تا پیک‌هایش را ببینید. هر ردیف ناحیه و در صورت وجود شواهد، زیگوسیتی احتمالی را نشان می‌دهد.",
        ],
        [
          "header .primary",
          "Export your work",
          "گرفتن خروجی",
          "Open Export and select the area of the chromatogram you want to save as a PNG.",
          "«خروجی» را باز کنید و محدودهٔ کروماتوگرام را برای ذخیره به‌صورت PNG انتخاب کنید.",
        ],
      ]
    : [
        [
          ".navOpen",
          "Welcome to SangerVision",
          "به SangerVision خوش آمدید",
          "Select Files to open AB1, ABI or SCF v3 reads. You can also drop a ZIP or RAR archive or open both directions together.",
          "روی «فایل‌ها» بزنید تا خوانش‌های AB1، ABI یا SCF نسخهٔ ۳ را باز کنید. می‌توانید آرشیو ZIP یا RAR را هم اینجا بکشید یا هر دو جهت را با هم باز کنید.",
        ],
        [
          ".navOpen",
          "Which gene are you reviewing?",
          "کدام ژن را بررسی می‌کنید؟",
          "After choosing files, select Germline or Somatic and enter the gene or RefSeq accession. MANE Select is preferred when available. Choose another transcript if needed, or use a local FASTA offline.",
          "پس از انتخاب فایل، ژرم‌لاین یا سوماتیک را تعیین کنید و نام ژن یا شناسهٔ RefSeq را وارد کنید. در صورت وجود، MANE Select اولویت دارد. می‌توانید رونوشت دیگری انتخاب کنید یا در حالت آفلاین FASTA شخصی بدهید.",
        ],
        [
          "header .replayTour",
          "Continue with your files",
          "ادامه با فایل‌های خودتان",
          "Open a read to continue the tour in the chromatogram. You can replay the tour from Settings.",
          "یک خوانش باز کنید تا تور در کروماتوگرام ادامه پیدا کند. برای دیدن دوبارهٔ تور، از «تنظیمات» وارد شوید.",
        ],
      ];
  const [i, set] = useState(0),
    dialog = useRef(null),
    box = useRef(null),
    spot = useRef(null);
  const [selector, en, ir, body, desc] = steps[i],
    last = i === steps.length - 1;
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    const position = () => {
      const w = innerWidth,
        h = innerHeight,
        b = box.current,
        r = document.querySelector(selector)?.getBoundingClientRect();
      const bw = b.offsetWidth,
        bh = b.offsetHeight;
      let x = (w - bw) / 2,
        y = (h - bh) / 2,
        show = false;
      if (
        r?.width &&
        r.height &&
        r.right > 0 &&
        r.left < w &&
        r.bottom > 0 &&
        r.top < h
      ) {
        let l = Math.max(4, r.left),
          u = Math.max(4, r.top),
          right = Math.min(w - 4, r.right),
          bottom = Math.min(h - 4, r.bottom);
        // Keep the central peaks visible even when the full plot would leave no room for the guide.
        if (selector === ".plotScroll" && bottom + bh + 26 > h && u < bh + 26) {
          if (right > bw + 120) l = Math.max(l, bw + 28);
          else if (bottom > bh + 90) u = Math.max(u, bh + 28);
        }
        const midX = Math.max(10, Math.min(w - bw - 10, (l + right - bw) / 2)),
          midY = Math.max(10, Math.min(h - bh - 10, (u + bottom - bh) / 2));
        const fit = [
          [midX, bottom + 16],
          [midX, u - bh - 16],
          [right + 16, midY],
          [l - bw - 16, midY],
        ].find(
          ([a, c]) => a >= 9 && c >= 9 && a + bw <= w - 9 && c + bh <= h - 9,
        );
        if (fit) {
          [x, y] = fit;
          show = true;
          Object.assign(spot.current.style, {
            left: l - 4 + "px",
            top: u - 4 + "px",
            width: right - l + 8 + "px",
            height: bottom - u + 8 + "px",
          });
        }
      }
      spot.current.hidden = !show;
      dialog.current.classList.toggle("noSpot", !show);
      Object.assign(b.style, { left: x + "px", top: y + "px" });
    };
    position();
    box.current.querySelector(".primary").focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(box.current);
    const target = document.querySelector(selector);
    if (target) observer.observe(target);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [selector, fa]);
  return (
    <dialog
      ref={dialog}
      className="walkthrough"
      dir={fa ? "rtl" : "ltr"}
      aria-labelledby="tourTitle"
      aria-describedby="tourText"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        finish(true);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div ref={spot} className="tourSpot" />
      <section ref={box} className="tourCard">
        <div className="tourTop">
          <GraduationCap size={19} />
          {t("Guided tour", "تور آموزشی")}
          <bdi dir="ltr">
            {i + 1} / {steps.length}
          </bdi>
          <button className="plain" onClick={switchLanguage}>
            {fa ? "English" : "فارسی"}
          </button>
        </div>
        <div className="tourMeter">
          <div style={{ width: (100 * (i + 1)) / steps.length + "%" }} />
        </div>
        <div aria-live="polite">
          <h2 id="tourTitle">{t(en, ir)}</h2>
          <p id="tourText">{t(body, desc)}</p>
        </div>
        <div className="tourActions">
          <button className="plain skipTour" onClick={() => finish(true)}>
            {t("Skip tour", "رد کردن تور")}
          </button>
          {i > 0 && (
            <button onClick={() => set(i - 1)}>{t("Back", "قبلی")}</button>
          )}
          <button
            className="primary"
            onClick={() => (last ? finish(false) : set(i + 1))}
          >
            {last ? t("Done", "پایان") : t("Next", "بعدی")}
          </button>
        </div>
      </section>
    </dialog>
  );
}
