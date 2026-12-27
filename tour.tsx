import React, { useLayoutEffect, useRef, useState } from "react";
import { GraduationCap } from "lucide-react";
import "./tour.css";

export function Tour({ workspace, fa, t, finish, switchLanguage }) {
  const steps = workspace
    ? [
        [
          ".explorer",
          "Choose a read",
          "انتخاب خوانش",
          "Select a file in the list. Before comparing forward and reverse, check the sample names and directions.",
          "یک فایل از فهرست انتخاب کنید. قبل از مقایسهٔ فوروارد و ریورس، نام نمونه و جهت هر دو فایل را بررسی کنید.",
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
          "Click a peak to select a base or drag across a range. Compare REF with the sample. Hold Option or Alt while dragging to pan without changing the selection.",
          "روی پیک کلیک کنید یا روی چند باز بکشید. ردیف مرجع را با نمونه مقایسه کنید. برای جابه‌جایی بدون تغییر انتخاب، هنگام کشیدن Option یا Alt را نگه دارید.",
        ],
        [
          "form.search",
          "Jump to a position",
          "رفتن به جایگاه",
          "Type a DNA sequence, a read number or HGVS such as c.20A>T and press Enter. A read number counts bases in the file, while c. uses the selected transcript.",
          "توالی DNA، شمارهٔ باز فایل یا عبارتی مثل c.20A>T را بنویسید و Enter بزنید. شمارهٔ باز از ابتدای فایل شمرده می‌شود و مختصات c. به رونوشت انتخابی وابسته است.",
        ],
        [
          ".pilotSummary",
          "Review a change",
          "بررسی تغییر",
          "Open the selected base summary to inspect the peaks. For a manual change, choose the edit type and enter any new bases. Check the HGVS preview and both traces before recording your review.",
          "برای دیدن جزئیات پیک، روی خلاصهٔ جایگاه زیر نمودار بزنید. برای تغییر دستی، نوع تغییر و در صورت نیاز بازهای جدید را وارد کنید. پیش از ثبت نظر، پیش‌نمایش HGVS و هر دو خوانش را بررسی کنید.",
        ],
        [
          ".suggestedVariants",
          "Check the evidence",
          "بررسی شواهد",
          "Open Suggested variants on the right and select a variant to locate its peaks. Review provisional genotypes flagged with a warning.",
          "پنل واریانت‌های پیشنهادی را در سمت راست باز کنید و روی یک واریانت بزنید تا پیک‌هایش را ببینید. زیگوسیتی‌های همراه با هشدار را بررسی کنید.",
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
          "After choosing files, select Germline or Somatic and enter a gene such as HBB. Select a local reference or download a missing one. Open files from different genes separately.",
          "بعد از انتخاب فایل، نوع تحلیل (ژرم‌لاین یا سوماتیک) را تعیین کنید و نام ژن مثل HBB را وارد کنید. مرجع محلی را انتخاب کنید یا مرجع جدید را دریافت کنید. فایل‌های ژن‌های مختلف را جداگانه باز کنید.",
        ],
        [
          "header .replayTour",
          "Continue with your files",
          "ادامه با فایل‌های خودتان",
          "Open a read to continue the tour in the chromatogram view. Use Tour on the start screen to see these steps again.",
          "یک خوانش باز کنید تا تور در نمای کروماتوگرام ادامه پیدا کند. برای دیدن دوبارهٔ این مراحل، در صفحهٔ شروع «تور آموزشی» را بزنید.",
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
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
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
