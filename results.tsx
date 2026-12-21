import { qColor } from "./quality";
import React, { useEffect, useRef, useState } from "react";
import {
  ListFilter,
  Activity,
  Layers,
  History,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { statusText } from "./selection";

const savedHeight = "resultsHeight";
const minHeight = 150;
const maxHeight = (el) =>
  Math.max(minHeight, el.parentElement.clientHeight - 180);

function Divider({ pane, t, setHeight }) {
  const drag = useRef(null);
  const handle = useRef(null);
  const title = t(
    "Drag to resize results. Double-click to reset.",
    "برای تغییر ارتفاع بکشید. برای بازنشانی دوبار کلیک کنید.",
  );
  useEffect(() => {
    const el = pane.current,
      grip = handle.current;
    const observer = new ResizeObserver(() => {
      if (!el.isConnected || !grip.isConnected) return;
      const value = el.offsetHeight;
      grip.setAttribute("aria-valuenow", String(value));
      grip.setAttribute(
        "aria-valuemax",
        String(Math.max(value, maxHeight(el))),
      );
    });
    observer.observe(el);
    observer.observe(el.parentElement);
    return () => observer.disconnect();
  }, []);
  function size(value, save = false) {
    const next = Math.round(
      Math.max(minHeight, Math.min(maxHeight(pane.current), value)),
    );
    setHeight(next);
    if (save) localStorage.setItem(savedHeight, String(next));
  }
  function reset() {
    localStorage.removeItem(savedHeight);
    setHeight(0);
  }
  return (
    <div
      className="divider"
      role="separator"
      ref={handle}
      aria-label={title}
      title={title}
      tabIndex={0}
      aria-controls="results"
      aria-orientation="horizontal"
      aria-valuemin={minHeight}
      onKeyDown={(e) => {
        if (!["ArrowUp", "ArrowDown", "Home", "End", "Enter"].includes(e.key))
          return;
        e.preventDefault();
        if (e.key === "Enter") return reset();
        const delta = e.key === "ArrowUp" ? 32 : -32;
        size(
          e.key === "Home"
            ? minHeight
            : e.key === "End"
              ? maxHeight(pane.current)
              : pane.current.offsetHeight + delta,
          true,
        );
      }}
      onDoubleClick={reset}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        drag.current = { y: e.clientY, height: pane.current.offsetHeight };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current && e.currentTarget.hasPointerCapture(e.pointerId))
          size(drag.current.height + drag.current.y - e.clientY);
      }}
      onPointerUp={(e) => {
        if (drag.current && Math.abs(e.clientY - drag.current.y) > 1)
          size(drag.current.height + drag.current.y - e.clientY, true);
        drag.current = null;
      }}
      onLostPointerCapture={() => {
        drag.current = null;
      }}
    >
      <span />
    </div>
  );
}

export function Results({
  t,
  fa,
  tab,
  choose,
  mode,
  setMode,
  count,
  filtered,
  reviewCount,
  status,
  setStatus,
  children,
}) {
  const pane = useRef(null);
  const [height, setHeight] = useState(
    () => Number(localStorage.getItem(savedHeight)) || 0,
  );
  const expanded = mode === "expanded",
    collapsed = mode === "collapsed";
  const tabs = [
    [
      "Variants",
      t("Findings", "پیشنهادها"),
      ListFilter,
      status === "All" ? count : filtered + "/" + count,
    ],
    ["QC", t("Quality", "کیفیت"), Activity, null],
    ["Coverage", t("Coverage", "پوشش"), Layers, null],
    ["History", t("Reviews", "بررسی‌ها"), History, reviewCount || null],
  ];
  const expandTitle = expanded
    ? t("Return to chart", "بازگشت به نمودار")
    : t("Expand results", "بزرگ‌کردن نتایج");
  const foldTitle = collapsed
    ? t("Show results", "نمایش نتایج")
    : t("Collapse results", "جمع‌کردن نتایج");
  function moveTab(e) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
    const direction = (e.key === "ArrowRight" ? 1 : -1) * (fa ? -1 : 1);
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? buttons.length - 1
          : (buttons.indexOf(e.target) + direction + buttons.length) %
            buttons.length;
    buttons[next].focus();
    buttons[next].click();
  }
  return (
    <>
      {mode === "split" && <Divider pane={pane} t={t} setHeight={setHeight} />}
      <section
        className={"sheet findings " + mode + (height ? " customHeight" : "")}
        id="results"
        ref={pane}
        style={{ "--results-height": height + "px" }}
        aria-label={t("Results", "نتایج")}
      >
        <div className="resultBar" dir={fa ? "rtl" : "ltr"}>
          <div
            className="resultTabs"
            role="tablist"
            aria-label={t("Results", "نتایج")}
            onKeyDown={moveTab}
          >
            {tabs.map(([key, text, Icon, n]) => (
              <button
                key={key}
                role="tab"
                id={"tab-" + key}
                aria-selected={tab === key}
                aria-controls="results-content"
                tabIndex={tab === key ? 0 : -1}
                onClick={() => choose(key)}
              >
                <Icon size={15} aria-hidden="true" />
                {text}
                {n != null && <bdi dir="ltr">{n}</bdi>}
              </button>
            ))}
          </div>
          {tab === "Variants" && !collapsed && (
            <select
              aria-label="Status"
              title={t("Filter by suggested status", "فیلتر وضعیت پیشنهادی")}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {[
                "All",
                "Candidate",
                "Review",
                "No call",
                "Strong",
                "Check",
                "Artifact",
                "Unusable",
              ].map((v) => (
                <option key={v} value={v}>
                  {statusText(v, fa)}
                </option>
              ))}
            </select>
          )}
          <div className="resultButtons">
            <button
              className="icon"
              title={expandTitle}
              aria-label={expandTitle}
              onClick={() => setMode(expanded ? "split" : "expanded")}
            >
              {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
            <button
              className="icon"
              title={foldTitle}
              aria-label={foldTitle}
              aria-expanded={!collapsed}
              aria-controls="results-content"
              onClick={() => setMode(collapsed ? "split" : "collapsed")}
            >
              {collapsed ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
            </button>
          </div>
        </div>
        <div
          id="results-content"
          role="tabpanel"
          aria-labelledby={"tab-" + tab}
          hidden={collapsed}
        >
          {children}
        </div>
      </section>
    </>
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
