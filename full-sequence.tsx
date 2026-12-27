import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  coordinate,
  regionColor,
  regionLabel,
  reverseComplement,
} from "./coordinates";
import { PeakTooltip } from "./peak-tooltip";
import { qColor, qText } from "./quality";
import { bases, color, DifferenceMark } from "./trace";

const plotWidth = 1200;
const plotLeft = 64;
const plotRight = 1185;
const plotTop = 16;
const plotBottom = 91;
const plotHeight = 111;

function closestPeak(peaks: number[], sample: number) {
  let left = 0;
  let right = peaks.length - 1;
  while (left < right) {
    const mid = Math.floor((left + right) / 2);
    if (peaks[mid] < sample) left = mid + 1;
    else right = mid;
  }
  if (left && sample - peaks[left - 1] < peaks[left] - sample) return left - 1;
  return left;
}

function channelPath(
  values: number[],
  from: number,
  to: number,
  span: number,
  scale: number,
  gain: number,
) {
  if (!values.length) return "";
  // Draw the local extrema in order when reducing samples to screen pixels.
  const stride = Math.max(1, Math.ceil(span / (plotRight - plotLeft)));
  const points: number[] = [];
  for (
    let start = from;
    start <= Math.min(to, values.length - 1);
    start += stride
  ) {
    const end = Math.min(to + 1, values.length, start + stride);
    let low = start;
    let high = start;
    for (let i = start + 1; i < end; i++) {
      if (values[i] < values[low]) low = i;
      if (values[i] > values[high]) high = i;
    }
    points.push(Math.min(low, high));
    if (low !== high) points.push(Math.max(low, high));
  }
  return points
    .map((i, n) => {
      const x = plotLeft + ((i - from) * (plotRight - plotLeft)) / span;
      const y =
        plotBottom -
        Math.min(1, (Math.max(0, values[i]) * gain) / scale) *
          (plotBottom - plotTop);
      return (n ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    })
    .join("");
}

function FullTrace({
  read,
  selected,
  hide,
  gain,
  t,
  fa,
  onPick,
  ref,
  alignedSites,
  reversed,
  variants,
  readLabel,
}) {
  const headerHeight = ref ? 34 : 0;
  const { t: channels, x: peaks } = read;
  const [cursor, setCursor] = useState(selected ?? 0);
  const [hover, setHover] = useState<{
    index: number;
    plot: SVGSVGElement;
    x: number;
  } | null>(null);
  const [width, setWidth] = useState(900);
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => setCursor(selected ?? 0), [selected, read]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(card.current);
    return () => observer.disconnect();
  }, []);

  // Keep a useful minimum distance between neighbouring peaks at each window size.
  const perRow = Math.min(90, Math.max(15, 5 * Math.floor((width - 35) / 65)));
  const sampleCount = Math.max(
    ...bases.map((base) => channels?.[base]?.length ?? 0),
  );
  const rows = useMemo(() => {
    if (!sampleCount || !peaks.length) return [];
    const scale = bases.reduce(
      (max, base) =>
        (channels?.[base] ?? []).reduce(
          (peak, value) => Math.max(peak, value),
          max,
        ),
      1,
    );
    const boundary = (i: number) => Math.floor((peaks[i - 1] + peaks[i]) / 2);
    return Array.from(
      { length: Math.ceil(peaks.length / perRow) },
      (_, row) => {
        const first = row * perRow;
        const end = Math.min(peaks.length, first + perRow);
        const from = first ? boundary(first) : 0;
        const to = end < peaks.length ? boundary(end) : sampleCount - 1;
        const span = Math.max(1, to - from) * (perRow / (end - first));
        return {
          first,
          end,
          from,
          to,
          span,
          paths: bases
            .filter((base) => !hide.includes(base))
            .map((base) => ({
              base,
              path: channelPath(
                channels?.[base] ?? [],
                from,
                to,
                span,
                scale,
                gain,
              ),
            })),
        };
      },
    );
  }, [channels, peaks, sampleCount, perRow, hide, gain]);

  let firstTranscriptBase: number | null = null;
  for (const [position, column] of alignedSites) {
    if (
      column.region &&
      (firstTranscriptBase == null || position < firstTranscriptBase)
    ) {
      firstTranscriptBase = position;
    }
  }
  const flankSides = new Set(
    Array.from(alignedSites.values())
      .map((column) => column.flankSide)
      .filter(Boolean),
  );
  const onlyFlank =
    ref && firstTranscriptBase == null && flankSides.size === 1
      ? [...flankSides][0]
      : null;
  function showRow(position: number) {
    const start = 1 + Math.floor(position / perRow) * perRow;
    const row = card.current?.querySelector<HTMLElement>(
      `[data-first-base="${start}"]`,
    );
    const list = card.current?.closest<HTMLElement>(".fullTraceList");
    const toolbar = card.current?.querySelector(".fullTraceControls");
    if (!row || !list) return;
    list.scrollTop +=
      row.getBoundingClientRect().top -
      list.getBoundingClientRect().top -
      (toolbar?.getBoundingClientRect().height ?? 0);
    setCursor(position);
  }
  function referenceBase(index: number) {
    const base = ref && alignedSites.get(index)?.base;
    return base && reversed ? reverseComplement(base) : base;
  }
  function differsAt(index: number, expected: string) {
    const base = read.s[index];
    return bases.includes(expected) && bases.includes(base) && expected !== base;
  }
  const hoveredColumn = hover ? alignedSites.get(hover.index) : null;
  const hoveredBase = hover ? referenceBase(hover.index) : undefined;
  const hoveredVariant =
    hoveredColumn &&
    variants.find(
      (variant) => variant.p === hoveredColumn.p && variant.alt != null,
    );
  return (
    <div className="fullTraceCard" ref={card}>
      <div className="fullTraceControls">
        <div className="fullTraceTitle" dir={fa ? "rtl" : "ltr"}>
          <bdi>{read.filename}</bdi>
          {rows.length > 0 && (
            <bdi className="fullTraceSelection" aria-live="polite">
              #{cursor + 1}
              {ref &&
                alignedSites.has(cursor) &&
                " · " + coordinate(alignedSites.get(cursor), ref)}
            </bdi>
          )}
          <span>
            <bdi>{read.s.length} bp</bdi> · {rows.length} {t("rows", "سطر")}
          </span>
        </div>
        {rows.length > 0 && (
          <div className="fullTraceJumps" dir={fa ? "rtl" : "ltr"}>
            <button onClick={() => showRow(0)}>
              {t("First row", "سطر اول")}
            </button>
            {firstTranscriptBase != null && firstTranscriptBase > 0 && (
              <button onClick={() => showRow(firstTranscriptBase)}>
                {t("First base in transcript", "اولین باز داخل رونوشت")}
              </button>
            )}
            <button onClick={() => showRow(peaks.length - 1)}>
              {t("Last row", "سطر آخر")}
            </button>
          </div>
        )}
      </div>
      {!rows.length ? (
        <p className="fullTraceEmpty">
          {t(
            "Peak data is unavailable for this read.",
            "این خوانش دادهٔ پیک ندارد.",
          )}
        </p>
      ) : (
        <>
          {onlyFlank && (
            <p className="fullTraceEmpty">
              {onlyFlank === "upstream"
                ? t(
                    "The aligned bases of this read are upstream of the selected transcript.",
                    "بازهای هم‌تراز این خوانش در بالادست رونوشت انتخاب‌شده قرار دارند.",
                  )
                : t(
                    "The aligned bases of this read are downstream of the selected transcript.",
                    "بازهای هم‌تراز این خوانش در پایین‌دست رونوشت انتخاب‌شده قرار دارند.",
                  )}
            </p>
          )}
          <div className="fullTraceNavigation" dir={fa ? "rtl" : "ltr"}>
            <label>
              {t("Base number", "شمارهٔ باز")}
              <input
                type="number"
                min="1"
                max={peaks.length}
                value={cursor + 1}
                dir="ltr"
                onChange={(event) =>
                  setCursor(
                    Math.max(
                      0,
                      Math.min(
                        peaks.length - 1,
                        Number(event.target.value) - 1,
                      ),
                    ),
                  )
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") onPick(cursor);
                }}
              />
            </label>
            <button onClick={() => onPick(cursor)}>
              {t("Open peak", "رفتن به پیک")}
            </button>
          </div>
          {rows.map(({ first, end, from, to, span, paths }) => {
            const xFor = (sample: number) =>
              plotLeft + ((sample - from) * (plotRight - plotLeft)) / span;
            const pickAt = (event: React.MouseEvent<SVGSVGElement>) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              const x =
                ((event.clientX - bounds.left) * plotWidth) / bounds.width;
              const sample =
                from + ((x - plotLeft) * span) / (plotRight - plotLeft);
              if (sample < from || sample > to) return null;
              return Math.min(
                end - 1,
                Math.max(first, closestPeak(peaks, sample)),
              );
            };
            const rowPeaks = peaks.slice(first, end);
            const fontSize = Math.min(19, 12000 / Math.max(280, width));
            const shade = (center: number, y: number) => (
              <rect
                x={center - fontSize * 0.48}
                y={y}
                width={fontSize * 0.96}
                height="15"
                rx="4"
                fill="var(--diffBg)"
              />
            );
            const boundary = (position: number) =>
              position === first
                ? from
                : position === end
                  ? to
                  : (peaks[position - 1] + peaks[position]) / 2;
            const regionGroups = [];
            if (ref) {
              for (let i = first; i < end; i++) {
                const column = alignedSites.get(i);
                const label = regionLabel(column, t);
                if (!label) continue;
                const previous = regionGroups.at(-1);
                if (previous?.label === label && previous.end === i)
                  previous.end += 1;
                else
                  regionGroups.push({
                    label,
                    start: i,
                    end: i + 1,
                    fill: regionColor(column),
                  });
              }
            }
            return (
              <div
                className="fullTraceRow"
                key={first}
                data-first-base={first + 1}
                data-last-base={end}
              >
                <div className="fullTraceRange">
                  <bdi>
                    {first + 1}–{end}
                  </bdi>
                </div>
                <svg
                  className="fullTracePlot"
                  viewBox={`0 0 ${plotWidth} ${plotHeight + headerHeight + 11}`}
                  data-reference={ref ? "true" : undefined}
                  preserveAspectRatio="none"
                  role="img"
                  aria-label={
                    t("Peaks for bases ", "پیک بازهای ") +
                    (first + 1) +
                    "–" +
                    end
                  }
                  onPointerMove={(event) => {
                    if (event.pointerType === "mouse") {
                      const index = pickAt(event);
                      setHover(
                        index == null
                          ? null
                          : {
                              index,
                              plot: event.currentTarget,
                              x: xFor(peaks[index]),
                            },
                      );
                    }
                  }}
                  onPointerLeave={() => setHover(null)}
                  onClick={(event) => {
                    const position = pickAt(event);
                    if (position != null) setCursor(position);
                  }}
                  onDoubleClick={(event) => {
                    const position = pickAt(event);
                    if (position != null) onPick(position);
                  }}
                >
                  {ref && (
                    <g className="fullTraceReference">
                      <text
                        direction={fa ? "rtl" : "ltr"}
                        x="29"
                        y="12"
                        textAnchor="middle"
                        fill="var(--muted)"
                        fontSize={fontSize}
                      >
                        {t("Region", "ناحیه")}
                      </text>
                      {regionGroups.map(({ label, start, end, fill }) => {
                        const x = xFor(boundary(start));
                        const width = xFor(boundary(end)) - x;
                        return (
                          <g key={start} data-region={label}>
                            <title>{label}</title>
                            <rect
                              x={x}
                              y="1"
                              width={width}
                              height="15"
                              fill={fill}
                              rx="2"
                            />
                            {width > label.length * fontSize * 0.56 && (
                              <text
                                x={x + width / 2}
                                y="12"
                                textAnchor="middle"
                                fill="var(--ink)"
                                fontSize={fontSize * 0.88}
                              >
                                {label}
                              </text>
                            )}
                          </g>
                        );
                      })}
                      <text
                        x="29"
                        y="30"
                        textAnchor="middle"
                        fill="var(--muted)"
                        fontSize={fontSize}
                      >
                        REF
                      </text>
                      {rowPeaks.map((sample, i) => {
                        const position = first + i;
                        const column = alignedSites.get(position);
                        const letter = referenceBase(position) || "·";
                        const differs = differsAt(position, letter);
                        const center = xFor(sample);
                        return (
                          <g key={position} data-diff-ref={differs || undefined}>
                            {differs && shade(center, 18)}
                            <text
                              x={center}
                              y="30"
                              textAnchor="middle"
                              fill={color(letter)}
                              fontSize={fontSize}
                              data-ref-base={letter}
                            >
                              <title>
                                {column
                                  ? coordinate(column, ref)
                                  : t(
                                      "Outside reference alignment",
                                      "خارج از هم‌ترازی مرجع",
                                    )}
                              </title>
                              {letter}
                            </text>
                            {differs && (
                              <DifferenceMark
                                x={center}
                                y={42}
                                size={Math.min(16, fontSize * 1.3)}
                              />
                            )}
                          </g>
                        );
                      })}
                    </g>
                  )}
                  <g transform={`translate(0,${headerHeight})`}>
                    <text
                      x="29"
                      y="105"
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize={fontSize}
                    >
                      {t("Read", "خوانش")}
                    </text>
                    <text
                      x="29"
                      y="120"
                      textAnchor="middle"
                      fill="var(--muted)"
                      fontSize={fontSize}
                    >
                      Q
                    </text>
                    {[0, 1, 2, 3].map((i) => {
                      const y = plotBottom - ((plotBottom - plotTop) * i) / 3;
                      return (
                        <line
                          key={i}
                          x1={plotLeft}
                          x2={plotRight}
                          y1={y}
                          y2={y}
                          stroke="var(--line)"
                        />
                      );
                    })}
                    {rowPeaks.map((sample, i) => {
                      const position = first + i;
                      const base = read.s[position];
                      const col = ref && alignedSites.get(position);
                      const differs = differsAt(
                        position,
                        referenceBase(position),
                      );
                      const quality = read.q?.[position];
                      const center = xFor(sample);
                      const markWidth = Math.max(
                        1,
                        Math.min(
                          10,
                          (xFor(boundary(position + 1)) -
                            xFor(boundary(position))) *
                            0.65,
                        ),
                      );
                      return (
                        <g key={position} data-diff={differs || undefined}>
                          <title>
                            {(col ? coordinate(col, ref) + " · " : "") +
                              "#" +
                              (position + 1) +
                              " · " +
                              qText(quality)}
                          </title>
                          {differs && shade(center, 93)}
                          <rect
                            x={center - markWidth / 2}
                            y="114"
                            width={markWidth}
                            height="4"
                            rx="1"
                            fill={qColor(quality)}
                          />
                          {(position + 1) % 10 === 0 && (
                            <line
                              x1={xFor(sample)}
                              x2={xFor(sample)}
                              y1={plotTop}
                              y2={plotBottom}
                              stroke="var(--line)"
                            />
                          )}
                          <text
                            x={xFor(sample)}
                            y="105"
                            textAnchor="middle"
                            fill={color(base)}
                            fontSize={fontSize}
                          >
                            {base}
                          </text>
                        </g>
                      );
                    })}
                    {paths.map(({ base, path }) => (
                      <path
                        key={base}
                        d={path}
                        stroke={color(base)}
                        fill="none"
                        strokeWidth="1.15"
                        vectorEffect="non-scaling-stroke"
                        strokeLinejoin="round"
                      />
                    ))}
                    {cursor >= first && cursor < end && (
                      <line
                        className="fullTraceCursor"
                        x1={xFor(peaks[cursor])}
                        x2={xFor(peaks[cursor])}
                        y1={plotTop}
                        y2={plotBottom}
                        stroke="var(--teal)"
                        strokeWidth="1.6"
                        strokeDasharray="4 3"
                      />
                    )}
                  </g>
                </svg>
              </div>
            );
          })}
        </>
      )}
      {hover && (
        <PeakTooltip
          anchor={{ plot: hover.plot, x: hover.x, viewWidth: plotWidth }}
          column={hoveredColumn}
          reference={ref}
          referenceBase={hoveredBase}
          variant={hoveredVariant}
          fa={fa}
          reads={[
            {
              index: hover.index,
              quality: read.q?.[hover.index],
              difference: differsAt(hover.index, hoveredBase)
                ? { label: readLabel, base: read.s[hover.index] }
                : undefined,
            },
          ]}
        />
      )}
    </div>
  );
}

export function FullSequence({ analysis, column, onPick, t, fa, hide, gain }) {
  const { cols, d, other, ref } = analysis;
  const activeMap = new Map<number, number>();
  const mateMap = new Map<number, number>();
  const activeSites = new Map();
  const mateSites = new Map();
  cols.forEach((site, i) => {
    if (site.one) {
      activeMap.set(site.one.i, i);
      activeSites.set(site.one.i, site);
    }
    if (site.two) {
      mateMap.set(site.two.i, i);
      mateSites.set(site.two.i, site);
    }
  });
  const [message, setMessage] = useState("");
  return (
    <section className="sheet fullSequence" dir={fa ? "rtl" : "ltr"}>
      <div className="fullSequenceHeader">
        <div>
          <h3>{t("Full chromatogram", "کروماتوگرام کل توالی")}</h3>
          <small>
            {t(
              "Continuous rows in the original read direction",
              "پیک‌ها در سطرهای پیوسته و در جهت اصلی هر خوانش",
            )}
          </small>
        </div>
        <div className="fullTraceLegend" dir="ltr">
          {bases
            .filter((base) => !hide.includes(base))
            .map((base) => (
              <b key={base} style={{ color: color(base) }}>
                {base}
              </b>
            ))}
        </div>
      </div>
      <div className="fullSequenceHint">
        <small>
          {t(
            "Click to select a peak. Double-click to open it in the normal view.",
            "یک کلیک پیک را انتخاب می‌کند. دوبار کلیک همان جایگاه را در نمای معمولی باز می‌کند.",
          )}
        </small>
        {ref && (
          <bdi>
            {[
              ref.gene,
              ref.tx,
              ref.build,
              cols[column] && coordinate(cols[column], ref),
            ]
              .filter(Boolean)
              .join(" · ")}
          </bdi>
        )}
      </div>
      <div className="fullTraceList">
        <FullTrace
          read={d}
          readLabel={t("Sample", "نمونه")}
          ref={ref}
          alignedSites={activeSites}
          variants={analysis.variants}
          reversed={analysis.rev}
          selected={cols[column]?.one?.i}
          {...{ hide, gain, t, fa }}
          onPick={(index) => onPick(activeMap.get(index), index)}
        />
        {other && (
          <FullTrace
            read={other}
            readLabel={t("Mate", "مقابل")}
            ref={ref}
            alignedSites={mateSites}
            variants={analysis.variants}
            reversed={analysis.rev2}
            selected={cols[column]?.two?.i}
            {...{ hide, gain, t, fa }}
            onPick={(index) => {
              const aligned = mateMap.get(index);
              if (aligned != null) onPick(aligned);
              else
                setMessage(
                  t(
                    "This base is outside the paired alignment. Open the mate as the active read to inspect it.",
                    "این باز خارج از هم‌ترازی جفتی است. برای بررسی، خوانش مقابل را به‌عنوان خوانش فعال باز کنید.",
                  ),
                );
            }}
          />
        )}
        {message && (
          <p className="fullTraceEmpty" role="status">
            {message}
          </p>
        )}
      </div>
    </section>
  );
}
