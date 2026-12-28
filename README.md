# SangerVision

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-08786f.svg)](LICENSE) · [فارسی](README.fa.md)

SangerVision is an open-source desktop workspace for reviewing Sanger sequencing chromatograms. It aligns reads to a reference, suggests candidate variants and lets you inspect the underlying peaks before interpreting an HGVS name. The workspace runs locally in your browser and supports English and Persian.

**For Research Use Only (RUO).**
Not intended for clinical diagnosis. All results require independent expert verification.

[Download the latest release](https://github.com/HamzehSalmani/SangerVision/releases/latest) · [Installation guide](docs/INSTALL.md) · [Run from source](#run-from-source)

![SangerVision showing a synthetic HBB read pair, a reference difference and the suggested variants list](docs/screenshots/trace-en.png)

## What you can do

- **Review both directions in the same view.** Pair forward and reverse reads manually, or add the opposite read later. Switch between the original and reference-aligned views.
- **Go from a peak to its HGVS position.** Search by a nucleotide HGVS expression, read position or DNA sequence. Select a base or drag across a region to inspect the coordinates and candidate change.
- **See the sequence context at a glance.** Reference tracks mark exons, introns, UTRs and flanking regions. A `≠` marks a called base that differs from the reference. Suggested variants appear in one list with region labels and provisional zygosity when available.
- **Review a full trace or export a selected region.** The normal, focus and full-sequence views support detailed and whole-read review. Full-sequence view wraps the chromatogram into rows and has independent peak scaling. The export tool saves a selected part of the chromatogram as PNG.
- **Choose the reference explicitly.** Select a whole gene and transcript, with MANE Select preferred when available, or use your own FASTA offline. Online variant lookup shows available ClinVar, dbSNP and population data.

<details>
<summary>Reference selection and the Persian interface</summary>

![Reference selection for a synthetic HBB pair](docs/screenshots/reference.png)

![The same synthetic Sanger traces in Persian](docs/screenshots/trace-fa.png)

</details>

## Install on macOS or Windows

| Platform | Download |
| --- | --- |
| macOS with Apple Silicon | [SangerVision-macOS-arm64.zip](https://github.com/HamzehSalmani/SangerVision/releases/latest/download/SangerVision-macOS-arm64.zip) |
| Windows x64 | [SangerVision-Setup-x64.exe](https://github.com/HamzehSalmani/SangerVision/releases/latest/download/SangerVision-Setup-x64.exe) |
| Windows x64 ZIP | [SangerVision-Windows-x64.zip](https://github.com/HamzehSalmani/SangerVision/releases/latest/download/SangerVision-Windows-x64.zip) |

The desktop packages include the runtime and a set of local references. macOS Gatekeeper and Windows SmartScreen may show warnings because the packages have no publisher certificate. Follow the platform-specific steps and verify the file against the release checksums. [Installation, updates and security prompts](docs/INSTALL.md)

## Review your first trace

The guided tour starts on first launch and continues once you open your first read. To revisit it, use **Settings → Replay guided tour**. With a read open, this starts the chromatogram walkthrough.

1. Open an AB1, ABI, SCF v3, ZIP or RAR file. The reference dialog shows the selected filenames so you can choose the correct gene.
2. Select an available local reference, fetch the public reference online, or use a personal FASTA. Confirm the transcript before interpreting HGVS names.
3. On the chromatogram, select a peak or choose an item from **Suggested variants**. Review both reads when available and inspect the peak shape, base quality and reference alignment.
4. Open **Review site** to inspect and copy the HGVS names. Use **Search variant databases online** to request database information for the selected genomic variant.

The screenshots were generated with synthetic traces. The candidate calls and provisional zygosity require independent expert review.

## Data and privacy

Trace processing runs on your computer. Public reference downloads request the selected gene or accession, and variant database lookup sends the selected genomic identifier and assembly when requested. The local database and PNG exports may contain sensitive information. Store and share them according to your organization’s data-handling rules.

## Run from source

Use Python 3.12 and Node.js with npm. Create a virtual environment from the repository root.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
python launch.py
```

On Windows, use `py -3.12 -m venv .venv` and `.\.venv\Scripts\python.exe` in place of the activated Python. The local address is [http://127.0.0.1:8742/](http://127.0.0.1:8742/). Close any running SangerVision desktop instance before starting a different build from source.

Run the Python checks with `python -m pytest -q`. The private archive test skips when its local fixtures are absent. Desktop packaging on Apple Silicon uses [packaging/build.py](packaging/build.py), with `VISION_WINDOWS_RUNTIME` set to a compatible Windows x64 Python runtime directory containing the bundled dependencies.

## License and developer

SangerVision is released under [Apache 2.0](LICENSE). See [NOTICE](NOTICE) and [third-party notices](THIRD_PARTY_NOTICES.md) for details. Developed by [Hamzeh Salmani](https://github.com/HamzehSalmani).
