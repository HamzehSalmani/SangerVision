import React, { useLayoutEffect, useRef } from "react";
import { peakPosition } from "./coordinates";
import { qText } from "./quality";

type PeakAnchor = { plot: SVGSVGElement; x: number; viewWidth: number };
type ReadPosition = {
  index?: number;
  quality?: number;
  difference?: { label: string; base: string };
};

export function PeakTooltip({
  anchor,
  column,
  reference,
  variant,
  reads,
  referenceBase,
  fa,
}: {
  anchor: PeakAnchor;
  column?: any;
  reference?: any;
  variant?: any;
  reads: ReadPosition[];
  referenceBase?: string;
  fa: boolean;
}) {
  const tip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = tip.current;
    const parent = anchor.plot.closest(".trace, .fullTraceCard");
    if (!element || !parent) return;
    const update = () => {
      const bounds = parent.getBoundingClientRect();
      const plot = anchor.plot.getBoundingClientRect();
      const clip =
        parent
          .closest(".plotScroll, .fullTraceList")
          ?.getBoundingClientRect() ?? bounds;
      const margin = 5;
      const minX = Math.max(plot.left, clip.left, 0) + margin;
      const maxX =
        Math.min(plot.right, clip.right, innerWidth) -
        element.offsetWidth -
        margin;
      const minY = Math.max(plot.top, clip.top, 0) + margin;
      const maxY =
        Math.min(bounds.bottom, clip.bottom, innerHeight) -
        element.offsetHeight -
        2;
      const y = Math.min(plot.bottom + 2, maxY);
      const x =
        plot.left +
        (anchor.x / anchor.viewWidth) * plot.width -
        element.offsetWidth / 2;
      element.style.left =
        Math.max(minX, Math.min(maxX, x)) - bounds.left + "px";
      element.style.top = Math.max(minY, y) - bounds.top + "px";
      element.style.visibility = "visible";
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    observer.observe(anchor.plot);
    return () => observer.disconnect();
  }, [anchor]);

  const covered = reads.filter(({ index }) => index != null);
  const differences = covered.flatMap(({ difference }) =>
    difference ? [difference] : [],
  );
  const details = [
    covered[0] && "#" + (covered[0].index + 1),
    column && reference && peakPosition(column, reference, variant),
    covered
      .map(({ quality }) => qText(quality))
      .filter((value) => value !== "—")
      .join(" / "),
  ]
    .filter(Boolean)
    .join(" · ");
  if (!details) return null;
  return (
    <div
      ref={tip}
      className="traceHoverLabel"
      role="tooltip"
      dir="ltr"
      style={{
        position: "absolute",
        visibility: "hidden",
        inset: "auto",
        transform: "none",
        display: "inline-block",
        width: "max-content",
        maxWidth: "min(205px, calc(100% - 10px))",
        boxSizing: "border-box",
        pointerEvents: "none",
        whiteSpace: "nowrap",
        overflow: "hidden",
      }}
    >
      <div className="traceTooltipLine">{details}</div>
      {referenceBase && differences.length > 0 && (
        <div className="traceTooltipLine" dir={fa ? "rtl" : "ltr"}>
          {fa ? "مرجع" : "Ref"} <bdi>{referenceBase}</bdi>
          {differences.map(({ label, base }) => (
            <React.Fragment key={label}>
              {" · "}
              {label} <bdi>{base}</bdi>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
