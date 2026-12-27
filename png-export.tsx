import React, { useEffect, useRef, useState } from "react";

type Rect = { left: number; top: number; width: number; height: number };
type ImagePart = Rect & { source: string };
type Capture = {
  width: number;
  height: number;
  background: string;
  parts: ImagePart[];
};

export function captureChromatogram(): Capture | null {
  const plot = document.querySelector<SVGSVGElement>("#diagram");
  const viewport =
    plot?.closest(".plotScroll") ?? document.querySelector(".fullTraceList");
  if (!viewport) return null;
  const visible = viewport.getBoundingClientRect();
  const plots = plot
    ? [plot]
    : Array.from(viewport.querySelectorAll<SVGSVGElement>(".fullTracePlot"));
  const parts = plots.flatMap((node) => {
    const rect = node.getBoundingClientRect();
    if (
      !rect.width ||
      !rect.height ||
      rect.bottom <= visible.top ||
      rect.top >= visible.bottom
    )
      return [];
    const copy = node.cloneNode(true) as SVGSVGElement;
    const style = getComputedStyle(node);
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.setAttribute("width", String(rect.width));
    copy.setAttribute("height", String(rect.height));
    const xml = copy.outerHTML.replace(/var\((--[\w-]+)\)/g, (_, token) =>
      style.getPropertyValue(token).trim(),
    );
    return [
      {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        source: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml),
      },
    ];
  });
  if (!parts.length) return null;
  const left = Math.max(
    visible.left,
    Math.min(...parts.map((part) => part.left)),
  );
  const top = Math.max(visible.top, Math.min(...parts.map((part) => part.top)));
  const right = Math.min(
    visible.right,
    Math.max(...parts.map((part) => part.left + part.width)),
  );
  const bottom = Math.min(
    visible.bottom,
    Math.max(...parts.map((part) => part.top + part.height)),
  );
  if (right <= left || bottom <= top) return null;
  return {
    width: Math.ceil(right - left),
    height: Math.ceil(bottom - top),
    background:
      getComputedStyle(viewport).getPropertyValue("--card").trim() || "#fff",
    parts: parts.map((part) => ({
      ...part,
      left: part.left - left,
      top: part.top - top,
    })),
  };
}

function openImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = source;
  });
}

export function PngExport({ capture, save, t, fa }) {
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [selection, setSelection] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const scale = Math.min(2, 4096 / Math.max(capture.width, capture.height));
  useEffect(() => {
    let active = true;
    Promise.all(capture.parts.map((part) => openImage(part.source)))
      .then((images) => {
        if (!active || !preview.current) return;
        const canvas = preview.current;
        canvas.width = Math.round(capture.width * scale);
        canvas.height = Math.round(capture.height * scale);
        const draw = canvas.getContext("2d");
        if (!draw) throw new Error("Canvas unavailable");
        draw.scale(scale, scale);
        draw.fillStyle = capture.background;
        draw.fillRect(0, 0, capture.width, capture.height);
        capture.parts.forEach((part, i) =>
          draw.drawImage(
            images[i],
            part.left,
            part.top,
            part.width,
            part.height,
          ),
        );
        setReady(true);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [capture, scale]);

  function select(event) {
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = Math.max(
      0,
      Math.min(1, (event.clientX - bounds.left) / bounds.width),
    );
    const y = Math.max(
      0,
      Math.min(1, (event.clientY - bounds.top) / bounds.height),
    );
    if (event.type === "pointerdown") {
      if (!ready || event.button !== 0) return;
      drag.current = { x, y };
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!drag.current) return;
    const { x: startX, y: startY } = drag.current;
    setSelection({
      left: Math.min(x, startX),
      top: Math.min(y, startY),
      width: Math.abs(x - startX),
      height: Math.abs(y - startY),
    });
    if (event.type === "pointerup") drag.current = null;
  }
  const canSave =
    ready &&
    selection &&
    selection.width * capture.width >= 3 &&
    selection.height * capture.height >= 3;
  function exportPng() {
    if (!canSave || !preview.current) return;
    const source = preview.current;
    const out = document.createElement("canvas");
    const x = Math.floor(selection.left * source.width);
    const y = Math.floor(selection.top * source.height);
    out.width = Math.min(
      source.width - x,
      Math.round(selection.width * source.width),
    );
    out.height = Math.min(
      source.height - y,
      Math.round(selection.height * source.height),
    );
    const draw = out.getContext("2d");
    if (!draw) return;
    draw.drawImage(
      source,
      x,
      y,
      out.width,
      out.height,
      0,
      0,
      out.width,
      out.height,
    );
    out.toBlob((blob) => {
      if (blob) save("sangervision.png", blob);
    }, "image/png");
  }
  return (
    <section className="pngExport" dir={fa ? "rtl" : "ltr"}>
      <p>
        {t(
          "Drag on the chromatogram to choose the area for the PNG.",
          "روی کروماتوگرام بکشید تا محدودهٔ تصویر PNG مشخص شود.",
        )}
      </p>
      {error && (
        <p role="alert">
          {t("Could not prepare the image.", "آماده‌کردن تصویر ممکن نشد.")}
        </p>
      )}
      <div
        className="pngSelection"
        dir="ltr"
        style={{
          width: `min(100%, ${(56 * capture.width) / capture.height}vh)`,
        }}
        onPointerDown={select}
        onPointerMove={select}
        onPointerUp={select}
        onPointerCancel={() => {
          drag.current = null;
          setSelection(null);
        }}
      >
        <canvas
          ref={preview}
          aria-label={t("Chromatogram preview", "پیش‌نمایش کروماتوگرام")}
        />
        {selection && (
          <span
            className="pngBounds"
            style={{
              left: selection.left * 100 + "%",
              top: selection.top * 100 + "%",
              width: selection.width * 100 + "%",
              height: selection.height * 100 + "%",
            }}
          />
        )}
      </div>
      <div className="pngActions">
        <button
          type="button"
          disabled={!ready}
          onClick={() => setSelection({ left: 0, top: 0, width: 1, height: 1 })}
        >
          {t("Select whole preview", "انتخاب کل پیش‌نمایش")}
        </button>
        <button
          type="button"
          className="primary"
          disabled={!canSave}
          onClick={exportPng}
        >
          {t("Save PNG", "ذخیرهٔ PNG")}
        </button>
      </div>
    </section>
  );
}
