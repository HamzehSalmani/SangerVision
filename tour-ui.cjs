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
    await p.goto(process.env.VISION_TOUR_TEST_URL || "http://127.0.0.1:8763");
    const icons = await q('link[rel="icon"]').evaluateAll((nodes) =>
      nodes.map((n) => n.getAttribute("href")),
    );
    assert.deepEqual(icons, [
      "/static/favicon.png?v=2",
      "/static/favicon.ico?v=2",
    ]);
    for (const src of [...icons, "/favicon.ico"]) {
      const size = await p.evaluate(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }, src);
      assert.equal(size[0], size[1]);
      assert([16, 32, 64].includes(size[0]));
    }
    const next = () => q(".tourCard .primary").click();
    const title = q("#tourTitle");
    await title.waitFor();
    await p.setViewportSize({ width: 320, height: 570 });
    await q(".tourTop button").click();
    assert.match(await title.innerText(), /Welcome/);
    await next();
    await q(".tourActions button").nth(1).click();
    await q(".tourTop button").click();
    for (let j = 0; j < 3; j++) {
      const b = await q(".tourCard").boundingBox();
      assert(b.x >= 0 && b.x + b.width <= 320 && b.y + b.height <= 570);
      await next();
    }
    await p.setViewportSize({ width: 1450, height: 900 });
    await p.reload();
    await q(".navOpen").waitFor();
    assert.equal(await title.count(), 0);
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

    const modal = q(".refDialog");
    await modal.locator('input[type="search"]').fill("HBB");
    await modal.locator(".refChosen").waitFor();
    await modal.locator(".primary").click();
    await title.waitFor();
    const workspaceSteps = [
      ["انتخاب خوانش", ".navReads .readListToggle"],
      ["بررسی مرجع", ".refLaunch"],
      ["خواندن پیک‌ها", ".plotScroll"],
      ["رفتن به جایگاه", ".peakSearch"],
      ["انتخاب حالت نمایش", ".traceModes"],
      ["بررسی جایگاه", ".pilotSummary"],
      ["واریانت‌های پیشنهادی", ".suggestedVariants .variantsHeading"],
      ["گرفتن خروجی", "header .primary"],
    ];
    for (const [i, [label, selector]] of workspaceSteps.entries()) {
      assert.equal(
        await q(".tourTop bdi").innerText(),
        `${i + 1} / ${workspaceSteps.length}`,
      );
      assert.equal(await title.innerText(), label);
      assert.ok(await q(selector).first().isVisible());
      if ([0, 3, 4].includes(i)) {
        const spot = await q(".tourSpot").boundingBox();
        const target = await q(selector).first().boundingBox();
        assert.ok(spot, "Expected a spotlight for " + label);
        assert.ok(
          Math.abs(spot.x - target.x) <= 5 &&
          Math.abs(spot.y - target.y) <= 5,
          "Spotlight is anchored to " + selector,
        );
      }
      await next();
    }
    await q(".prefsOpen").click();
    await q(".prefsTour").click();
    await title.waitFor();
    await q(".tourTop button").click();
    assert.equal(await title.innerText(), "Choose a read");
    await q(".tourTop button").click();
    await p.keyboard.press("Escape");
    await title.waitFor({ state: "detached" });
    await p.reload();
    await q(".navOpen").waitFor();
    assert.equal(await title.count(), 0);
    await q(".replayTour").click();
    await q(".skipTour").click();
    const release = require("./packaging/release.json");
    for (const width of [320, 1450]) {
      await p.setViewportSize({ width, height: 800 });
      await q(".navAbout").click();
      const about = q(".aboutRelease");
      await about.waitFor();
      const details = await about.innerText();
      assert(details.includes("Apache License 2.0") && details.includes("RUO"));
      if (width === 1450)
        assert(
          details.includes(
            "Not intended for clinical diagnosis. All results require independent expert verification.",
          ),
        );
      assert(
        details.includes(release.version) &&
          details.includes(release.developer),
      );
      assert.equal(
        await about.locator("a").first().getAttribute("href"),
        release.github,
      );
      assert.equal(
        await about.locator('a[href^="mailto:"]').count(),
        release.email ? 1 : 0,
      );
      await p.keyboard.press("Escape");
      await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    }
    console.log("About dialog OK");
    assert.deepEqual(errors, []);
    console.log(
      "First-run tour, RTL, language, small viewport, resume, replay, skip and Escape OK",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
