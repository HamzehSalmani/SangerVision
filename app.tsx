import { PairReads } from "./pairing";
import { Link2 } from "lucide-react";
import { ResearchNotice } from "./research";
import release from "./packaging/release.json";
import { Tour } from "./tour";
import { Examiner, Compare, Projects } from "./examiner";
import { qColor, qText, readScores, signalLabel } from "./quality";
import { Annotation, Builder, Controls, Report } from "./review-tools";
import ReferenceManager, {
  automatic,
  referenceAlert,
  choiceName,
  TargetCoverage,
  targetSheet,
} from "./reference-manager";
import { zygosityText, zygosityColumns, zygosityValues } from "./zygosity";
import { Selection, statusText } from "./selection";
import {
  coordinate,
  matchCoordinate,
  compatibleReference,
  validPosition,
  reverseComplement,
} from "./coordinates";
import Batch from "./batch";
import { Results, Quality } from "./results";
import React, { useEffect, useState as state, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Dna,
  Upload,
  Search,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Download,
  Database,
  PanelLeft,
  Copy,
  History,
  ArrowUpRight,
  Settings2,
  X,
  Hand,
  Minus,
  Plus,
  ScanLine,
  Microscope,
  Activity,
  FolderOpen,
  Languages,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Maximize,
  ChevronDown,
  FlaskConical,
  Sparkles,
  Users,
  PanelRight,
} from "lucide-react";
import { Trace, bases, color } from "./trace";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/vazirmatn/arabic-400.css";
import "@fontsource/vazirmatn/arabic-600.css";
import "./style.css";
import "./results.css";
// Every new page, including a reload or duplicated tab, starts with no open files.
const headers = {
  "X-Vision": "local",
  "X-Workspace": crypto.randomUUID().replaceAll("-", ""),
};
function releaseFiles() {
  void fetch("/api/close", { method: "POST", headers, keepalive: true }).catch(
    () => {},
  );
}
window.addEventListener("pagehide", releaseFiles);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});

async function api(path, body?, binary = false, signal?) {
  let form = body instanceof FormData;
  let res = await fetch("/api/" + path, {
    signal,
    method: body ? "POST" : "GET",
    headers: {
      ...headers,
      ...(!form ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? (form ? body : JSON.stringify(body)) : undefined,
  });
  if (!res.ok) {
    const { detail, suggestions } = await res.json().catch(() => ({}));
    if (suggestions) throw Object.assign(new Error(detail), { suggestions });
    throw Error(
      Array.isArray(detail)
        ? detail.map((x) => x.msg).join(" · ")
        : detail || res.statusText,
    );
  }
  return binary ? res.blob() : res.json();
}
function save(name, value) {
  let a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(
    value instanceof Blob ? value : new Blob([value]),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function picture(png) {
  let src = document.querySelector("#diagram"),
    svg = src.cloneNode(true) as SVGElement;
  let css = getComputedStyle(src);
  svg.setAttribute("width", src.viewBox.baseVal.width);
  svg.setAttribute("height", src.viewBox.baseVal.height);
  let raw = svg.outerHTML.replace(/var\((--\w+)\)/g, (_, v) =>
    css.getPropertyValue(v),
  );
  if (!png) return save("trace.svg", raw);
  let img = new window.Image();
  img.onload = () => {
    let c = document.createElement("canvas");
    c.width = img.width * 3;
    c.height = img.height * 3;
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    c.toBlob((b) => save("trace.png", b));
  };
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(raw);
}
function Icon({ icon: I, title, action, on = false }) {
  return (
    <button
      title={title}
      aria-label={title}
      className={"icon " + (on ? "on" : "")}
      onClick={action}
    >
      <I size={17} />
    </button>
  );
}
const sampleExtensions = [".ab1", ".abi", ".scf", ".zip", ".rar"];
const sampleFormats = "AB1 · ABI · SCF v3 · ZIP · RAR";
const modes = ["Germline", "Somatic", "RAS", "HBB", "Family", "NGS", "Custom"];
const label = (r) => (r ? [r.gene, r.dir, r.well].join(" · ") : "—");
const get = (k, f = "") => localStorage.getItem(k) ?? f;
function pref(k, val) {
  localStorage.setItem(k, String(val));
}
function clampStart(value, length, count) {
  return Math.max(0, Math.min(value, length - count));
}
function centeredStart(i, j, length, count) {
  const focus = Math.abs(i - j) < count ? Math.floor((i + j) / 2) : i;
  return clampStart(focus - Math.floor(count / 2), length, count);
}
function App() {
  const [fa, lang] = state(get("lang", "fa") == "fa"),
    [night, theme] = state(get("theme") == "dark"),
    [project, P] = state({ reads: [], refs: [], log: [], panels: [] }),
    [preset, setPreset] = state(automatic),
    [incoming, setIncoming] = state(null),
    [tour, setTour] = state(get("sv-tour-v1", "intro")),
    [id, I] = state(""),
    [a, A] = state<any>(null),
    [busy, B] = state(""),
    [msg, M] = state(""),
    [query, Q] = state(""),
    [tab, T] = state("Variants"),
    [resultsMode, setResultsMode] = state("split"),
    [panel, D] = state(""),
    [idx, J] = state(0),
    [end, E] = state(0),
    [{ first, count }, setView] = state({ first: 0, count: 31 }),
    [gain, G] = state(1),
    [hide, H] = state([]),
    [pan, Pan] = state(false),
    [filter, FilterTrace] = state(false),
    [left, L] = state(innerWidth > 980),
    [right, R] = state(innerWidth > 700),
    [kind, K] = state("Auto"),
    [alt, U] = state(""),
    [draft, V] = state(null),
    [status, S] = state("All"),
    [noteDrafts, setNoteDrafts] = state({}),
    [reportNotes, setReportNotes] = state({}),
    [settings, setSettings] = state(() => {
      try {
        return {
          scope: "accepted",
          comments: false,
          qc: true,
          ...JSON.parse(get("reportPrefs", "{}")),
        };
      } catch {
        return { scope: "accepted", comments: false, qc: true };
      }
    }),
    [jumpText, Z] = state(""),
    [memo, O] = state(""),
    [pick, Pick] = state(null),
    [edits, setEdits] = state({}),
    [marks, setMarks] = state([]),
    [pct, Percent] = state(0),
    [run, Run] = state(""),
    [logo, Logo] = state(get("logo")),
    [lab, Lab] = state(get("lab", "SangerVision")),
    [ask, Ask] = state(""),
    [family, Fam] = state([]);
  const t = (en, ir) => (fa ? ir : en),
    upload = useRef(null),
    serial = useRef(0);
  const reads = project.reads,
    current = reads.find((r) => r.id === id),
    c = a?.cols[idx],
    r = a?.ref,
    cols = a?.cols || [],
    low = cols[Math.min(idx, end)]?.p,
    high = cols[Math.max(idx, end)]?.p;
  const history = edits[id] || { past: [], now: {}, future: [] };
  const markKey = id + "/" + r?.key + "/" + c?.p;
  function editBase(value) {
    const { past, now, future } = history;
    let next = { ...now };
    if (value === "undo" && past.length)
      setEdits({
        ...edits,
        [id]: {
          past: past.slice(0, -1),
          now: past.at(-1),
          future: [now, ...future],
        },
      });
    else if (value === "redo" && future.length)
      setEdits({
        ...edits,
        [id]: { past: [...past, now], now: future[0], future: future.slice(1) },
      });
    else if (c?.one && (value === "" || /^[ACGTN]$/.test(value))) {
      if (!value || value === c.one.b) delete next[c.one.i];
      else next[c.one.i] = a.rev ? reverseComplement(value) : value;
      setEdits({
        ...edits,
        [id]: { past: [...past.slice(-49), now], now: next, future: [] },
      });
    }
  }
  function bookmark() {
    setMarks(
      marks.some((z) => z.key === markKey)
        ? marks.filter((z) => z.key !== markKey)
        : [
            ...marks,
            {
              key: markKey,
              id,
              ref: r?.key,
              p: c.p,
              label: coordinate(c, r),
              raw: a.raw,
            },
          ],
    );
  }
  const vars = a?.variants || [],
    refkey = r?.key,
    here =
      pick ||
      vars.find(
        (v) =>
          v.mixedDeletion &&
          ((v.p <= c?.p && c?.p < v.r) ||
            (v.equivalent &&
              c?.c &&
              v.equivalent.split("_")[0] === "c." + c.c)),
      ) ||
      vars.find((v) => v.alt === "" && v.p <= c?.p && c?.p < v.r) ||
      vars.find((v) => v.p === c?.p && v.alt != null) ||
      vars.find((v) => v.p === c?.p);
  const proposed =
    kind === "Auto" ? (idx === end || pick ? here : null) : draft;
  const selectedZygosity =
    kind === "Auto"
      ? (proposed?.zygosity ?? (idx === end ? c?.siteZygosity : null))
      : null;
  const active = reads.filter(
    (z) =>
      (!run || z.batch === run) &&
      [
        z.filename,
        z.batch,
        z.gene,
        z.group,
        z.dir,
        z.well,
        z.note,
        z.choice?.name,
        z.gene + "-" + z.dir,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function tell(e) {
    M(e.message || String(e));
  }
  useEffect(() => {
    if (msg) {
      let h = setTimeout(() => M(""), 6500);
      return () => clearTimeout(h);
    }
  }, [msg]);
  useEffect(() => {
    document.documentElement.dataset.theme = night ? "dark" : "light";
    document.documentElement.lang = fa ? "fa" : "en";
    pref("theme", night ? "dark" : "light");
    pref("lang", fa ? "fa" : "en");
  }, [night, fa]);
  function change(type, value = "") {
    K(type);
    U(value);
  }
  const visible = Math.min(count, cols.length);
  const offscreen =
    Math.max(idx, end) < first || Math.min(idx, end) >= first + visible;
  const preserve = pan || idx !== end || kind !== "Auto" || offscreen;
  function panTo(value) {
    setView((old) => ({
      ...old,
      first: clampStart(value, cols.length, old.count),
    }));
  }
  function panBy(delta) {
    setView((old) => ({
      ...old,
      first: clampStart(old.first + delta, cols.length, old.count),
    }));
  }
  function reveal(i, j = i) {
    setView((old) => ({
      ...old,
      first: centeredStart(i, j, cols.length, old.count),
    }));
  }
  // Selecting in the trace must never recenter it under the pointer.
  function select(i, j = i, v = null) {
    let bound = (n) => Math.max(0, Math.min(cols.length - 1, n));
    J(bound(i));
    E(bound(j));
    K("Auto");
    U("");
    Pick(v);
  }
  function openTab(next) {
    T(next);
    if (resultsMode === "collapsed") setResultsMode("split");
  }
  function jump(i, j = i, v = null) {
    if (resultsMode === "expanded") setResultsMode("split");
    select(i, j, v);
    reveal(i, j);
  }
  function stepBase(delta) {
    if (preserve) panBy(delta);
    else jump(idx + delta);
  }
  function seekView(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const target = Math.floor(
      ((e.clientX - rect.left) / rect.width) * cols.length,
    );
    reveal(target);
  }
  async function load(k, options = {}, at = null) {
    let nonce = ++serial.current;
    B(t("Aligning…", "هم‌ترازی…"));
    I(k);
    A(null);
    Pick(null);
    K("Auto");
    U("");
    V(null);
    T("Variants");
    setResultsMode("split");
    S("All");
    try {
      let data = await api("inspect", { id: k, ...options });
      if (nonce !== serial.current) return;
      Fam([]);
      Z("");
      Percent(0);
      A(data);
      let focus =
        data.variants.find((v) => v.mixedDeletion || v.mixedIndel) ||
        data.variants.find((v) => v.status === "Candidate") ||
        data.variants.find(
          (v) => v.c && v.alt != null && v.status === "Review",
        ) ||
        data.variants.find((v) => v.alt != null && v.status === "Review");
      let n = data.cols.findIndex((col) =>
        at != null ? col.p === at : focus ? col.p === focus.p : col.hot,
      );
      if (n < 0) n = Math.floor(data.cols.length / 2);
      J(n);
      const last =
        at == null && focus?.mixedDeletion ? n + focus.r - focus.p - 1 : n;
      E(last);
      if (at == null && (focus?.mixedDeletion || focus?.mixedIndel))
        Pick(focus);
      setView((old) => ({
        ...old,
        first: centeredStart(n, last, data.cols.length, old.count),
      }));
      if (data.warn) M(data.warn);
    } catch (e) {
      tell(e);
    } finally {
      if (nonce === serial.current) B("");
    }
  }
  async function refresh() {
    P(await api("project"));
  }
  function closeFiles() {
    if (
      (marks.length ||
        Object.keys(edits).length ||
        Object.values(noteDrafts).some(Boolean) ||
        Object.values(reportNotes).some((x) => x.summary || x.code)) &&
      !confirm(
        t(
          "Discard unsaved work and close all files?",
          "تغییرات ذخیره‌نشده کنار گذاشته شوند و فایل‌ها بسته شوند؟",
        ),
      )
    )
      return;
    location.reload();
  }
  function navigate(v) {
    let i = v.p - cols[0].p;
    jump(i, Math.max(i, v.r - 1 - cols[0].p), v);
    R(true);
  }
  function goto(v) {
    let text = v
        .replace(/[۰-۹٠-٩]/g, (x) => String(x.charCodeAt(0) % 16))
        .trim()
        .replace(/[−–]/g, "-")
        .replace(/[\s\u200e\u200f]/g, ""),
      part = text
        .split(":")
        .pop()
        .replace(/^([CNG])\./, (x) => x.toLowerCase());
    if (!text) return;
    const pieces = text.split(":");
    const prefix = part.match(/^[cng]\./)?.[0];
    if (
      pieces.length > 2 ||
      (pieces.length === 2 && !pieces[0]) ||
      !compatibleReference(r, pieces.length === 2 ? pieces[0] : "", prefix)
    )
      return M(
        t(
          "Check the reference, version and coordinate prefix",
          "مرجع، نسخه و پیشوند مختصات را بررسی کنید",
        ),
      );
    const invalidRange = () =>
      M(t("Check allele and interval", "آلل و بازه را بررسی کنید"));
    const outside = () =>
      M(t("Outside aligned coverage", "خارج از پوشش خوانش"));
    const genomicReverse = prefix === "g." && r?.strand === "-";
    let hit = vars.find((v) =>
      [v.c, v.g, v.equivalent, v.flankAlias].some(
        (s) => s && s.split(":").pop().toUpperCase() === part.toUpperCase(),
      ),
    );
    if (hit) return navigate(hit);
    const complex = part.match(
      /^(?:c|n|g)\.([*+\d-]+)(?:_([*+\d-]+))?(delins|del|dup|ins|inv)([ACGT]*)$/i,
    );
    if (complex && r) {
      const [, x, y, op, bases] = complex;
      const operation = op.toLowerCase(),
        sequence = bases.toUpperCase();
      if (!validPosition(prefix, x) || (y && !validPosition(prefix, y)))
        return invalidRange();
      const find = (value) =>
        cols.findIndex((z) => matchCoordinate(z, prefix, value));
      const first = find(x),
        last = find(y || x);
      if (first < 0 || last < 0) return outside();
      if (
        (y && (genomicReverse ? first <= last : first >= last)) ||
        operation.includes("ins") !== Boolean(sequence) ||
        (operation === "ins" && Math.abs(first - last) !== 1) ||
        (operation === "inv" && !y)
      )
        return invalidRange();
      const start = Math.min(first, last),
        stop = Math.max(first, last);
      const allele = genomicReverse ? reverseComplement(sequence) : sequence;
      if (operation === "inv" || operation === "delins") {
        const original = cols
          .slice(start, stop + 1)
          .map((col) => col.base)
          .join("");
        if (
          original ===
          (operation === "inv" ? reverseComplement(original) : allele)
        )
          return invalidRange();
      }
      jump(start, operation === "ins" ? start : stop);
      R(true);
      K(
        {
          del: "Deletion",
          dup: "Duplication",
          ins: "Insertion",
          delins: "Delins",
          inv: "Inversion",
        }[operation],
      );
      U(allele);
      return;
    }
    const m = part.match(/^(?:[cng]\.)?([*+\d-]+)(?:([ACGT])>([ACGT]))?$/i);
    if (!m || !validPosition(prefix, m[1]) || (!prefix && m[2]))
      return M(
        t(
          "Enter a read number or valid HGVS. Numbering skips zero.",
          "شمارهٔ خوانش یا HGVS معتبر وارد کنید. شماره‌گذاری از صفر عبور می‌کند.",
        ),
      );
    const j = cols.findIndex((z) => matchCoordinate(z, prefix, m[1]));
    if (j < 0) return outside();
    if (m[2]) {
      const orient = (base) =>
        genomicReverse
          ? reverseComplement(base.toUpperCase())
          : base.toUpperCase();
      if (cols[j].base !== orient(m[2]))
        return M(t("Reference mismatch", "باز مرجع مطابقت ندارد"));
      if (orient(m[2]) === orient(m[3])) return invalidRange();
      jump(j);
      K("Substitution");
      U(orient(m[3]));
    } else jump(j);
    R(true);
  }
  useEffect(() => {
    V(null);
    if (kind === "Auto" || !r) return;
    let allele = kind === "Deletion" ? "" : alt;
    if (kind === "Duplication" || kind === "Inversion") {
      const original = cols
        .slice(Math.min(idx, end), Math.max(idx, end) + 1)
        .map((v) => v.base)
        .join("");
      allele = kind === "Inversion" ? reverseComplement(original) : original;
      if (kind === "Inversion" && (idx === end || original === allele)) return;
    }
    let start = ["Insertion", "Duplication"].includes(kind) ? high + 1 : low;
    if (!allele && kind !== "Deletion") return;
    if (kind === "Substitution" && (idx !== end || allele.length !== 1)) return;
    let stale = false;
    api("edit", { ref: refkey, l: start, r: high + 1, alt: allele })
      .then((x) => {
        if (!stale)
          V({ ...x, p: start, r: high + 1, alt: allele, reason: kind });
      })
      .catch(() => {
        if (!stale) V(null);
      });
    return () => {
      stale = true;
    };
  }, [kind, alt, idx, end, a]);
  useEffect(() => {
    function keys(e) {
      if (panel === "refs") return;
      if (e.key === "Escape") {
        if (panel) D("");
        else if (resultsMode === "expanded") setResultsMode("split");
        else if (kind !== "Auto") change("Auto");
        else if (innerWidth <= 700) R(false);
        return;
      }
      if (panel || !a || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.code === "KeyZ") {
        e.preventDefault();
        editBase(e.shiftKey ? "redo" : "undo");
        return;
      }
      if (
        e.altKey &&
        e.shiftKey &&
        !e.repeat &&
        kind === "Auto" &&
        proposed &&
        ["KeyA", "KeyR"].includes(e.code)
      ) {
        e.preventDefault();
        document
          .querySelectorAll(".decisions button")
          [e.code === "KeyA" ? 0 : 1]?.click();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyB" && !e.repeat) {
        bookmark();
        return;
      }
      if (e.key === "[" || e.key === "]") {
        stepFinding(e.key === "]" ? 1 : -1);
        return;
      }
      if (e.key === "/" && resultsMode !== "expanded") {
        e.preventDefault();
        document.querySelector("input[aria-label=HGVS]")?.focus();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        let d = e.key === "ArrowRight" ? 1 : -1;
        if (e.shiftKey) {
          const next = Math.max(0, Math.min(cols.length - 1, end + d));
          select(idx, next);
          if (next < first) panTo(next);
          else if (next >= first + visible) panTo(next - visible + 1);
        } else stepBase(d);
      }
      if (e.key === "+" || e.key === "-") zoom(e.key === "+" ? -1 : 1);
    }
    addEventListener("keydown", keys);
    return () => removeEventListener("keydown", keys);
  });
  function zoom(v) {
    setView((old) => {
      const count = Math.min(121, Math.max(9, old.count + 4 * v));
      const width = Math.min(old.count, cols.length);
      const middle = old.first + Math.floor(width / 2);
      return {
        count,
        first: centeredStart(middle, middle, cols.length, count),
      };
    });
  }
  async function ingest(files) {
    if (!files.length || busy || incoming) return;
    const invalid = t(
      "No valid chromatograms. Choose AB1, ABI, SCF v3 or a ZIP/RAR containing them.",
      "کروماتوگرام معتبری پیدا نشد. فایل AB1، ABI یا SCF نسخهٔ ۳ یا آرشیو ZIP و RAR حاوی آن‌ها را انتخاب کنید.",
    );
    const form = new FormData();

    let skipped = 0;
    for (const f of files) {
      if (
        !f.size ||
        !sampleExtensions.some((ext) => f.name.toLowerCase().endsWith(ext))
      ) {
        skipped++;
        continue;
      }
      form.append("files", f);
    }
    upload.current.value = "";
    if (!form.has("files")) {
      M(invalid);
      return;
    }
    if (preset.kind !== "auto")
      return importFiles(form, skipped, invalid, preset);
    const batch = form.getAll("files");
    const archive = batch.some((f) => /\.(rar|zip)$/i.test(f.name));
    setIncoming({
      form,
      skipped,
      invalid,
      count: batch.length,
      archive,
      names: batch.map((f) => f.name),
    });
    D("refs");
  }
  async function importFiles(form, skipped, invalid, choice) {
    form.set("choice", JSON.stringify(choice));
    B(t("Reading files…", "خواندن فایل‌ها…"));
    try {
      const x = await api("import", form);
      if (!x.first) {
        M(invalid);
        return;
      }
      Run("");
      Q("");
      await refresh();
      setPreset(automatic);
      await load(x.first);
      skipped += x.rejected ?? x.errors.length;
      M(
        x.added +
          t(" added · ", " جدید · ") +
          x.duplicates +
          t(" duplicate", " تکراری") +
          (skipped
            ? " · " +
              skipped +
              t(
                skipped === 1
                  ? " invalid file skipped"
                  : " invalid files skipped",
                " فایل نامعتبر وارد نشد",
              )
            : ""),
      );
    } catch (e) {
      if (e.message === "No valid chromatograms") M(invalid);
      else tell(e);
    } finally {
      B("");
    }
  }
  const reviewKey = (v) =>
    [
      id,
      refkey,
      v === draft && draft ? "manual" : "signal",
      v?.g ||
        [
          v?.p ?? c?.p,
          v?.r ?? c?.p + 1,
          v?.alt ?? "?",
          v?.reason || "Position",
        ].join(":"),
    ].join("/");
  useEffect(() => {
    document
      .querySelector(".read.selected")
      ?.scrollIntoView({ block: "nearest" });
  }, [id, left]);
  const noteId =
    reviewKey(proposed) + (proposed ? "" : "/" + kind + "/" + end + "/" + alt);
  const revNote = noteDrafts[noteId] || "";
  function N(value) {
    setNoteDrafts((old) => ({ ...old, [noteId]: value }));
  }
  const prior = (v) => project.log.find((z) => z.key === reviewKey(v));
  async function review(state) {
    let v = proposed;
    if (kind !== "Auto" && !v)
      return tell(
        t("Check selected range and allele", "بازه و آلل را بررسی کنید"),
      );
    await api("review", {
      id,
      key: reviewKey(v),
      state,
      note: revNote,
      ref: refkey,
      mode: a.mode,
      manual: kind !== "Auto",
      sample: current.batch + " / " + current.group + " / " + label(current),
      p: c.p,
      gPos: c.g,
      idx: c.one?.i + 1,
      record: v || {},
      evidence: [c.one, c.two],
      threshold: a.threshold || null,
    });
    await refresh();
    N("");
    M(t("Saved to review history", "بازبینی ذخیره شد"));
  }
  const items = vars.filter(
    (v) => status === "All" || v.status === status || v.priority === status,
  );
  const onItem = items.indexOf(here);
  function stepFinding(delta) {
    if (!items.length) return;
    let dest =
      onItem >= 0
        ? items[(onItem + delta + items.length) % items.length]
        : delta > 0
          ? items.find((v) => v.p > c.p) || items[0]
          : items.filter((v) => v.p < c.p).at(-1) || items.at(-1);
    T("Variants");
    navigate(dest);
  }
  useEffect(() => {
    if (right) document.querySelector(".inspector")?.scrollTo(0, 0);
  }, [idx, end, right, id, pick]);
  useEffect(() => {
    const table = document.querySelector(".findings .scroll"),
      row = table?.querySelector("tr.now");
    if (row && table && table.clientHeight) {
      let y =
        row.getBoundingClientRect().top - table.getBoundingClientRect().top;
      if (y < 34 || y + row.clientHeight > table.clientHeight)
        table.scrollTop += y - table.clientHeight / 2;
    }
  }, [idx, tab, status, pick, a, resultsMode]);
  const currentLog = project.log.filter((v) => v.id === id);
  const reportKey = id + "/" + refkey;
  const report = {
    a,
    current,
    lab,
    logo,
    log: currentLog,
    t,
    fa,
    settings,
    notes: reportNotes[reportKey] || {},
  };
  function updateReport(patch) {
    const next = { ...settings, ...patch };
    setSettings(next);
    pref("reportPrefs", JSON.stringify(next));
  }
  function writeReport(patch) {
    setReportNotes((old) => ({
      ...old,
      [reportKey]: { ...old[reportKey], ...patch },
    }));
  }
  async function exportData(type) {
    let table = [
      [
        "Read",
        "Group",
        "Gene",
        "Build",
        "Transcript",
        "g.",
        "c.",
        "p.",
        "Reason",
        "Status",
        "Review",
        "Equivalent interval (non-preferred)",
        "Mixed trace overlap",
        "Flanking alias (gene strand)",
        ...zygosityColumns,
      ],
      ...vars.map((v) => [
        label(current),
        current.group,
        r.gene,
        r.build,
        r.tx,
        v.g,
        v.c,
        v.protein,
        v.reason,
        v.status,
        prior(v)?.state,
        v.equivalent,
        v.overlapMixed ? "Review together" : "",
        v.flankAlias,
        ...zygosityValues(v.zygosity),
      ]),
    ];
    let history = [
      [
        "Sample",
        "UTC",
        "Variant",
        "Decision",
        "Note",
        "Manual",
        "Flanking alias (gene strand)",
        ...zygosityColumns,
      ],
      ...project.log.map((z) => [
        z.sample,
        z.time,
        z.record.g || z.gPos,
        z.state,
        z.note,
        z.manual,
        z.record?.flankAlias,
        ...zygosityValues(z.record?.zygosity),
      ]),
    ];
    let quality = [
      ["Batch", "Group", "Read", "Length", "Q30 %"],
      ...reads.map((z) => [z.batch, z.group, label(z), z.length, z.q30]),
    ];
    if (type === "xlsx")
      save(
        "review.xlsx",
        await api(
          "excel",
          {
            Findings: table,
            History: history,
            QC: quality,
            ...targetSheet([{ row: current, ref: r?.tx, targets: a?.targets }]),
          },
          true,
        ),
      );
    if (type === "csv")
      save(
        "candidates.csv",
        "\ufeff" +
          table
            .map((row) =>
              row
                .map(
                  (x) =>
                    '"' +
                    String(x ?? "")
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\n"),
      );
    if (type === "cons")
      save(
        "consensus.fa",
        ">reference_columns_only_unresolved_N_insertions_omitted\n" +
          cols.map((x) => x.consensus || "N").join("") +
          "\n",
      );
    if (type === "fa")
      save(
        "read.fa",
        ">" + current.well + "_" + current.id.slice(0, 8) + "\n" + a.d.s + "\n",
      );
    if (type === "vcf") {
      let accepted = currentLog.filter(
        (z) =>
          z.ref === refkey &&
          project.log.find((x) => x.key === z.key) === z &&
          z.state === "Accepted" &&
          z.record.vcf &&
          z.record.syntax,
      );
      if (!accepted.length)
        return tell(
          t(
            "No accepted, syntax-checked records",
            "هنوز تغییری با نام معتبر تأیید نشده",
          ),
        );
      save(
        "review.vcf",
        [
          "##fileformat=VCFv4.3",
          "##reference=" + r.build,
          '##FILTER=<ID=Research,Description="Manual review only">',
          "#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO",
          ...new Set(
            accepted
              .map((z) => z.record.vcf)
              .sort((u, v) => u[1] - v[1])
              .map(([chrom, p, b, h]) =>
                [chrom, p, ".", b, h, ".", "Research", "."].join("\t"),
              ),
          ),
          "",
        ].join("\n"),
      );
    }
  }
  const file = () => upload.current.click();
  const info = (k, v) => (
    <div className="pair" key={k}>
      <span>{k}</span>
      <b dir="ltr">{v ?? "—"}</b>
    </div>
  );
  useEffect(() => {
    refresh().catch(tell);
  }, []);
  async function applyChoice(choice, ids) {
    if (incoming) {
      setIncoming(null);
      D("");
      return importFiles(
        incoming.form,
        incoming.skipped,
        incoming.invalid,
        choice,
      );
    }
    if (!current) {
      setPreset(choice);
      D("");
      return;
    }
    await api("choose", { ids, choice });
    await refresh();
    D("");
    M(
      t("Reference applied to ", "مرجع برای ") +
        ids.length +
        t(" read(s)", " فایل اعمال شد"),
    );
    const key = ids.includes(id) ? id : ids[0];
    await load(key);
  }
  function launchReference() {
    const spec = a?.choice || current?.choice || preset;
    return (
      <button
        className="refLaunch"
        disabled={!!busy}
        dir={fa ? "rtl" : "ltr"}
        onClick={() => D("refs")}
        title={t("Change reference", "تغییر مرجع")}
      >
        <Database size={15} />
        {!current && t("Reference", "مرجع")}
        <bdi>{choiceName(spec, project, t)}</bdi>
        {current && r && spec.kind !== "single" && (
          <bdi dir="ltr">
            {r.gene} · {r.tx}
          </bdi>
        )}
        {current && a?.raw && t("Full read", "خوانش کامل")}
        <ChevronDown size={15} />
      </button>
    );
  }
  const pairTitle =
    current?.linked || a?.other
      ? t("Manage pair", "مدیریت اتصال")
      : t("Add opposite read", "افزودن خوانش مقابل");
  const modalTitle = {
    pairing: pairTitle,
    about: t("About SangerVision", "دربارهٔ SangerVision"),
    batch: t("Batch analysis", "تحلیل گروهی"),
    settings: t("Read settings", "تنظیم خوانش"),
    refs: t("Reference manager", "مدیریت مرجع"),
    reports: t("Report center", "گزارش‌ها"),
    history: t("Review history", "سابقهٔ بررسی"),
    dash: t("Project overview", "نمای کلی پروژه"),
    help: t("Evidence guide", "راهنمای شواهد"),
    family: t("Compare samples", "مقایسهٔ نمونه‌ها"),
  };
  function projectState() {
    return {
      id,
      p: c?.p,
      raw: a?.raw,
      threshold: a?.threshold === a?.defaultThreshold ? null : a?.threshold,
      reportNotes,
      noteDrafts,
      edits,
      marks,
      settings,
      lab,
      logo,
      gain,
      filter,
      count,
      hide,
      pan,
    };
  }
  async function restoreState(x) {
    setReportNotes(x.reportNotes);
    setNoteDrafts(x.noteDrafts);
    setEdits(x.edits);
    setMarks(x.marks);
    setSettings(x.settings);
    Lab(x.lab);
    Logo(x.logo);
    G(x.gain);
    FilterTrace(x.filter);
    H(x.hide);
    Pan(x.pan);
    setView({ count: x.count, first: 0 });
    await refresh();
    D("");
    await load(x.id, { raw: x.raw, threshold: x.threshold }, x.p);
  }
  function toggle(p) {
    if (p === "family") Fam([]);
    D(panel === p ? "" : p);
  }
  const hasPeaks = Boolean(a?.d.x.length || a?.other?.x.length);
  const noTrace =
    a && (!a.d.x.length ? a.d : a.other && !a.other.x.length ? a.other : null);
  let prev = prior(proposed);
  return (
    <div
      className={"app " + (fa ? "fa" : "")}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (panel !== "refs" && panel !== "pairing")
          ingest(e.dataTransfer.files);
      }}
    >
      <input
        hidden
        multiple
        type="file"
        accept={sampleExtensions.join(",")}
        ref={upload}
        onChange={(e) => ingest(e.target.files)}
      />
      {!panel &&
        !busy &&
        ((tour === "intro" && !reads.length) ||
          (tour === "workspace" && !!a && reads.length > 0)) && (
          <Tour
            key={tour}
            workspace={tour === "workspace"}
            fa={fa}
            t={t}
            switchLanguage={() => lang(!fa)}
            finish={(skip) => {
              const next = skip || tour === "workspace" ? "done" : "workspace";
              pref("sv-tour-v1", next);
              setTour(next);
            }}
          />
        )}
      <header>
        <div className="brand">
          <div className="logo">
            <Dna size={25} />
          </div>
          Sanger<span>Vision</span>
        </div>
        {reads.length > 0 && (
          <button className="plain" onClick={() => D("dash")}>
            <FolderOpen size={16} />
            {t("Projects", "پروژه‌ها")} <ChevronDown size={13} />
          </button>
        )}
        <div className="spacer" />
        {!reads.length && (
          <button className="plain replayTour" onClick={() => setTour("intro")}>
            <Sparkles size={15} />
            {t("Tour", "تور آموزشی")}
          </button>
        )}
        <small className="local">
          <i />
          {t("Local processing", "پردازش محلی")}
        </small>
        <Icon
          icon={Languages}
          title="فارسی / English"
          action={() => lang(!fa)}
        />
        <Icon
          icon={night ? Sun : Moon}
          title={t("Theme", "تغییر تم")}
          action={() => theme(!night)}
        />
        {reads.length > 0 && (
          <>
            <button
              className="closeFiles"
              disabled={!!busy}
              title={t("Close all files", "بستن همهٔ فایل‌ها")}
              onClick={closeFiles}
            >
              <X size={15} />
              {t("Close all", "بستن همهٔ فایل‌ها")}
            </button>
            <button className="import" disabled={!!busy} onClick={file}>
              <Upload size={15} />
              {t("Open files", "باز کردن فایل")}
            </button>
            <button
              className="primary"
              disabled={!a}
              onClick={() => {
                M("");
                D("reports");
              }}
            >
              <Download size={15} />
              {t("Export", "خروجی")}
            </button>
          </>
        )}
      </header>
      {reads.length === 0 ? (
        <main className="start" dir={fa ? "rtl" : "ltr"}>
          <section className="dropArea" aria-busy={!!busy}>
            <div className="folderIcon">
              <FolderOpen size={32} strokeWidth={1.7} />
            </div>
            <h1>{t("Open Sanger files", "باز کردن فایل‌های سنگر")}</h1>
            <p>
              {t(
                "Drag files here or choose them from your computer.",
                "یک یا چند فایل را اینجا بکشید یا از کامپیوتر انتخاب کنید.",
              )}
            </p>
            <button className="primary" onClick={file} disabled={!!busy}>
              <Upload size={17} />
              {busy || t("Choose files", "انتخاب فایل‌ها")}
            </button>
            <small dir="ltr">{sampleFormats}</small>
          </section>
          {launchReference()}
          <button onClick={() => D("dash")}>
            {t("Open saved project", "باز کردن پروژهٔ ذخیره‌شده")}
          </button>
          <p>
            {t(
              "Only files you choose open here. Reloading closes them.",
              "فقط فایل‌های انتخابی شما باز می‌شوند. با بازخوانی صفحه، فایل‌ها بسته می‌شوند.",
            )}
          </p>
          <ResearchNotice fa={fa} />
        </main>
      ) : (
        <div className="workspace">
          <nav>
            {[
              [Activity, t("Trace review", "کروماتوگرام"), ""],
              [ChartNoAxesCombined, modalTitle.dash, "dash"],
              [FlaskConical, modalTitle.batch, "batch"],
              [Database, modalTitle.refs, "refs"],
              [Users, modalTitle.family, "family"],
              [History, modalTitle.history, "history"],
              [Sparkles, modalTitle.help, "help"],
            ].map(([icon, title, p]) => (
              <Icon
                key={p}
                icon={icon}
                title={title}
                on={panel === p}
                action={() => toggle(p)}
              />
            ))}
            <div className="spacer" />
            <Icon
              icon={SlidersHorizontal}
              title={modalTitle.settings}
              action={() => D("settings")}
            />
          </nav>
          {left && (
            <aside className="explorer">
              <div className="heading">
                <b>{t("Samples", "نمونه‌ها")}</b>
                <span className="count">{active.length}</span>
                <div className="spacer" />
                <Icon
                  icon={Plus}
                  title={t("Open files", "باز کردن فایل")}
                  action={file}
                />
                <Icon icon={X} title="Close" action={() => L(false)} />
              </div>
              <div className="search">
                <Search size={15} />
                <input
                  aria-label="Search reads"
                  placeholder={t("File name or read…", "نام فایل یا خوانش")}
                  value={query}
                  onChange={(e) => Q(e.target.value)}
                />
              </div>
              <select
                aria-label="Batch"
                value={run}
                onChange={(e) => Run(e.target.value)}
              >
                <option value="">{t("All batches", "همهٔ سری‌ها")}</option>
                {[...new Set(reads.map((z) => z.batch))].map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </select>
              <div className="list">
                {!active.length && (
                  <p className="pad">
                    {t("No reads found", "خوانشی پیدا نشد")}{" "}
                    <button
                      onClick={() => {
                        Run("");
                        Q("");
                      }}
                    >
                      {t("Clear filters", "پاک کردن فیلترها")}
                    </button>
                  </p>
                )}
                {active.map((z, i) => (
                  <React.Fragment key={z.id}>
                    {(!i ||
                      z.batch !== active[i - 1].batch ||
                      z.group !== active[i - 1].group) && (
                      <div className="group">
                        <ChevronDown size={13} />
                        {z.batch} / {z.group}
                      </div>
                    )}
                    <button
                      title={[z.filename, z.note].filter(Boolean).join("\n")}
                      className={"read " + (id === z.id ? "selected" : "")}
                      onClick={() => {
                        load(z.id);
                        Percent(0);
                        if (innerWidth < 981) L(false);
                      }}
                    >
                      <bdi className="filename" dir="ltr">
                        {z.filename}
                      </bdi>
                      <span className="readInfo">
                        {z.trace ? (
                          <Activity size={14} />
                        ) : (
                          <span className="noTraceTag">
                            {t("No peaks", "بدون پیک")}
                          </span>
                        )}
                        <b>
                          {z.gene}
                          {z.dir ? "-" + z.dir : ""}
                        </b>
                        <small>{z.well}</small>
                        {(z.linked ||
                          (a?.other &&
                            (z.id === id || z.id === a.other.id))) && (
                          <Link2 size={14} aria-label={t("Paired", "متصل")} />
                        )}
                        <span className="spacer" />
                        <span
                          style={{
                            color: z.q30 < 60 ? "var(--warn)" : "var(--teal)",
                          }}
                        >
                          {z.control ? "QC" : "Q30 " + z.q30 + "%"}
                        </span>
                      </span>
                      {z.choice?.kind === "panel" && (
                        <small className="readPanel">
                          <Database size={12} />
                          <bdi>{z.choice.name}</bdi>
                        </small>
                      )}
                    </button>
                  </React.Fragment>
                ))}
              </div>
              <div className="hint">
                <bdi dir="ltr">Q30</bdi> ·{" "}
                {t(
                  "Bases scoring 30 or higher",
                  "سهم بازهای با امتیاز ۳۰ یا بیشتر",
                )}
              </div>
            </aside>
          )}
          <main className={a ? "analysisMain" : ""}>
            <div className="tools">
              <Icon
                icon={PanelLeft}
                title={t("Reads", "خوانش‌ها")}
                on={left}
                action={() => L(!left)}
              />
              <div className="fileTitles">
                <h2>
                  <bdi className="filename" dir="ltr">
                    {current?.filename || "SangerVision"}
                  </bdi>
                </h2>
                <small className="mateFile">
                  <bdi dir="ltr">{label(current)}</bdi>
                  {a?.other && (
                    <>
                      {" "}
                      · {t("Paired with", "خوانش مقابل")}{" "}
                      <bdi className="filename" dir="ltr">
                        {a.other.filename}
                      </bdi>
                    </>
                  )}
                </small>
              </div>
              {project.pairing && a && (a.ref || current?.linked) && (
                <button className="pairAction" onClick={() => D("pairing")}>
                  <Link2 size={14} />
                  {pairTitle}
                </button>
              )}
              {a && (
                <button onClick={() => D("settings")}>
                  {a.mode}
                  <ChevronDown size={12} />
                </button>
              )}
              <div className="spacer" />
              <Icon
                icon={Activity}
                title={t(
                  "Full read · original direction",
                  "خوانش کامل در جهت اصلی",
                )}
                on={!!a?.raw}
                action={() => id && load(id, { raw: !a?.raw })}
              />
              <Icon
                icon={Settings2}
                title={modalTitle.settings}
                action={() => D("settings")}
              />
              <Icon
                icon={Maximize}
                title={t("Focus", "تمرکز")}
                action={() => {
                  L(!left && !right);
                  R(!left && !right);
                }}
              />
              <Icon
                icon={PanelRight}
                title={t("Inspector", "بازبینی")}
                on={right}
                action={() => R(!right)}
              />
            </div>
            {!a ? (
              <div className="empty">
                <Dna size={42} />
                <h3>
                  {busy ||
                    t(
                      "Drop files here or select a read",
                      "فایل‌ها رو اینجا بکش یا یک خوانش انتخاب کن",
                    )}
                </h3>
                <button onClick={file}>{sampleFormats}</button>
              </div>
            ) : (
              <div className={"analysisSplit " + resultsMode}>
                <div className="plotScroll" inert={resultsMode === "expanded"}>
                  <section className="sheet">
                    <div className="bar">
                      <b>
                        {hasPeaks
                          ? t("Chromatogram", "کروماتوگرام")
                          : t("Sequence", "توالی")}
                      </b>
                      {launchReference()}
                      {a.targets?.length > 0 && (
                        <button
                          className="coverageLink"
                          onClick={() => openTab("Coverage")}
                        >
                          {t("Exons touched", "اگزون‌های دارای خوانش")} ·{" "}
                          {a.targets.filter((x) => x.covered > 0).length}/
                          {a.targets.length}
                        </button>
                      )}
                      <div className="spacer" />
                      {hasPeaks &&
                        bases.map((b) => (
                          <button
                            key={b}
                            className="base"
                            style={{
                              color: color(b),
                              opacity: hide.includes(b) ? 0.32 : 1,
                            }}
                            onClick={() =>
                              H(
                                hide.includes(b)
                                  ? hide.filter((x) => x !== b)
                                  : [...hide, b],
                              )
                            }
                          >
                            <i />
                            {b}
                          </button>
                        ))}
                    </div>
                    {noTrace && (
                      <div
                        className="peakNotice"
                        dir={fa ? "rtl" : "ltr"}
                        role="status"
                      >
                        <span>
                          <bdi dir="ltr">
                            {[noTrace.dir, noTrace.well]
                              .filter(Boolean)
                              .join(" · ")}
                          </bdi>{" "}
                          {t(
                            "This file has no peak data. Open the matching AB1 or SCF for this direction.",
                            "این فایل دادهٔ پیک ندارد. برای دیدن پیک‌ها، فایل AB1 یا SCF همین جهت را باز کنید.",
                          )}
                        </span>
                        <button onClick={file}>
                          <FolderOpen size={15} />
                          {t("Open trace", "انتخاب فایل پیک")}
                        </button>
                      </div>
                    )}
                    {hasPeaks && hide.length === bases.length && (
                      <div
                        className="peakNotice"
                        dir={fa ? "rtl" : "ltr"}
                        role="status"
                      >
                        {t(
                          "All four channels are hidden.",
                          "هر چهار کانال مخفی شده‌اند.",
                        )}
                        <button onClick={() => H([])}>
                          {t("Show all peaks", "نمایش همهٔ پیک‌ها")}
                        </button>
                      </div>
                    )}
                    {a.qc?.pairWarning && (
                      <div className="qcAlert" role="alert">
                        {t(
                          "High-quality reads disagree. Verify pairing.",
                          "اختلاف بازهای باکیفیت زیاد است. جفت‌سازی را بررسی کنید.",
                        )}{" "}
                        {a.qc.conflicts}/{a.qc.paired}
                      </div>
                    )}
                    {a.qc?.mixture && (
                      <div className="qcAlert" role="alert">
                        {t(
                          "Widespread mixed peaks. Review for overlap, contamination or noise.",
                          "پیک‌های مختلط گسترده‌اند. هم‌پوشانی، احتمال آلودگی یا نویز را بررسی کنید.",
                        )}
                      </div>
                    )}
                    {!a.raw && (!r || a.filenameMismatch) && (
                      <button
                        className="refAlert"
                        dir={fa ? "rtl" : "ltr"}
                        onClick={() => D("refs")}
                      >
                        {referenceAlert(a, t)}
                        <bdi>
                          {a.ambiguous
                            ?.map((k) => {
                              const ref = project.refs.find((z) => z.key === k);
                              return ref ? ref.gene + " " + ref.tx : k;
                            })
                            .join(" · ")}
                        </bdi>
                        <ChevronDown size={14} />
                      </button>
                    )}
                    <div className="bar slim">
                      <form
                        className="search"
                        onSubmit={(e) => {
                          e.preventDefault();
                          goto(jumpText);
                        }}
                      >
                        <Search size={14} />
                        <input
                          aria-label="HGVS"
                          value={jumpText}
                          onChange={(e) => Z(e.target.value)}
                          dir="ltr"
                          placeholder={t("Read # or HGVS", "شمارهٔ باز یا HGVS")}
                        />
                        <button aria-label={t("Go", "برو")} className="plain">
                          <ArrowUpRight size={15} />
                        </button>
                      </form>
                      <div className="spacer" />
                      <Icon
                        icon={Hand}
                        title={t("Pan", "جابه‌جایی نمودار")}
                        on={pan}
                        action={() => Pan(!pan)}
                      />
                      {hasPeaks && (
                        <>
                          {" "}
                          <Icon
                            icon={ScanLine}
                            title={t("Smoothing overlay", "لایهٔ هموارشده")}
                            on={filter}
                            action={() => FilterTrace(!filter)}
                          />
                          <input
                            title={t("Trace height", "ارتفاع نمودار")}
                            aria-label="Gain"
                            type="range"
                            min=".4"
                            max="3"
                            step=".1"
                            value={gain}
                            onChange={(e) => G(+e.target.value)}
                          />
                        </>
                      )}
                      <Icon
                        icon={Minus}
                        title={t("Zoom out", "کوچک‌نمایی")}
                        action={() => zoom(1)}
                      />
                      <small>{count} bp</small>
                      <Icon
                        icon={Plus}
                        title={t("Zoom in", "بزرگ‌نمایی")}
                        action={() => zoom(-1)}
                      />
                    </div>
                    <div className="selectbar">
                      <button
                        className="positionBtn"
                        title={t("Return to selection", "بازگشت به انتخاب")}
                        onClick={() => {
                          reveal(idx, end);
                          R(true);
                          document.querySelector(".inspector")?.scrollTo(0, 0);
                        }}
                      >
                        <bdi>{coordinate(c, r)}</bdi>{" "}
                        {idx !== end && (
                          <span>{Math.abs(idx - end) + 1} bp</span>
                        )}
                        <PanelRight size={14} />
                      </button>
                      <small
                        dir="auto"
                        className={
                          offscreen || pan || idx !== end ? "" : "idleHint"
                        }
                      >
                        {offscreen
                          ? t(
                              "Click the position to return",
                              "برای بازگشت روی شمارهٔ باز بزنید",
                            )
                          : pan
                            ? t(
                                "Pan enabled · turn off the hand to select",
                                "برای انتخاب، ابزار دست را خاموش کنید",
                              )
                            : idx !== end
                              ? t(
                                  "Drag the selection to pan",
                                  "برای جابه‌جایی روی بازهٔ انتخابی بکشید",
                                )
                              : t(
                                  "Click a base or drag across a range",
                                  "برای انتخاب بازه روی بازها بکشید",
                                )}
                      </small>
                      <div className="spacer" />
                      {items.length > 0 && (
                        <div
                          className="skip"
                          title={t(
                            "Use [ and ] to move between findings",
                            "با کلیدهای [ و ] بین پیشنهادها حرکت کنید",
                          )}
                        >
                          <Icon
                            title={t("Previous finding", "پیشنهاد قبلی")}
                            icon={ChevronLeft}
                            action={() => stepFinding(-1)}
                          />
                          <span>
                            {t("Finding", "پیشنهاد")}{" "}
                            <bdi dir="ltr">
                              {onItem < 0 ? "–" : onItem + 1} / {items.length}
                            </bdi>
                          </span>
                          <Icon
                            title={t("Next finding", "پیشنهاد بعدی")}
                            icon={ChevronRight}
                            action={() => stepFinding(1)}
                          />
                        </div>
                      )}
                    </div>
                    <Trace
                      key={id}
                      {...{
                        record: a,
                        corrections: history.now,
                        showInspector: () => R(true),
                        index: idx,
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
                        pan,
                        fa,
                      }}
                    />
                    <div className="overview">
                      <Icon
                        icon={ChevronLeft}
                        title={
                          preserve
                            ? t("Pan left", "حرکت به چپ")
                            : t("Previous base", "باز قبلی")
                        }
                        action={() => stepBase(-1)}
                      />
                      <div
                        className="quality"
                        title={t(
                          "Move the view without changing selection",
                          "حرکت نمودار بدون تغییر انتخاب",
                        )}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.currentTarget.setPointerCapture(e.pointerId);
                          seekView(e);
                        }}
                        onPointerMove={(e) => {
                          if (e.currentTarget.hasPointerCapture(e.pointerId))
                            seekView(e);
                        }}
                      >
                        {cols.map((v, i) => (
                          <i
                            key={i}
                            style={{
                              opacity: v.outsideQC ? 0.4 : 1,
                              background: qColor(v.one?.q),
                              height:
                                (v.one?.q > 0
                                  ? Math.min(100, 35 + v.one.q)
                                  : 20) + "%",
                            }}
                          />
                        ))}
                        <div
                          className="viewWindow"
                          style={{
                            left: (100 * first) / cols.length + "%",
                            width: (100 * visible) / cols.length + "%",
                          }}
                        />
                        <div
                          className="selectedWindow"
                          style={{
                            left:
                              (100 * Math.min(idx, end)) / cols.length + "%",
                            width:
                              (100 * (Math.abs(idx - end) + 1)) / cols.length +
                              "%",
                          }}
                        />
                      </div>
                      <Icon
                        icon={ChevronRight}
                        title={
                          preserve
                            ? t("Pan right", "حرکت به راست")
                            : t("Next base", "باز بعدی")
                        }
                        action={() => stepBase(1)}
                      />
                    </div>
                    <div className="foot">
                      <small dir={fa ? "rtl" : "ltr"}>
                        {t("Base", "باز")}{" "}
                        <bdi dir="ltr">
                          {c.one ? c.one.i + 1 : "—"} / {a.d.s.length}
                        </bdi>{" "}
                        · <bdi dir="ltr">{readScores(a, c)}</bdi>
                      </small>
                      {r && (
                        <small
                          className="traceKey"
                          dir={fa ? "rtl" : "ltr"}
                          title={t(
                            "A called base differs from the reference. Check the peaks and quality.",
                            "باز خوانده‌شده با مرجع متفاوت است. کیفیت و پیک‌ها را بررسی کنید.",
                          )}
                        >
                          <i aria-hidden="true" />
                          {t("Differs from REF", "تفاوت با مرجع")}
                        </small>
                      )}
                      <small dir={fa ? "rtl" : "ltr"}>
                        {a.identity != null && (
                          <>
                            {t("Identity", "تطابق")} <bdi>{a.identity}%</bdi>
                          </>
                        )}
                        {hasPeaks && filter && t(" · Smoothed", " · هموارشده")}
                      </small>
                    </div>
                  </section>
                </div>
                <Results
                  t={t}
                  fa={fa}
                  tab={tab}
                  choose={openTab}
                  mode={resultsMode}
                  setMode={setResultsMode}
                  count={vars.length}
                  filtered={items.length}
                  reviewCount={currentLog.length}
                  status={status}
                  setStatus={S}
                >
                  {tab === "Variants" && (
                    <div className="scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>{t("Read", "باز")}</th>
                            <th>HGVS</th>
                            <th>{t("Zygosity", "زیگوسیتی")}</th>
                            <th>{t("Protein", "پروتئین")}</th>
                            <th>{t("Signal", "شواهد")}</th>
                            <th>{t("Status", "وضعیت")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((v, i) => (
                            <tr
                              key={i}
                              className={here === v ? "now" : ""}
                              onClick={() => navigate(v)}
                            >
                              <td>
                                {cols[v.p - cols[0].p]?.one?.i + 1 || "–"}
                              </td>
                              <td>
                                <button className="plain" dir="ltr">
                                  {v.c?.split(":").pop() ||
                                    v.flankAlias ||
                                    v.g?.split(":").pop() ||
                                    "—"}
                                </button>
                                {v.flankAlias && (
                                  <small className="flankGenome" dir="ltr">
                                    {v.g.split(":").pop()}
                                  </small>
                                )}
                              </td>
                              <td className="zygoCell" dir={fa ? "rtl" : "ltr"}>
                                {zygosityText(v.zygosity, fa)}
                              </td>
                              <td dir="ltr">{v.protein || "—"}</td>
                              <td>
                                {v.mixedDeletion
                                  ? t(
                                      v.reason,
                                      "حذف احتمالی " + (v.r - v.p) + " بازی",
                                    )
                                  : v.mixedIndel
                                    ? t(
                                        v.reason,
                                        v.r === v.p
                                          ? "درج مختلط احتمالی"
                                          : "حذف و درج مختلط احتمالی",
                                      )
                                    : v.overlapMixed
                                      ? t("Mixed region · ", "ناحیهٔ مختلط · ") +
                                        signalLabel(v.reason, fa)
                                      : signalLabel(v.reason, fa)}
                              </td>
                              <td>
                                <span
                                  className={"pill " + v.status.split(" ")[0]}
                                >
                                  {statusText(prior(v)?.state || v.status, fa)}
                                </span>
                                {v.priority && v.priority !== "Check" && (
                                  <small
                                    className={"evidenceTag " + v.priority}
                                  >
                                    {statusText(v.priority, fa)}
                                  </small>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!items.length && (
                        <p>
                          {r
                            ? t(
                                "No flags in this view. This does not exclude variation.",
                                "در این فهرست علامتی نیست. وجود تغییر رد نمی‌شود.",
                              )
                            : t(
                                "Choose a matching reference.",
                                "مرجع مناسب انتخاب کن.",
                              )}
                        </p>
                      )}
                    </div>
                  )}
                  {tab === "QC" && <Quality {...{ a, current, t, fa }} />}
                  {tab === "Coverage" && (
                    <div className="pad" dir={fa ? "rtl" : "ltr"}>
                      <TargetCoverage
                        targets={a.targets}
                        t={t}
                        onJump={(p) => jump(p - cols[0].p)}
                      />
                      {info("GRCh", r?.build)}
                      {info(
                        t("Aligned interval", "بازهٔ هم‌تراز"),
                        r && r.chrom + " " + cols[0].g + " – " + cols.at(-1).g,
                      )}
                      {(["KRAS", "NRAS"].includes(r?.gene)
                        ? [12, 13, 59, 61, 117, 146]
                        : r?.gene === "BRAF"
                          ? [600]
                          : [
                              ...new Set(
                                cols
                                  .filter((v) => v.region === "Exon")
                                  .map((v) => v.e),
                              ),
                            ]
                      ).map((n) => {
                        let list = cols.filter((v) =>
                          v.hot
                            ? v.cod === n
                            : v.e === n &&
                              v.region === "Exon" &&
                              !["KRAS", "NRAS", "BRAF"].includes(r?.gene),
                        );
                        return (
                          <button
                            key={n}
                            disabled={!list.length}
                            onClick={() => jump(list[0].p - cols[0].p)}
                          >
                            {["KRAS", "NRAS", "BRAF"].includes(r.gene)
                              ? t("Codon ", "کدون ")
                              : t("Exon ", "اگزون ")}
                            {n} ·{" "}
                            {list.length
                              ? list.filter(
                                  (v) => v.one?.q >= 20 && v.two?.q >= 20,
                                ).length +
                                "/" +
                                (list[0].hot ? 3 : list.length) +
                                t(" paired Q20", " با Q20 در دو جهت")
                              : t("Uncovered", "بدون پوشش")}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {tab === "History" && (
                    <div className="pad" dir={fa ? "rtl" : "ltr"}>
                      {currentLog.length
                        ? currentLog.map((v) => (
                            <article className="reviewRow" key={v.n}>
                              <span className="pill">
                                {statusText(v.state, fa)}
                              </span>
                              <bdi dir="ltr">
                                {v.record?.c || v.record?.flankAlias || v.gPos}
                              </bdi>
                              <small dir="ltr">{v.time}</small>
                              {v.note && <p dir="auto">{v.note}</p>}
                            </article>
                          ))
                        : t(
                            "No reviews saved for this read.",
                            "برای این خوانش هنوز بازبینی ثبت نشده است.",
                          )}
                    </div>
                  )}
                </Results>
              </div>
            )}
          </main>
          {right && a && (
            <aside className="inspector">
              <div className="heading">
                <Microscope size={17} />
                <b>{t("Inspector", "بررسی جایگاه")}</b>
                <div className="spacer" />
                <Icon icon={X} title="Close" action={() => R(false)} />
              </div>
              <div className="pad">
                <Selection
                  {...{
                    t,
                    fa,
                    a,
                    cols,
                    idx,
                    end,
                    kind,
                    alt,
                    proposed,
                    selectedZygosity,
                    change,
                    msg: M,
                    openRef: () => D("refs"),
                    showAligned: () => load(id),
                    setAlt: (v) =>
                      change(
                        kind === "Auto"
                          ? idx === end && v.length <= 1
                            ? "Substitution"
                            : "Delins"
                          : kind,
                        v,
                      ),
                  }}
                />
                <details
                  className="details baseEditor"
                  dir={fa ? "rtl" : "ltr"}
                >
                  <summary>
                    {t("Base edits & bookmarks", "ویرایش باز و نشانک")}{" "}
                    {marks.some((z) => z.key === markKey) ? "★" : ""}
                  </summary>
                  <div className="actionRow">
                    <button onClick={bookmark}>
                      {marks.some((z) => z.key === markKey)
                        ? t("Remove bookmark", "حذف نشانک")
                        : t("Bookmark", "نشان‌گذاری")}{" "}
                      · B
                    </button>
                    {c.one && (
                      <select
                        aria-label="Edit base call"
                        value={
                          history.now[c.one.i]
                            ? a.rev
                              ? reverseComplement(history.now[c.one.i])
                              : history.now[c.one.i]
                            : ""
                        }
                        onChange={(e) => editBase(e.target.value)}
                      >
                        <option value="">
                          {t("Original", "اصلی")} {c.one.b}
                        </option>
                        {[...bases, "N"]
                          .filter((b) => b !== c.one.b)
                          .map((b) => (
                            <option key={b}>{b}</option>
                          ))}
                      </select>
                    )}
                    <button
                      disabled={!history.past.length}
                      onClick={() => editBase("undo")}
                    >
                      {t("Undo", "واگرد")}
                    </button>
                    <button
                      disabled={!history.future.length}
                      onClick={() => editBase("redo")}
                    >
                      {t("Redo", "بازانجام")}
                    </button>
                    <button
                      disabled={!Object.keys(history.now).length}
                      onClick={() =>
                        save(
                          "edited.fa",
                          ">edited_" +
                            id.slice(0, 8) +
                            "\n" +
                            Array.from(
                              a.d.s,
                              (b, i) => history.now[i] || b,
                            ).join("") +
                            "\n",
                        )
                      }
                    >
                      {t("Edited FASTA", "FASTA ویرایش‌شده")}
                    </button>
                  </div>
                  <small>
                    {t(
                      "Edits are marked in purple. Calls and Q use original data. Save via Projects. Alt+Shift+A/R accepts/rejects a finding.",
                      "ویرایش بنفش است. تحلیل و Q بر پایهٔ فایل اصلی می‌مانند. از «پروژه‌ها» ذخیره کنید. پذیرش و رد پیشنهاد با Alt+Shift+A/R.",
                    )}
                  </small>
                </details>
                {r && (
                  <Examiner
                    key={[id, refkey, c.p, proposed?.g].join("/")}
                    {...{ a, i: idx, end, v: proposed, api, t, fa, save }}
                  />
                )}
                {proposed?.artifacts?.map((code) => (
                  <small key={code} className="qcAlert">
                    {t("Possible artifact", "احتمال آرتیفکت")} ·{" "}
                    {
                      {
                        spike: t("Spike", "پیک سوزنی"),
                        broad: t(
                          "Broad signal / dye blob",
                          "سیگنال پهن یا لکهٔ رنگی",
                        ),
                        channels: t("Channel overlap", "هم‌پوشانی کانال‌ها"),
                      }[code]
                    }
                  </small>
                ))}
                <Annotation
                  key={id + "/" + refkey + "/" + proposed?.g}
                  v={proposed}
                  {...{ r, t, fa, api }}
                />
                {!selectedZygosity && vWarn(c, a, t)}
                {r && (
                  <details className="details">
                    <summary>
                      {t("Position details", "جزئیات جایگاه")}{" "}
                      <bdi>
                        {r?.chrom} {c.g}
                      </bdi>
                    </summary>
                    {info(r.build, r.chrom + ":" + c.g)}
                    {info(t("Transcript", "رونوشت"), r.tx)}
                    {c.region && info(c.region, c.e)}
                    {c.utr && info(t("Region", "ناحیه"), c.utr)}
                    {info(
                      c.flank
                        ? t("Flanking position", "موقعیت خارج رونوشت")
                        : t("Position", "جایگاه"),
                      coordinate(c, r),
                    )}
                    {info(t("Codon", "کدون"), c.cod && c.aa + " " + c.cod)}
                    {info(
                      t("Consensus · Q20", "توافق بازها · Q20"),
                      c.consensus,
                    )}
                    {r.gene === "HBB" &&
                      c.cod > 1 &&
                      info("β mature", c.cod - 1)}
                  </details>
                )}
                <details className="details peakDetails" key={id}>
                  <summary>
                    {t("Peak heights", "ارتفاع پیک‌ها")}{" "}
                    <bdi dir="ltr">{readScores(a, c)}</bdi>
                  </summary>
                  <small dir={fa ? "rtl" : "ltr"}>
                    {t(
                      "Second / strongest channel by height · not VAF",
                      "H₂/H₁ نسبت ارتفاع سیگنال دوم به قوی‌ترین سیگنال است. این نسبت با VAF فرق دارد.",
                    )}
                  </small>
                  {[c.one, c.two].map(
                    (v, j) =>
                      v && (
                        <div key={j} className="signal">
                          <div>
                            <b>
                              {(j ? a.other : a.d).dir} · {v.i + 1}
                            </b>{" "}
                            <small>{qText(v.q)}</small>
                            <div className="spacer" />
                            <small>
                              {v.height[0]?.[1] > 0
                                ? "H₂/H₁ · " + (100 * v.ratio).toFixed(1) + "%"
                                : ""}
                            </small>
                          </div>
                          {v.height.map(([b, h]) => (
                            <div key={b}>
                              <b style={{ color: color(b) }}>{b}</b>
                              <div className="meter">
                                <div
                                  style={{
                                    width:
                                      (100 * h) / Math.max(v.height[0][1], 1) +
                                      "%",
                                    background: color(b),
                                  }}
                                />
                              </div>
                              <small>{h}</small>
                            </div>
                          ))}
                          {!v.height.length && (
                            <small>
                              {t(
                                "Height unavailable",
                                "ارتفاع قابل اندازه‌گیری نیست",
                              )}
                            </small>
                          )}
                          {selectedZygosity?.reads[j]?.relativeHeight !=
                            null && (
                            <small dir={fa ? "rtl" : "ltr"}>
                              {t(
                                "Second peak / nearby median",
                                "پیک دوم به میانهٔ اطراف",
                              )}{" "}
                              ·{" "}
                              <bdi>
                                {
                                  +(
                                    selectedZygosity.reads[j].relativeHeight *
                                    100
                                  ).toFixed(1)
                                }
                                %
                              </bdi>
                            </small>
                          )}
                          {selectedZygosity?.reads[j]?.background != null && (
                            <small dir={fa ? "rtl" : "ltr"}>
                              {t(
                                "Median nearby ratio",
                                "میانهٔ نسبت در اطراف باز",
                              )}{" "}
                              ·{" "}
                              <bdi>
                                {
                                  +(
                                    selectedZygosity.reads[j].background * 100
                                  ).toFixed(1)
                                }
                                %
                              </bdi>{" "}
                              ({selectedZygosity.reads[j].samples}{" "}
                              {t("bases", "باز")})
                            </small>
                          )}
                        </div>
                      ),
                  )}
                </details>
                <h4>{t("Review", "نظر کارشناس")}</h4>
                {prev && (
                  <p>
                    {prev.state} · {prev.note}
                  </p>
                )}
                {revNote && (
                  <small className="desc">
                    {t(
                      "Unsaved note · kept in this tab until reload",
                      "یادداشت ثبت نشده و تا بازخوانی صفحه در همین زبانه می‌ماند.",
                    )}
                  </small>
                )}
                <textarea
                  aria-label="Review note"
                  placeholder={t("Review note…", "یادداشت کارشناس")}
                  value={revNote}
                  onChange={(e) => N(e.target.value)}
                />
                <div className="decisions">
                  {(kind === "Auto"
                    ? ["Accepted", "Rejected", "Noise", "No call", "Pending"]
                    : ["Hypothesis"]
                  ).map((z, i) => (
                    <button
                      disabled={
                        (z === "Accepted" &&
                          (!proposed?.syntax ||
                            proposed.status === "No call")) ||
                        (kind !== "Auto" && !draft)
                      }
                      key={z}
                      className={i === 0 ? "primary" : ""}
                      onClick={() => review(z).catch(tell)}
                    >
                      {fa
                        ? {
                            Accepted: "پذیرش",
                            Rejected: "رد",
                            Noise: "نویز",
                            "No call": "نامشخص",
                            Pending: "در انتظار",
                            Hypothesis: "ذخیره فرضیه",
                          }[z]
                        : z}
                    </button>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      )}
      <footer>
        <span>
          <button
            className="aboutVersion"
            title={modalTitle.about}
            aria-label={modalTitle.about}
            onClick={() => D("about")}
          >
            {t("About", "درباره")} <bdi dir="ltr">v{release.version}</bdi>
          </button>
          ● &nbsp;{" "}
          {t("For Research Use Only (RUO).", "فقط برای استفادهٔ پژوهشی (RUO).")}
        </span>
        <span dir={fa ? "rtl" : "ltr"}>
          {reads.length} {t(reads.length === 1 ? "read" : "reads", "خوانش")} ·{" "}
          {project.log.length}{" "}
          {t(project.log.length === 1 ? "review" : "reviews", "بازبینی")}
        </span>
      </footer>
      {panel === "refs" && (
        <ReferenceManager
          {...{
            project,
            current: incoming
              ? null
              : current && a?.choice
                ? { ...current, choice: a.choice }
                : current,
            active,
            incoming,
            preset:
              incoming && !incoming.archive
                ? { ...preset, kind: "single" }
                : preset,
            matched: incoming ? null : r,
            recovery: !incoming && a && !r && !a.raw ? a : null,
            t,
            fa,
            api,
            refresh,
          }}
          close={() => {
            setIncoming(null);
            if (
              preset.kind === "panel" &&
              !project.panels.some((p) => p.id === preset.id)
            )
              setPreset(automatic);
            D("");
          }}
          apply={applyChoice}
        />
      )}
      {panel && panel !== "refs" && (
        <div
          className="overlay"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) D("");
          }}
        >
          <div
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-label={modalTitle[panel]}
          >
            <div className="heading">
              <h2>{modalTitle[panel]}</h2>
              <div className="spacer" />
              <Icon icon={X} title="Close" action={() => D("")} />
            </div>
            <div className="pad">
              {panel === "pairing" && current && a && (
                <PairReads
                  {...{ current, reads, a, api, t }}
                  done={async () => {
                    await refresh();
                    D("");
                    Percent(0);
                    await load(id, {}, c?.p);
                  }}
                />
              )}
              {panel === "about" && (
                <section className="aboutRelease" dir={fa ? "rtl" : "ltr"}>
                  <strong dir="ltr">SangerVision · v{release.version}</strong>
                  <ResearchNotice fa={fa} />
                  <div dir="ltr">
                    Apache License 2.0 · © 2026 {release.developer}
                  </div>
                  <div>
                    {t("Developer", "توسعه‌دهنده")} ·{" "}
                    <bdi dir="ltr">{release.developer}</bdi>
                  </div>
                  <a
                    dir="ltr"
                    href={release.github}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {release.github}
                  </a>
                  {release.email && (
                    <a dir="ltr" href={"mailto:" + release.email}>
                      {release.email}
                    </a>
                  )}
                </section>
              )}
              {panel === "batch" && (
                <>
                  <Batch
                    {...{
                      reads: active,
                      t,
                      api,
                      load,
                      save,
                      close: () => D(""),
                    }}
                  />
                  <Controls {...{ t, fa, api, reads, save }} />
                </>
              )}
              {panel === "dash" && (
                <Projects
                  {...{
                    api,
                    t,
                    fa,
                    active: !!reads.length,
                    getState: projectState,
                    restore: restoreState,
                  }}
                />
              )}
              {panel === "dash" &&
                marks.map((z) => (
                  <button
                    key={z.key}
                    className="wide"
                    onClick={() => {
                      D("");
                      load(z.id, { ref: z.ref, raw: z.raw }, z.p);
                    }}
                  >
                    ★{" "}
                    <bdi>
                      {reads.find((x) => x.id === z.id)?.filename} · {z.label}
                    </bdi>
                  </button>
                ))}
              {panel === "dash" && reads.length > 0 && (
                <>
                  <div className="summary">
                    {[
                      [reads.length, t("Reads", "خوانش")],
                      [
                        new Set(reads.map((z) => z.batch + "/" + z.group)).size,
                        t("Groups", "گروه"),
                      ],
                      [reads.filter((z) => z.q30 < 60).length, "Q30 < 60%"],
                      [project.log.length, t("Reviews", "بازبینی")],
                    ].map(([n, title]) => (
                      <div key={title}>
                        <strong>{n}</strong>
                        <small>{title}</small>
                      </div>
                    ))}
                  </div>
                  {[...new Set(reads.map((z) => z.batch))].map((name) => (
                    <button
                      className="wide"
                      key={name}
                      onClick={() => {
                        Run(name);
                        Q("");
                        L(true);
                        D("");
                        load(reads.find((z) => z.batch === name).id);
                      }}
                    >
                      <FolderOpen size={16} />
                      {name}
                      <div className="spacer" />
                      {reads.filter((z) => z.batch === name).length}
                    </button>
                  ))}
                  <button
                    className="primary"
                    onClick={() => {
                      D("");
                      file();
                    }}
                  >
                    <Upload size={16} />
                    {t("Import batch", "افزودن گروه جدید")}
                  </button>
                  <p>
                    {t(
                      "Reloading closes all files. Saved reviews reappear when you reopen the same files.",
                      "با بازخوانی صفحه، فایل‌ها بسته می‌شوند. بازبینی‌های ثبت‌شده با باز کردن دوبارهٔ همان فایل‌ها نمایش داده می‌شوند.",
                    )}
                  </p>
                </>
              )}
              {panel === "settings" && current && (
                <form
                  key={id}
                  className="stack"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    let x = Object.fromEntries(new FormData(e.currentTarget));
                    try {
                      await api("meta", { ...x, id });
                      await refresh();
                      D("");
                      Percent(0);
                      await load(id);
                    } catch (e) {
                      tell(e);
                    }
                  }}
                >
                  <bdi className="filename" dir="ltr">
                    {current.filename}
                  </bdi>
                  <label>
                    {t("Batch", "سری")}
                    <input name="batch" required defaultValue={current.batch} />
                  </label>
                  <label>
                    {t("Sample group", "شناسهٔ نمونه")}
                    <input name="group" required defaultValue={current.group} />
                  </label>
                  <label>
                    {t("Alias", "نام مستعار")}
                    <input name="note" defaultValue={current.note} />
                  </label>
                  <label>
                    {t("Analysis mode", "حالت تحلیل")}
                    <select name="mode" defaultValue={a?.mode}>
                      {modes.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <small>
                    {t(
                      "Change the reference above the chromatogram.",
                      "برای تغییر مرجع، روی نام مرجع بالای کروماتوگرام بزنید.",
                    )}
                  </small>
                  {project.pairing && (a?.ref || current.linked) ? (
                    <button type="button" onClick={() => D("pairing")}>
                      <Link2 size={14} />
                      {pairTitle}
                    </button>
                  ) : (
                    !project.pairing && (
                      <label>
                        {t("Compare opposite read", "خوانش مقابل")}
                        <select name="mate" defaultValue={current.mate}>
                          <option value="">Auto</option>
                          <option value="none">None</option>
                          {reads
                            .filter(
                              (z) =>
                                z.id !== id &&
                                z.batch === current.batch &&
                                z.group === current.group,
                            )
                            .map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.filename} · {label(z)}
                              </option>
                            ))}
                        </select>
                      </label>
                    )
                  )}
                  <button className="primary">
                    {t("Save & realign", "ذخیره و هم‌ترازی مجدد")}
                  </button>
                </form>
              )}
              {panel === "settings" && a?.ref && (
                <div>
                  <h4>
                    {a.hetScreen
                      ? t(
                          "HET threshold · single bases",
                          "آستانهٔ هتروزیگوت تک‌بازی",
                        )
                      : t("Secondary peak screen", "آستانهٔ پیک دوم")}
                  </h4>
                  <input
                    aria-label="Peak threshold"
                    type="range"
                    min={a.hetScreen ? 25 : 5}
                    max="70"
                    value={pct || Math.round(a.threshold * 100)}
                    onChange={(e) => Percent(+e.target.value)}
                  />{" "}
                  <bdi dir="ltr">{pct || Math.round(a.threshold * 100)}%</bdi>{" "}
                  <button
                    onClick={() => {
                      const value = pct || Math.round(a.threshold * 100);
                      load(
                        id,
                        {
                          threshold:
                            value === Math.round(a.defaultThreshold * 100)
                              ? null
                              : value / 100,
                        },
                        c.p,
                      );
                      D("");
                    }}
                  >
                    {t("Re-screen", "غربال دوباره")}
                  </button>
                  <button
                    className="plain"
                    onClick={() => {
                      load(id, {}, c.p);
                      D("");
                    }}
                  >
                    {t("Default", "پیش‌فرض")}{" "}
                    <bdi>{Math.round(a.defaultThreshold * 100)}%</bdi>
                  </button>
                  <p>
                    {a.hetScreen &&
                      t(
                        "Peaks from 25% up to the cutoff stay in review. Screening for weak ALT (15–25%) runs at default settings only. ",
                        "پیک‌های از ۲۵٪ تا زیر آستانه برای بازبینی می‌مانند. غربال ALT ضعیف از ۱۵٪ تا زیر ۲۵٪ فقط در حالت پیش‌فرض فعال است. ",
                      )}
                    {t(
                      "Current view only. Experimental height ratio, not VAF.",
                      "فقط برای نمای فعلی. نسبت ارتفاع پیک‌ها آزمایشی است و معادل VAF نیست.",
                    )}
                  </p>
                </div>
              )}
              {panel === "history" &&
                project.log.map((z) => (
                  <button
                    className="wide"
                    key={z.n}
                    onClick={() => {
                      D("");
                      load(z.id, { ref: z.ref }, z.p);
                    }}
                  >
                    <span>
                      <bdi className="filename" dir="ltr">
                        {reads.find((row) => row.id === z.id)?.filename}
                      </bdi>
                      <br />
                      {z.sample} · {z.record.c || z.record.flankAlias || z.gPos}{" "}
                      · {z.state} · {z.note} · {z.time}
                    </span>
                  </button>
                ))}
              {panel === "history" && !project.log.length && (
                <p>{t("No reviews yet", "هنوز بازبینی ثبت نشده")}</p>
              )}
              {panel === "reports" && (
                <div className="stack">
                  <label>
                    {t("Lab name", "نام آزمایشگاه")}
                    <input
                      value={lab}
                      onChange={(e) => {
                        Lab(e.target.value);
                        pref("lab", e.target.value);
                      }}
                    />
                  </label>
                  <label>
                    {t("Logo", "نشان")}
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      onChange={(e) => {
                        let f = e.target.files[0];
                        if (!f || f.size > 350000) return tell("Max 350 KB");
                        let reader = new FileReader();
                        reader.onload = () => {
                          Logo(reader.result);
                          pref("logo", reader.result);
                        };
                        reader.readAsDataURL(f);
                      }}
                    />
                  </label>
                  {logo && (
                    <button
                      onClick={() => {
                        Logo("");
                        pref("logo", "");
                      }}
                    >
                      {t("Remove logo", "حذف نشان")}
                    </button>
                  )}
                  <Builder
                    report={report}
                    update={updateReport}
                    write={writeReport}
                  />
                  <h4>{t("Other formats", "سایر خروجی‌ها")}</h4>
                  {["xlsx", "csv", "fa", "vcf", "cons"].map((z, i) => (
                    <button key={z} onClick={() => exportData(z).catch(tell)}>
                      <Download size={15} />
                      {
                        [
                          "Excel · Findings + project QC & history",
                          "CSV · Current findings",
                          "FASTA · Original read",
                          "VCF · Accepted calls only",
                          "Consensus FASTA · ref columns, no insertions",
                        ][i]
                      }
                    </button>
                  ))}
                  <button onClick={() => picture(true)}>PNG</button>
                  <button onClick={() => picture(false)}>SVG</button>
                </div>
              )}
              {panel === "family" && a && (
                <Compare {...{ a, c, reads, api, t, fa }} />
              )}
              {panel === "family" && a && (
                <>
                  <p>
                    {t(
                      "Compare this position across selected samples. Confirm relationships independently.",
                      "جایگاه فعال را در نمونه‌های انتخابی مقایسه کن. نسبت خانوادگی را جداگانه بررسی کن.",
                    )}
                  </p>
                  {["Proband", "Father", "Mother"].map((role, i) => (
                    <div key={role}>
                      <label>
                        {role}{" "}
                        <select
                          defaultValue=""
                          onChange={async (e) => {
                            let k = e.target.value;
                            let v =
                              k && refkey
                                ? (
                                    await api("inspect", { id: k, ref: refkey })
                                  ).cols.find((z) => z.g === c.g)
                                : null;
                            Fam((old) => ({ ...old, [i]: v }));
                          }}
                        >
                          <option value="">—</option>
                          {reads
                            .filter((z) => !z.control)
                            .map((z) => (
                              <option key={z.id} value={z.id}>
                                {z.filename} · {z.batch} / {z.group} ·{" "}
                                {label(z)}
                              </option>
                            ))}
                        </select>
                      </label>
                      {info(
                        "Base / Q",
                        family[i]?.one &&
                          family[i].one.b + " / " + qText(family[i].one.q),
                      )}
                      {info(
                        t("Second signal", "سیگنال دوم"),
                        family[i]?.one?.height?.[0]?.[1] > 0 &&
                          family[i].one.ratio > 0
                          ? family[i].one.minor +
                              " · " +
                              (family[i].one.ratio * 100).toFixed(1) +
                              "%"
                          : "—",
                      )}
                    </div>
                  ))}
                </>
              )}
              {panel === "help" && a && (
                <>
                  <button
                    className="replayTour"
                    onClick={() => {
                      D("");
                      setTour("workspace");
                    }}
                  >
                    <Sparkles size={15} />
                    {t("Replay guided tour", "نمایش دوبارهٔ تور آموزشی")}
                  </button>
                  <p>
                    {t(
                      "Local evidence guide · rule-based",
                      "راهنمای محلی شواهد · براساس قواعد",
                    )}
                  </p>
                  {[
                    "Why flagged? / علت علامت",
                    "Read quality / کیفیت",
                    "How to select? / انتخاب دستی",
                    "Sources / منابع",
                  ].map((q) => (
                    <button key={q} onClick={() => Ask(q)}>
                      {q.split(" / ")[fa ? 1 : 0]}
                    </button>
                  ))}
                  <p>
                    {ask.startsWith("Read") ? (
                      <bdi dir="ltr">
                        {a.d.dir} Q30 {a.d.q30}%{" "}
                        {a.other &&
                          " · " + a.other.dir + " Q30 " + a.other.q30 + "%"}
                      </bdi>
                    ) : ask.startsWith("How") ? (
                      t(
                        "Click a peak, drag for a range, then choose the edit type. Drag inside a range or use Alt-drag to pan. Shift + arrows adjusts the range. Click the position to return.",
                        "پیک را انتخاب کن یا روی بازه بکش. نوع تغییر را تعیین کن. برای حرکت نمودار، داخل بازه بکش یا از Option و کشیدن استفاده کن. Shift و فلش بازه را تغییر می‌دهند. با کلیک روی شمارهٔ باز به انتخاب برگرد.",
                      )
                    ) : ask.startsWith("Sources") ? (
                      [r?.source, r?.date, r?.tx, r?.build].join(" · ")
                    ) : (
                      <>
                        {signalLabel(here?.reason, fa) || "—"} ·{" "}
                        <bdi dir="ltr">{readScores(a, c)}</bdi>
                      </>
                    )}
                  </p>
                  {vWarn(c, a, t)}
                  <p>
                    {t(
                      "Peaks are provisional. External searches send the gene symbol only when clicked.",
                      "پیک‌ها نیازمند بررسی‌اند. فقط با انتخاب هر پیوند نام ژن به منبع مربوطه فرستاده می‌شود.",
                    )}
                  </p>
                  {r &&
                    Object.entries({
                      ClinVar: "https://www.ncbi.nlm.nih.gov/clinvar/?term=",
                      PubMed: "https://pubmed.ncbi.nlm.nih.gov/?term=",
                      gnomAD: "https://gnomad.broadinstitute.org/search?query=",
                      Ensembl:
                        "https://www.ensembl.org/Multi/Search/Results?q=",
                      dbSNP: "https://www.ncbi.nlm.nih.gov/snp/?term=",
                      ClinGen:
                        "https://search.clinicalgenome.org/kb/genes?search=",
                      RefSeq: "https://www.ncbi.nlm.nih.gov/nuccore/?term=",
                    }).map(([k, url]) => (
                      <a
                        key={k}
                        target="_blank"
                        rel="noreferrer"
                        href={url + encodeURIComponent(r.gene)}
                      >
                        {k} ↗{" "}
                      </a>
                    ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {msg && (
        <button className="toast" role="alert" onClick={() => M("")}>
          {msg} ×
        </button>
      )}
      {a && current && (
        <div className="print">
          <Report {...report} />
        </div>
      )}
    </div>
  );
}
function vWarn(c, a, t) {
  let low = !c.one || c.one.q < 20 || (c.two && c.two.q < 20);
  return (
    <small className="desc">
      {!a.ref
        ? t(
            "Unmapped. HGVS unavailable. ",
            "بدون هم‌ترازی، نام‌گذاری در دسترس نیست. ",
          )
        : ""}
      {low ? t("Weak or missing data. ", "کیفیت پایین یا دادهٔ ناکافی. ") : ""}
      {c.two && c.one && c.one.b !== c.two.b
        ? t("Strands disagree. ", "اختلاف بین دو جهت. ")
        : ""}
      {!c.two ? t("Single direction here. ", "فقط یک جهت در این باز. ") : ""}
      {t("Peak ratio ≠ VAF.", "نسبت ارتفاع پیک معادل VAF نیست.")}
    </small>
  );
}
createRoot(document.getElementById("root")).render(<App />);
