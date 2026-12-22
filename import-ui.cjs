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
    await p.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await p.route("**/api/project", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      for (let n = 0; n <= 500; n++)
        data.refs.push({
          ...data.refs[0],
          gene: "DEMO" + Math.min(n, 499),
          tx: "NM_FAKE" + n,
          key: "hg38_NM_FAKE" + n,
        });
      await route.fulfill({ response, json: data });
    });
    await p.goto("http://127.0.0.1:8763");
    await q(".refLaunch").click();
    await q(".localToggle").waitFor();
    assert.equal(await q(".refGenes button").count(), 8);
    await q(".localToggle").click();
    assert((await q(".refGenes button").count()) >= 500);
    for (const width of [320, 768, 1440]) {
      await p.setViewportSize({ width, height: 720 });
      assert(
        await q(".refGenes").evaluate(
          (el) =>
            el.offsetHeight <= 160 && el.scrollWidth <= el.clientWidth + 1,
        ),
      );
      assert(
        await q(".refFoot .primary").evaluate(
          (el) => el.getBoundingClientRect().bottom <= innerHeight,
        ),
      );
    }
    await q(".localFilter input").fill("demo499");
    await q(".refGenes button").click();
    await q(".localGroup summary").waitFor();
    assert.equal(await q(".localGroup .refRow").count(), 2);
    assert(await q(".refFoot .primary").isDisabled());
    await q(".localGroup .refRow").last().click();
    assert(await q(".refFoot .primary").isEnabled());
    await p.keyboard.press("Escape");
    await p.unroute("**/api/project");
    await p.reload();
    console.log(
      "500 local genes, compact list, filtering and transcript choice OK",
    );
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
    const input = q("input[type=file]").first();
    const gene = q('[aria-label="Gene or transcript"]');
    const open = q(".refFoot .primary");
    const longName =
      "Synthetic_" + "sample_".repeat(14) + "KRAS-1F_A02_002.scf";
    const f = { ...scf(s, "F", "HBB"), name: longName };
    await input.setInputFiles(f);
    assert.equal(await gene.inputValue(), "");
    assert.equal(await q(".refFiles bdi").textContent(), longName);
    assert(await open.isDisabled());
    await p.setViewportSize({ width: 320, height: 660 });
    assert(
      await q(".refFiles").evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
    await p.setViewportSize({ width: 1200, height: 800 });
    await q('[data-kind="auto"]').click();
    await open.click();
    await q(".refLaunch").filter({ hasText: "HBB" }).waitFor();
    await q(".refAlert").waitFor();
    await input.setInputFiles([f, scf(s, "R", "KRAS")]);
    assert.equal(await gene.inputValue(), "");
    assert.equal(await q(".refFiles bdi").count(), 2);
    assert(await open.isDisabled());
    await p.keyboard.press("Escape");
    let requests = [];
    await p.route("**/api/reference", async (route) => {
      requests.push(route.request().postDataJSON());
      return route.fulfill({
        status: 400,
        json: { detail: "Reference service unavailable" },
      });
    });
    const missing = scf("ACGT".repeat(45), "F", "BRCA1");
    await input.setInputFiles(missing);
    assert.equal(await gene.inputValue(), "");
    await q('[data-kind="auto"]').click();
    await open.click();
    await q(".refAlert").filter({ hasText: "محلی" }).click();
    assert.equal(await gene.inputValue(), "");
    assert.equal(await q(".refFiles bdi").textContent(), missing.name);
    await gene.fill("BRCA1");
    assert.equal(requests.length, 0);
    await q(".refFetch button").click();
    await q(".refFoot [role=status]")
      .filter({ hasText: "دریافت مرجع ممکن نشد" })
      .waitFor();
    assert.deepEqual(requests, [{ term: "BRCA1", build: "hg38", save: true }]);
    await p.unroute("**/api/reference");
    await p.route("**/api/reference", (route) =>
      route.fulfill({
        status: 409,
        json: {
          detail: "Choose a gene",
          suggestions: [1, 2, 3, 4].map((n) => ({
            gene: "FRMPD" + n,
            tx: "NM_DEMO" + n,
            chrom: "chrX",
          })),
        },
      }),
    );
    await gene.fill("frmpd");
    await q(".refFetch button").click();
    await q(".geneChoices button").first().waitFor();
    assert.equal(await q(".geneChoices button").count(), 4);
    await q(".geneChoices button").nth(2).click();
    assert.equal(await gene.inputValue(), "FRMPD3");
    await q(".refFetch button").filter({ hasText: "FRMPD3" }).waitFor();
    await p.keyboard.press("Escape");
    await input.setInputFiles(f);
    await gene.fill("HBB");
    await open.click();
    await q(".refLaunch").filter({ hasText: "HBB" }).waitFor();
    await q(".refAlert").waitFor({ state: "detached" });
    const reverse = {
      ...scf(ref.dna.slice(i - 75, i + 76), "R", "HBB"),
      name: "another-name.scf",
    };
    await q(".pairAction").click();
    const pickMate = q(".pairing input");
    await pickMate.setInputFiles(f);
    await q(".pairing [role=alert]").waitFor();
    await pickMate.setInputFiles(reverse);
    await q(".pairStats").waitFor();
    for (const width of [320, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      assert(
        await q(".modal").evaluate(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      );
    }
    await p.keyboard.press("Escape");
    assert.equal(await q(".read").count(), 2);
    await q(".pairAction").click();
    await pickMate.setInputFiles(reverse);
    await q(".pairing .primary").click();
    await q(".mateFile .filename").filter({ hasText: reverse.name }).waitFor();
    assert.equal(await q(".read").count(), 3);
    await q(".read").filter({ hasText: reverse.name }).click();
    await q(".mateFile .filename").filter({ hasText: longName }).waitFor();
    await q(".pairAction").click();
    await q(".pairing button").click();
    await q(".mateFile .filename").waitFor({ state: "detached" });
    await q(".pairAction").click();
    await q(".pairing select").selectOption({ index: 1 });
    await q(".pairing .primary").click();
    await q(".mateFile .filename").filter({ hasText: longName }).waitFor();
    console.log(
      "Late pairing, cancel, responsive preview, unlink and relink OK",
    );
    // Hide one bundled reference until the download button is clicked.
    await p.unroute("**/api/reference");
    let restored = false;
    await p.route("**/api/project", async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      if (!restored) data.refs = data.refs.filter((r) => r.gene !== "HBB");
      await route.fulfill({ response, json: data });
    });
    await p.route("**/api/reference", async (route) => {
      assert.deepEqual(route.request().postDataJSON(), {
        term: "HBB",
        build: "hg38",
        save: true,
      });
      restored = true;
      await route.continue();
    });
    await p.reload();
    await q(".dropArea").waitFor();
    await input.setInputFiles(f);
    await gene.fill("HBB");
    await q(".refFetch button").click();
    await q(".refLaunch").filter({ hasText: "HBB" }).waitFor();
    await q(".refAlert").waitFor({ state: "detached" });
    assert(restored);
    assert.deepEqual(errors, []);
    console.log(
      "Filename visibility, wrong label ignored for alignment, mixed batches, auto recovery, privacy and offline error OK",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
