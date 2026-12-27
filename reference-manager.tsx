import React, { useState, useEffect, useRef } from "react";
import { Database, Search, Check, Download, X } from "lucide-react";
import "./reference-manager.css";

export const automatic = { kind: "auto", build: "hg38" };
const byKey = (project, key) => project.refs.find((r) => r.key === key);
const assembly = (b) =>
  b === "hg38" ? "GRCh38" : b === "hg19" ? "GRCh37" : "FASTA";
const digits = (s) =>
  s.replace(/[۰-۹٠-٩]/g, (c) => String(c.charCodeAt(0) % 16));
const matches = (r, q) =>
  [r.gene, r.tx, r.nc].some((x) =>
    x?.toLowerCase().includes(q.trim().toLowerCase()),
  );
const exactMatch = (r, term) =>
  [r.gene, r.tx, r.tx.split(".")[0]].includes(term);
export function referenceAlert(a, t) {
  if (a.filenameMismatch)
    return t(
      "Read label and aligned gene differ. Check the reference.",
      "نام ژن فایل و ژن هم‌ترازشده متفاوت‌اند. مرجع را بررسی کنید.",
    );
  if (a.ambiguous?.length)
    return t(
      "Several possible references. Choose a transcript.",
      "چند مرجع محتمل است. رونوشت را انتخاب کنید.",
    );
  if (a.d?.gene === "HIDI")
    return t(
      "HiDi control. No alignment was attempted.",
      "فایل کنترل HiDi است و هم‌ترازی انجام نمی‌شود.",
    );
  if (a.d?.s?.length < 20)
    return t(
      "Fewer than 20 bases. Check the original trace.",
      "خوانش کمتر از ۲۰ باز دارد. فایل اصلی را بررسی کنید.",
    );
  const choice = a.choice;
  if (choice?.kind === "panel")
    return t(
      "No match in this panel. Check panel targets.",
      "در این پنل تطابقی نبود. ژن‌های پنل را بررسی کنید.",
    );
  if (choice?.kind === "single")
    return t(
      "No alignment to the selected reference. Check the gene, transcript and read quality.",
      "با مرجع انتخابی هم‌تراز نشد. ژن، رونوشت و کیفیت خوانش را بررسی کنید.",
    );
  if (a.matchIssue === "weak")
    return t(
      "Weak alignment. Check read quality and select a gene.",
      "هم‌ترازی ضعیف است. کیفیت خوانش را بررسی و ژن را انتخاب کنید.",
    );
  return t(
    "No reliable match among local references. Choose or download a gene.",
    "بین مرجع‌های محلی تطابق مطمئنی نبود. انتخاب یا دریافت مرجع ژن",
  );
}

function FileContext({ names, t }) {
  return (
    <div
      className="refFiles"
      aria-label={t("Selected files", "فایل‌های انتخاب‌شده")}
      role="group"
    >
      {names.map((name, i) => (
        <bdi key={i} dir="ltr">
          {name}
        </bdi>
      ))}
    </div>
  );
}
const describe = (r) => r.gene + " · " + r.tx;
export function choiceName(choice, project, t) {
  if (choice?.kind === "single") {
    const r = byKey(project, choice.ref);
    if (!r) return choice.ref;
    return [
      r.exonCount ? t("Whole gene", "کل ژن") : null,
      describe(r),
      assembly(r.build),
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (choice?.kind === "panel")
    return (
      choice.name ||
      project.panels.find((p) => p.id === choice.id)?.name ||
      t("Select panel", "انتخاب پنل")
    );
  return (
    t("Choose gene", "انتخاب ژن") + " · " + assembly(choice?.build || "hg38")
  );
}

function Build({ value, change, t, locked = false }) {
  return (
    <select
      disabled={locked}
      aria-label={t("Genome build", "نسخهٔ ژنوم")}
      dir="ltr"
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="hg38">GRCh38 · hg38</option>
      <option value="hg19">GRCh37 · hg19</option>
    </select>
  );
}

function groupGenes(refs) {
  const groups = new Map();
  for (const ref of refs) {
    if (!groups.has(ref.gene)) groups.set(ref.gene, []);
    groups.get(ref.gene).push(ref);
  }
  return [...groups.entries()].sort(([a], [b]) =>
    a.localeCompare(b, "en", { numeric: true }),
  );
}

function Transfer({ info, t }) {
  const { stage, name, received, total } = info;
  const text = {
    search: t("Finding transcript", "جست‌وجوی رونوشت"),
    index: t("Downloading gene index", "دریافت فهرست ژن‌ها"),
    sequence: t("Downloading sequence", "دریافت توالی مرجع"),
    validate: t("Checking reference", "بررسی توالی"),
    save: t("Saving locally", "ذخیره روی دستگاه"),
    done: t("Saved locally", "ذخیره شد"),
  }[stage];
  const percent =
    stage === "done"
      ? 100
      : total
        ? Math.min(99, Math.floor((received * 100) / total))
        : undefined;
  return (
    <div className="refTransfer">
      <div role="status">
        <bdi>{name}</bdi> · {text}
        <bdi dir="ltr">
          {received > 0 ? Math.ceil(received / 1024) + " KB " : ""}
          {percent != null ? percent + "%" : ""}
        </bdi>
      </div>
      <progress aria-label={text} value={percent} max={100} />
    </div>
  );
}
function RefSearch({
  initialQuery = "",
  project,
  build,
  setBuild,
  selected,
  pick,
  t,
  run,
  refresh,
  api,
  busy,
}) {
  const [suggestions, suggest] = useState(null);
  const [q, search] = useState(initialQuery),
    [dna, setDna] = useState(""),
    [localFileName, setLocalFileName] = useState(""),
    [localError, setLocalError] = useState(""),
    [custom, customize] = useState(false);
  async function readFasta(file?: File) {
    if (!file) return;
    setLocalError("");
    if (!file.size || file.size > 3_000_000) {
      setLocalError(
        t(
          "Select a nonempty FASTA up to 3 MB.",
          "یک فایل FASTA غیرخالی تا ۳ مگابایت انتخاب کنید.",
        ),
      );
      return;
    }
    try {
      setDna((await file.text()).replace(/^\uFEFF/, ""));
      setLocalFileName(file.name);
      pick(null);
    } catch {
      setLocalError(
        t("The FASTA file could not be read.", "خواندن فایل FASTA ممکن نشد."),
      );
    }
  }
  const local = project.refs.filter(
    (r) => r.build === build || r.build === "local",
  );
  const refs = local
    .filter((r) => matches(r, q))
    .sort(
      (a, b) => a.gene.localeCompare(b.gene) || Number(b.mane) - Number(a.mane),
    );
  const term = q.trim().toUpperCase();
  const preferred = (value) => {
    const exact = local.filter((r) => r.nc && exactMatch(r, value));
    const mane = exact.filter((r) => r.mane);
    if (mane.length === 1) return mane[0];
    if (exact.length === 1) return exact[0];
    return null;
  };
  const installed = preferred(term);
  const onlineLookup =
    installed?.gene === term && !installed.mane && build === "hg38";
  const firstBuild = useRef(build);
  useEffect(() => {
    if (build === firstBuild.current) return;
    firstBuild.current = build;
    if (!term) return;
    pick(preferred(term));
  }, [build]);
  const chosen = local.find((r) => selected.includes(r.key));
  const add = () =>
    run(
      async (signal, job, complete) => {
        suggest(null);
        let result;
        try {
          result = await api(
            "reference",
            custom
              ? { dna, save: false }
              : { term, build, save: true, job, lookup: onlineLookup },
            false,
            signal,
          );
        } catch (error) {
          if (!error.suggestions) throw error;
          suggest({ term, build, items: error.suggestions });
          return;
        }
        if (!custom) complete(result);
        await refresh();
        pick(result);
        search("");
        customize(false);
        setDna("");
        setLocalFileName("");
        setLocalError("");
      },
      custom ? false : term,
    );
  function renderRow(r) {
    const checked = selected.includes(r.key);
    return (
      <button
        key={r.key}
        type="button"
        className="refRow"
        aria-pressed={checked}
        onClick={() => pick(r)}
      >
        <span className="refTick">{checked && <Check size={14} />}</span>
        <bdi dir="ltr">
          <b>{r.gene}</b> · {r.tx}
        </bdi>
        {r.mane && <small className="mane">MANE Select</small>}
        <small>{r.nc ? t("Whole gene", "کل ژن") : "FASTA"}</small>
      </button>
    );
  }
  return (
    <div className="refSearch">
      <div className="refLine">
        <label className="refQuery">
          <Search size={16} />
          <input
            dir="ltr"
            type="search"
            disabled={busy}
            value={q}
            aria-label="Gene or transcript"
            placeholder={t("Gene or transcript", "نام ژن یا ترنسکریپت")}
            onChange={(e) => {
              const value = e.target.value;
              suggest(null);
              search(value);
              pick(preferred(value.trim().toUpperCase()));
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (installed) pick(installed);
                else if (
                  !installed &&
                  !custom &&
                  !suggestions &&
                  /^[A-Z0-9_.-]{2,32}$/.test(term)
                )
                  add();
              }
            }}
          />
        </label>
        <Build
          {...{
            value: build,
            change: setBuild,
            t,
            locked: busy,
          }}
        />
      </div>
      {chosen && (
        <div className="refChosen" role="status">
          <Check size={17} />
          <div>
            <strong>
              {chosen.exonCount ? t("Whole gene", "کل ژن") : "FASTA"}
            </strong>
            {" · "}
            <bdi dir="ltr">
              {describe(chosen)} · {assembly(chosen.build)}
              {chosen.mane && " · MANE Select"}
            </bdi>
            {chosen.exonCount > 0 && (
              <small>
                {t(
                  "The reference includes all exons and introns of this transcript. Only the sequenced region can be assessed.",
                  "مرجع شامل همهٔ اگزون‌ها و اینترون‌های این رونوشت است. فقط بخش توالی‌یابی‌شده قابل بررسی است.",
                )}
              </small>
            )}
          </div>
        </div>
      )}
      <div className="refResults" key={build + q}>
        {groupGenes(refs).map(([gene, items]) =>
          items.length === 1 ? (
            renderRow(items[0])
          ) : (
            <details
              className="localGroup"
              key={gene}
              open={
                term === gene || items.some((r) => selected.includes(r.key))
              }
            >
              <summary>
                <bdi>{gene}</bdi> · {items.length} {t("transcripts", "رونوشت")}
              </summary>
              {items.map(renderRow)}
            </details>
          ),
        )}
        {!refs.length && !suggestions && (
          <p>
            {t(
              "No local match. Check the build or add a public reference.",
              "این مرجع روی دستگاه موجود نیست. برای جست‌وجوی آنلاین، دکمهٔ دریافت را بزنید.",
            )}
          </p>
        )}
      </div>
      {suggestions?.term === term && suggestions.build === build && !custom ? (
        <div className="geneChoices">
          <p role="status">
            {t(
              "Choose the transcript to download. Up to 15 matches shown.",
              "رونوشت را انتخاب کنید و سپس «دریافت» را بزنید. حداکثر ۱۵ نتیجه نمایش داده می‌شود.",
            )}
          </p>
          {suggestions.items.map((r) => (
            <button
              key={r.tx + r.chrom}
              type="button"
              dir="ltr"
              onClick={() => {
                suggest(null);
                search(r.tx);
                const match = local.find((item) => item.tx === r.tx);
                pick(match || null);
              }}
            >
              <strong>{r.gene}</strong> · {r.tx} · {r.chrom}
              {r.mane && " · MANE Select"}
            </button>
          ))}
        </div>
      ) : (
        term &&
        (!installed || onlineLookup) &&
        !custom && (
          <div className="refFetch">
            <small>
              {t(
                "Only public reference data is requested from NCBI and UCSC. Saved on this computer.",
                "فقط مرجع عمومی از NCBI و UCSC دریافت و روی این دستگاه ذخیره می‌شود.",
              )}
            </small>
            <button
              type="button"
              disabled={busy || !/^[A-Z0-9_.-]{2,32}$/.test(term)}
              onClick={add}
            >
              <Download size={15} />
              {onlineLookup
                ? t("Check online transcripts", "بررسی رونوشت‌های آنلاین")
                : t("Download", "دریافت")}{" "}
              <bdi>{term}</bdi>
            </button>
          </div>
        )
      )}
      <section className="offlineFasta">
        <button
          type="button"
          className="fastaToggle"
          disabled={busy}
          aria-expanded={custom}
          aria-controls="offline-fasta"
          onClick={() => customize(!custom)}
        >
          {t("Use a local FASTA sequence", "استفاده از توالی شخصی FASTA")}
        </button>
        {custom && (
          <div id="offline-fasta" className="offlineFastaBody">
            <small>
              {t(
                "Choose a single FASTA sequence or paste it below. Works offline. This reference is available in this session without transcript HGVS.",
                "یک فایل FASTA تک‌توالی انتخاب کنید یا متنش را بچسبانید. این مرجع آفلاین در همین جلسه در دسترس است و نام‌گذاری HGVS رونوشت ندارد.",
              )}
            </small>
            <label className="fastaUpload">
              {t("Choose FASTA file", "انتخاب فایل FASTA")}
              <input
                type="file"
                accept=".fa,.fasta,.fna,.fas,.seq,.txt"
                disabled={busy}
                aria-label={t("Choose FASTA file", "انتخاب فایل FASTA")}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  readFasta(file);
                }}
              />
            </label>
            {localFileName && <small dir="ltr">{localFileName}</small>}
            {localError && <small role="alert">{localError}</small>}
            <textarea
              aria-label="FASTA"
              value={dna}
              dir="ltr"
              placeholder=">FASTA"
              rows={3}
              disabled={busy}
              onChange={(event) => {
                setDna(event.target.value);
                setLocalFileName("");
                setLocalError("");
                pick(null);
              }}
            />
            <button type="button" disabled={busy || !dna.trim()} onClick={add}>
              {t("Use as reference", "استفاده به‌عنوان مرجع")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}

export default function ReferenceManager({
  project,
  current,
  incoming,
  analysisMode,
  setAnalysisMode,
  preset,
  matched,
  t,
  fa,
  close,
  apply,
  api,
  refresh,
}) {
  const initial = current?.choice || preset;
  const names =
    incoming?.names || (current?.filename ? [current.filename] : []);
  const box = useRef(null),
    body = useRef(null);
  const [build, setBuild] = useState(
      initial.build === "hg19" ? "hg19" : "hg38",
    ),
    [single, pick] = useState(initial.ref || matched?.key),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [scope, setScope] = useState("current");
  useEffect(() => {
    const dialog = box.current;
    dialog.showModal();
    dialog.querySelector('input[type="search"]')?.focus();
    return () => dialog.close();
  }, []);
  const selected = byKey(project, single);
  useEffect(() => {
    if (selected && selected.build !== "local") setBuild(selected.build);
  }, [single]);
  const groups = current
    ? [
        ["current", t("Current read", "خوانش فعلی"), [current]],
        [
          "batch",
          t("Same batch", "همین سری"),
          project.reads.filter((z) => z.batch === current.batch),
        ],
        ["all", t("All open reads", "همهٔ فایل‌های باز"), project.reads],
      ]
    : [];
  const ids = groups.find((x) => x[0] === scope)?.[2].map((z) => z.id) || [];
  const pending = useRef(null);
  const [transfer, updateTransfer] = useState(null);
  const [saved, setSaved] = useState("");
  useEffect(() => () => pending.current?.abort(), []);
  async function run(fn, download = false) {
    if (busy) return;
    setSaved("");
    let timer,
      job,
      stopped = false;
    const complete = (result) => {
      stopped = true;
      clearTimeout(timer);
      setSaved(result.gene + " · " + result.tx);
      updateTransfer({ stage: "done", name: result.gene });
    };
    if (download) {
      pending.current = new AbortController();
      const signal = pending.current.signal;
      job = crypto.randomUUID().replaceAll("-", "");
      updateTransfer({ stage: "search", name: download });
      const poll = async () => {
        if (signal.aborted || stopped) return;
        try {
          const data = await api("reference-progress", { job }, false, signal);
          if (!stopped && !signal.aborted && data.stage)
            updateTransfer({ ...data, name: download });
        } catch {}
        if (!stopped && !signal.aborted) timer = setTimeout(poll, 320);
      };
      timer = setTimeout(poll, 120);
    }
    wait(true);
    fail("");
    try {
      await fn(pending.current?.signal, job, complete);
    } catch (e) {
      if (e.name === "AbortError") return;
      const messages = {
        "Invalid FASTA": t(
          "Use 20 to 1,000,000 A, C, G, T or N bases.",
          "توالی باید ۲۰ تا ۱٬۰۰۰٬۰۰۰ باز از نوع A، C، G، T یا N داشته باشد.",
        ),
        "Duplicate panel": t(
          "Choose a different panel name.",
          "نام دیگری برای پنل انتخاب کنید.",
        ),
        "No unique match. Specify a versioned RefSeq transcript.": t(
          "No unique match. Check the gene or enter a versioned transcript.",
          "نتیجهٔ یکتا پیدا نشد. نام ژن را بررسی کنید یا شناسهٔ رونوشت را همراه با نسخه وارد کنید.",
        ),
        "No reference found": t(
          "No public match in this build. Check the gene symbol or RefSeq ID.",
          "در این نسخهٔ ژنوم نتیجه‌ای پیدا نشد. نماد ژن یا شناسهٔ RefSeq را بررسی کنید.",
        ),
        "Reference timeout": t(
          "Download timed out. Check your connection and retry.",
          "زمان دریافت مرجع تمام شد. اتصال اینترنت را بررسی و دوباره تلاش کنید.",
        ),
        "Reference service unavailable": t(
          "Cannot download. Retry or select a local reference.",
          "دریافت مرجع ممکن نشد. دوباره تلاش کنید یا از مرجع محلی استفاده کنید.",
        ),
        "Missing panel": t(
          "Panel not found. Choose another panel.",
          "پنل یافت نشد. پنل دیگری انتخاب کنید.",
        ),
      };
      fail(
        messages[e.message] ||
          t(
            "Could not complete the request. Check the selection.",
            "درخواست انجام نشد. انتخاب‌ها را بررسی کنید.",
          ) +
            " " +
            e.message,
      );
    } finally {
      stopped = true;
      clearTimeout(timer);
      updateTransfer(null);
      pending.current = null;
      wait(false);
    }
  }
  function cancel() {
    if (busy) pending.current?.abort();
    else close();
  }
  const props = { project, build, setBuild, t, run, refresh, api, busy };
  function submit() {
    if (!selected) return;
    run(() =>
      apply({ kind: "single", ref: selected.key, build: selected.build }, ids),
    );
  }
  return (
    <dialog
      ref={box}
      className="refDialog"
      dir={fa ? "rtl" : "ltr"}
      aria-labelledby="refTitle"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <div className="refHead refLine">
        <Database size={19} />
        <h2 id="refTitle" className="refGrow">
          {incoming
            ? t("Choose a reference for ", "انتخاب مرجع برای ") +
              incoming.count +
              t(" file(s)", " فایل")
            : t("Choose a gene and transcript", "انتخاب ژن و رونوشت")}
        </h2>
        <button
          className="icon"
          disabled={busy && !pending.current}
          aria-label={t("Close", "بستن")}
          onClick={cancel}
        >
          <X size={18} />
        </button>
      </div>
      <div className="refBody" ref={body} aria-busy={busy} inert={busy}>
        {!!names.length && <FileContext names={names} t={t} />}
        {incoming && (
          <label className="refLine">
            {t("Analysis type", "نوع تحلیل")}
            <select
              aria-label="Analysis type"
              value={analysisMode}
              onChange={(e) => setAnalysisMode(e.target.value)}
            >
              <option value="Germline">{t("Germline", "ژرم‌لاین")}</option>
              <option value="Somatic">{t("Somatic", "سوماتیک")}</option>
            </select>
          </label>
        )}
        <p className="refHelp">
          {t(
            "Enter a gene or a versioned RefSeq ID. MANE Select is preferred when available. Choose another transcript if your report uses one.",
            "نام ژن یا شناسهٔ رونوشت RefSeq را وارد کنید. در صورت وجود، MANE Select پیش‌فرض است. اگر گزارش از رونوشت دیگری استفاده می‌کند، همان را انتخاب کنید.",
          )}
        </p>
        {(incoming?.archive || names.length > 1) && (
          <p className="refHelp">
            {t(
              "This reference applies to all selected files. Open different genes in separate groups.",
              "این مرجع برای همهٔ فایل‌های انتخابی اعمال می‌شود. فایل‌های ژن‌های مختلف را جداگانه باز کنید.",
            )}
          </p>
        )}
        <RefSearch
          {...props}
          setBuild={(value) => {
            setBuild(value);
            pick(null);
          }}
          selected={[single]}
          pick={(r) => {
            pick(r?.key);
            fail("");
          }}
        />
      </div>
      <div className="refFoot">
        {busy && transfer ? (
          <Transfer info={transfer} t={t} />
        ) : (
          (error || busy || saved) && (
            <div role="status">
              {busy
                ? t("Working…", "در حال انجام…")
                : error ||
                  (saved && (
                    <strong className="savedGene">
                      {t("Saved locally", "ذخیره شد")} · <bdi>{saved}</bdi>
                    </strong>
                  ))}
            </div>
          )
        )}
        <div className="refLine">
          {current && (
            <label className="refScope">
              {t("Apply to", "اعمال روی")}
              <select
                aria-label="Apply to"
                disabled={busy}
                value={scope}
                onChange={(e) => setScope(e.target.value)}
              >
                {groups.map(([k, name, rows]) => (
                  <option key={k} value={k} disabled={!rows.length}>
                    {name} ({rows.length})
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="refGrow" />
          <button disabled={busy && !pending.current} onClick={cancel}>
            {pending.current
              ? t("Stop waiting", "توقف انتظار")
              : t("Cancel", "انصراف")}
          </button>
          <button
            className="primary"
            onClick={submit}
            disabled={busy || !selected || (!!current && !ids.length)}
          >
            {incoming
              ? t("Open files", "باز کردن فایل‌ها")
              : current
                ? t("Apply to ", "اعمال روی ") +
                  ids.length +
                  t(ids.length === 1 ? " read" : " reads", " فایل")
                : t("Use for next import", "انتخاب برای فایل‌های بعدی")}
          </button>
        </div>
      </div>
    </dialog>
  );
}

export function TargetCoverage({ targets, t, onJump }) {
  if (!targets?.length) return null;
  return (
    <div className="targetCoverage">
      <strong>
        {t("Panel coverage · current read", "پوشش پنل در خوانش فعلی")}
      </strong>
      <small>
        {t(
          "Covered / total exon bases including UTR. Paired counts require Q20 in both reads.",
          "بازهای پوشش‌داده‌شده از کل اگزون با احتساب UTR. شمارش جفتی به کیفیت Q20 در هر دو خوانش نیاز دارد.",
        )}
      </small>
      {targets.map((x) => (
        <button
          key={x.exon}
          disabled={x.first == null}
          onClick={() => onJump(x.first)}
        >
          <b>
            {t("Exon ", "اگزون ")}
            {x.exon} {x.primers.join(" · ")}
          </b>
          <span dir="ltr">
            {x.covered} / {x.total}
          </span>
          <progress value={x.covered} max={x.total} />
          <small dir="ltr">Q20 · {x.q20}</small>
          <small>
            {t("Paired", "جفتی")} · {x.paired}
          </small>
        </button>
      ))}
    </div>
  );
}
export function targetSheet(items) {
  const rows = items.flatMap(({ row, ref, targets }) =>
    (targets || []).map((x) => [
      row.batch,
      row.group,
      row.well,
      row.choice?.name,
      ref,
      x.exon,
      x.total,
      x.covered,
      x.q20,
      x.paired,
      x.primers.join(", "),
    ]),
  );
  return rows.length
    ? {
        Targets: [
          [
            "Batch",
            "Group",
            "Well",
            "Panel",
            "Transcript",
            "Exon",
            "Total",
            "Covered",
            "Q20",
            "Paired Q20",
            "Pairs",
          ],
          ...rows,
        ],
      }
    : {};
}
