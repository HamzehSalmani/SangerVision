const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const assert = require("node:assert/strict"),
      { execFileSync } = require("node:child_process");
    const p = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    p.setDefaultTimeout(5800);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    const q = (s) => p.locator(s);
    const click = (s) => q(s).click();
    const archive = "../Seq_1405-09-23-Seq.rar";
    const member = execFileSync("bsdtar", ["-tf", archive], {
      encoding: "utf8",
    })
      .split("\n")
      .find((x) => x.endsWith("HBB-1F_E09_001.ab1"));
    const name = "control-HBB-1F_E09_001.ab1";
    const confirmImport = async (gene) => {
      const modal = p.locator(".refDialog");
      if (gene) await modal.locator('input[type="search"]').fill(gene);
      else await modal.locator('[data-kind="auto"]').click();
      await modal.locator("button.primary").click();
    };
    await p.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await p.goto("http://127.0.0.1:8763");
    const reqs = [];
    await p.route("**/api/annotation", (route) => {
      reqs.push(route.request().postDataJSON());
      return route.fulfill({
        json: {
          found: true,
          clinvar: ["123"],
          significance: ["Test annotation"],
          dbsnp: [],
          exome: ["0"],
          genome: [],
          date: "2026-01-01",
        },
      });
    });
    await q("input[type=file]")
      .first()
      .setInputFiles({
        name,
        mimeType: "application/octet-stream",
        buffer: execFileSync("bsdtar", ["-xOf", archive, "--", member]),
      });

    await confirmImport();
    await click(".reconstruction summary");
    assert.equal(await q(".reconstruction code").count(), 2);

    assert.equal(reqs.length, 0);
    await click(".inspector .reviewTool button");
    await q(".annotationRow").filter({ hasText: "Test annotation" }).waitFor();
    const g = "NC_000011.10:g.5226798_5226822del",
      ref = "hg38_NM_000518.5";
    assert.deepEqual(reqs, [{ ref, g }]);
    const lookup = q(".variantLookup");
    assert.equal(
      await lookup.getByText("اطلاعات موجود نیست", { exact: true }).count(),
      2,
    );
    assert.match(await lookup.innerText(), /\b0\b/);
    assert.doesNotMatch(await lookup.innerText(), /myvariant|—/i);
    await lookup.locator("button").click();
    await lookup.locator("button").click();
    assert.equal(reqs.length, 1);
    for (const [query, response] of [
      ["c.20A>T", { found: false }],
      ["c.20A>C", { found: true, dbsnp: ["—"], exome: [] }],
    ]) {
      await p.route(
        "**/api/annotation",
        (route) => route.fulfill({ json: response }),
        { times: 1 },
      );
      await q("[aria-label=HGVS]").fill(query);
      await q("[aria-label=HGVS]").press("Enter");
      await q(".names")
        .getByText("NM_000518.5:" + query, { exact: true })
        .waitFor();
      await lookup.locator("button").click();
      await lookup.getByText("اطلاعات موجود نیست", { exact: true }).waitFor();
      assert.equal(await lookup.locator(".annotationRow").count(), 0);
    }
    await q("[aria-label=HGVS]").fill("c.93-22_95del");
    await q("[aria-label=HGVS]").press("Enter");
    await q(".reconstruction").waitFor();
    await click('[title="تحلیل گروهی"]');
    await click(".controls summary");
    await q(".controls input").setInputFiles({
      name: "controls.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "File,Reference,GenomicHGVS,Expected\n" +
          name +
          "," +
          ref +
          "," +
          g +
          ",present\n",
      ),
    });
    await click(".controls .primary");
    await q(".controls strong").filter({ hasText: "منطبق 1" }).waitFor();
    await p.keyboard.press("Escape");
    await click("header .primary");
    await q('.builder [aria-label="code"]').fill("Control 01");
    await q('.builder [aria-label="reviewer"]').fill("Reviewer A");
    await q(".builder textarea").fill("Sample review");
    await q(".builder select").selectOption("all");
    await q(".builder .reportPage").screenshot({
      path: "/private/tmp/sv-report.png",
    });
    for (const width of [320, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 820 });
      assert(
        await q(".modal").evaluate(
          (el) => el.clientWidth >= el.scrollWidth - 1,
        ),
        "report overflow " + width,
      );
    }
    await p.emulateMedia({ media: "print" });
    assert.equal(await q(".workspace").isVisible(), false);
    const page = await q(".print").innerText();
    assert.match(page, /Control 01/);
    assert.match(page, /Sample review/);
    assert(!page.includes(name));
    const pdf = await p.pdf({ format: "A4" });
    assert(pdf.length > 3000);
    await p.emulateMedia({ media: "screen" });
    await p.keyboard.press("Escape");
    await p.reload();
    await q(".dropArea").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "Review report, PDF, mixed preview, explicit annotation and local control comparison OK",
    );
  } finally {
    await browser.close();
  }
})();
