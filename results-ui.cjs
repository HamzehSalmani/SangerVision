const assert = require("node:assert/strict");
module.exports = async function testResults(page) {
  const q = (s) => page.locator(s);
  const card = q(".findings"),
    grip = q(".divider");
  const size = async () => Math.round((await card.boundingBox()).height);
  const snapshot = async (name) =>
    card.screenshot({ path: "/private/tmp/results-" + name + ".png" });
  const position = async () => q(".positionBtn").innerText();
  const before = await position();
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "/private/tmp/results-main.png" });
  await q("#tab-QC").click();
  await snapshot("quality");
  assert.deepEqual(await card.locator("dd").allTextContents(), [
    "151",
    "97.4%",
    "2",
    "2",
    "0",
    "1",
    "—",
    "—",
  ]);
  await q(".qualityReport summary").click();
  assert.match(await q(".qualityReport").innerText(), /VAF/);
  await q("#tab-QC").focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(await q("#tab-Coverage").getAttribute("aria-selected"), "true");
  await q("#tab-History").click();
  assert.match(await card.innerText(), /هنوز بازبینی/);
  await q("#tab-Variants").click();
  const h = await size();
  const box = await grip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y - 72, { steps: 6 });
  await page.mouse.up();
  assert.ok(Math.abs((await size()) - h - 80) <= 1);
  await grip.press("ArrowUp");
  assert.ok(Math.abs((await size()) - h - 112) <= 1);
  await grip.dblclick();
  assert.equal(await size(), h);
  await q(".resultButtons button").last().click();
  assert.ok((await size()) < h);
  await q("#tab-QC").click();
  assert.ok(await q(".resultMetrics").isVisible());
  await q("#tab-Variants").click();
  await q("select[aria-label=Status]").selectOption("Review");
  await q(".resultButtons button").first().click();
  assert.ok((await size()) > h + 150);
  await snapshot("expanded");
  await page.keyboard.press("Escape");
  assert.equal(await size(), h);
  assert.equal(await position(), before);
  assert.equal(await q("select[aria-label=Status]").inputValue(), "Review");
  await q(".resultButtons button").first().click();
  await q(".findings tbody button").first().click();
  assert.equal(await size(), h);
  assert.notEqual(await position(), before);
  assert.equal(await q(".findings tr.now").count(), 1);
  await q("select[aria-label=Status]").selectOption("All");
  await q('[title="تغییر تم"]').click();
  for (const width of [
    1440, 1280, 1181, 1150, 1090, 1024, 981, 768, 390, 320,
  ]) {
    await page.setViewportSize({ width, height: 810 });
    if (width === 768) await q('.explorer [title="Close"]').click();
    if (width === 390) await page.keyboard.press("Escape");
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    const dimensions = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          ".findings,.resultBar,.resultTabs,.findings .scroll,.analysisMain",
        ),
      ].map((el) => [el.className, el.clientWidth, el.scrollWidth]),
    );
    if ([1440, 1024, 320].includes(width)) await snapshot(width);
    const b = await card.boundingBox();
    assert.ok(b.y + b.height <= 810);
    assert.ok(
      dimensions.every(([, w, s]) => w + 1 >= s),
      width + " " + JSON.stringify(dimensions),
    );
  }
  console.log(
    "Results tabs, resizing, restore, filters, selection, navigation and viewport checks OK",
  );
};
