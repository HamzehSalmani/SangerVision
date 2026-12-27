const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    p.setDefaultTimeout(9000);
    let errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("console", (e) => {
      if (e.type() === "error") console.log(e.text().slice(0, 160));
    });
    const confirmImport = async (gene) => {
      const modal = p.locator(".refDialog");
      if (gene) await modal.locator('input[type="search"]').fill(gene);
      else await modal.locator('[data-kind="auto"]').click();
      await modal.locator("button.primary").click();
    };
    await p.addInitScript(() => localStorage.setItem("sv-tour-v1", "done"));
    await p.goto("http://127.0.0.1:" + (process.env.PORT || 8741));
    await p.locator(".navOpen").waitFor();
    if (!process.env.PORT) {
      console.log("empty start OK");
      return;
    }
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles("../Seq_1405-09-28-Seq.rar");
    await confirmImport();
    await p.locator("#diagram").waitFor();
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({
      mask: [p.locator(".filename")],
      path: "/private/tmp/sv.png",
    });
    await p.locator(".read").filter({ hasText: "KRAS-2F" }).first().click();
    await p.locator("#diagram").waitFor();
    await p.locator("[aria-label=HGVS]").fill("NM_004985.5:c.35G>A");
    await p.locator("[aria-label=HGVS]").press("Enter");
    await p.getByText("p.(Gly12Asp)", { exact: true }).first().waitFor();
    console.log("KRAS ok");
    await p.locator(".trace svg").click({ position: { x: 112, y: 100 } });
    await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    await p.locator("[title=Theme]").click();
    await p.screenshot({
      mask: [p.locator(".filename")],
      path: "/private/tmp/svd.png",
    });
    for (let width of [1280, 1024, 768, 320]) {
      await p.setViewportSize({ width, height: 810 });
      console.log(
        width,
        await p.locator("main").evaluate((e) => [e.clientWidth, e.scrollWidth]),
      );
    }
    if (errors.length) throw Error(errors.join(" "));
  } finally {
    await browser.close();
  }
})();
