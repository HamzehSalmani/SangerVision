const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const assert = require("node:assert/strict");
    const p = await browser.newPage({ viewport: { width: 1440, height: 890 } });
    p.setDefaultTimeout(4300);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    const q = (s) => p.locator(s),
      click = (s) => q(s).click();
    const mode = (k) => click('[data-kind="' + k + '"]');
    const open = () => click(".refLaunch");
    const apply = () => click(".refFoot .primary");
    const button = (s) =>
      p.getByRole("button", { name: s, exact: true }).click();
    const search = (s) => q(".refQuery input").fill(s);
    const selectGene = async (gene) => {
      await search(gene);
      await click(".refResults button");
    };
    const fits = async (width) => {
      await p.setViewportSize({ width, height: width > 560 ? 860 : 660 });
      const over = await q(
        ".refDialog,.refBody,.refFoot,.refHead,.refTabs,.refRow,.refPair,.refTarget,.refLine",
      ).evaluateAll((xs) =>
        xs
          .filter((e) => e.scrollWidth > e.clientWidth + 2)
          .map((e) => e.className),
      );
      assert.deepEqual(over, [], "overflow at " + width + " " + over.join(","));
    };
    const screenshot = async (name) => {
      await p.evaluate(() => document.fonts.ready);
      await q(".refDialog").screenshot({
        path: "/private/tmp/sv-" + name + ".png",
      });
    };
    await p.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await p.goto("http://127.0.0.1:8763");
    await open();
    await q(".refGenes button").first().waitFor();
    await screenshot("auto");
    await q(".refDialog select").selectOption("hg19");
    assert(await q(".refFoot .primary").isDisabled());
    await q(".refDialog select").selectOption("hg38");
    await mode("single");
    await fits(320);
    await fits(768);
    await search("NM_000518.5");
    await q(".refChosen").filter({ hasText: "کل ژن" }).waitFor();
    assert(await q(".refFoot .primary").isEnabled());
    await fits(320);
    await screenshot("whole-small");
    await fits(768);
    await screenshot("single");
    await search("MISSING");
    assert(await q(".refFoot .primary").isDisabled());
    await p.route("**/api/reference", (route) =>
      route.fulfill({
        status: 400,
        json: { detail: "Reference service unavailable" },
      }),
    );
    await click(".refFetch button");
    await q(".refFoot [role=status]")
      .filter({ hasText: "دریافت مرجع ممکن نشد" })
      .waitFor();
    await p.unroute("**/api/reference");
    await p.route("**/api/reference", async (route) => {
      await new Promise((r) => setTimeout(r, 650));
      await route.abort().catch(() => {});
    });
    const pendingRequest = p.waitForRequest((req) =>
      req.url().endsWith("/api/reference"),
    );
    await click(".refFetch button");
    await pendingRequest;
    await button("توقف انتظار");
    await p.unroute("**/api/reference");
    await click(".refSearch summary");
    await q("textarea[aria-label=FASTA]").fill("ACGT");
    await button("افزودن توالی");
    await q(".refFoot [role=status]").filter({ hasText: /۲۰/ }).waitFor();
    await q("textarea[aria-label=FASTA]").fill("ACGT".repeat(10));
    await button("افزودن توالی");
    await q(".refChosen").filter({ hasText: "CUSTOM" }).waitFor();
    await apply();
    assert.match(await q(".refLaunch").innerText(), /CUSTOM/);
    await open();
    await search("hbb");
    await apply();
    assert.match(await q(".refLaunch").innerText(), /کل ژن.*HBB/);
    await open();
    await mode("panel");
    await click(".panelItem .refRow >> nth=0");
    await fits(320);
    await screenshot("panel");
    await fits(1024);
    await button("پنل جدید");
    await q('[aria-label="Panel name"]').fill("Local demo");
    await selectGene("HBB");
    const exons = q('[aria-label="Exons HBB"]');
    await exons.fill("۴");
    assert(await q(".refFoot .primary").isDisabled());
    await exons.fill("۱، ۲");
    await button("ثبت جفت‌پرایمر آزمایشگاه");
    for (const [i, x] of ["Pair A", "Lab F", "Lab R"].entries())
      await q(".refPair input").nth(i).fill(x);
    await fits(320);
    await fits(1440);
    await screenshot("edit");
    await apply();
    await q(".panelItem .refRow[aria-pressed=true]")
      .filter({ hasText: "Local demo" })
      .waitFor();
    await apply();
    const fs = require("node:fs"),
      z = require("node:zlib");
    const ref = JSON.parse(
      z.gunzipSync(fs.readFileSync("refs/hg38_NM_000518.5.json.gz")),
    );
    const scf = require("./scf-fixture.cjs");
    const input = (i) => ({
      ...scf(ref.dna.slice(-1450 - i, -1250), "F", "HBB"),
      name: "demo-HBB-1F_A0" + i + "_001.scf",
    });
    await q("input[type=file]")
      .first()
      .setInputFiles([input(1), input(2)]);
    await click(".coverageLink");
    await q(".targetCoverage")
      .getByText(/Pair A/)
      .waitFor();
    await q(".targetCoverage button:enabled").first().click();
    await click('[title="تحلیل گروهی"]');
    await button("تحلیل 2");
    const [download, excel] = await Promise.all([
      p.waitForEvent("download"),
      p.waitForRequest("**/api/excel"),
      button("Excel · 2"),
    ]);
    assert.equal(excel.postDataJSON().Targets.length, 5);
    assert.equal(download.suggestedFilename(), "batch-review.xlsx");
    await p.keyboard.press("Escape");
    assert.match(await q(".refLaunch").innerText(), /Local demo/);
    await open();
    await mode("single");
    await q(".refChosen").filter({ hasText: "کل ژن" }).waitFor();
    assert.equal(await q(".refTarget").count(), 0);
    const [request] = await Promise.all([
      p.waitForRequest("**/api/choose"),
      apply(),
    ]);
    assert.deepEqual(request.postDataJSON().choice, {
      kind: "single",
      ref: "hg38_NM_000518.5",
      build: "hg38",
    });
    await q(".refLaunch").filter({ hasText: "کل ژن" }).waitFor();
    assert.equal(await q(".coverageLink").count(), 0);
    await open();
    await mode("auto");
    await q('[aria-label="Apply to"]').selectOption("batch");
    const assign = async () => {
      let [req] = await Promise.all([
        p.waitForRequest("**/api/choose"),
        apply(),
      ]);
      await q(".refDialog").waitFor({ state: "detached" });
      await q("#diagram").waitFor();
      return req.postDataJSON().ids.length;
    };
    assert.equal(await assign(), 2);
    assert.equal(await q(".coverageLink").count(), 0);
    await open();
    await mode("single");
    await selectGene("HBB");
    assert.equal(await assign(), 1);
    await open();
    await mode("panel");
    await q(".panelItem .refRow").filter({ hasText: "RAS" }).click();
    await q('[aria-label="Apply to"]').selectOption("all");
    assert.equal(await assign(), 2);
    await q(".refAlert").waitFor();
    await click(".refAlert");
    await mode("auto");
    await q('[aria-label="Apply to"]').selectOption("all");
    assert.equal(await assign(), 2);
    await q(".refAlert").waitFor({ state: "detached" });
    await p.reload();
    await q(".navOpen").waitFor();
    await click('.languageSwitch button[aria-pressed="false"]');
    await click("[title=Theme]");
    await open();
    await mode("panel");
    await button("Edit");
    await q('[aria-label="Panel name"]').fill("Edited demo");
    await apply();
    await q(".panelItem").filter({ hasText: "Edited demo" }).waitFor();
    await fits(768);
    await screenshot("dark");
    p.once("dialog", (d) => d.accept());
    await button("Delete");
    await q(".panelItem")
      .filter({ hasText: "Edited demo" })
      .waitFor({ state: "detached" });
    await p.getByRole("button", { name: "Customize" }).first().click();
    await q('[aria-label="Panel name"]').fill("Clone");
    await apply();
    await q(".panelItem").filter({ hasText: "Clone" }).waitFor();
    await p.keyboard.press("Escape");
    await q(".refDialog").waitFor({ state: "detached" });
    assert.equal(await q(".read").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "Reference modes, local panel editing, scopes, coverage, mobile, RTL and dark UI OK",
    );
  } finally {
    await browser.close();
  }
})();
