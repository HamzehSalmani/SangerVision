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
          "Type a read number or HGVS such as c.20A>T and press Enter. A read number counts bases in the file, while c. uses the selected transcript.",
          "شمارهٔ باز فایل یا عبارتی مثل c.20A>T را بنویسید و Enter بزنید. شمارهٔ باز از ابتدای فایل شمرده می‌شود و مختصات c. به رونوشت انتخابی وابسته است.",
        ],
        [
          ".inspector .choice",
          "Review a change",
          "بررسی تغییر",
          "Select a peak to open the inspector. For a manual change, choose the edit type and enter any new bases. Check the HGVS preview and both traces before recording your review.",
          "با انتخاب پیک، بررسی جایگاه را باز کنید. برای تغییر دستی، نوع تغییر و در صورت نیاز بازهای جدید را وارد کنید. پیش از ثبت نظر، پیش‌نمایش HGVS و هر دو خوانش را بررسی کنید.",
        ],
        [
          ".resultBar",
          "Check the evidence",
          "بررسی شواهد",
          "Select a finding to locate its peaks. Check quality and coverage. A provisional genotype with a warning still needs review.",
          "روی یک پیشنهاد بزنید تا پیک‌هایش را ببینید. زبانه‌های کیفیت و پوشش را بررسی کنید. زیگوسیتی پیشنهادی همراه هشدار نیاز به بازبینی دارد.",
        ],
        [
          "header .primary",
          "Export your work",
          "گرفتن خروجی",
          "Open Export to choose a report. Save your project before reloading. You can repeat this tour from Help.",
          "از «خروجی» گزارش دلخواه را بگیرید. پیش از بازخوانی صفحه پروژه را ذخیره کنید. از بخش راهنما می‌توانید تور را دوباره ببینید.",
        ],
      ]
    : [
        [
          ".dropArea .primary",
          "Welcome to SangerVision",
          "به SangerVision خوش آمدید",
          "Choose your own AB1, ABI or SCF v3 files, or drop a ZIP or RAR archive here. You can select both directions together.",
          "فایل‌های AB1، ABI یا SCF نسخهٔ ۳ را انتخاب کنید یا آرشیو ZIP یا RAR را اینجا بکشید. می‌توانید فوروارد و ریورس را با هم باز کنید.",
        ],
        [
          ".start .refLaunch",
          "Which gene are you reviewing?",
          "کدام ژن را بررسی می‌کنید؟",
          "After choosing files, enter a gene such as HBB. Select a local reference or download a missing one. For mixed batches use Auto detect or a panel. You can also choose a reference here in advance.",
          "بعد از انتخاب فایل، نام ژن مثل HBB را وارد کنید. مرجع محلی را انتخاب کنید یا مرجع جدید را دریافت کنید. برای چند ژن، تشخیص خودکار یا پنل را انتخاب کنید. از اینجا هم می‌توانید مرجع را از قبل تعیین کنید.",
        ],
        [
          ".start .refLaunch + button",
          "Continue with your files",
          "ادامه با فایل‌های خودتان",
          "Reopen a saved project here. The tour continues once a read opens. Use the tour button anytime to start again.",
          "پروژهٔ ذخیره‌شده را از اینجا باز کنید. وقتی اولین خوانش باز شود، تور روی نمودار ادامه پیدا می‌کند. دکمهٔ «تور آموزشی» همیشه در صفحهٔ شروع در دسترس است.",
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
