const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({
    executablePath:
      process.env.HOME +
      "/Library/Caches/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-mac-arm64/chrome-headless-shell",
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1350, height: 860 },
      acceptDownloads: true,
    });
    p.setDefaultTimeout(8000);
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
    await p.goto("http://127.0.0.1:8763");
    const assert = require("node:assert/strict");
    async function checkEmpty() {
      await p.locator(".navOpen").waitFor();
      assert.equal(await p.locator(".read, #diagram").count(), 0);
      assert.match(
        await p.locator("footer").innerText(),
        (await p.locator("html").getAttribute("lang")) === "fa"
          ? /0 خوانش · 0 بازبینی/
          : /0 reads · 0 reviews/,
      );
    }
    const openArchive = async (day) => {
      const [chooser] = await Promise.all([
        p.waitForEvent("filechooser"),
        p.locator(".navOpen").click(),
      ]);
      await Promise.all([
        p.waitForResponse((r) => r.url().endsWith("/api/inspect") && r.ok()),
        chooser
          .setFiles("../Seq_1405-09-" + day + "-Seq.rar")
          .then(() => confirmImport()),
      ]);
      await p.locator("#diagram").waitFor();
    };
    await checkEmpty();
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: "/private/tmp/sv-start.png" });
    await openArchive(23);
    const activeFile = p.locator(".tools h2 .filename");
    const selectedFile = p.locator(".read.selected .filename");
    assert.match(await selectedFile.innerText(), /\.ab1$/i);
    assert.equal(await activeFile.innerText(), await selectedFile.innerText());
    assert.match(await p.locator(".mateFile .filename").innerText(), /\.ab1$/i);
    console.log("empty start and manual open OK");
    await p.locator(".explorer .suggestedVariants").waitFor();
    await p.locator(".zygosity").waitFor();
    const svg = p.locator("#diagram");
    const box = await svg.boundingBox();
    const positions = await svg
      .locator('[data-row="ref"] text')
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const r = node.getBoundingClientRect();
          return r.x + r.width / 2;
        }),
      );
    assert.equal(positions.length, 31);
    const x = (j) => positions[j];
    const y = box.y + 105;
    await p.mouse.move(x(7), y);
    await p.mouse.down();
    await p.mouse.move(x(10), y, { steps: 8 });
    await p.mouse.up();
    assert.equal((await p.locator(".choice .selection").innerText()).length, 4);
    await p.locator('[aria-label="Change"]').selectOption("Deletion");
    await p.locator(".names bdi").first().waitFor();
    assert.match(await p.locator(".names bdi").first().innerText(), /del/);
    const selected = await p.locator(".titleline strong").innerText();
    const hgvs = await p.locator(".names bdi").allTextContents();
    const note = p.locator('[aria-label="Review note"]');
    await note.fill("keep this range");
    async function sameRange() {
      assert.equal(await p.locator(".titleline strong").innerText(), selected);
      assert.equal(
        await p.locator('[aria-label="Change"]').inputValue(),
        "Deletion",
      );
      assert.deepEqual(await p.locator(".names bdi").allTextContents(), hgvs);
      assert.equal(await note.inputValue(), "keep this range");
    }
    async function dragTrace(from, to) {
      await p.mouse.move(x(from), y);
      await p.mouse.down();
      await p.mouse.move(x(to), y, { steps: 6 });
      await p.mouse.up();
    }
    const viewStart = async () =>
      Number(await p.locator(".trace").getAttribute("data-start"));
    const start = await viewStart();
    const hand = p.getByTitle("جابه‌جایی نمودار", { exact: true });
    await hand.click();
    await dragTrace(22, 17);
    await sameRange();
    assert.equal(await viewStart(), start + 5);
    await hand.click();
    await p.keyboard.down("Alt");
    await dragTrace(17, 22);
    await p.keyboard.up("Alt");
    assert.equal(await viewStart(), start);
    await dragTrace(8, 5);
    assert.equal(await viewStart(), start + 3);
    await sameRange();
    await p.mouse.move(x(12), y);
    await p.mouse.wheel(140, 0);
    await p.waitForFunction(
      (old) => Number(document.querySelector(".trace").dataset.start) > old,
      start + 3,
    );
    await sameRange();
    const beforeKey = await viewStart();
    await p.keyboard.press("ArrowRight");
    assert.equal(await viewStart(), beforeKey + 1);
    await p.locator(".overview button").first().click();
    assert.equal(await viewStart(), beforeKey);
    await sameRange();
    const quality = p.locator(".quality");
    const qBox = await quality.boundingBox();
    await quality.click({ position: { x: qBox.width - 1, y: 10 } });
    await sameRange();
    assert.equal(await svg.locator('[fill="#28bfa3"]').count(), 0);
    await p.getByTitle("بزرگ‌نمایی", { exact: true }).click();
    await p.getByTitle("کوچک‌نمایی", { exact: true }).click();
    await sameRange();
    await p.locator(".positionBtn").click();
    assert.equal(await svg.locator('[fill="#28bfa3"]').count(), 4);
    await sameRange();
    await note.fill("");
    console.log(
      "selection, HGVS and note preserved across panning, scrolling, zoom and return",
    );
    await p.mouse.click(x(7), y);
    assert.equal(await p.locator(".basepick button").count(), 4);
    const alternative = p.locator(".basepick button:enabled").first();
    await alternative.click();
    await p.locator(".names bdi").first().waitFor();
    assert.equal(await p.locator(".choice .hypo").innerText(), "تغییر فرضی");
    assert.equal(await p.locator(".zygosity").count(), 0);
    assert.ok((await p.locator(".names").boundingBox()).y < 500);
    await p.locator(".pickLabel button").click();
    await p.locator("[aria-label=HGVS]").fill("c.۲۰");
    await p.locator("[aria-label=HGVS]").press("Enter");
    await p.locator(".titleline").getByText("c.20", { exact: true }).waitFor();
    await p.locator('[title="پیشنهاد بعدی"]').click();
    await p.locator('[aria-label="Review note"]').fill("draft");
    await p.locator('[title="پیشنهاد قبلی"]').click();
    assert.equal(
      await p.locator('[aria-label="Review note"]').inputValue(),
      "",
    );
    await p.locator('[title="پیشنهاد بعدی"]').click();
    assert.equal(
      await p.locator('[aria-label="Review note"]').inputValue(),
      "draft",
    );
    console.log(
      "selection, deletion, ALT, Persian position, navigation and notes OK",
    );
    await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    await p.locator("[aria-label=HGVS]").fill("c.20A>T");
    await p.locator("[aria-label=HGVS]").press("Enter");
    await p.getByText("p.(Glu7Val)", { exact: true }).first().waitFor();
    await p.locator(".decisions button").first().click();
    await p
      .locator("footer")
      .getByText(/1 review\b/)
      .waitFor();
    await p.reload();
    await checkEmpty();
    await openArchive(23);
    await p
      .locator("footer")
      .getByText(/1 review\b/)
      .waitFor();
    await p.locator("header .primary").click();
    for (const txt of ["Excel", "SVG", "PNG", "CSV", "FASTA · Original"]) {
      const [download] = await Promise.all([
        p.waitForEvent("download"),
        p.locator(".modal button").filter({ hasText: txt }).first().click(),
      ]);
      if (txt === "CSV") {
        const csv = require("node:fs").readFileSync(
          await download.path(),
          "utf8",
        );
        assert.match(csv, /Zygosity/);
        assert.match(csv, /Direction agreement/);
        assert.match(csv, /Reason for uncertainty/);
      }
      console.log(
        download.suggestedFilename(),
        (await download.failure()) || "OK",
      );
    }
    await p.keyboard.press("Escape");
    await p.locator(".read").filter({ hasText: "E09" }).first().click();
    await p.locator(".zygosity").getByText("Possible HET").waitFor();
    assert.equal(await p.locator(".zygosity .direction").count(), 2);
    await p.locator(".read").filter({ hasText: "E10" }).first().click();
    await p.locator(".mixEvidence").waitFor({ state: "hidden" });
    await p.locator("#diagram").waitFor();
    await p.locator("[aria-label=HGVS]").fill("c.9T>C");
    await p.locator("[aria-label=HGVS]").press("Enter");
    await p.locator(".zygosity").getByText("Possible HOM").waitFor();
    await p
      .locator(".zygoWarn")
      .filter({ hasText: /Allele dropout/ })
      .waitFor();
    assert.equal(await p.locator(".zygosity .direction").count(), 2);
    assert.ok((await p.locator(".zygosity").innerText()).includes("ALT/REF"));
    await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    await p.locator(".zygosity").getByText("هموزیگوت احتمالی").waitFor();
    await p
      .locator(".inspector")
      .screenshot({ path: "/private/tmp/sv-zygosity.png" });
    await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    console.log("HOM, strand evidence and dropout caution OK");
    await openArchive(17);
    await openArchive(28);
    const openReads = await p.locator(".read").count();
    await p.locator(".prefsOpen").click();
    await p.getByRole("button", { name: "Batch analysis", exact: true }).click();
    await p.getByRole("button", { name: "Analyze " + openReads, exact: true }).click();
    await p.getByText("Excel · " + openReads, { exact: true }).waitFor();
    console.log("batch ok");
    await p.keyboard.press("Escape");
    const longName =
      "نمونه  ۱۲۳." + "Long-Name_".repeat(12) + "unique-tail.SCF";
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        ...require("./scf-fixture.cjs")("ACGTACGTA", "F"),
        name: longName,
      });
    await confirmImport();
    await p.getByText("No mapped reference.").waitFor();
    assert.equal(await activeFile.textContent(), longName);
    assert.equal(await selectedFile.textContent(), longName);
    const fits = (el) =>
      el.scrollWidth <= el.clientWidth + 1 &&
      el.scrollHeight <= el.clientHeight + 1;
    assert.ok(await p.locator(".read.selected").evaluate(fits));
    assert.ok(await p.locator(".tools h2").evaluate(fits));
    await p.setViewportSize({ width: 360, height: 800 });
    assert.ok(await p.locator(".tools h2").evaluate(fits));
    await p.setViewportSize({ width: 1350, height: 860 });
    console.log("full filenames and wrapping OK");
    await p.locator(".closeFiles").click();
    await checkEmpty();
    console.log("close all OK");
    const { execFileSync } = require("node:child_process");
    const archive = "../Seq_1405-09-23-Seq.rar";
    const member = execFileSync("bsdtar", ["-tf", archive], {
      encoding: "utf8",
    })
      .split("\n")
      .find((x) => x.endsWith("HBB-1F_E09_001.ab1"));
    assert.ok(member);
    await p
      .locator("input[type=file]")
      .first()
      .setInputFiles({
        name: "test-HBB-1F_E09_001.ab1",
        mimeType: "application/octet-stream",
        buffer: execFileSync("bsdtar", ["-xOf", archive, "--", member]),
      });
    await confirmImport();
    await p
      .locator(".mixEvidence")
      .getByText(/31\/32/)
      .waitFor();
    assert.equal(
      (await p.locator(".equivalent button").innerText()).trim(),
      "c.93-23_94del",
    );
    for (const name of [
      "c.93-23_94del",
      "c.93-22_95del",
      "c.93-22",
      "c.93-23",
    ]) {
      const jump = async (v) => {
        await p.locator("[aria-label=HGVS]").fill(v);
        await p.locator("[aria-label=HGVS]").press("Enter");
      };
      await jump("c.20");
      await p.locator(".mixEvidence").waitFor({ state: "hidden" });
      await jump(name);
      await p.locator(".mixEvidence").waitFor();
      assert.equal(
        await p.locator(".names bdi").first().innerText(),
        "NC_000011.10(NM_000518.5):c.93-22_95del",
      );
      assert.equal(await p.locator(".choice .Review").innerText(), "Review");
    }
    await p.locator(".zygosity").getByText("Indeterminate").waitFor();
    console.log(
      "E09 single trace, paired HET, equivalent interval and canonical HGVS OK",
    );
    await p.reload();
    await checkEmpty();
    const members = execFileSync("bsdtar", ["-tf", archive], {
      encoding: "utf8",
    }).split("\n");
    function control(suffix) {
      const member = members.find((n) => n.endsWith("HBB-" + suffix));
      assert.ok(member);
      return {
        name: "test-HBB-" + suffix,
        mimeType: "application/octet-stream",
        buffer: execFileSync("bsdtar", ["-xOf", archive, "--", member]),
      };
    }
    const phd = control("1R_F10_002.phd.1"),
      ab1 = control("1R_F10_002.ab1"),
      forward = control("1F_E10_001.ab1");
    const input = p.locator("input[type=file]").first();
    assert.equal(
      await input.getAttribute("accept"),
      ".ab1,.abi,.scf,.zip,.rar",
    );
    assert.doesNotMatch(
      await p.locator(".navOpen").innerText(),
      /FASTA|FASTQ|PHD/i,
    );
    let requests = 0;
    p.on("request", (r) => {
      if (r.url().endsWith("/api/import")) requests++;
    });
    await input.setInputFiles(phd);
    await p
      .locator(".toast")
      .filter({ hasText: /No valid chromatograms/ })
      .waitFor();
    await checkEmpty();
    assert.equal(requests, 0);
    await p.locator(".toast").click();
    await p.locator(".navOpen").evaluate((el) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([">test\nACGT"], "bad.fa"));
      el.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: transfer,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await p
      .locator(".toast")
      .filter({ hasText: /No valid chromatograms/ })
      .waitFor();
    await checkEmpty();
    assert.equal(requests, 0);
    await p.locator(".toast").click();
    await input.setInputFiles({ ...phd, name: "fake.ab1" });
    await confirmImport();
    await p
      .locator(".toast")
      .filter({ hasText: /No valid chromatograms/ })
      .waitFor();
    assert.equal(requests, 1);
    await checkEmpty();
    const [chooser] = await Promise.all([
      p.waitForEvent("filechooser"),
      p.locator(".navOpen").click(),
    ]);
    await chooser.setFiles([phd, ab1, forward]);
    await confirmImport();
    await p
      .locator(".toast")
      .filter({ hasText: /1 invalid file skipped/ })
      .waitFor();
    assert.equal(await p.locator(".read").count(), 2);
    await p.locator("#diagram [data-label=Mate]").waitFor();
    assert.equal(await p.locator(".peakNotice").count(), 0);
    const paths = p.locator("#diagram path");
    assert.equal(await paths.count(), 8);
    assert.ok(
      await paths.evaluateAll((rows) =>
        rows.every((row) => row.getBBox().height > 0),
      ),
    );
    for (const b of await p.locator(".plotScroll .base").all()) await b.click();
    await p.locator(".peakNotice button").click();
    assert.equal(await paths.count(), 8);
    console.log(
      "Picker, drag/drop, PHD rejection, file content checks, mixed input, paired peaks and restoring hidden channels OK",
    );
    await p.reload();
    await checkEmpty();
    await input.setInputFiles([
      control("1F_A11_001.ab1"),
      control("1R_B11_002.ab1"),
    ]);
    await confirmImport("HBB");
    await p.locator("#diagram [data-label=Mate]").waitFor();
    const search = async (text) => {
      await p.locator("[aria-label=HGVS]").fill(text);
      await p.locator("[aria-label=HGVS]").press("Enter");
    };
    const alias = "HBB:c.-138C>T",
      genome = "NC_000011.10:g.5227159G>A";
    await p.locator('.languageSwitch button[aria-pressed="false"]').click();
    for (const value of [
      "۱۹۶",
      "hbb:c.-138c>T",
      "c.-138",
      genome,
      "NM_000518.5(HBB):c.-138C>T",
    ]) {
      await search("c.1");
      await search(value);
      assert.equal(await p.locator(".titleline strong").innerText(), "c.-138");
      assert.deepEqual(await p.locator(".names bdi").allTextContents(), [
        alias,
        genome,
      ]);
      assert.equal(
        await p.locator('[aria-label="Change"]').inputValue(),
        "Auto",
      );
      assert.match(await p.locator(".flankContext").innerText(), /88/);
    }
    await p
      .locator(".choice")
      .screenshot({ path: "/private/tmp/sv-flanking-control.png" });
    await search("c.-50");
    assert.equal(await p.locator(".utrLabel").innerText(), "5′ UTR");
    await search("c.-51");
    assert.equal(await p.locator(".utrLabel").count(), 0);
    await search("c.-138C>A");
    await p
      .locator(".names")
      .getByText("HBB:c.-138C>A", { exact: true })
      .waitFor();
    const expectName = async (value, name) => {
      await search(value);
      await p
        .locator(".names")
        .getByText(name, { exact: true })
        .waitFor({ timeout: 3000 })
        .catch(async () => {
          throw Error(
            value + " -> " + (await p.locator(".names bdi").allTextContents()),
          );
        });
    };
    for (const [value, name] of [
      ["g.5227022G>A", "NM_000518.5:c.-1C>T"],
      ["c.-1c>t", "NM_000518.5:c.-1C>T"],
      ["g.5227021_5227022insaga", "NM_000518.5:c.-1_1insTCT"],
      ["g.5227019_5227021dup", "NM_000518.5:c.1_3dup"],
      ["c.1_3INV", "NM_000518.5:c.1_3inv"],
      ["c.92+1G>A", "NC_000011.10(NM_000518.5):c.92+1G>A"],
      ["c.91_97del", "NC_000011.10(NM_000518.5):c.91_97del"],
      ["c.-51_-50del", "HBB:c.-51_-50del"],
    ])
      await expectName(value, name);
    await search(alias);
    for (const value of [
      "c.0",
      "c.-1_0del",
      "c.01",
      "c.92+0",
      "g.-5227022",
      "NC_000011.10:c.-138C>T",
      "NM_000518.5:g.5227159G>A",
      "NM_000518.4:c.20",
      "n.1",
      "c.1T>C",
      "c.1A>A",
      "c.3_1del",
      "g.5227022_5227021del",
      "c.92_93insT",
      "c.1_1dup",
      "c.1inv",
      "c.1_2inv",
      "c.1_3delinsATG",
    ]) {
      await search(value);
      await p.locator(".toast").waitFor({ timeout: 1500 });
      assert.equal(
        await p.locator(".titleline strong").innerText(),
        "c.-138",
        value,
      );
      assert.deepEqual(
        await p.locator(".names bdi").allTextContents(),
        [alias, genome],
        value,
      );
      await p.locator(".toast").click();
    }
    console.log(
      "Reverse strand, intron-spanning edits, inversions, invalid queries and preserved selection OK",
    );
    await p.locator(".read").filter({ hasText: "1R_B11" }).click();
    await p.locator("#diagram [data-label=Mate]").waitFor();
    await search("689");
    assert.deepEqual(await p.locator(".names bdi").allTextContents(), [
      alias,
      genome,
    ]);
    await p.locator("header .primary").click();
    const [csvFile] = await Promise.all([
      p.waitForEvent("download"),
      p.locator(".modal button").filter({ hasText: "CSV" }).first().click(),
    ]);
    const csv = require("node:fs").readFileSync(await csvFile.path(), "utf8");
    assert.ok(csv.includes(alias) && csv.includes(genome));
    await p.keyboard.press("Escape");
    await input.setInputFiles(control("3F_C11_003.ab1"));
    await confirmImport();
    await p
      .locator(".tools .filename")
      .first()
      .filter({ hasText: /3F_C11/ })
      .waitFor();
    await p.locator("#diagram").waitFor();
    await search("c.*1");
    assert.equal(await p.locator(".utrLabel").innerText(), "3′ UTR");
    await search("c.*110T>C");
    await p
      .locator(".names")
      .getByText("NM_000518.5:c.*110T>C", { exact: true })
      .waitFor();
    console.log(
      "HBB forward 196, reverse 689, promoter alias, genomic HGVS, 5 and 3 UTR, manual preview and CSV OK",
    );
    if (errors.length) throw Error(errors.join(" "));
  } finally {
    await browser.close();
  }
})();
