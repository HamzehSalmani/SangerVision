const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const assert = require("node:assert/strict");
    const fs = require("node:fs"),
      z = require("node:zlib");
    const page = await browser.newPage({
      viewport: { width: 1440, height: 940 },
    });
    page.setDefaultTimeout(4800);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const q = (s) => page.locator(s);
    // Construct an independent SCF control from the genomic file, not the aligned output.
    const ref = JSON.parse(
      z.gunzipSync(fs.readFileSync("refs/hg38_NM_004985.5.json.gz")),
    );
    const pos = 25245350 - 1 - ref.offset;
    const rc = (s) =>
      Array.from(s, (b) => ({ A: "T", C: "G", G: "C", T: "A" })[b])
        .reverse()
        .join("");
    assert.equal(ref.strand, "-");
    assert.equal(ref.dna[pos], "C");
    const reverse = ref.dna.slice(pos - 75, pos + 76);
    const original = rc(reverse);
    assert.equal(original[75], "G");
    const changed = original.slice(0, 75) + "A" + original.slice(76);
    const scf = require("./scf-fixture.cjs");
    const confirmImport = async (gene) => {
      const modal = page.locator(".refDialog");
      if (gene) await modal.locator('input[type="search"]').fill(gene);
      else await modal.locator('[data-kind="auto"]').click();
      await modal.locator("button.primary").click();
    };
    await page.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await page.goto("http://127.0.0.1:8763");
    const info = page.waitForResponse(
      (r) => r.url().endsWith("/api/inspect") && r.ok(),
    );
    await q("input[type=file]")
      .first()
      .setInputFiles([
        scf(changed, "F"),
        scf(reverse, "R", "KRAS", { 75: { q: 28 } }),
      ]);
    await confirmImport();
    const data = await (await info).json();
    assert.equal(data.ref.key, "hg38_NM_004985.5");
    assert.equal(data.cols.map((c) => c.base).join(""), original);
    assert.equal(data.cols.map((c) => c.one.b).join(""), changed);
    assert.equal(data.cols.map((c) => c.two.b).join(""), original);
    await q("#diagram").waitFor();
    await q("[aria-label=HGVS]").fill("c.35");
    await q("[aria-label=HGVS]").press("Enter");
    assert.equal(data.mode, "RAS");
    await q(".zygosity").getByText("الگوی پیک", { exact: true }).waitFor();
    assert.match(await q(".zygosity").innerText(), /ALT\/REF/);
    assert.doesNotMatch(await q(".zygosity").innerText(), /هموزیگوت|هتروزیگوت/);
    assert.match(await q(".foot").innerText(), /2F Q37 · 2R Q28/);
    await q(".peakDetails summary").click();
    assert.equal(await q(".peakDetails .meter").count(), 8);
    await q(".peakDetails summary").click();
    await q(".prefsOpen").click();
    await q(".pilotPrefs").getByRole("button", { name: "کیفیت خوانش" }).click();
    assert.deepEqual(
      (await q(".resultMetrics dd").allTextContents()).slice(-2),
      ["151", "1"],
    );
    await q('.modal [title="Close"]').click();
    const offset = Number(await q(".trace").getAttribute("data-start"));
    // Track height is responsive. Verify both physical order and content.
    let previousY = -1;
    const bounds = await q("#diagram").boundingBox();
    for (const [row, expected] of [
      ["ref", original],
      ["one", changed],
      ["two", original],
    ]) {
      const labels = q('#diagram [data-row="' + row + '"] text');
      const rect = await labels.first().boundingBox();
      assert.ok(
        rect.y > previousY && rect.y + rect.height <= bounds.y + bounds.height,
      );
      previousY = rect.y;
      const letters = (await labels.allTextContents()).join("");
      assert.equal(letters, expected.slice(offset, offset + 31));
    }
    console.log(
      "Independent KRAS c.35 check: genomic C, oriented REF G, current A, opposite G. All 31 visible columns and 151 aligned bases match.",
    );
    await q("#diagram").screenshot({ path: "/private/tmp/sv-row-proof.png" });
    const labels = () => q("#diagram [data-label] text").allTextContents();
    assert.deepEqual(await labels(), ["REF", "Sample", "Mate"]);
    const differences = () =>
      q("#diagram [data-difference=true] text").allTextContents();
    assert.deepEqual(await differences(), ["G", "A"]);
    assert.equal(
      await q("#diagram [data-row=two][data-difference]").count(),
      0,
    );
    const selected = q("#diagram [fill='#28bfa3']");
    const selX = await selected.getAttribute("x");
    await q("[data-label=Sample]").click();
    assert.equal(await selected.getAttribute("x"), selX);
    const checkX = async () => {
      const a = await q(
        "#diagram [data-row=ref][data-difference] text",
      ).getAttribute("x");
      const b = await q(
        "#diagram [data-row=one][data-difference] text",
      ).getAttribute("x");
      assert.equal(a, b);
    };
    await page.locator('[title="تغییر تم"]').click();
    for (const width of [1440, 1024, 768, 320]) {
      if (width === 768) await q('.tools [title="واریانت‌های پیشنهادی"]').click();
      await page.setViewportSize({ width, height: 940 });
      if (width === 320) await page.keyboard.press("Escape");
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      await checkX();
      await q("#diagram").screenshot({
        path: "/private/tmp/sv-trace-" + width + ".png",
      });
    }
    await page.setViewportSize({ width: 1440, height: 940 });
    await q(".read").filter({ hasText: "demo-KRAS-2R" }).click();
    await q("#diagram [data-row=two][data-difference]").waitFor();
    assert.deepEqual(await differences(), ["G", "A"]);
    assert.equal(
      await q("#diagram [data-row=one][data-difference]").count(),
      0,
    );
    await page.getByRole("button", { name: "خوانش اصلی", exact: true }).click();
    await q("#diagram").waitFor();
    await q("[data-label=REF]").waitFor({ state: "detached" });
    assert.deepEqual(await labels(), ["Sample"]);
    assert.deepEqual(await differences(), []);
    assert.equal(await q("#diagram [data-row=ref]").count(), 0);
    assert.equal(
      (await q("[data-row=one] text").allTextContents()).join(""),
      reverse.slice(60, 91),
    );
    console.log(
      "Sample, Mate, raw reverse, click protection, narrow screens, dark theme and REF highlights OK",
    );
    await page.reload();
    await q(".navOpen").waitFor();
    const hbb = JSON.parse(
      z.gunzipSync(fs.readFileSync("refs/hg38_NM_000518.5.json.gz")),
    );
    const center = 5227002 - 1 - hbb.offset;
    const wt = rc(hbb.dna.slice(center - 75, center + 76));
    assert.equal(wt[75], "A");
    const sample = wt.slice(0, 75) + "T" + wt.slice(76);
    const secondary = (i, height) => ({
      minor: wt[i] === "C" ? "T" : "C",
      height,
    });
    const result = page.waitForResponse(
      (r) => r.url().endsWith("/api/inspect") && r.ok(),
    );
    await q("input[type=file]")
      .first()
      .setInputFiles([
        scf(sample, "F", "HBB", {
          85: secondary(85, 100),
          95: secondary(95, 29),
          105: { q: 9 },
          112: { q: 20 },
          113: { q: 29 },
          114: { q: 30 },
          115: { q: 19 },
        }),
      ]);
    await confirmImport();
    const analyzed = await (await result).json();
    assert.equal(analyzed.mode, "HBB");
    assert.equal(analyzed.variants.length, 3);
    await q("#diagram").waitFor();
    for (const [position, expected] of [
      [20, "هموزیگوت احتمالی ALT"],
      [25, "هموزیگوت احتمالی REF"],
      [30, "هتروزیگوت احتمالی"],
      [40, "سیگنال ضعیف ALT"],
      [50, "کیفیت این باز کافی نیست."],
    ]) {
      await q("[aria-label=HGVS]").fill("c." + position);
      await q("[aria-label=HGVS]").press("Enter");
      const box = q(".zygosity");
      await box.getByText(expected).waitFor();
      assert.match(await box.innerText(), /تک‌جهت/);
      assert.equal(await box.locator(".direction").count(), 1);
      if (position === 30) {
        const settings = () => q(".tools [title='تنظیم خوانش']").click();
        await settings();
        const slider = q("[aria-label='Peak threshold']");
        assert.equal(await slider.inputValue(), "35");
        await slider.fill("70");
        await page.getByText("غربال دوباره", { exact: true }).click();
        await box.getByText("مرزی", { exact: true }).waitFor();
        assert.match(await box.innerText(), /70%/);
        assert.equal(await q(".titleline strong").innerText(), "c.30");
        await settings();
        await q(".modal button")
          .filter({ hasText: /پیش‌فرض.*35/ })
          .click();
        await box.getByText(expected).waitFor();
      }
      await box.screenshot({ path: "/private/tmp/sv-z" + position + ".png" });
    }
    console.log(
      "Somatic peak pattern, HBB single-read HOM REF/ALT, HET, weak ALT and low-quality explanation OK",
    );
    await require("./results-ui.cjs")(page);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
