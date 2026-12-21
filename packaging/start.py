"""Offline desktop entry point. User data is separate from the read-only application."""

import os, sys, webbrowser, threading, time, urllib.request, shutil
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root))
os.chdir(root)
os.umask(0o077)
data = (
    Path(os.environ["LOCALAPPDATA"])
    if os.name == "nt"
    else Path.home() / "Library/Application Support"
) / "SangerVision"
if "--check" in sys.argv:
    data = Path(sys.argv[-1])
(data / "refs").mkdir(parents=True, exist_ok=True)
os.environ["VISION_DB"] = str(data / "projects.sqlite")
os.environ["VISION_REFS"] = str(data / "refs")
for src in (root / "refs").glob("*.json.gz"):
    if not (data / "refs" / src.name).exists():
        shutil.copyfile(src, data / "refs" / src.name)
if not sys.stderr or not sys.stdout:
    sys.stderr = sys.stdout = open(data / "startup.log", "a", encoding="utf8")
import server, uvicorn

if "--check" in sys.argv:
    assert len(server.refs) >= 18
    print("Packaged runtime ready", len(server.refs))
    sys.exit()
selftest = os.getenv("VISION_DESKTOP_TEST")=="1"
port = 8766 if selftest else 8742
url = f"http://127.0.0.1:{port}/"


def running():
    try:
        with urllib.request.urlopen(url, timeout=1) as response:
            return b"SangerVision" in response.read(512)
    except OSError:
        return False


def browse():
    for _ in range(100):
        if running():
            webbrowser.open(url)
            return
        time.sleep(0.15)


if running():
    webbrowser.open(url)
else:
    if not selftest: threading.Thread(target=browse, daemon=True).start()
    uvicorn.run(
        server.app, host="127.0.0.1", port=port, access_log=False, log_config=None
    )
