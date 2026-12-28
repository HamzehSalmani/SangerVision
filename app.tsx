import { findSequence } from "./sequence-search";
import { PairReads } from "./pairing";
import { Link2 } from "lucide-react";
import { ResearchNotice } from "./research";
import release from "./packaging/release.json";
import { Tour } from "./tour";
import { Compare, Projects } from "./examiner";
import { qColor, qText, readScores, signalLabel } from "./quality";
import { Annotation } from "./review-tools";
import { captureChromatogram, PngExport } from "./png-export";
import ReferenceManager, {
  automatic,
  referenceAlert,
  choiceName,
  TargetCoverage,
} from "./reference-manager";
import { shortZygosityText } from "./zygosity";
import { Selection, variantCategory } from "./selection";
import {
  coordinate,
  matchCoordinate,
  regionLabel,
  compatibleReference,
  validPosition,
  reverseComplement,
} from "./coordinates";
import { FullSequence } from "./full-sequence";
import { SuggestedVariants, Quality } from "./results";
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
  ExternalLink,
  Database,
  Copy,
  Settings2,
  X,
  Hand,
  Minus,
  Plus,
  ScanLine,
  Microscope,
  Info,
  Activity,
  FolderOpen,
  ChartNoAxesCombined,
  SlidersHorizontal,
  Maximize,
  Minimize,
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
import "./workspace.css";
import "./salutis.css";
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
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(value);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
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
const modes = ["Germline", "Somatic"];
type InspectOptions = {
  raw?: boolean;
  ref?: string;
  mode?: string;
  threshold?: number | null;
};
function filenameGene(read) {
  const gene = read?.gene?.trim();
  return gene?.toUpperCase() === "UNKNOWN" ? "" : gene;
}
const label = (read, gene = filenameGene(read)) =>
  [gene, read?.dir, read?.well].filter(Boolean).join(" · ");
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
  const [page, setPage] = state("files");
  const [fullSequence, setFullSequence] = state(false);
  const appRoot = useRef<HTMLDivElement>(null);
  const [browserFullscreen, setBrowserFullscreen] = state(false);
  useEffect(() => {
    const update = () =>
      setBrowserFullscreen(document.fullscreenElement === appRoot.current);
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);
  useEffect(() => {
    if (!fullSequence && document.fullscreenElement === appRoot.current)
      document.exitFullscreen().catch(() => {});
  }, [fullSequence, browserFullscreen]);
  function toggleBrowserFullscreen() {
    if (document.fullscreenElement === appRoot.current) {
      document.exitFullscreen().catch(() => {});
    } else {
      appRoot.current?.requestFullscreen?.().catch(() => {});
    }
  }
  const [focus, setFocus] = state(false),
    [mapVisible, setMapVisible] = state(get("overview", "yes") === "yes"),
    [darkPlot, setDarkPlot] = state(get("darkPlot", "no") === "yes");
  const savedLayout = useRef(null);
  function toggleFocus() {
    if (!focus) {
      savedLayout.current = { variantsOpen, right };
      setVariantsOpen(false);
      R(false);
    } else {
      const old = savedLayout.current;
      setVariantsOpen(old.variantsOpen);
      R(old.right);
    }
    setFocus(!focus);
  }
  const [fa, lang] = state(get("lang", "fa") == "fa"),
    [night, theme] = state(get("theme") == "dark"),
    [project, P] = state({
      reads: [],
      refs: [],
      log: [],
      panels: [],
      supportsCloseRead: false,
    }),
    [analysisMode, setAnalysisMode] = state("Germline"),
    [preset, setPreset] = state(automatic),
    [incoming, setIncoming] = state(null),
    [tour, setTour] = state(get("sv-tour-v1", "intro")),
    [id, I] = state(""),
    [a, A] = state<any>(null),
    [busy, B] = state(""),
    [msg, M] = state(""),
    [panel, D] = state(""),
    [idx, J] = state(0),
    [end, E] = state(0),
    [{ first, count }, setView] = state({ first: 0, count: 31 }),
    [gain, G] = state(1),
    [fullSequenceGain, setFullSequenceGain] = state(1),
    [hide, H] = state([]),
    [pan, Pan] = state(false),
    [filter, FilterTrace] = state(false),
    [variantsOpen, setVariantsOpen] = state(innerWidth > 980),
    [readListOpen, setReadListOpen] = state(innerWidth > 700),
    [right, R] = state(false),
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
    [matches, setMatches] = state(null),
    [memo, O] = state(""),
    [pick, Pick] = state(null),
    [edits, setEdits] = state({}),
    [marks, setMarks] = state([]),
    [pct, Percent] = state(0),
    [logo, Logo] = state(get("logo")),
    [lab, Lab] = state(get("lab", "SangerVision")),
    [ask, Ask] = state(""),
    [family, Fam] = state([]);
  const t = (en, ir) => (fa ? ir : en),
    upload = useRef(null),
    serial = useRef(0),
    lastAlignment = useRef<{ id: string; options: InspectOptions } | null>(null);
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
    setMatches(null);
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
  const selectedZygosity = shortZygosityText(
    kind === "Auto"
      ? (proposed?.zygosity ?? (idx === end ? c?.siteZygosity : null))
      : null,
    fa,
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
  function jump(i, j = i, v = null) {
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
  async function load(
    k: string,
    options: InspectOptions = {},
    at: number | null = null,
    readIndex: number | null = null,
  ) {
    let nonce = ++serial.current;
    setMatches(null);
    B(t("Aligning…", "هم‌ترازی…"));
    I(k);
    if (k !== id || readIndex == null) A(null);
    Pick(null);
    K("Auto");
    U("");
    V(null);
    R(false);
    S("All");
    try {
      let data = await api("inspect", { id: k, ...options });
      if (nonce !== serial.current) return;
      if (data.ref) {
        lastAlignment.current = { id: k, options };
      }
      Fam([]);
      Z("");
      Percent(0);
      const priority = (v) =>
        v.mixedDeletion || v.mixedIndel
          ? 0
          : v.zygosity?.reads?.some((x) => x.dominantDeletion)
            ? 1
            : v.status === "Candidate"
              ? 2
              : v.zygosity?.call === "Compatible HET"
                ? 3
                : 4;
      data.variants.sort((a, b) => priority(a) - priority(b));
      A(data);
      let focus =
        data.variants.find((v) => priority(v) < 4) ||
        data.variants.find(
          (v) => v.c && v.alt != null && v.status === "Review",
        ) ||
        data.variants.find((v) => v.alt != null && v.status === "Review");
      let n = data.cols.findIndex((col) =>
        readIndex != null
          ? col.one?.i === readIndex
          : at != null
            ? col.p === at
            : focus
              ? col.p === focus.p
              : col.hot,
      );
      if (readIndex != null && n < 0) {
        let distance = Infinity;
        data.cols.forEach((col, index) => {
          if (!col.one) return;
          const delta = Math.abs(col.one.i - readIndex);
          if (delta < distance) {
            distance = delta;
            n = index;
          }
        });
      }
      if (n < 0) n = Math.floor(data.cols.length / 2);
      J(n);
      const chooseFinding = at == null && readIndex == null;
      const last =
        chooseFinding && focus?.mixedDeletion ? n + focus.r - focus.p - 1 : n;
      E(last);
      if (chooseFinding && (focus?.mixedDeletion || focus?.mixedIndel))
        Pick(focus);
      setView((old) => ({
        ...old,
        first: centeredStart(n, last, data.cols.length, old.count),
      }));
      if (data.warn) M(data.warn);
      return data;
    } catch (e) {
      tell(e);
    } finally {
      if (nonce === serial.current) B("");
    }
  }
  async function showReadView(raw: boolean) {
    if (!a || busy || raw === !a.ref) return;
    const options =
      lastAlignment.current?.id === id ? lastAlignment.current.options : null;
    const choice = a.choice ?? current?.choice;
    const hasReference = options || choice?.ref || choice?.targets?.length;
    if (!raw && (!a.raw || !hasReference)) {
      D("refs");
      return;
    }
    const loaded = await load(id, { ...options, raw }, null, c?.one?.i);
    if (!raw && loaded && !loaded.ref) D("refs");
  }
  async function refresh() {
    P(await api("project"));
  }
  async function closeRead(read) {
    if (busy) return;
    B(t("Closing file…", "در حال بستن فایل…"));
    try {
      const updated = await api("close-read", { id: read.id });
      P(updated);
      if (!updated.reads.length) {
        ++serial.current;
        I("");
        A(null);
        if (focus) toggleFocus();
        R(false);
        setFullSequence(false);
        setPage("files");
      } else if (read.id === id) {
        const index = reads.findIndex((item) => item.id === read.id);
        const next = updated.reads[index] ?? updated.reads.at(-1);
        await load(next.id);
      } else {
        const remaining = updated.reads.find((item) => item.id === id);
        if (remaining && !a?.raw && current?.partner !== remaining.partner) {
          const threshold =
            a?.threshold === a?.defaultThreshold ? null : a?.threshold;
          await load(id, { threshold }, c?.p);
        }
      }
    } catch (error) {
      tell(error);
    } finally {
      B("");
    }
  }
  function selectFinding(v) {
    let i = v.p - cols[0].p;
    jump(i, Math.max(i, v.r - 1 - cols[0].p), v);
  }
  function navigate(v) {
    selectFinding(v);
    R(true);
  }
  function showMatch(list, index, scope, term) {
    const n = list.length ? (index + list.length) % list.length : 0;
    setMatches({ list, n, scope, term });
    if (!list.length) return;
    const { start, end } = list[n];
    jump(start, end);
    if (end - start + 1 > count)
      setView((old) => {
        const size = Math.min(121, end - start + 5);
        return {
          first: centeredStart(start, end, cols.length, size),
          count: size,
        };
      });
  }
  function searchDNA(term, scope = "all") {
    showMatch(findSequence(a, term, history.now, scope), 0, scope, term);
  }
  function moveMatch(step) {
    if (matches)
      showMatch(matches.list, matches.n + step, matches.scope, matches.term);
  }
  const currentMatch = matches?.list[matches.n];
  const sourceNames = {
    all: t("All", "همه"),
    ref: t("Reference", "مرجع"),
    one: t("Read", "خوانش"),
    two: t("Mate", "خوانش مقابل"),
  };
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
    if (/^[ACGTN]+$/i.test(text)) {
      if (matches?.term === text.toUpperCase()) return moveMatch(1);
      return searchDNA(text.toUpperCase());
    }
    setMatches(null);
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
          "Enter a read number, HGVS or DNA sequence (A C G T N).",
          "شمارهٔ باز، HGVS یا توالی DNA با حروف A C G T N وارد کنید.",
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
        else if (kind !== "Auto") change("Auto");
        else if (right) R(false);
        else if (fullSequence) setFullSequence(false);
        else if (focus) toggleFocus();
        else if (innerWidth <= 980) {
          setVariantsOpen(false);
          if (innerWidth <= 700) setReadListOpen(false);
        }
        return;
      }
      if (
        panel ||
        !a ||
        fullSequence ||
        /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)
      )
        return;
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
      if (e.key === "/") {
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
  useEffect(() => {
    const token = location.hash.match(/^#finder=([a-f0-9]{32})$/)?.[1];
    if (!token) return;
    window.history.replaceState(
      window.history.state,
      "",
      location.pathname + location.search,
    );
    api("finder-open", { token })
      .then(({ files, skipped }) => {
        const incomingFiles = files.map(
          ({ name, data }) =>
            new File(
              [Uint8Array.from(atob(data), (byte) => byte.charCodeAt(0))],
              name,
            ),
        );
        return ingest(incomingFiles, skipped);
      })
      .catch(() =>
        M(
          t(
            "Could not open the files from Finder. Select them again or use Open files.",
            "فایل‌ها از Finder دریافت نشدند. دوباره آن‌ها را انتخاب کنید یا از «باز کردن فایل» استفاده کنید.",
          ),
        ),
      );
  }, []);

  async function ingest(files, finderSkipped = 0) {
    if (!files.length || busy || incoming) return;
    const invalid = t(
      "No valid chromatograms. Choose AB1, ABI, SCF v3 or a ZIP/RAR containing them.",
      "کروماتوگرام معتبری پیدا نشد. فایل AB1، ABI یا SCF نسخهٔ ۳ یا آرشیو ZIP و RAR حاوی آن‌ها را انتخاب کنید.",
    );
    const form = new FormData();

    let skipped = finderSkipped;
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
    setAnalysisMode(get("analysisMode") === "Somatic" ? "Somatic" : "Germline");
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
  async function importFiles(form, skipped, invalid, choice, downloaded = "") {
    form.set("mode", analysisMode);
    form.set("choice", JSON.stringify(choice));
    B(t("Reading files…", "خواندن فایل‌ها…"));
    try {
      const x = await api("import", form);
      if (!x.first) {
        M(invalid);
        return;
      }
      pref("analysisMode", analysisMode);
      setPage("trace");
      await refresh();
      setPreset(automatic);
      await load(x.first);
      skipped += x.rejected ?? x.errors.length;
      M(
        (downloaded ? downloaded + t(" saved · ", " ذخیره شد · ") : "") +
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
    if (!readListOpen) return;
    document
      .querySelector(".navReads .read.selected")
      ?.scrollIntoView({ block: "nearest" });
  }, [id, readListOpen]);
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
  const items =
    status === "All"
      ? vars
      : vars.filter((variant) => variantCategory(variant) === status);
  const onItem = items.indexOf(here);
  function stepFinding(delta) {
    if (!items.length) return;
    let dest =
      onItem >= 0
        ? items[(onItem + delta + items.length) % items.length]
        : delta > 0
          ? items.find((v) => v.p > c.p) || items[0]
          : items.filter((v) => v.p < c.p).at(-1) || items.at(-1);
    navigate(dest);
  }
  useEffect(() => {
    if (right) document.querySelector(".inspector")?.scrollTo(0, 0);
  }, [idx, end, right, id, pick]);
  const [imageCapture, setImageCapture] = state(null);
  function replayTour() {
    D("");
    if (!reads.length) {
      setTour("intro");
      return;
    }
    if (focus) toggleFocus();
    setFullSequence(false);
    setPage("trace");
    setTour("workspace");
  }
  function openPngExport() {
    const capture = captureChromatogram();
    if (!capture) {
      setPage("trace");
      return M(
        t(
          "Open the chromatogram to select an image area.",
          "برای انتخاب محدودهٔ تصویر، کروماتوگرام را باز کنید.",
        ),
      );
    }
    setImageCapture(capture);
    D("reports");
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
  async function applyChoice(choice, ids, downloaded = "") {
    if (incoming) {
      setIncoming(null);
      D("");
      await importFiles(
        incoming.form,
        incoming.skipped,
        incoming.invalid,
        choice,
        downloaded,
      );
      return;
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
    await load(key, {}, null, key === id ? c?.one?.i : null);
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
    prefs: t("Settings", "تنظیمات"),
    about: t("About SangerVision", "دربارهٔ SangerVision"),
    settings: t("Read settings", "تنظیم خوانش"),
    refs: t("Reference manager", "مدیریت مرجع"),
    reports: t("Export PNG", "خروجی PNG"),
    quality: t("Read quality", "کیفیت خوانش"),
    coverage: t("Read coverage", "پوشش خوانش"),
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
      fullSequenceGain,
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
    G(x.gain ?? 1);
    setFullSequenceGain(x.fullSequenceGain ?? 1);
    FilterTrace(x.filter);
    H(x.hide);
    Pan(x.pan);
    setView({ count: x.count, first: 0 });
    await refresh();
    D("");
    await load(x.id, { raw: x.raw, threshold: x.threshold }, x.p);
  }
  const hasPeaks = Boolean(a?.d.x.length || a?.other?.x.length);
  const peakGain = (value: number, setValue: (gain: number) => void) =>
    hasPeaks && (
      <label className="plotGain" dir={fa ? "rtl" : "ltr"}>
        <span>{t("Peak height", "ارتفاع پیک")}</span>
        <input
          aria-label={t("Peak height", "ارتفاع پیک")}
          type="range"
          min=".4"
          max="3"
          step=".1"
          value={value}
          onChange={(e) => setValue(e.target.valueAsNumber)}
        />
        <bdi>{value}×</bdi>
      </label>
    );
  const noTrace =
    a && (!a.d.x.length ? a.d : a.other && !a.other.x.length ? a.other : null);
  const fileSummary = label(current, r?.gene);
  const showFiles = !reads.length || page === "files";
  const fullScreenTrace = fullSequence && page === "trace" && !!a;
  const languageSwitch = (
    <div
      className="languageSwitch"
      role="group"
      aria-label={t("Language", "زبان برنامه")}
      dir="ltr"
    >
      <button lang="en" aria-pressed={!fa} onClick={() => lang(false)}>
        English
      </button>
      <span aria-hidden="true">/</span>
      <button lang="fa" aria-pressed={fa} onClick={() => lang(true)}>
        فارسی
      </button>
    </div>
  );
  return (
    <div
      ref={appRoot}
      className={
        "app pilot " +
        (fa ? "fa " : "") +
        (focus || fullScreenTrace ? "focused " : "") +
        (fullScreenTrace ? "fullTraceFocus " : "") +
        (focus && darkPlot ? "dimPlot" : "")
      }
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
          (tour === "workspace" && page === "trace" && !!a && reads.length > 0)) && (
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
      <nav
        className="svNavigation"
        aria-label={t("Workspace", "محیط کار")}
        dir={fa ? "rtl" : "ltr"}
      >
        <div className="brand">
          <Dna size={24} /> SangerVision
        </div>
        <button
          className="navOpen"
          onClick={file}
          disabled={!!busy}
          title={t("Open files", "باز کردن فایل‌ها")}
        >
          <FolderOpen size={18} aria-hidden="true" />
          {t("Files", "فایل‌ها")}
        </button>
        <button
          aria-current={!showFiles ? "page" : undefined}
          disabled={!reads.length}
          onClick={() => setPage("trace")}
        >
          <Microscope size={18} />
          {t("Chromatogram", "کروماتوگرام")}
        </button>
        {reads.length > 0 && (
          <section
            className="navReads"
            aria-label={t("Open reads", "خوانش‌های باز")}
          >
            <button
              className="readListToggle"
              aria-expanded={readListOpen}
              aria-controls="open-read-list"
              onClick={() => setReadListOpen(!readListOpen)}
            >
              <ChevronDown size={15} aria-hidden="true" />
                <span>{t("Open reads", "خوانش‌های باز")}</span>
              <bdi className="count">{reads.length}</bdi>
            </button>
            <div
              id="open-read-list"
              className="navReadContents"
              hidden={!readListOpen}
            >
              <div className="list" dir="ltr">
                {reads.map((z) => (
                  <div className="readRow" key={z.id}>
                    <button
                      title={[z.filename, z.note].filter(Boolean).join("\n")}
                      className={"read " + (id === z.id ? "selected" : "")}
                      disabled={!!busy}
                      onClick={() => {
                        setPage("trace");
                        load(z.id);
                        if (innerWidth <= 700) setReadListOpen(false);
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
                        <b>{(z.id === id && r?.gene) || filenameGene(z)}</b>
                        {z.dir && <bdi dir="ltr">{z.dir}</bdi>}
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
                    {project.supportsCloseRead && (
                      <button
                        className="icon closeRead"
                        title={t("Close file", "بستن فایل")}
                        aria-label={t("Close file ", "بستن فایل ") + z.filename}
                        disabled={!!busy}
                        onClick={() => closeRead(z)}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
        <button className="navAbout" onClick={() => D("about")}>
          <Info size={18} aria-hidden="true" />
          {t("About", "درباره")}
        </button>
      </nav>
      <header>
        <div className="brand">
          <div className="logo">
            <Dna size={25} />
          </div>
          Sanger<span>Vision</span>
        </div>
        <div className="spacer" />
        {!reads.length && (
          <button className="plain replayTour" onClick={replayTour}>
            <Sparkles size={15} />
            {t("Tour", "تور آموزشی")}
          </button>
        )}
        {!focus && !fullScreenTrace && languageSwitch}
        <button
          className="prefsOpen"
          onClick={() => D("prefs")}
          aria-label={modalTitle.prefs}
        >
          <Settings2 size={17} />
          <span>{modalTitle.prefs}</span>
        </button>
        {!showFiles && (
          <button className="primary" disabled={!a} onClick={openPngExport}>
            <Download size={15} />
            {t("Export", "خروجی")}
          </button>
        )}
      </header>
      {!!reads.length && (
        <div className="workspace" hidden={page !== "trace"}>
          {variantsOpen && !right && !fullScreenTrace && (
            <aside
              className="explorer"
              aria-label={t("Suggested variants", "واریانت‌های پیشنهادی")}
            >
              {a && (
                <SuggestedVariants
                  {...{
                    t,
                    fa,
                    cols,
                    items,
                    total: vars.length,
                    current: here,
                    reference: r,
                    prior,
                    status,
                    setStatus: S,
                    onClose: () => setVariantsOpen(false),
                    onSelect: (variant) => {
                      selectFinding(variant);
                      if (innerWidth <= 980) setVariantsOpen(false);
                    },
                  }}
                />
              )}
            </aside>
          )}
          <main className={a ? "analysisMain" : ""}>
            <div className="tools">
              {!fullScreenTrace && (
                <Icon
                  icon={PanelRight}
                  title={t("Suggested variants", "واریانت‌های پیشنهادی")}
                  on={variantsOpen && !right}
                  action={() => {
                    setVariantsOpen(right || !variantsOpen);
                    R(false);
                  }}
                />
              )}
              <div className="fileTitles">
                <h2>
                  <bdi className="filename" dir="ltr">
                    {current?.filename || "SangerVision"}
                  </bdi>
                </h2>
                {(fileSummary || a?.other) && (
                  <small className="mateFile">
                    {fileSummary && <bdi dir="ltr">{fileSummary}</bdi>}
                    {a?.other && (
                      <>
                        {fileSummary && " · "}
                        {t("Paired with", "خوانش مقابل")}{" "}
                        <bdi className="filename" dir="ltr">
                          {a.other.filename}
                        </bdi>
                      </>
                    )}
                  </small>
                )}
              </div>
              {project.pairing && a && (a.ref || current?.linked) && (
                <button className="pairAction" onClick={() => D("pairing")}>
                  <Link2 size={14} />
                  {pairTitle}
                </button>
              )}
              <div className="spacer" />
              {!fullSequence && (
                <div
                  className="readViewOptions"
                  dir={fa ? "rtl" : "ltr"}
                  role="group"
                  aria-label={t("Read view", "نمای خوانش")}
                >
                  <button
                    aria-pressed={!!a && !a.ref}
                    disabled={!a || !!busy}
                    onClick={() => showReadView(true)}
                  >
                    {t("Original read", "خوانش اصلی")}
                  </button>
                  <button
                    aria-pressed={!!a?.ref}
                    disabled={!a || !!busy}
                    onClick={() => showReadView(false)}
                  >
                    {t("Aligned to reference", "هم‌تراز با مرجع")}
                  </button>
                </div>
              )}
              {(focus || fullScreenTrace) && a && (
                <Icon
                  icon={Download}
                  title={modalTitle.reports}
                  action={openPngExport}
                />
              )}
              {(focus || fullScreenTrace) && languageSwitch}
              {focus && (
                <Icon
                  icon={Settings2}
                  title={modalTitle.prefs}
                  action={() => D("prefs")}
                />
              )}
              <div
                className="traceModes"
                role="group"
                aria-label={t("Display mode", "حالت نمایش")}
              >
                <button
                  aria-pressed={!focus && !fullSequence}
                  onClick={() => {
                    if (focus) toggleFocus();
                    setFullSequence(false);
                  }}
                >
                  {t("Normal", "معمولی")}
                </button>
                <button
                  className="focusToggle"
                  aria-pressed={focus}
                  onClick={() => {
                    setFullSequence(false);
                    toggleFocus();
                  }}
                >
                  <Maximize size={14} />
                  {t("Focus", "تمرکز")}
                </button>
                <button
                  disabled={!a}
                  aria-pressed={fullSequence}
                  onClick={() => {
                    if (focus) toggleFocus();
                    R(false);
                    if (!fullSequence) {
                      setFullSequence(true);
                      if (document.fullscreenEnabled) toggleBrowserFullscreen();
                    }
                  }}
                >
                  <Dna size={14} />
                  {t("Full sequence", "کل توالی")}
                </button>
              </div>
              {fullSequence && document.fullscreenEnabled && (
                <Icon
                  icon={browserFullscreen ? Minimize : Maximize}
                  title={
                    browserFullscreen
                      ? t("Exit full screen", "خروج از تمام‌صفحه")
                      : t("Full screen", "تمام‌صفحه")
                  }
                  action={toggleBrowserFullscreen}
                />
              )}
              {!fullSequence && (
                <Icon
                  icon={PanelRight}
                  title={t("Inspector", "بازبینی")}
                  on={right}
                  action={() => R(!right)}
                />
              )}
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
            ) : fullSequence ? (
              <div className="traceWithGain fullTraceFrame">
                {peakGain(fullSequenceGain, setFullSequenceGain)}
                <FullSequence
                  key={id}
                  analysis={a}
                  hide={hide}
                  gain={fullSequenceGain}
                  column={idx}
                  t={t}
                  fa={fa}
                  onPick={(aligned, readIndex) => {
                    setFullSequence(false);
                    if (aligned != null) jump(aligned);
                    else load(id, { raw: true }, readIndex);
                  }}
                />
              </div>
            ) : (
              <div className="analysisSplit">
                <div className="plotScroll">
                  <section className="sheet">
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
                    <div className="bar slim pilotBar">
                      <div className="peakReferenceTools">
                        {launchReference()}
                        {a.targets?.length > 0 && (
                          <button
                            className="coverageLink"
                            onClick={() => D("coverage")}
                          >
                            {t("Exons touched", "اگزون‌های دارای خوانش")} ·{" "}
                            {a.targets.filter((x) => x.covered > 0).length}/
                            {a.targets.length}
                          </button>
                        )}
                        {hide.length > 0 && (
                          <button onClick={() => H([])}>
                            {t("Restore channels", "نمایش همهٔ کانال‌ها")} ·{" "}
                            {hide.join(" ")}
                          </button>
                        )}
                      </div>
                      <form
                        className="search peakSearch"
                        onSubmit={(e) => {
                          e.preventDefault();
                          goto(jumpText);
                        }}
                      >
                        <Search size={16} aria-hidden="true" />
                        <input
                          aria-label="HGVS"
                          value={jumpText}
                          onChange={(e) => {
                            Z(e.target.value);
                            setMatches(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") {
                              e.stopPropagation();
                              Z("");
                              setMatches(null);
                            } else if (
                              e.key === "Enter" &&
                              e.shiftKey &&
                              matches
                            ) {
                              e.preventDefault();
                              moveMatch(-1);
                            }
                          }}
                          title={t(
                            "Search both strands · N matches any base · Enter next, Shift+Enter previous",
                            "جست‌وجو در هر دو جهت · N برای هر باز · Enter بعدی، Shift+Enter قبلی",
                          )}
                          dir="ltr"
                          placeholder="c.20A>T · ACGT…"
                        />
                        <button className="peakSearchSubmit" type="submit">
                          {t("Search", "جست‌وجو")}
                        </button>
                      </form>
                      <div className="peakNavigation">
                        <Icon
                          icon={Hand}
                          title={t("Pan", "جابه‌جایی نمودار")}
                          on={pan}
                          action={() => Pan(!pan)}
                        />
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
                    </div>
                    {matches && (
                      <div className="dnaMatches" dir={fa ? "rtl" : "ltr"}>
                        <select
                          aria-label={t("Search in", "جست‌وجو در")}
                          value={matches.scope}
                          onChange={(e) =>
                            searchDNA(matches.term, e.target.value)
                          }
                        >
                          {Object.keys(sourceNames)
                            .filter(
                              (k) =>
                                (k !== "two" || a.other) && (k !== "ref" || r),
                            )
                            .map((k) => (
                              <option key={k} value={k}>
                                {sourceNames[k]}
                              </option>
                            ))}
                        </select>
                        {currentMatch ? (
                          <>
                            <button
                              aria-label={t("Previous match", "تطابق قبلی")}
                              onClick={() => moveMatch(-1)}
                            >
                              <ChevronLeft size={15} />
                            </button>
                            <bdi dir="ltr" role="status">
                              {matches.n + 1} / {matches.list.length}
                            </bdi>
                            <button
                              aria-label={t("Next match", "تطابق بعدی")}
                              onClick={() => moveMatch(1)}
                            >
                              <ChevronRight size={15} />
                            </button>
                            <button
                              className="matchPosition"
                              onClick={() => moveMatch(0)}
                            >
                              <bdi dir="ltr">
                                {coordinate(cols[currentMatch.start], r)}
                                {currentMatch.end !== currentMatch.start
                                  ? " – " +
                                    coordinate(cols[currentMatch.end], r)
                                  : ""}
                              </bdi>
                            </button>
                            <span>
                              {currentMatch.sources
                                .map((k) => sourceNames[k])
                                .join(" + ")}{" "}
                              ·{" "}
                              {currentMatch.reverse
                                ? t("Reverse complement", "مکمل معکوس")
                                : t("Direct", "مستقیم")}
                            </span>
                          </>
                        ) : (
                          <span role="status">
                            {r
                              ? t(
                                  "No match in aligned coverage. Try full read for unmapped bases.",
                                  "در محدودهٔ هم‌تراز پیدا نشد. برای بازهای خارج از پوشش، خوانش کامل را بررسی کنید.",
                                )
                              : t("Sequence not found", "توالی پیدا نشد")}
                          </span>
                        )}
                        <button
                          className="clearDNA"
                          aria-label={t("Clear search", "پاک کردن جست‌وجو")}
                          onClick={() => {
                            Z("");
                            setMatches(null);
                          }}
                        >
                          <X size={15} />
                        </button>
                      </div>
                    )}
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
                        <bdi>
                          {proposed?.c?.split(":").pop() ||
                            proposed?.g?.split(":").pop() ||
                            coordinate(c, r)}
                        </bdi>{" "}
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
                    <div className="traceWithGain">
                      {peakGain(gain, G)}
                      <Trace
                        key={id}
                        {...{
                          record: a,
                          corrections: history.now,
                          showInspector: () => {
                            if (!focus) R(true);
                          },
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
                    </div>
                    {mapVisible && (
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
                                (100 * (Math.abs(idx - end) + 1)) /
                                  cols.length +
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
                    )}
                    <button
                      className="pilotSummary"
                      dir={fa ? "rtl" : "ltr"}
                      onClick={() => R(!right)}
                      aria-expanded={right}
                    >
                      <bdi dir="ltr">
                        {proposed?.c?.split(":").pop() ||
                          proposed?.g?.split(":").pop() ||
                          coordinate(c, r)}
                      </bdi>
                      {regionLabel(c, t) && (
                        <span className="svRegion">{regionLabel(c, t)}</span>
                      )}
                      {selectedZygosity && <span>{selectedZygosity}</span>}
                      <small dir="ltr">{readScores(a, c)}</small>
                      <strong>
                        {right
                          ? t("Close details", "بستن جزئیات")
                          : t("Review site", "بررسی جایگاه")}{" "}
                        <PanelRight size={14} />
                      </strong>
                    </button>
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
                          <span className="differenceSymbol" aria-hidden="true">
                            ≠
                          </span>
                          {t("Base differs from reference", "اختلاف باز با مرجع")}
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
              </div>
            )}
          </main>
          {right && a && (
            <aside className="inspector svInspector" dir={fa ? "rtl" : "ltr"}>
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
                    proposed,
                    msg: M,
                    openRef: () => D("refs"),
                    showAligned: () => showReadView(false),
                  }}
                />
                <Annotation
                  key={id + "/" + refkey + "/" + proposed?.g}
                  v={proposed}
                  {...{ r, t, fa, api }}
                />
              </div>
            </aside>
          )}
        </div>
      )}
      <footer dir={fa ? "rtl" : "ltr"}>
        <span>
          <bdi dir="ltr">v{release.version}</bdi>{" "}
          ● &nbsp;{" "}
          {t("For Research Use Only (RUO).", "فقط برای استفادهٔ پژوهشی (RUO).")}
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
            incoming,
            analysisMode,
            setAnalysisMode,
            preset: incoming ? automatic : preset,
            matched: incoming ? null : r,
            t,
            fa,
            api,
            refresh,
          }}
          close={() => {
            setIncoming(null);
            D("");
          }}
          apply={applyChoice}
        />
      )}
      {panel && panel !== "refs" && (
        <div
          className="overlay"
          dir={fa ? "rtl" : "ltr"}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) D("");
          }}
        >
          <div
            className={panel === "reports" ? "modal pngModal" : "modal"}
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
              {panel === "prefs" && (
                <section className="pilotPrefs" dir={fa ? "rtl" : "ltr"}>
                  <h3>{t("Appearance", "ظاهر برنامه")}</h3>
                  <label>
                    <input
                      type="checkbox"
                      checked={night}
                      onChange={() => theme(!night)}
                    />
                    {t("Dark theme", "تم تیره")}
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={darkPlot}
                      onChange={() => {
                        pref("darkPlot", darkPlot ? "no" : "yes");
                        setDarkPlot(!darkPlot);
                      }}
                    />
                    {t("Dark trace in focus mode", "نمودار تیره در حالت تمرکز")}
                  </label>
                  <h3>{t("Chromatogram", "کروماتوگرام")}</h3>
                  <label>
                    <input
                      type="checkbox"
                      checked={mapVisible}
                      onChange={() => {
                        pref("overview", mapVisible ? "no" : "yes");
                        setMapVisible(!mapVisible);
                      }}
                    />
                    {t("Quality overview", "نوار کیفیت خوانش")}
                  </label>
                  {a && hasPeaks && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={filter}
                          onChange={() => FilterTrace(!filter)}
                        />
                        {t("Smoothing overlay", "لایهٔ هموارشده")}
                      </label>
                      <div className="channels">
                        {t("Channels", "کانال‌ها")}{" "}
                        {bases.map((b) => (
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
                    </>
                  )}
                  <h3>{t("Analysis", "تحلیل")}</h3>
                  {current && (
                    <button onClick={() => D("settings")}>
                      <SlidersHorizontal size={16} />
                      {t(
                        "Read settings and thresholds",
                        "تنظیم خوانش و آستانه‌ها",
                      )}
                    </button>
                  )}
                  <button onClick={() => D("refs")}>
                    <Database size={16} />
                    {modalTitle.refs}
                  </button>
                  {a && current && (
                    <button onClick={() => D("quality")}>
                      {modalTitle.quality}
                    </button>
                  )}
                  <button className="prefsTour" onClick={replayTour}>
                    <Sparkles size={16} />
                    {t("Replay guided tour", "نمایش دوبارهٔ تور آموزشی")}
                  </button>
                  <button onClick={() => D("about")}>
                    <Info size={16} />
                    {modalTitle.about}
                  </button>
                </section>
              )}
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
                  <div className="aboutProduct">
                    <div className="aboutProductIcon" aria-hidden="true">
                      <Dna size={25} />
                    </div>
                    <div>
                      <strong className="aboutProductName">SangerVision</strong>
                      <div className="aboutVersionInfo">
                        <bdi dir="ltr">v{release.version}</bdi>
                        <span>
                          {t("Build", "ساخت")} <bdi dir="ltr">{release.build}</bdi>
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="aboutDeveloper">
                    <small>{t("Developer", "توسعه‌دهنده")}</small>
                    <strong>
                      {fa ? release.developerFa : release.developer}
                    </strong>
                    {fa && (
                      <small>
                        <bdi>{release.developer}</bdi>
                      </small>
                    )}
                  </div>
                  <div className="aboutLinks">
                    <a
                      href={release.github}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>
                        {t("GitHub profile", "پروفایل GitHub")}
                        <small>
                          <bdi dir="ltr">@HamzehSalmani</bdi>
                        </small>
                      </span>
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                    <a
                      href={release.repository}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>{t("Source code", "کد منبع")}</span>
                      <ExternalLink size={14} aria-hidden="true" />
                    </a>
                  </div>
                  <ResearchNotice fa={fa} />
                  <div className="aboutLegal">
                    <small>
                      <bdi dir="ltr">Apache License 2.0</bdi>
                    </small>
                    <small>
                      <bdi dir="ltr">© 2026 {release.developer}</bdi>
                    </small>
                  </div>
                </section>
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
                        setVariantsOpen(true);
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
                  className="stack readSettings"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const x = Object.fromEntries(new FormData(e.currentTarget));
                    try {
                      await api("meta", { ...x, id });
                      if (x.mode && x.mode !== a?.mode)
                        pref("analysisMode", x.mode);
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
                    {t("Analysis type", "نوع تحلیل")}
                    <select
                      name="mode"
                      required
                      defaultValue={modes.includes(a?.mode) ? a.mode : ""}
                    >
                      <option disabled value="">
                        {t("Select type", "انتخاب نوع تحلیل")}
                      </option>
                      {modes.map((v) => (
                        <option key={v} value={v}>
                          {v === "Somatic" ? t(v, "سوماتیک") : t(v, "ژرم‌لاین")}
                        </option>
                      ))}
                    </select>
                  </label>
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
                  <small>
                    {t(
                      "Change the reference above the chromatogram.",
                      "برای تغییر مرجع، روی نام مرجع بالای کروماتوگرام بزنید.",
                    )}
                  </small>
                  <button className="primary readSettingsSave">
                    {t("Save & realign", "ذخیره و هم‌ترازی مجدد")}
                  </button>
                </form>
              )}
              {panel === "settings" && a?.ref && (
                <section className="readSettingsThreshold">
                  <h3 id="readThresholdHeading">
                    {a.hetScreen
                      ? t(
                          "HET threshold · single bases",
                          "آستانهٔ هتروزیگوت تک‌بازی",
                        )
                      : t("Secondary peak screen", "آستانهٔ پیک دوم")}
                  </h3>
                  <div className="thresholdControl">
                    <input
                      aria-label="Peak threshold"
                      aria-labelledby="readThresholdHeading"
                      type="range"
                      min={a.hetScreen ? 25 : 5}
                      max="70"
                      value={pct || Math.round(a.threshold * 100)}
                      onChange={(e) => Percent(+e.target.value)}
                    />
                    <bdi dir="ltr">{pct || Math.round(a.threshold * 100)}%</bdi>
                  </div>
                  <div className="thresholdActions">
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
                  </div>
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
                </section>
              )}
              {panel === "quality" && a && current && (
                <Quality {...{ a, current, t, fa }} />
              )}
              {panel === "coverage" && a && r && (
                <div className="coverageDetails">
                  <TargetCoverage
                    targets={a.targets}
                    t={t}
                    onJump={(p) => {
                      D("");
                      jump(p - cols[0].p);
                    }}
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
                        onClick={() => {
                          D("");
                          jump(list[0].p - cols[0].p);
                        }}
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
              {panel === "reports" && imageCapture && (
                <PngExport capture={imageCapture} {...{ save, t, fa }} />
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
        <button
          className="toast"
          role="alert"
          dir={fa ? "rtl" : "ltr"}
          onClick={() => M("")}
        >
          {msg} ×
        </button>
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
