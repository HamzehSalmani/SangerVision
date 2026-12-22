# SangerVision

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-08786f.svg)](LICENSE)

**English** · [راهنمای فارسی](README.fa.md)

**Click a peak. Compare both reads. Preview the HGVS change in the same view.**

SangerVision is an open-source app for reviewing Sanger chromatograms. Select a base or range to investigate a change, even if it isn't in the suggested findings.

[Download for macOS or Windows](https://github.com/HamzehSalmani/SangerVision/releases/latest) · [First review](#review-your-first-trace)

> **For Research Use Only (RUO).**<br>
> Not intended for clinical diagnosis. All results require independent expert verification.

![Paired synthetic HBB traces showing the selected base, HGVS preview and peak evidence](docs/screenshots/trace-en.png)

**Read the example.** At HBB `c.20`, the second peak reaches **65.5%** of the main peak in the forward read and **72.4%** in the reverse read. The inspector shows both ratios alongside the HGVS preview, `NM_000518.5:c.20A>T`. These are peak-height ratios, not variant allele fractions. Both traces are synthetic.

## Why choose SangerVision?

- **See why a site was flagged.** Compare base quality, peak ratios, the selected threshold and agreement between reads. When evidence is weak, inspect the warning before recording a decision.
- **Investigate a change by hand.** Select a range, choose an edit and preview its HGVS description. For supported deletions in repeats, compare equivalent intervals with the normalized name.
- **Check results against your own controls.** Compare a batch with expected variants and review unresolved cases separately. Reuse a custom gene panel across runs.
- **Keep traces on your computer.** Review reads offline with installed references. Optional online lookups can send selected identifiers or variant details. [See data handling](#data-and-privacy).
- **Work in English or Persian.** Switch languages in the workspace or guided tour. The analysis code is available under [Apache 2.0](LICENSE).

<details>
<summary>View the reference selector and Persian interface</summary>

![Selecting the HBB whole-gene reference for two reads](docs/screenshots/reference.png)

![Reviewing the same synthetic traces in Persian](docs/screenshots/trace-fa.png)

</details>

## Download and install

[Release notes for v0.2.6](https://github.com/HamzehSalmani/SangerVision/releases/tag/v0.2.6)

| Platform | Download | Installation |
| --- | --- | --- |
| macOS · Apple Silicon | [macOS ZIP](https://github.com/HamzehSalmani/SangerVision/releases/download/v0.2.6/SangerVision-macOS-arm64.zip) | Extract the ZIP, move `SangerVision.app` to Applications and open it. |
| Windows · x64 | [Download Setup.exe](https://github.com/HamzehSalmani/SangerVision/releases/download/v0.2.6/SangerVision-Setup-x64.exe) | Run the setup wizard once. Choose whether to create a desktop shortcut, then select **Install**. |

The desktop app opens in your browser at [127.0.0.1:8742](http://127.0.0.1:8742). The macOS build requires Apple Silicon and macOS 26 or later. It was tested with a synthetic trace. It is ad hoc signed and has no Apple notarization.

### Windows setup

The offline installer includes the runtime and local references. It installs for the current Windows user. Save your work and close any running desktop instance before updating. If you installed with `Install.cmd`, run the wizard under the same Windows account to update in place.

Launch SangerVision from the Start menu or the optional desktop shortcut. To uninstall, open **Settings → Apps → Installed apps** and select SangerVision. Local projects and reference data remain in `%LOCALAPPDATA%\SangerVision`.

The installer is unsigned. Windows may display an unknown publisher warning. Verify the [release](https://github.com/HamzehSalmani/SangerVision/releases/tag/v0.2.6) and its SHA-256 digest before installation. The [ZIP package](https://github.com/HamzehSalmani/SangerVision/releases/download/v0.2.6/SangerVision-Windows-x64.zip) remains available.

## Review your first trace

1. **Open your files.** Choose AB1, ABI or SCF v3 files, or a ZIP or RAR archive containing them. You can load both directions together. Check that paired filenames and read directions match your sample records.
2. **Choose a reference.** Check the full filenames above the gene field. Type a gene such as `HBB` or an accession such as `NM_000518.5`. If it is missing, **Download & apply** retrieves the reference and aligns the selected files. For mixed genes, use **Auto detect** or a panel. Auto detect searches installed references by sequence. Gene labels in filenames never select a reference. Only Auto detect and panel mode warn about conflicting labels. If there is no reliable match, click the warning to enter a gene without reopening the file.
   For partial symbols such as `FRMPD`, click **Download** to see matching symbols and transcripts. Select the intended gene before downloading.

   To add a reverse trace later, select the aligned forward read and click **Add opposite read**. Choose a file or an open read. Check both filenames, orientation and overlap against the sample records before confirming. **Manage pair** lets you unlink without closing either read. Save the project to retain the pair.

3. **Find a position.** Click a peak, drag across several bases, or enter a read number or HGVS expression in the search box. A read number counts from the start of the file. A position such as `c.20` depends on the selected transcript.
4. **Inspect the evidence.** Compare the reference and sample rows, check the opposite read when available, and review quality and coverage. To explore a substitution, deletion or insertion, choose the edit type in **Inspector** and check the HGVS preview.
5. **Save your review.** Use **Projects** to save your work before reloading the page. Use **Export** for reports and trace images. Manual base edits affect the display and edited FASTA only. They do not change automated analysis or VCF output.

The guided tour starts on first use and continues when you open a read. Replay it from **Tour** on the start screen or **Evidence guide** in the workspace.

## Data and privacy

Trace analysis runs locally. The app stores saved projects and reviews in a local SQLite database without application-level encryption. Protect the database, project files and exports.

| Installation | Data location |
| --- | --- |
| macOS | `~/Library/Application Support/SangerVision/` |
| Windows | `%LOCALAPPDATA%\SangerVision\` |
| From source | `projects.sqlite` in the repository directory |

Reference downloads, online HGVS checks and variant database lookups use external services. Depending on the action, these requests can share public reference coordinates, an HGVS expression or a genomic variant and genome build. Only use online features when permitted. Keep patient data out of public GitHub issues and screenshots.

## Run from source

With Python 3.12, Node.js and npm installed, run these commands from the repository root on macOS or Linux.

```sh
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
npm ci
npm run build
.venv/bin/python launch.py
```

The source launcher uses [127.0.0.1:8741](http://127.0.0.1:8741). Archive import uses `bsdtar` on macOS and Linux or `tar.exe` on Windows. Online reference downloads require `curl`.

Run the Python tests with `.venv/bin/python -m pytest -q`. The private archive test skips when its fixtures are absent. Some browser tests in `integration.py` also require local fixtures outside this repository. Building desktop packages requires the runtime and icon assets referenced by [the packaging script](packaging/build.py).

## License

Copyright © 2026 Hamzeh Salmani. The original SangerVision code is licensed under the [Apache License, Version 2.0](LICENSE). See [NOTICE](NOTICE) and [third-party notices](THIRD_PARTY_NOTICES.md) for attribution and bundled components.

Developed by [Hamzeh Salmani](https://github.com/HamzehSalmani).
