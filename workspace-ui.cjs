const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1450, height: 900 } });
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(4500);
    const q = (s) => p.locator(s);
    const confirmImport = async (gene) => {
      const modal = p.locator(".refDialog");
      if (gene) await modal.locator('input[type="search"]').fill(gene);
      else await modal.locator('[data-kind="auto"]').click();
      await modal.locator("button.primary").click();
    };
    await p.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await p.goto("http://127.0.0.1:8763");
    const fs = require("node:fs"),
      z = require("node:zlib"),
      scf = require("./scf-fixture.cjs");
    const ref = JSON.parse(
      z.gunzipSync(fs.readFileSync("refs/hg38_NM_000518.5.json.gz")),
    );
    const i = 5227002 - 1 - ref.offset;
    const s = Array.from(
      ref.dna.slice(i - 75, i + 76),
      (b) => ({ A: "T", T: "A", G: "C", C: "G" })[b],
    )
      .reverse()
      .join("");
    await q("input[type=file]")
      .first()
      .setInputFiles([
        scf(s, "F", "HBB", { 75: { minor: "T", height: 95 } }),
        { ...scf(s, "F", "HBB"), name: "other-HBB-1F_B02_002.scf" },
      ]);
    await confirmImport("HBB");
    await q("#diagram").waitFor();
    await q("[aria-label=HGVS]").fill("c.20");
    await q("[aria-label=HGVS]").press("Enter");
    await q(".examiner summary").click();
    await q(".examiner .peakZoom").waitFor();
    await q(".examiner button").nth(1).click();
    await q(".examiner p").filter({ hasText: "۴۱" }).waitFor();
    await p.route("**/api/validate", (route) =>
      route.fulfill({ json: { same: true } }),
    );
    await q(".examiner button").last().click();
    await q(".examiner p").filter({ hasText: "Mutalyzer" }).waitFor();
    await q(".baseEditor summary").click();
    const editor = q('[aria-label="Edit base call"]');
    await editor.selectOption("T");
    await q(".baseEditor button").nth(1).click();
    assert.equal(await editor.inputValue(), "");
    await q(".baseEditor button").nth(2).click();
    assert.equal(await editor.inputValue(), "T");
    await q(".baseEditor button").first().click();
    await q('nav [title="مقایسهٔ نمونه‌ها"]').click();
    await q('[aria-label="Add comparison"]').selectOption({ index: 1 });
    await q(".modal .peakZoom").nth(1).waitFor();
    await p.keyboard.press("Escape");
    await q("header button").first().click();
    await q('[aria-label="Project name"]').fill("Demo 41");
    await q(".modal .reviewTool button").first().click();
    await q(".modal").getByText("انجام شد", { exact: true }).waitFor();
    await p.reload();
    await q(".dropArea").waitFor();
    await p.getByText("باز کردن پروژهٔ ذخیره‌شده").click();
    await q(".modal").getByText("باز کردن", { exact: true }).first().click();
    await q("#diagram").waitFor();
    assert.equal(await q(".read").count(), 2);
    await q(".baseEditor summary").click();
    assert.equal(await editor.inputValue(), "T");
    assert.match(await q(".baseEditor summary").innerText(), /★/);
    assert.deepEqual(errors, []);
    console.log(
      "QC, zoom, online validation stub, manual calls, undo/redo, compare, bookmark and project restore OK",
    );
  } finally {
    await browser.close();
  }
})();
