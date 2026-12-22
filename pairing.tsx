import React, { useState, useRef } from "react";
import { FilePlus2, Unlink, Link2 } from "lucide-react";

export function PairReads({ current, reads, a, api, t, done }) {
  const input = useRef(null);
  const [target, setTarget] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const existing = current.linked || a.other?.id;
  const other = reads.find((r) => r.id === existing);
  const options = reads.filter(
    (r) =>
      r.id !== current.id &&
      !r.control &&
      !r.linked &&
      (!r.partner || r.partner === current.id),
  );
  const messages = {
    "Same read": t(
      "Choose a different file.",
      "این همان خوانش است. فایل دیگری انتخاب کنید.",
    ),
    "Same direction": t(
      "Both reads align in the same direction. Choose the opposite read.",
      "هر دو خوانش هم‌جهت‌اند. فایل جهت مقابل را انتخاب کنید.",
    ),
    "No alignment": t(
      "No reliable match to this reference.",
      "خوانش با مرجع فعلی تطابق مطمئن ندارد.",
    ),
    "Short overlap": t(
      "Fewer than 20 shared positions.",
      "هم‌پوشانی کمتر از ۲۰ جایگاه است.",
    ),
    "Invalid trace": t(
      "Choose a valid AB1, ABI or SCF v3 trace.",
      "یک فایل معتبر AB1، ABI یا SCF نسخهٔ ۳ انتخاب کنید.",
    ),
    "Already linked": t(
      "Unlink the existing pair first.",
      "ابتدا اتصال قبلی را لغو کنید.",
    ),
  };
  async function check(item, confirm = false) {
    if (!item || busy) return;
    setError("");
    setBusy(true);
    setTarget(item);
    if (!confirm) setPreview(null);
    const form = new FormData();
    form.set("anchor", current.id);
    form.set("ref", a.ref.key);
    if (item.id) form.set("candidate", item.id);
    else form.set("trace", item);
    if (confirm) form.set("confirm", preview.id);
    try {
      const data = await api("pair", form);
      if (confirm) await done();
      else setPreview(data);
    } catch (e) {
      setError(messages[e.message] || e.message);
    } finally {
      setBusy(false);
    }
  }
  async function unlink() {
    setBusy(true);
    try {
      await api("unpair", { id: current.id, mate: existing });
      await done();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const direction = preview ? preview.reverse : a.rev;
  return (
    <section className="stack pairing" aria-busy={busy}>
      <strong>
        <bdi dir="ltr">
          {a.ref?.gene} {a.ref?.key}
        </bdi>
      </strong>
      <div>
        <small>
          {t("Current read", "خوانش فعلی")}{" "}
          {a.ref && <bdi>{direction ? "Reverse" : "Forward"}</bdi>}
        </small>
        <bdi className="filename" dir="ltr">
          {current.filename}
        </bdi>
      </div>
      {other ? (
        <>
          <div>
            <small>{t("Opposite read", "خوانش مقابل")}</small>
            <bdi className="filename" dir="ltr">
              {other.filename}
            </bdi>
          </div>
          {a.other ? (
            <Stats
              t={t}
              data={{
                ...a.qc,
                overlap: a.cols.filter((c) => c.one && c.two).length,
                warning: a.qc.pairWarning,
              }}
            />
          ) : (
            <p role="alert">
              {t(
                "The pair cannot be compared in this view. Check the reference.",
                "در این نما مقایسه ممکن نیست. مرجع را بررسی کنید.",
              )}
            </p>
          )}
          <button disabled={busy} onClick={unlink}>
            <Unlink size={16} />
            {t("Unlink and keep both files", "لغو اتصال و حفظ هر دو فایل")}
          </button>
        </>
      ) : (
        <>
          <input
            ref={input}
            hidden
            type="file"
            accept=".ab1,.abi,.scf"
            onChange={(e) => {
              check(e.target.files[0]);
              e.target.value = "";
            }}
          />
          <button disabled={busy} onClick={() => input.current.click()}>
            <FilePlus2 size={16} />
            {t("Choose a file from this computer", "انتخاب فایل از دستگاه")}
          </button>
          {options.length > 0 && (
            <label>
              {t("Or choose an open read", "یا از خوانش‌های باز انتخاب کنید")}
              <select
                disabled={busy}
                value={target?.id || ""}
                onChange={(e) =>
                  check(options.find((r) => r.id === e.target.value))
                }
              >
                <option value="" disabled>
                  {t("Select a read…", "انتخاب خوانش…")}
                </option>
                {options.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.filename} · {r.batch} / {r.group}
                  </option>
                ))}
              </select>
            </label>
          )}
          {target && (
            <div>
              <small>
                {t("Selected read", "خوانش انتخابی")}{" "}
                {preview && <bdi>{direction ? "Forward" : "Reverse"}</bdi>}
              </small>
              <bdi className="filename" dir="ltr">
                {preview?.filename || target.name || target.filename}
              </bdi>
            </div>
          )}
          {preview && (
            <>
              <Stats data={preview} t={t} />
              <p>
                {t(
                  "Verify both files belong to the same sample. Pairing uses the reference above for both reads.",
                  "بررسی کنید هر دو فایل متعلق به یک نمونه باشند. اتصال، مرجع بالا را برای هر دو خوانش به کار می‌برد.",
                )}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => check(target, true)}
              >
                <Link2 size={16} />
                {t(
                  "Confirm same sample and pair",
                  "تأیید یکسان بودن نمونه و اتصال",
                )}
              </button>
            </>
          )}
        </>
      )}
      {busy && <span role="status">{t("Checking…", "در حال بررسی…")}</span>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

function Stats({ data, t }) {
  const { overlap, paired, conflicts, warning } = data;
  return (
    <div className="pairStats" role="status">
      <div>
        {t("Shared positions", "جایگاه‌های مشترک")} <b>{overlap}</b>
      </div>
      {paired > 0 && (
        <div>
          {t("Agreement at high-quality bases", "تطابق بازهای باکیفیت")}{" "}
          <bdi dir="ltr">
            {((100 * (paired - conflicts)) / paired).toFixed(1)}% (
            {paired - conflicts}/{paired})
          </bdi>
        </div>
      )}
      {paired < 20 && (
        <p role="alert">
          {t(
            "Too few high-quality bases for a reliable comparison.",
            "بازهای باکیفیت مشترک برای مقایسهٔ مطمئن کافی نیستند.",
          )}
        </p>
      )}
      {conflicts > 0 && (
        <div>
          {t("High-quality differences", "اختلاف در بازهای باکیفیت")}{" "}
          <b>{conflicts}</b>
        </div>
      )}
      {warning && (
        <p role="alert">
          {t(
            "Many differences. Check the sample identifiers.",
            "اختلاف زیاد است. شناسه‌های نمونه را بررسی کنید.",
          )}
        </p>
      )}
    </div>
  );
}
