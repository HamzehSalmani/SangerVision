"""Build both offline distributions from the allowlisted application and runtimes."""

from pathlib import Path
import json
import os, shutil, struct, subprocess, plistlib, sys, tempfile, zipfile

from macos import compile_launcher, document_types
from refresh_mac import version_assets

root = Path(__file__).resolve().parent.parent
os.chdir(root)
release = json.loads(Path("packaging/release.json").read_text())
version = release["version"]
developer = release["developer"]
about = f"SangerVision {version}\nDeveloper: {developer}\nGitHub: {release['github']}\n"
if release["email"]:
    about += "Email: " + release["email"] + "\n"
guide = about + "\n" + Path("packaging/USER.txt").read_text()
subprocess.run(["npm", "run", "build"], check=True)
out = Path(os.environ.get("VISION_BUILD_OUTPUT", root.parent / "Installers"))
out.mkdir(parents=True, exist_ok=True)
windows_runtime = Path(os.environ["VISION_WINDOWS_RUNTIME"])
for name in ("python.exe", "pythonw.exe", "Lib/site-packages/numpy.libs"):
    if not (windows_runtime / name).exists():
        raise FileNotFoundError(windows_runtime / name)
stage = Path(tempfile.mkdtemp(prefix="sv-distrib-"))
print(stage, flush=True)
art = stage / "art"
art.mkdir()
subprocess.run(["swift", "packaging/Brand.swift", str(art)], check=True)
app = stage / "SangerVision.app"
contents = app / "Contents"
mac = contents / "Resources"
mac.mkdir(parents=True)
win = stage / "Windows/App"
win.mkdir(parents=True)
(win.parent / "Install.cmd").write_bytes(
    Path("packaging/Install.cmd")
    .read_text()
    .replace("@RELEASE@", f"SangerVision {version} - {developer}")
    .replace("@VERSION@", version)
    .replace("\n", "\r\n")
    .encode()
)
(win.parent / "README.txt").write_text(guide, encoding="utf-8-sig")
shutil.copy("packaging/windows/check-upgrade.ps1", win.parent)
chunks = []
for key, n in [
    (b"icp4", 16),
    (b"icp5", 32),
    (b"icp6", 64),
    (b"ic07", 128),
    (b"ic08", 256),
    (b"ic09", 512),
    (b"ic10", 1024),
]:
    png = (art / f"{n}.png").read_bytes()
    chunks.append(key + struct.pack(">I", len(png) + 8) + png)
icons = b"".join(chunks)
(mac / "Vision.icns").write_bytes(b"icns" + struct.pack(">I", len(icons) + 8) + icons)
(contents / "MacOS").mkdir()
compile_launcher(root / "packaging/main.m", contents / "MacOS/SangerVision")
(contents / "Info.plist").write_bytes(
    plistlib.dumps(
        dict(
            CFBundleExecutable="SangerVision",
            CFBundleName="SangerVision",
            CFBundleIdentifier="local.sangervision.trace",
            CFBundleIconFile="Vision",
            CFBundlePackageType="APPL",
            CFBundleShortVersionString=version,
            NSHumanReadableCopyright=f"Developed by {developer} · {release['github']}",
            CFBundleVersion=release["build"],
            LSUIElement=True,
            **document_types(),
        )
    )
)
ref_names = sorted(p.name for p in Path("refs").glob("hg38_NM_*.json.gz"))
assert len(ref_names) >= 18
for dest in (mac, win):
    module = dest / "vision"
    module.mkdir()
    for f in "analysis annotation controls evidence nomenclature panels reads reference server zygosity".split():
        shutil.copy(f + ".py", module)
    for document in ("LICENSE", "NOTICE", "THIRD_PARTY_NOTICES.md"):
        shutil.copy(document, module)
    shutil.copy("packaging/start.py", module)
    shutil.copy("packaging/release.json", module)
    (module / "USER.txt").write_text(guide, encoding="utf-8")
    for directory in ["static", "refs", "licenses"]:
        (module / directory).mkdir()
    for name in ref_names:
        shutil.copy(Path("refs") / name, module / "refs")
    for name in ["app.js", "app.css", "index.html", "favicon.png", "favicon.ico"] + [
        p.name for p in Path("static").glob("*.woff*")
    ]:
        shutil.copy(Path("static") / name, module / "static")
    version_assets(module / "static/index.html")
    for name in (
        "react",
        "react-dom",
        "lucide-react",
        "@fontsource/inter",
        "@fontsource/vazirmatn",
        "scheduler",
    ):
        for f in (Path("node_modules") / name).glob("LICENSE*"):
            shutil.copy(f, module / "licenses" / (name.replace("/", "_") + ".txt"))
    runtime = dest / "python"
    ignore = shutil.ignore_patterns(
        "__pycache__",
        "*.pyc",
        "pip",
        "pip-*",
        "pytest*",
        "_pytest",
        "scipy",
        "scipy-*",
        "_virtualenv*",
        "*.DS_Store",
        "test",
        "tests",
    )
    if dest == mac:
        source = Path(sys.base_prefix)
        shutil.copytree(source / "lib", runtime / "lib", ignore=ignore)
        (runtime / "bin").mkdir()
        shutil.copy(source / "bin/python3.12", runtime / "bin")
        shutil.copytree(
            Path(".venv/lib/python3.12/site-packages"),
            runtime / "lib/python3.12/site-packages",
            ignore=ignore,
            dirs_exist_ok=True,
        )
    else:
        shutil.copytree(windows_runtime, runtime, ignore=ignore)
        sizes = [16, 32, 64, 128, 256]
        images = [(art / f"{n}.png").read_bytes() for n in sizes]
        pos = 6 + 16 * len(sizes)
        buff = struct.pack("<HHH", 0, 1, len(sizes))
        for n, b in zip(sizes, images):
            buff += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(b), pos)
            pos += len(b)
        (module / "Vision.ico").write_bytes(buff + b"".join(images))
    assert not any(
        f.suffix.lower() in (".ab1", ".scf", ".rar", ".sqlite", ".svproj")
        for f in dest.rglob("*")
    )
subprocess.run(
    [
        str(mac / "python/bin/python3.12"),
        "-I",
        "-B",
        str(mac / "vision/start.py"),
        "--check",
        str(stage / "check"),
    ],
    check=True,
)
# Seal the complete bundle after staging its resources. This is an ad hoc signature.
subprocess.run(["codesign", "--force", "--sign", "-", str(app)], check=True)
subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
for dest in [app, win.parent]:
    name = (
        "SangerVision-macOS-arm64.zip"
        if dest == app
        else "SangerVision-Windows-x64.zip"
    )
    if dest == app:
        subprocess.run(
            ["ditto", "-c", "-k", "--sequesterRsrc", "--keepParent", str(app), str(out / name)],
            check=True,
        )
    else:
        with zipfile.ZipFile(out / name, "w", zipfile.ZIP_DEFLATED, compresslevel=4) as z:
            for f in dest.rglob("*"):
                if f.is_file():
                    z.write(f, f.relative_to(dest))
    with zipfile.ZipFile(out / name) as z:
        assert z.testzip() == None
    print(name, (out / name).stat().st_size, flush=True)

# Keep the standalone app in sync with the archived distribution.
previous = out / app.name
if previous.exists():
    previous.rename(stage / "previous.app")
try:
    app.rename(previous)
except OSError:
    if (stage / "previous.app").exists():
        (stage / "previous.app").rename(previous)
    raise
