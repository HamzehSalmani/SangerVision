# Third-party notices

The Apache License in this repository covers the original SangerVision code. Bundled software, fonts and reference data retain their own terms. This summary supplements the original notices included in the desktop packages.

## Interface

| Component | License |
| --- | --- |
| React, React DOM and Scheduler | MIT |
| Lucide React | ISC and MIT notices for included icons |
| Inter and Vazirmatn via Fontsource | SIL Open Font License 1.1 |

The desktop packages include the original notices in `vision/licenses/`, under `Contents/Resources/` on macOS or `App/` on Windows.

## Runtime

The desktop packages include CPython and its standard library. See the bundled Python license and the license files and metadata in each package’s `.dist-info` directory for the applicable terms, copyright notices and exceptions.

- Biopython uses the Biopython License Agreement. NumPy includes BSD-licensed code and additional third-party components with separate notices.
- FastAPI, Pydantic, AnyIO, Click, h11, httpcore, HTTPX, idna, Starlette, Uvicorn, Lark, mutalyzer-hgvs-parser and XlsxWriter include MIT or BSD family licenses.
- python-multipart and OpenTelemetry API use Apache-2.0. Packaging offers Apache-2.0 or BSD-2-Clause. Certifi uses MPL-2.0. Its source is available from [the Certifi project](https://pypi.org/project/certifi/2026.11.20/#files).

The pinned Python dependencies are listed in [runtime.txt](runtime.txt). The JavaScript dependency versions are in [package-lock.json](package-lock.json).

## Reference data

The bundled GRCh38 reference intervals use [UCSC Genome Browser](https://genome.ucsc.edu/) and [NCBI RefSeq](https://www.ncbi.nlm.nih.gov/refseq/) data. Reference records identify their source and transcript. External data and services are subject to the providers’ terms.
