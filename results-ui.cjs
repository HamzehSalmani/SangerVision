const assert = require("node:assert/strict");

module.exports = async function testResults(page) {
  const q = (s) => page.locator(s);
  const sidebar = q(".explorer");
  const variants = sidebar.locator(".suggestedVariants");
  const rows = variants.locator(".variantRow");
  const filter = variants.getByRole("combobox");
  const toolbarButton = page.getByRole("button", {
    name: "واریانت‌های پیشنهادی",
    exact: true,
  });

  await page.setViewportSize({ width: 1366, height: 768 });
  await q(".prefsOpen").click();
  await q(".pilotPrefs").getByRole("button", { name: "کیفیت خوانش" }).click();
  assert.deepEqual(await q(".resultMetrics dd").allTextContents(), [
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
  await q('.modal [title="Close"]').click();
  if (!(await sidebar.isVisible())) await toolbarButton.click();
  await rows.first().waitFor();
  const total = await rows.count();
  assert.ok(total > 0);
  assert.deepEqual(await filter.locator("option").allTextContents(), [
    "همه",
    "پیشنهاد",
    "بررسی",
    "آرتیفکت؟",
    "نامشخص",
  ]);
  assert.equal(await rows.locator(".pill").count(), total);
  assert.equal(await variants.locator("h3 .count").innerText(), String(total));
  assert.equal(await q(".plotScroll .suggestedVariants, .findings").count(), 0);

  await filter.selectOption("Review");
  assert(
    (await rows.locator(".pill").allTextContents()).every(
      (label) => label === "بررسی",
    ),
  );
  assert.equal(
    await variants.locator("h3 .count").innerText(),
    (await rows.count()) + "/" + total,
  );
  await filter.selectOption("All");
  const chosen = rows.locator(".variantHeadline > bdi").first();
  const hgvs = await chosen.innerText();
  await chosen.click();
  await variants.locator('.variantRow[aria-current="true"]').waitFor();
  assert.equal(await q(".positionBtn bdi").innerText(), hgvs);
  assert.ok(await variants.isVisible());

  for (const width of [1440, 1181, 981, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 810 });
    const bounds = await sidebar.boundingBox();
    assert.ok(bounds.x + bounds.width <= width + 1);
    assert.ok(bounds.y + bounds.height <= 810);
    assert.ok(
      await variants.evaluate(
        (element) => element.scrollWidth <= element.clientWidth + 1,
      ),
    );
  }
  await chosen.click();
  await sidebar.waitFor({ state: "hidden" });
  console.log(
    "Single sidebar variant list, filtering, selection and viewport checks OK",
  );
};
