import React, { useState, useEffect, useRef } from "react";
import {
  Database,
  Search,
  Check,
  Plus,
  Download,
  X,
  Trash2,
  Pencil,
  Copy,
  Library,
  ScanSearch,
  Dna,
  HardDrive,
} from "lucide-react";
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
  return t("Auto", "خودکار") + " · " + assembly(choice?.build || "hg38");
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

function LocalGenes({ refs, t, onChoose }) {
  const [filter, setFilter] = useState("");
  const [expanded, expand] = useState(false);
  const groups = groupGenes(refs);
  const term = filter.trim().toUpperCase();
  const visible = groups.filter(
    ([name, items]) =>
      name.toUpperCase().includes(term) ||
      items.some((r) => r.tx.toUpperCase().includes(term)),
  );
  const compact = !expanded && !term;
  return (
    <>
      {groups.length > 8 && (
        <label className="refQuery localFilter">
          <Search size={16} />
          <input
            type="search"
            dir="ltr"
            aria-label={t("Filter local genes", "جست‌وجوی ژن‌های محلی")}
            placeholder={t(
              "Filter local genes or transcripts",
              "جست‌وجوی ژن یا رونوشت محلی",
            )}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </label>
      )}
      <div className="refGenes" dir="ltr" key={term}>
        {(compact ? visible.slice(0, 8) : visible).map(([gene, items]) => (
          <button
            type="button"
            key={gene}
            onClick={() => onChoose(gene, items)}
          >
            {gene}
          </button>
        ))}
        {!visible.length && (
          <small role="status">
            {t("No local matches", "در فهرست محلی پیدا نشد")}
          </small>
        )}
      </div>
      {groups.length > 8 && !term && (
        <button
          type="button"
          className="plain localToggle"
          aria-expanded={expanded}
          onClick={() => expand(!expanded)}
        >
          {expanded
            ? t("Show fewer", "نمایش کمتر")
            : t("Show all genes", "نمایش همهٔ ژن‌ها") +
              " (" +
              groups.length +
              ")"}
        </button>
      )}
    </>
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
  multiple = false,
  downloadApply,
  busy,
}) {
  const [suggestions, suggest] = useState(null);
  const [q, search] = useState(initialQuery),
    [dna, setDna] = useState(""),
    [custom, customize] = useState(false);
  const local = project.refs.filter(
    (r) => r.build === build || (!multiple && r.build === "local"),
  );
  const refs = local
    .filter((r) => matches(r, q))
    .sort(
      (a, b) => a.gene.localeCompare(b.gene) || Number(b.mane) - Number(a.mane),
    );
  const term = q.trim().toUpperCase();
  const installed = refs.some((r) => exactMatch(r, term));
  const firstBuild = useRef(build);
  useEffect(() => {
    if (build === firstBuild.current) return;
    firstBuild.current = build;
    if (!term || multiple) return;
    const exact = local.filter((r) => r.nc && exactMatch(r, term));
    if (exact.length === 1) pick(exact[0]);
  }, [build]);
  const chosen = !multiple && local.find((r) => selected.includes(r.key));
  const add = () =>
    run(async (signal) => {
      suggest(null);
      let result;
      try {
        result = await api(
          "reference",
          custom ? { dna, save: false } : { term, build, save: true },
          false,
          signal,
        );
      } catch (error) {
        if (!error.suggestions) throw error;
        suggest({ term, build, items: error.suggestions });
        return;
      }
      await refresh();
      if (!custom && downloadApply) {
        await downloadApply(result);
        return;
      }
      pick(result);
      search("");
      customize(false);
      setDna("");
    }, !custom);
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
        {r.mane && <small className="mane">MANE</small>}
        <small>
          {r.nc
            ? multiple
              ? r.exonCount + " " + t("exons", "اگزون")
              : t("Whole gene", "کل ژن")
            : "FASTA"}
        </small>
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
            value={q}
            aria-label="Gene or transcript"
            placeholder={t("Gene or transcript", "نام ژن یا ترنسکریپت")}
            onChange={(e) => {
              const value = e.target.value;
              suggest(null);
              search(value);
              if (!multiple) {
                const exact = local.filter(
                  (r) => r.nc && exactMatch(r, value.trim().toUpperCase()),
                );
                pick(exact.length === 1 ? exact[0] : null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (refs.length === 1 && exactMatch(refs[0], term))
                  pick(refs[0]);
              }
            }}
          />
        </label>
        <Build
          {...{
            value: build,
            change: setBuild,
            t,
            locked: multiple && selected.length > 0,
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
              "Choose the full gene symbol, then download. Up to 15 matches shown.",
              "نام کامل ژن را انتخاب کنید و سپس «دریافت» را بزنید. حداکثر ۱۵ نتیجه نمایش داده می‌شود.",
            )}
          </p>
          {suggestions.items.map((r) => (
            <button
              key={r.tx + r.chrom}
              type="button"
              dir="ltr"
              onClick={() => {
                suggest(null);
                search(r.gene);
                const match = local.find((item) => item.tx === r.tx);
                if (!multiple) pick(match || null);
              }}
            >
              <strong>{r.gene}</strong> · {r.tx} · {r.chrom}
            </button>
          ))}
        </div>
      ) : (
        term &&
        !installed &&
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
              {downloadApply
                ? t("Download & apply", "دریافت و اعمال")
                : t("Download", "دریافت")}{" "}
              <bdi>{term}</bdi>
            </button>
          </div>
        )
      )}
      {!multiple && (
        <details
          open={custom}
          onToggle={(e) => customize(e.currentTarget.open)}
        >
          <summary>
            {t("Use a local FASTA sequence", "استفاده از توالی شخصی FASTA")}
          </summary>
          <small>
            {t(
              "Only available on this page. Local alignment without transcript HGVS.",
              "فقط در همین صفحه برای هم‌ترازی محلی در دسترس است و نام‌گذاری HGVS ندارد.",
            )}
          </small>
          <textarea
            aria-label="FASTA"
            value={dna}
            dir="ltr"
            placeholder=">FASTA"
            rows={3}
            onChange={(e) => {
              setDna(e.target.value);
              pick(null);
            }}
          />
          <button type="button" disabled={busy || !dna.trim()} onClick={add}>
            {t("Add sequence", "افزودن توالی")}
          </button>
        </details>
      )}
    </div>
  );
}

function Target({ item, r, change, remove, t }) {
  const [text, setText] = useState(item.exons.join(", "));
  const pairs = item.primers;
  function updatePair(i, patch) {
    change({
      ...item,
      primers: pairs.map((x, j) => (i === j ? { ...x, ...patch } : x)),
    });
  }
  return (
    <div className="refTarget">
      <div className="refLine">
        <bdi dir="ltr">{describe(r)}</bdi>
        <small>
          {r.exonCount} {t("exons", "اگزون")}
        </small>
        <button
          type="button"
          className="icon"
          title={t("Remove gene", "حذف ژن")}
          onClick={remove}
        >
          <X size={16} />
        </button>
      </div>
      <label>
        {t("Expected exons (optional)", "اگزون‌های مورد انتظار (اختیاری)")}
        <input
          type="text"
          inputMode="text"
          dir="ltr"
          aria-label={"Exons " + r.gene}
          value={text}
          placeholder="1, 2, 3"
          onChange={(e) => {
            const value = e.target.value;
            setText(value);
            const list = digits(value)
              .split(/[,،;\s]+/)
              .filter(Boolean)
              .map((x) => (/^\d+$/.test(x) ? Number(x) : 0));
            change({ ...item, exons: list });
          }}
        />
      </label>
      {pairs.map((pair, i) => (
        <div key={i} className="refPair">
          <label>
            {t("Pair name", "نام جفت")}
            <input
              value={pair.name}
              maxLength={80}
              onChange={(e) => updatePair(i, { name: e.target.value })}
            />
          </label>
          <label>
            {t("Exon", "اگزون")}
            <select
              value={pair.exon}
              onChange={(e) => updatePair(i, { exon: Number(e.target.value) })}
            >
              {Array.from({ length: r.exonCount }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          {["forward", "reverse"].map((k) => (
            <label key={k}>
              {k === "forward" ? "Forward" : "Reverse"}
              <input
                dir="ltr"
                maxLength={160}
                value={pair[k]}
                onChange={(e) => updatePair(i, { [k]: e.target.value })}
              />
            </label>
          ))}
          <button
            type="button"
            className="icon"
            title={t("Remove pair", "حذف جفت")}
            onClick={() =>
              change({ ...item, primers: pairs.filter((_, j) => i !== j) })
            }
          >
            <Trash2 size={15} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="plain"
        onClick={() =>
          change({
            ...item,
            primers: [
              ...pairs,
              { name: "", forward: "", reverse: "", exon: item.exons[0] || 1 },
            ],
          })
        }
      >
        <Plus size={14} />
        {t("Add existing primer pair", "ثبت جفت‌پرایمر آزمایشگاه")}
      </button>
      {pairs.length > 0 && (
        <small>
          {t(
            "Use existing primer IDs. The linked exon is included in the coverage check.",
            "شناسهٔ پرایمرهای موجود را بنویسید. اگزون مرتبط هم در بررسی پوشش لحاظ می‌شود.",
          )}
        </small>
      )}
    </div>
  );
}

function Editor({ draft, edit, project, build, setBuild, t, ...rest }) {
  const targets = draft.targets;
  const setTargets = (targets) => edit({ ...draft, targets });
  const pick = (r) => {
    if (targets.some((x) => x.key === r.key)) {
      if (
        confirm(
          t("Remove this gene and its settings?", "ژن و تنظیماتش حذف شوند؟"),
        )
      )
        setTargets(targets.filter((x) => x.key !== r.key));
      return;
    }
    setTargets([...targets, { key: r.key, exons: [], primers: [] }]);
  };
  return (
    <>
      <div className="refLine">
        <label className="refGrow">
          {t("Panel name", "نام پنل")}
          <input
            autoFocus
            aria-label="Panel name"
            maxLength={64}
            placeholder={t("e.g. My lab panel", "مثلاً پنل آزمایشگاه")}
            value={draft.name}
            onChange={(e) => edit({ ...draft, name: e.target.value })}
          />
        </label>
        <label>
          {t("Analysis mode", "حالت تحلیل")}
          <select
            aria-label="Analysis mode"
            dir="ltr"
            value={draft.mode}
            onChange={(e) => edit({ ...draft, mode: e.target.value })}
          >
            {["Auto", "Germline", "HBB", "Somatic", "RAS", "Family"].map(
              (m) => (
                <option key={m} value={m}>
                  {m === "Auto" ? t("By gene", "براساس ژن") : m}
                </option>
              ),
            )}
          </select>
        </label>
      </div>
      <h4>{t("Add genes", "افزودن ژن‌ها")}</h4>
      <RefSearch
        {...{ project, build, setBuild, pick, t, ...rest }}
        selected={targets.map((x) => x.key)}
        multiple
      />
      <h4>
        {t("Selected genes", "ژن‌های انتخابی")} · {targets.length}
      </h4>
      {targets.length === 0 && (
        <small>
          {t(
            "Pick at least one gene above. Use one build and one transcript per gene.",
            "حداقل یک ژن از بالا انتخاب کنید. برای هر ژن یک رونوشت و برای کل پنل یک نسخهٔ ژنوم انتخاب کنید.",
          )}
        </small>
      )}
      {targets.map((x, i) => (
        <Target
          key={x.key}
          item={x}
          r={byKey(project, x.key)}
          t={t}
          change={(value) =>
            setTargets(targets.map((z, j) => (i === j ? value : z)))
          }
          remove={() => setTargets(targets.filter((z) => z.key !== x.key))}
        />
      ))}
    </>
  );
}

function PanelList({ project, chosen, choose, edit, remove, t }) {
  return (
    <>
      <div className="refLine">
        <strong className="refGrow">
          {t("Saved panels", "پنل‌های موجود")}
        </strong>
        <button onClick={() => edit()}>
          <Plus size={16} />
          {t("New panel", "پنل جدید")}
        </button>
      </div>
      {project.panels.map((p) => {
        const genes = p.targets.map((x) => byKey(project, x.key));
        const available = genes.every(Boolean);
        return (
          <section key={p.id} className="panelItem">
            <button
              className="refRow"
              disabled={!available}
              onClick={() => choose(p)}
              aria-pressed={p.id === chosen}
            >
              <span className="refTick">
                {p.id === chosen && <Check size={14} />}
              </span>
              <span className="refGrow">
                <bdi>{p.name}</bdi>
                <small dir="ltr">
                  {available
                    ? genes.map((x) => x.gene).join(" · ")
                    : t("Reference missing", "مرجع در دسترس نیست")}
                </small>
              </span>
              <small dir="ltr">
                {assembly(genes[0]?.build)} · {p.mode}
              </small>
            </button>
            {available && (
              <div className="panelActions">
                <button className="plain" onClick={() => edit(p)}>
                  {p.builtin ? <Copy size={14} /> : <Pencil size={14} />}
                  {p.builtin
                    ? t("Customize", "ساخت نسخهٔ شخصی")
                    : t("Edit", "ویرایش")}
                </button>
                {!p.builtin && (
                  <button className="plain" onClick={() => remove(p)}>
                    <Trash2 size={14} />
                    {t("Delete", "حذف")}
                  </button>
                )}
              </div>
            )}
            {available && chosen === p.id && (
              <div className="targetInfo">
                {p.targets.map((x, i) => (
                  <div key={x.key}>
                    <bdi>{describe(genes[i])}</bdi> ·{" "}
                    {x.exons.length ? (
                      <>
                        {t("Exons ", "اگزون ")}
                        <bdi dir="ltr">{x.exons.join(", ")}</bdi>
                      </>
                    ) : (
                      t("Full reference", "کل مرجع")
                    )}{" "}
                    {x.primers.map((z) => (
                      <small key={z.name}>
                        <bdi>{z.name}</bdi> · {t("Exon", "اگزون")} {z.exon}
                      </small>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

function validate(d, project, t) {
  if (!d.name.trim()) return t("Enter a panel name.", "نام پنل را وارد کنید.");
  if (
    project.panels.some(
      (p) =>
        p.id !== d.id && p.name.toLowerCase() === d.name.trim().toLowerCase(),
    )
  )
    return t("That name is already in use.", "این نام قبلاً استفاده شده است.");
  if (!d.targets.length)
    return t("Select at least one gene.", "حداقل یک ژن انتخاب کنید.");
  const genes = new Set();
  for (const x of d.targets) {
    const r = byKey(project, x.key);
    if (genes.has(r.gene))
      return (
        t(
          "Choose one transcript per gene.",
          "برای هر ژن یک رونوشت انتخاب کنید.",
        ) +
        " " +
        r.gene
      );
    genes.add(r.gene);
    if (x.exons.some((n) => n < 1 || n > r.exonCount))
      return (
        r.gene +
        " · " +
        t("Enter exon numbers from 1 to ", "شمارهٔ اگزون را بین ۱ و ") +
        r.exonCount +
        t(", separated by commas.", " با ویرگول وارد کنید.")
      );
    if (
      x.primers.some(
        (p) => !p.name.trim() || !p.forward.trim() || !p.reverse.trim(),
      )
    )
      return (
        r.gene +
        " · " +
        t(
          "Enter a pair name and both IDs.",
          "نام جفت و هر دو شناسه را وارد کنید.",
        )
      );
    if (
      new Set(x.primers.map((p) => p.name.trim().toLowerCase())).size !==
      x.primers.length
    )
      return (
        r.gene +
        " · " +
        t("Pair names must be unique.", "نام جفت‌ها باید متفاوت باشد.")
      );
  }
  return "";
}
export default function ReferenceManager({
  project,
  current,
  incoming,
  recovery,
  active,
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
  const repair =
    recovery &&
    initial.kind === "auto" &&
    !recovery.ambiguous?.length &&
    !current?.control;
  const box = useRef(null),
    body = useRef(null);
  const [kind, mode] = useState(repair ? "single" : initial.kind),
    [build, setBuild] = useState(initial.build === "hg19" ? "hg19" : "hg38"),
    [single, pick] = useState(
      initial.ref ||
        matched?.key ||
        (initial.targets?.length === 1 ? initial.targets[0].key : undefined),
    ),
    [localQuery, setLocalQuery] = useState(""),
    [chosen, choose] = useState(initial.id),
    [draft, edit] = useState(null),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [scope, setScope] = useState("current");
  useEffect(() => {
    const el = box.current;
    el.showModal();
    if (incoming || repair) el.querySelector('input[type="search"]')?.focus();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (kind !== "single") setLocalQuery("");
    body.current.scrollTop = 0;
    fail("");
  }, [kind, !!draft]);
  useEffect(() => {
    if (!draft && kind === "panel" && chosen)
      body.current
        ?.querySelector(".panelItem [aria-pressed=true]")
        ?.scrollIntoView({ block: "nearest" });
  }, [!!draft, kind, chosen]);
  useEffect(() => {
    if (selected && selected.build !== "local" && kind === "single")
      setBuild(selected.build);
  }, [kind, single]);
  const refs = project.refs.filter((r) => r.build === build);
  const selected = byKey(project, single),
    panel = project.panels.find((x) => x.id === chosen);
  const groups = current
    ? [
        ["current", t("Current read", "خوانش فعلی"), [current]],
        [
          "batch",
          t("Same batch", "همین سری"),
          project.reads.filter((z) => z.batch === current.batch),
        ],
        ["filtered", t("Filtered reads", "فایل‌های فیلترشده"), active],
        ["all", t("All open reads", "همهٔ فایل‌های باز"), project.reads],
      ]
    : [];
  const ids = groups.find((x) => x[0] === scope)?.[2].map((z) => z.id) || [];
  const options = [
    [
      "auto",
      ScanSearch,
      t("Auto detect", "تشخیص خودکار"),
      t(
        "Only installed references are searched. Each read is matched by sequence, independently of the filename.",
        "توالی هر خوانش فقط با مرجع‌های نصب‌شده مقایسه می‌شود. نام فایل در انتخاب ژن نقشی ندارد.",
      ),
    ],
    [
      "single",
      Dna,
      t("Single gene", "یک ژن"),
      t(
        "Enter a gene or RefSeq ID, e.g. HBB or NM_000518.5. A unique exact match is selected automatically.",
        "نام ژن یا شناسهٔ RefSeq را وارد کنید. اگر یک تطابق دقیق وجود داشته باشد، خودکار انتخاب می‌شود.",
      ),
    ],
    [
      "panel",
      Library,
      t("Gene panel", "پنل اختصاصی"),
      t(
        "Only the panel genes will be searched. You can edit a copy of either template.",
        "جست‌وجو فقط بین ژن‌های پنل انجام می‌شود. می‌توانید از پنل‌های آماده نسخهٔ شخصی بسازید.",
      ),
    ],
  ];
  const pending = useRef(null);
  async function run(fn, download = false) {
    if (busy) return;
    if (download) pending.current = new AbortController();
    wait(true);
    fail("");
    try {
      await fn(pending.current?.signal);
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
      pending.current = null;
      wait(false);
    }
  }
  function start(p) {
    if (p) setBuild(byKey(project, p.targets[0].key).build);
    edit(
      p
        ? {
            id: p.builtin ? "" : p.id,
            name: p.name + (p.builtin ? t(" copy", " شخصی") : ""),
            mode: p.mode,
            targets: p.targets,
          }
        : { name: "", mode: "Auto", targets: [] },
    );
  }
  function cancel() {
    if (busy) {
      pending.current?.abort();
      return;
    }
    if (draft) {
      if (
        confirm(
          t(
            "Discard unsaved panel changes?",
            "تغییرات ذخیره‌نشدهٔ پنل کنار گذاشته شوند؟",
          ),
        )
      )
        edit(null);
    } else close();
  }
  const warning = draft ? validate(draft, project, t) : "";
  const canApply =
    kind === "auto"
      ? refs.length
      : kind === "single"
        ? selected
        : panel && panel.targets.every((x) => byKey(project, x.key));
  const props = { project, build, setBuild, t, run, refresh, api, busy };
  function submit() {
    run(async () => {
      if (draft) {
        const result = await api("panels", draft);
        await refresh();
        choose(result.id);
        edit(null);
      } else {
        const spec =
          kind === "auto"
            ? { kind, build }
            : kind === "single"
              ? { kind, ref: single, build: selected.build }
              : {
                  kind,
                  id: chosen,
                  build: byKey(project, panel.targets[0].key).build,
                };
        await apply(spec, ids);
      }
    });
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
          {draft
            ? draft.id
              ? t("Edit panel", "ویرایش پنل")
              : t("New panel", "پنل جدید")
            : incoming
              ? t("Choose a reference for ", "انتخاب مرجع برای ") +
                incoming.count +
                t(" file(s)", " فایل")
              : t("Reference manager", "مدیریت مرجع")}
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
        {draft ? (
          <Editor {...props} draft={draft} edit={edit} />
        ) : (
          <>
            {!!names.length && <FileContext names={names} t={t} />}
            <div className="refTabs">
              {options.map(([k, Icon, name]) => (
                <button
                  key={k}
                  data-kind={k}
                  aria-pressed={kind === k}
                  onClick={() => mode(k)}
                >
                  <Icon size={17} />
                  {name}
                </button>
              ))}
            </div>
            <p className="refHelp">
              {kind === "single" && (incoming || repair)
                ? repair
                  ? t(
                      "No reliable local alignment. Enter a gene or RefSeq ID to select or download a reference.",
                      "تطابق محلی مطمئن نبود. نام ژن یا شناسهٔ RefSeq را برای انتخاب یا دریافت مرجع وارد کنید.",
                    )
                  : names.length === 1 && !incoming.archive
                    ? t(
                        "Enter a gene or RefSeq ID. If unknown, use Auto detect to compare the sequence with local references.",
                        "نام ژن یا شناسهٔ RefSeq را وارد کنید. اگر ژن را نمی‌دانید، «تشخیص خودکار» توالی را با مرجع‌های محلی مقایسه می‌کند.",
                      )
                    : t(
                        "One reference applies to all files. For mixed genes use Auto detect or a panel.",
                        "این مرجع برای همهٔ فایل‌ها اعمال می‌شود. برای چند ژن از تشخیص خودکار یا پنل استفاده کنید.",
                      )
                : options.find((x) => x[0] === kind)[3]}
            </p>
            {kind === "auto" && (
              <>
                <div className="refLine">
                  <HardDrive size={17} />
                  <strong className="refGrow">
                    {new Set(refs.map((r) => r.gene)).size}{" "}
                    {t("local genes", "ژن محلی")}
                  </strong>
                  <Build
                    value={build}
                    change={(b) => {
                      setBuild(b);
                      pick(null);
                    }}
                    t={t}
                  />
                </div>
                {!refs.length && (
                  <p className="refHelp">
                    {t(
                      "No references for this build yet. Add one gene or change the build.",
                      "برای این نسخه مرجعی نصب نشده است. یک ژن اضافه کنید یا نسخهٔ ژنوم را تغییر دهید.",
                    )}
                  </p>
                )}
                {!!refs.length && (
                  <LocalGenes
                    key={build}
                    refs={refs}
                    t={t}
                    onChoose={(gene, items) => {
                      setLocalQuery(gene);
                      pick(items.length === 1 ? items[0].key : undefined);
                      mode("single");
                    }}
                  />
                )}
                <button className="plain" onClick={() => mode("single")}>
                  <Search size={15} />
                  {t("Find or add a gene", "جست‌وجو یا افزودن ژن")}
                </button>
              </>
            )}
            {kind === "single" && (
              <>
                <RefSearch
                  {...props}
                  initialQuery={localQuery}
                  downloadApply={
                    incoming || repair
                      ? (r) =>
                          apply(
                            { kind: "single", ref: r.key, build: r.build },
                            ids,
                          )
                      : null
                  }
                  setBuild={(b) => {
                    setBuild(b);
                    pick(null);
                  }}
                  selected={[single]}
                  pick={(r) => {
                    pick(r?.key);
                    fail("");
                  }}
                />
              </>
            )}
            {kind === "panel" && (
              <PanelList
                {...{ project, chosen, t }}
                choose={(p) => choose(p.id)}
                edit={start}
                remove={(p) => {
                  if (
                    confirm(
                      t("Delete saved panel ", "پنل ذخیره‌شده حذف شود؟ ") +
                        p.name +
                        t(
                          "? Open reads keep their settings.",
                          " تنظیمات خوانش‌های باز حفظ می‌شود.",
                        ),
                    )
                  )
                    run(async () => {
                      await api("panels/remove", { id: p.id });
                      await refresh();
                      if (p.id === chosen) choose(null);
                    });
                }}
              />
            )}
          </>
        )}
      </div>
      <div className="refFoot">
        {(warning || error || busy) && (
          <div role="status">
            {pending.current
              ? t(
                  "Retrieving a public reference. The download may continue if you stop waiting.",
                  "در حال دریافت مرجع عمومی. با توقف انتظار، دریافت ممکن است در پس‌زمینه ادامه پیدا کند.",
                )
              : busy
                ? t("Working…", "در حال انجام…")
                : error || warning}
          </div>
        )}
        <div className="refLine">
          {!draft && current && (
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
              : draft
                ? t("Back", "بازگشت")
                : t("Cancel", "انصراف")}
          </button>
          <button
            className="primary"
            onClick={submit}
            disabled={
              busy ||
              (draft ? !!warning : !canApply || (!!current && !ids.length))
            }
          >
            {draft
              ? t("Save panel", "ذخیرهٔ پنل")
              : incoming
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
