import React, { useState, useRef } from "react";
import { coordinate, reverseComplement } from "./coordinates";
import "./examiner.css";
const colors = { A: "#07835e", C: "#2369dc", G: "#243549", T: "#d53144" };
export function PeakZoom({ a, i, end = i, label = "", svgRef = null }) {
  const col = a.cols[i];
  if (!col) return null;
  const low = Math.min(i, end),
    high = Math.max(i, end),
    start = Math.max(0, low - 3);
  const view = a.cols.slice(start, high + 4);
  const title =
    coordinate(a.cols[low], a.ref) +
    (low === high ? "" : " – " + coordinate(a.cols[high], a.ref)) +
    " · " +
    label;
  const width = Math.max(550, view.length * 22 + 60, title.length * 8 + 20),
    step = (width - 60) / view.length;
  const indices = [
    ["one", a.d, a.rev],
    ["two", a.other, a.rev2],
  ].filter(([side, d]) => d && view.some((z) => z[side]) && d.x.length);
  if (!indices.length) return <small>—</small>;
  return (
    <svg
      ref={svgRef}
      className="peakZoom"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={"0 0 " + width + " " + (42 + indices.length * 146)}
      direction="ltr"
      fontFamily="monospace"
      fontSize="12"
      fill="#23394c"
    >
      <rect width="100%" height="100%" fill="white" />
      <text x="10" y="17">
        {title}
      </text>
      <rect
        x={50 + step * (low - start)}
        y={25}
        width={step * (high - low + 1)}
        height="100%"
        fill="#dff3ee"
      />
      {indices.map(([side, d, rev], j) => {
        const points = view.flatMap((z, k) =>
          z[side] ? [{ k, x: d.x[z[side].i], base: z[side].b }] : [],
        );
        const sign = rev ? -1 : 1;
        const samples = points.flatMap(({ k, x }, n) => {
          const next = points[n + 1],
            count = next ? Math.abs(next.x - x) : 6;
          const list = [];
          for (let t = n ? 0 : -5; t < count; t++) {
            const p = x + sign * t;
            if (p >= 0 && p < d.t.A.length)
              list.push([
                50 +
                  step *
                    (k +
                      0.5 +
                      t * (t >= 0 && next ? (next.k - k) / count : 0.1)),
                p,
              ]);
          }
          return list;
        });
        const top = Math.max(
          1,
          ...samples.map(([, p]) =>
            Math.max(...Object.values(d.t).map((ch) => ch[p])),
          ),
        );
        return (
          <g key={side} transform={"translate(0 " + (j * 146 + 36) + ")"}>
            <text x="6" y="16">
              {d.dir || side}
            </text>
            <text x="6" y="36">
              {low === high && col[side] ? "Q" + col[side].q : ""}
            </text>
            {points.map((p) => (
              <text
                key={p.k}
                x={50 + step * (p.k + 0.5)}
                y="16"
                textAnchor="middle"
                fill={colors[p.base]}
              >
                {p.base}
              </text>
            ))}
            {Object.keys(colors).map((b) => (
              <polyline
                key={b}
                stroke={colors[b]}
                strokeWidth={1.8}
                fill="none"
                points={samples
                  .map(
                    ([x, p]) =>
                      x.toFixed(1) +
                      "," +
                      (
                        134 -
                        (103 * d.t[rev ? reverseComplement(b) : b][p]) / top
                      ).toFixed(1),
                  )
                  .join(" ")}
              />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
export function Examiner({ a, i, end, v, api, t, fa, save }) {
  const [matches, setMatches] = useState(null),
    [validated, setValidated] = useState(""),
    [busy, setBusy] = useState("");
  const svg = useRef(null),
    ref = a.ref.key,
    p = a.cols[i].p,
    name = v?.c || v?.g;
  async function run(kind) {
    setBusy(kind);
    try {
      if (kind === "nearby") setMatches(await api(kind, { ref, p }));
      else {
        const x = await api(kind, { ref, l: v.p, r: v.r, alt: v.alt, name });
        setValidated(
          x.same ? t("Matches Mutalyzer", "منطبق با Mutalyzer") : x.normalized,
        );
      }
    } catch {
      if (kind === "nearby") setMatches({ error: true });
      else setValidated(t("Could not verify", "بررسی ممکن نشد"));
    } finally {
      setBusy("");
    }
  }
  return (
    <details className="details examiner" dir={fa ? "rtl" : "ltr"}>
      <summary>{t("Peak zoom & checks", "بزرگ‌نمایی و بررسی جایگاه")}</summary>
      <div style={{ overflowX: "auto" }} dir="ltr">
        <div style={{ minWidth: Math.min(3000, Math.abs(i - end) * 18) }}>
          <PeakZoom a={a} i={i} end={end} label={name} svgRef={svg} />
        </div>
      </div>
      <small>
        {t(
          "Raw signal · independent scale per read",
          "سیگنال خام با مقیاس جدا برای هر جهت",
        )}
      </small>
      <div className="actionRow">
        <button
          disabled={
            !a.cols
              .slice(Math.max(0, Math.min(i, end) - 3), Math.max(i, end) + 4)
              .some((z) => z.one || z.two)
          }
          onClick={() =>
            svg.current &&
            save(
              "peaks.svg",
              new Blob([svg.current.outerHTML], { type: "image/svg+xml" }),
            )
          }
        >
          SVG
        </button>
        <button disabled={!!busy} onClick={() => run("nearby")}>
          {t("Similar loci", "جایگاه مشابه")}
        </button>
        {v?.syntax && name && (
          <button
            disabled={!!busy}
            title={name}
            onClick={() => run("validate")}
          >
            {t("Online HGVS check", "اعتبارسنجی آنلاین HGVS")}
          </button>
        )}
      </div>
      {v?.syntax && name && (
        <small>
          {t(
            "HGVS only is sent to Mutalyzer on click.",
            "با کلیک روی اعتبارسنجی فقط HGVS به Mutalyzer ارسال می‌شود.",
          )}
        </small>
      )}
      {busy && <p>…</p>}
      {validated && (
        <p>
          <bdi>{validated}</bdi>
        </p>
      )}
      {matches && (
        <p>
          {matches.error ? (
            t("Incomplete window", "بازه ناقص است")
          ) : (
            <>
              {t(
                "41 bases, ≤2 differences. Other local genes checked",
                "۴۱ باز با حداکثر دو اختلاف. تعداد ژن‌های دیگر بررسی‌شده در مرجع محلی",
              )}{" "}
              {matches.count} ·{" "}
              {matches.matches.join(", ") ||
                t("No local matches", "تطابق محلی یافت نشد")}
            </>
          )}
        </p>
      )}
    </details>
  );
}

export function Projects({ api, t, fa, active, getState, restore }) {
  const [list, setList] = useState([]),
    [title, setTitle] = useState(""),
    [msg, setMsg] = useState(""),
    [pending, setPending] = useState(false);
  async function refresh() {
    setList(await api("snapshots"));
  }
  React.useEffect(() => {
    refresh().catch((e) => setMsg(e.message));
  }, []);
  async function run(op, key = "") {
    setPending(true);
    setMsg("");
    try {
      if (op === "restore") {
        await restore(await api("restore", { key }));
        return;
      }
      if (
        op === "forget" &&
        !confirm(
          t(
            "Delete this local snapshot? Original files and logged reviews remain.",
            "این نسخهٔ ذخیره‌شده حذف شود؟ فایل‌های اصلی و سابقهٔ بازبینی باقی می‌مانند.",
          ),
        )
      )
        return;
      await api(op, op === "forget" ? { key } : { title, state: getState() });
      await refresh();
      setTitle("");
      setMsg(t("Done", "انجام شد"));
    } catch (e) {
      setMsg(e.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="reviewTool" dir={fa ? "rtl" : "ltr"}>
      <b>{t("Local projects", "پروژه‌های محلی")}</b>
      {active && (
        <>
          <div className="actionRow">
            <input
              aria-label="Project name"
              maxLength={90}
              value={title}
              placeholder={t("Project code", "کد پروژه")}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button
              disabled={!title.trim() || pending}
              onClick={() => run("snapshots")}
            >
              {t("Save a copy", "ذخیرهٔ نسخه")}
            </button>
          </div>
          <small>
            {t(
              "Includes filenames, traces, edits and notes in the local database. Reviews are shared by file. Open saved copies from an empty tab.",
              "نام فایل‌ها، سیگنال، ویرایش‌ها و یادداشت‌ها در پایگاه محلی ذخیره می‌شوند. بازبینی‌های ثبت‌شده برای یک فایل مشترک‌اند. پروژه را در زبانهٔ خالی باز کنید.",
            )}
          </small>
        </>
      )}
      <span role="status">{msg}</span>
      {!list.length && !active && (
        <p>{t("No saved projects", "پروژه‌ای ذخیره نشده است.")}</p>
      )}
      {list.map((z) => (
        <div className="actionRow" key={z.id}>
          <bdi>{z.title}</bdi>
          <small>{z.stamp} UTC</small>
          {!active && (
            <button disabled={pending} onClick={() => run("restore", z.id)}>
              {t("Open", "باز کردن")}
            </button>
          )}
          <button disabled={pending} onClick={() => run("forget", z.id)}>
            {t("Delete", "حذف")}
          </button>
        </div>
      ))}
    </section>
  );
}

export function Compare({ a, c, reads, api, t, fa }) {
  const [entries, setEntries] = useState([]);
  const [busy, setBusy] = useState(false);
  if (!a.ref) return null;
  async function add(id) {
    if (!id) return;
    setBusy(true);
    try {
      const b = await api("inspect", { id, ref: a.ref.key });
      const i =
        b.ref?.key === a.ref.key ? b.cols.findIndex((v) => v.g === c.g) : -1;
      setEntries((old) => [...old, { id, b, i }]);
    } catch {
      setEntries((old) => [...old, { id, i: -1 }]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="reviewTool" dir={fa ? "rtl" : "ltr"}>
      <b>
        {t("Compare traces at", "مقایسهٔ نمودارها در")}{" "}
        <bdi>{coordinate(c, a.ref)}</bdi>
      </b>
      <PeakZoom a={a} i={a.cols.indexOf(c)} label={t("Current", "فعلی")} />
      <select
        value=""
        disabled={busy}
        aria-label="Add comparison"
        onChange={(e) => add(e.target.value)}
      >
        <option value="">
          {busy ? "…" : t("Add sample or control", "افزودن نمونه یا شاهد")}
        </option>
        {reads
          .filter(
            (z) =>
              !z.control &&
              z.id !== a.d.id &&
              !entries.some((e) => e.id === z.id),
          )
          .map((z) => (
            <option key={z.id} value={z.id}>
              {z.filename}
            </option>
          ))}
      </select>
      {entries.map(({ id, b, i }) => (
        <article key={id}>
          <bdi>{reads.find((z) => z.id === id)?.filename}</bdi>
          {i >= 0 ? (
            <PeakZoom a={b} i={i} />
          ) : (
            t("No matching coverage", "پوشش منطبق پیدا نشد")
          )}
          <button
            onClick={() => setEntries(entries.filter((z) => z.id !== id))}
          >
            {t("Remove", "برداشتن")}
          </button>
        </article>
      ))}
    </section>
  );
}
