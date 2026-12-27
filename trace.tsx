import { qColor } from "./quality";
import { regionColor, regionLabel } from "./coordinates";
import React, { useRef, useState, useEffect } from "react";
import { PeakTooltip } from "./peak-tooltip";
export const bases = ["A", "C", "G", "T"];
export const color = (b) => "var(--" + (bases.includes(b) ? b : "ink") + ")";
const comp = { A: "T", C: "G", G: "C", T: "A" };

export function DifferenceMark({
  x,
  y,
  size,
}: {
  x: number;
  y: number;
  size: number;
}) {
  return (
    <text
      data-difference-mark=""
      aria-hidden="true"
      pointerEvents="none"
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fill="var(--diffInk)"
      fontFamily="system-ui, sans-serif"
      fontWeight="700"
      fontSize={size}
    >
      ≠
    </text>
  );
}

export function Trace({
  record,
  corrections = {},
  showInspector,
  index,
  end,
  select,
  first,
  panBy,
  panTo,
  count,
  zoom,
  gain,
  hide,
  filter,
  fa,
  pan,
}) {
  const ref = useRef(null),
    [{ w, h: measuredHeight }, measure] = useState({
      w: 820,
      h: record.other ? 364 : 310,
    }),
    drag = useRef(null);
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const w = Math.max(width, 330);
      measure({ w, h: Math.round((height * w) / width) });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const { cols, d, other, rev, rev2 } = record;
  const [hover, Hover] = useState<{
    index: number;
    plot: SVGSVGElement;
  } | null>(null);
  const wheel = useRef({ pixels: 0, time: 0 });
  const n = Math.min(count, cols.length),
    view = cols.slice(first, first + n),
    gutter = 60,
    step = (w - gutter - 10) / n,
    x = (i) => gutter + (i + 0.5) * step;
  const regionHeight = record.ref ? 25 : 0;
  const h = measuredHeight - regionHeight;
  const t = (en, ir) => (fa ? ir : en);
  const regions = [];
  if (record.ref) {
    view.forEach((column, j) => {
      const label = regionLabel(column, t);
      const previous = regions.at(-1);
      if (!label) return;
      if (previous?.label === label && previous.end === j) {
        previous.end += 1;
        return;
      }
      regions.push({ label, color: regionColor(column), start: j, end: j + 1 });
    });
  }
  const different = (c, q) =>
    !!record.ref &&
    bases.includes(c.base) &&
    bases.includes(q?.b) &&
    q.b !== c.base;
  const plotX = (e) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - bounds.left) * w) / bounds.width - gutter;
  };
  useEffect(() => {
    Hover(null);
  }, [first, count, pan]);
  useEffect(() => {
    const el = ref.current;
    function scroll(e) {
      if (e.ctrlKey || e.metaKey) {
        if (e.deltaY) {
          e.preventDefault();
          zoom(Math.sign(e.deltaY));
        }
        return;
      }
      const horizontal = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      if (
        !horizontal ||
        (!e.shiftKey && Math.abs(horizontal) < Math.abs(e.deltaY))
      )
        return;
      e.preventDefault();
      const stepPx = (el.getBoundingClientRect().width * step) / w;
      const state = wheel.current;
      if (e.timeStamp - state.time > 200 || horizontal * state.pixels < 0)
        state.pixels = 0;
      state.time = e.timeStamp;
      state.pixels +=
        horizontal *
        (e.deltaMode === 1 ? stepPx : e.deltaMode === 2 ? stepPx * n : 1);
      const delta = Math.trunc(state.pixels / stepPx);
      if (delta) {
        state.pixels -= delta * stepPx;
        panBy(delta);
      }
    }
    el.addEventListener("wheel", scroll, { passive: false });
    return () => el.removeEventListener("wheel", scroll);
  }, [n, w, step, zoom, panBy]);
  const mid = (e) =>
    Math.min(
      first + n - 1,
      Math.max(first, Math.floor(plotX(e) / step) + first),
    );
  const flagged = new Set(record.variants.map((v) => v.p));
  const weight = Math.max(1, Math.floor(36 / step));
  // Keep labels and base spacing fixed as the available panel height changes.
  const height = other ? (h - 96) / 2 : h - 74;
  function letter(row, j, y, value, differs) {
    const width = Math.min(20, step - 1);
    return (
      <g data-row={row} data-difference={differs || undefined}>
        {differs && (
          <rect
            x={x(j) - width / 2}
            y={y - 14}
            width={Math.max(1, width)}
            height={18}
            rx={Math.min(4, width / 4)}
            fill="var(--diffBg)"
          />
        )}
        {step >= 8 && (
          <text
            x={x(j)}
            y={y}
            fontWeight="700"
            fontSize={Math.min(13, step * 1.12)}
            fill={color(value)}
          >
            {value || "–"}
          </text>
        )}
      </g>
    );
  }
  function tag(label, y, description, refRow = false) {
    return (
      <g data-label={label}>
        <title>{description}</title>
        <rect
          x={5}
          y={y - 14}
          width={gutter - 10}
          height={19}
          rx={5}
          fill={refRow ? "var(--tint)" : "var(--soft)"}
          stroke={refRow ? "var(--teal)" : "var(--line)"}
          strokeWidth={0.7}
        />
        <text
          x={gutter / 2}
          y={y}
          fill={refRow ? "var(--teal)" : "var(--ink)"}
          fontSize={11}
          fontWeight="700"
        >
          {label}
        </text>
      </g>
    );
  }
  function track(read, flip, side, start) {
    let points = view
      .map((col, j) => ({ i: col[side]?.i, j }))
      .filter((o) => o.i != null);
    let t = read.t,
      px = read.x;
    let p = points.map((o) => px[o.i]),
      y = start + height - 8;
    let xs = [],
      max = 1;
    if (px.length && p.length) {
      for (let j = 0; j < p.length; j++) {
        let u = p[j],
          v = p[j + 1] ?? u + (flip ? -10 : 10),
          dx = x(points[j].j),
          ex = x(points[j + 1]?.j ?? points[j].j + 1);
        if (j === 0)
          for (let a = -5; a < 0; a++)
            xs.push([dx + (a * step) / 10, u + a * (flip ? -1 : 1)]);
        for (let a = 0; a < Math.abs(v - u); a++) {
          if (j === p.length - 1 && a > 5) break;
          xs.push([
            dx + ((ex - dx) * a) / Math.abs(v - u),
            u + a * Math.sign(v - u),
          ]);
        }
      }
      for (let [, a] of xs)
        for (let b of bases) max = Math.max(max, t[b]?.[a] || 0);
    }
    return (
      <g>
        <line y1={y} y2={y} x2={w} stroke="var(--line)" />
        {side === "one"
          ? tag(
              "Sample",
              start + 15,
              fa ? "بازهای خوانش فعال" : "Active read base calls",
            )
          : tag(
              "Mate",
              start + 15,
              fa ? "بازهای خوانش مقابل" : "Paired read base calls",
            )}
        <text x={gutter / 2} y={start + 38} fill="var(--muted)" fontSize={10}>
          {read.dir || "READ"}
          {flip ? " RC" : ""}
        </text>
        <text x={gutter / 2} y={start + 52} fill="var(--muted)" fontSize={10}>
          {read.well}
        </text>
        {view.map((col, j) => {
          let q = col[side];
          const edited = side === "one" && q && corrections[q.i];
          const shown = edited
            ? flip
              ? comp[edited] || edited
              : edited
            : q?.b;
          return (
            <g key={j}>
              {edited && (
                <rect
                  x={x(j) - step * 0.4}
                  y={start - 1}
                  width={step * 0.8}
                  height={21}
                  fill="#9768e53b"
                  stroke="#9966df"
                  rx="3"
                />
              )}
              {letter(side, j, start + 15, shown, !edited && different(col, q))}
              <rect
                x={x(j) - step * 0.31}
                y={start + 21}
                width={step * 0.62}
                height={3}
                fill={qColor(q?.q)}
                rx="1"
              />
            </g>
          );
        })}
        {xs.length > 0 &&
          bases
            .filter((b) => !hide.includes(b))
            .map((b) => {
              let a = t[flip ? comp[b] : b];
              function line(smooth) {
                return xs
                  .map(([u, v], i) => {
                    let h = a?.[v] || 0;
                    if (smooth)
                      h = (2 * h + (a[v - 1] || 0) + (a[v + 1] || 0)) / 4;
                    return (
                      (i ? "L" : "M") +
                      u.toFixed(1) +
                      "," +
                      (
                        y -
                        Math.min(
                          height - 38,
                          (Math.max(0, h) * (height - 38) * gain) / max,
                        )
                      ).toFixed(1)
                    );
                  })
                  .join("");
              }
              return (
                <g
                  key={b}
                  fill="none"
                  stroke={color(b)}
                  strokeWidth={1.65}
                  strokeLinejoin="round"
                >
                  <path d={line(false)} opacity={filter ? 0.25 : 1} />
                  {filter && <path d={line(true)} />}
                </g>
              );
            })}
        {!xs.length && (
          <text
            x={(w + gutter) / 2}
            y={start + (height + 22) / 2}
            fill="var(--muted)"
            fontFamily="Inter, Vazirmatn, sans-serif"
            fontSize={12}
          >
            {px.length
              ? fa
                ? "این بازه پوشش ندارد"
                : "No coverage here"
              : fa
                ? "فایل بدون دادهٔ پیک"
                : "No peak data in file"}
          </text>
        )}
      </g>
    );
  }

  const hovered =
    hover && hover.index >= first && hover.index < first + n
      ? cols[hover.index]
      : null;
  const hoveredVariant =
    hovered &&
    record.variants.find(
      (variant) => variant.p === hovered.p && variant.alt != null,
    );
  return (
    <div
      ref={ref}
      data-start={first}
      className={other ? "trace paired" : "trace"}
    >
      <svg
        id="diagram"
        xmlns="http://www.w3.org/2000/svg"
        viewBox={"0 0 " + w + " " + measuredHeight}
        width="100%"
        role="img"
        aria-label="Chromatogram"
        aria-describedby="traceLegend"
        style={{
          touchAction: "none",
          cursor: pan ? "grab" : "crosshair",
          fontFamily: "monospace",
          fontSize: 13,
          userSelect: "none",
        }}
        textAnchor="middle"
        onPointerLeave={() => Hover(null)}
        onContextMenu={(e) => {
          e.preventDefault();
          if (plotX(e) < 0) return;
          select(mid(e));
          showInspector();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || drag.current || plotX(e) < 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const i = mid(e);
          const inside =
            index !== end &&
            i >= Math.min(index, end) &&
            i <= Math.max(index, end);
          const move = pan || e.altKey;
          // Delay a click inside the current range until we know it is not a pan.
          const pending = inside && !move && !e.shiftKey;
          drag.current = {
            id: e.pointerId,
            i,
            x: e.clientX,
            first,
            move,
            pending,
            step: (e.currentTarget.getBoundingClientRect().width * step) / w,
          };
          Hover(null);
          if (!move && !pending) select(i);
        }}
        onPointerMove={(e) => {
          const a = drag.current;
          if (!a) {
            if (e.pointerType === "mouse") {
              const position = plotX(e);
              Hover(
                position < 0 || position >= step * n
                  ? null
                  : { index: mid(e), plot: e.currentTarget },
              );
            }
            return;
          }
          if (a.id !== e.pointerId) return;
          const distance = a.x - e.clientX;
          if (a.pending) {
            if (Math.abs(distance) < 4) return;
            a.pending = false;
            a.move = true;
          }
          if (a.move) panTo(a.first + Math.round(distance / a.step));
          else select(a.i, mid(e));
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.id === e.pointerId) drag.current = null;
        }}
        onPointerUp={(e) => {
          const a = drag.current;
          if (a?.id !== e.pointerId) return;
          if (a.pending) select(a.i);
          if (!a.move) showInspector();
          drag.current = null;
        }}
      >
        <desc id="traceLegend">
          {!record.ref
            ? fa
              ? "خوانش بدون هم‌ترازی با مرجع"
              : "Sample without reference alignment"
            : fa
              ? "ردیف REF مرجع است. Sample خوانش فعال و Mate خوانش مقابل است. علامت نابرابری و زمینهٔ کهربایی اختلاف باز با مرجع را مشخص می‌کنند."
              : "REF is the reference, Sample the active read and Mate the paired read. An unequal sign and amber shading mark base differences."}
        </desc>
        {record.ref && (
          <g
            aria-label={t("Reference regions", "ناحیه‌های مرجع")}
            className="svRegionTrack"
          >
            <rect width={w} height={regionHeight} fill="var(--soft)" />
            <text
              direction={fa ? "rtl" : "ltr"}
              x={gutter / 2}
              y="16"
              fontSize={11}
              fill="var(--muted)"
              fontFamily="Inter, Vazirmatn, sans-serif"
            >
              {t("Region", "ناحیه")}
            </text>
            {regions.map(({ label, color, start, end }) => {
              const left = gutter + start * step;
              const width = (end - start) * step;
              return (
                <g key={start} data-region={label}>
                  <title>{label}</title>
                  <rect
                    x={left + 0.5}
                    y="2"
                    width={Math.max(1, width - 1)}
                    height="20"
                    rx="3"
                    fill={color}
                  />
                  {width >= Math.max(43, label.length * 5.7) && (
                    <text
                      x={left + width / 2}
                      y="16"
                      fontSize="11"
                      fill="var(--ink)"
                      fontFamily="Inter, Vazirmatn, sans-serif"
                    >
                      {label}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}
        <g transform={`translate(0,${regionHeight})`}>
          <rect width={w} height={h} fill="var(--card)" />
          <rect width={w} height="55" fill="var(--soft)" />
          <line x1={gutter} x2={gutter} y1={0} y2={h} stroke="var(--line)" />
          {record.ref ? (
            tag("REF", 31, (fa ? "مرجع " : "Reference ") + record.ref.tx, true)
          ) : (
            <text x={(w + gutter) / 2} y="36" fontSize={11} fill="var(--muted)">
              {fa ? "بدون هم‌ترازی با مرجع" : "No reference alignment"}
            </text>
          )}
          {view.map((c, j) => {
            const differs = different(c, c.one) || different(c, c.two);
            return (
              <g key={c.p}>
                <line
                  x1={x(j) - step / 2}
                  x2={x(j) - step / 2}
                  y1="18"
                  y2={h}
                  stroke="var(--line)"
                  opacity=".52"
                />
                {flagged.has(c.p) && (
                  <circle cx={x(j)} cy={60} r={3.2} fill="var(--warn)" />
                )}
                {c.hot && (
                  <rect
                    x={x(j) - step / 2}
                    width={step}
                    y="52"
                    height={3}
                    fill="#eaa54a"
                  />
                )}
                {j + first >= Math.min(index, end) &&
                  j + first <= Math.max(index, end) && (
                    <rect
                      x={x(j) - step / 2}
                      width={step}
                      y="0"
                      height={h}
                      fill="#28bfa3"
                      opacity=".18"
                      stroke="#00a082"
                    />
                  )}
                {(c.one?.i + 1) % Math.max(5, weight * 5) === 0 && (
                  <text x={x(j)} y="13" fontSize="10" fill="var(--muted)">
                    {c.one.i + 1}
                  </text>
                )}
                {record.ref && letter("ref", j, 31, c.base, differs)}
                {differs && (
                  <DifferenceMark x={x(j)} y={44} size={Math.min(13, step)} />
                )}
              </g>
            );
          })}
          {track(d, rev, "one", 72)}
          {other && track(other, rev2, "two", 90 + height)}
        </g>
      </svg>
      {hovered && hover && (
        <>
          <div
            className="hoverBand"
            aria-hidden="true"
            style={{
              left: (100 * x(hover.index - first)) / w + "%",
              width: (100 * step) / w + "%",
            }}
          />
          <PeakTooltip
            anchor={{
              plot: hover.plot,
              x: x(hover.index - first),
              viewWidth: w,
            }}
            column={hovered}
            reference={record.ref}
            referenceBase={hovered.base}
            variant={hoveredVariant}
            fa={fa}
            reads={[
              {
                index: hovered.one?.i,
                quality: hovered.one?.q,
                difference:
                  different(hovered, hovered.one) && !corrections[hovered.one.i]
                    ? { label: t("Sample", "نمونه"), base: hovered.one.b }
                    : undefined,
              },
              ...(other
                ? [
                    {
                      index: hovered.two?.i,
                      quality: hovered.two?.q,
                      difference: different(hovered, hovered.two)
                        ? { label: t("Mate", "مقابل"), base: hovered.two.b }
                        : undefined,
                    },
                  ]
                : []),
            ]}
          />
        </>
      )}
    </div>
  );
}
