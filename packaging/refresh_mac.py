"""Refresh the local macOS package using its existing bundled Python runtime."""

import hashlib
import json
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from macos import compile_launcher, document_types


def version_assets(index):
    html = index.read_text()
    for name in ("app.js", "app.css"):
        digest = hashlib.sha256(index.with_name(name).read_bytes()).hexdigest()[:12]
        html = re.sub(r"/static/" + re.escape(name) + r"(?:\?v=[a-f0-9]+)?",
                      f"/static/{name}?v={digest}", html)
    index.write_text(html)


def prepare(root, stage, *, test=False):
    source = root.parent / "Installers" / "SangerVision.app"
    app = stage / source.name
    subprocess.run(["ditto", str(source), str(app)], check=True)
    contents = app / "Contents"
    compile_launcher(root / "packaging/main.m", contents / "MacOS/SangerVision")
    plist = contents / "Info.plist"
    info = plistlib.loads(plist.read_bytes())
    info.update(document_types())
    release = json.loads((root / "packaging/release.json").read_text())
    info["CFBundleVersion"] = release["build"]
    info["CFBundleShortVersionString"] = release["version"]
    if test:
        info["CFBundleIdentifier"] += ".findertest"
    plist.write_bytes(plistlib.dumps(info))
    resources = contents / "Resources"
    module = resources / "vision"
    for name in "analysis annotation controls evidence nomenclature panels reads reference server zygosity".split():
        shutil.copy2(root / f"{name}.py", module)
    shutil.copy2(root / "packaging/start.py", module)
    shutil.copy2(root / "packaging/release.json", module)
    for name in ("app.js", "app.css", "index.html"):
        shutil.copy2(root / "static" / name, module / "static")
    for font in (root / "static").glob("*.woff*"):
        shutil.copy2(font, module / "static")
    for reference in (root / "refs").glob("hg38_NM_*.json.gz"):
        shutil.copy2(reference, module / "refs")
    subprocess.run([resources / "python/bin/python3.12", "-I", "-B",
                    module / "start.py", "--check", stage / "check"], check=True)
    subprocess.run(["codesign", "--force", "--sign", "-", app], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
    return app


def main():
    root = Path(__file__).resolve().parents[1]
    stage = Path(tempfile.mkdtemp(prefix="sv-finder-"))
    subprocess.run(["npm", "run", "build"], cwd=root, check=True)
    version_assets(root / "static/index.html")
    test = "--test" in sys.argv
    app = prepare(root, stage, test=test)
    if test:
        print(app)
        return
    installers = root.parent / "Installers"
    archive = stage / "SangerVision-macOS-arm64.zip"
    subprocess.run(["ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", app, archive], check=True)
    with zipfile.ZipFile(archive) as package:
        if package.testzip() is not None:
            raise ValueError("Mac package ZIP verification failed")
    subprocess.run(["ditto", app, installers / app.name], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", installers / app.name], check=True)
    shutil.copy2(archive, installers / archive.name)
    print(installers / archive.name)


if __name__ == "__main__":
    main()
