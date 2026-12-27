"""Start SangerVision from source at the standard local address."""

import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

import uvicorn

root = Path(__file__).resolve().parent
port = 8742
url = f"http://127.0.0.1:{port}/"
build = json.loads((root / "packaging/release.json").read_text())["build"]
local_http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def service_state():
    try:
        with local_http.open(url + "desktop-ready", timeout=1) as response:
            if (
                response.headers.get("X-SangerVision-Build") == build
                and response.read(64) == b"SangerVision desktop open 2"
            ):
                return "ready"
    except urllib.error.HTTPError:
        return "occupied"
    except OSError:
        return "unavailable"
    return "occupied"


def browse_when_ready():
    for _ in range(80):
        if service_state() == "ready":
            webbrowser.open(url)
            return
        time.sleep(0.25)


def main():
    state = service_state()
    if state == "ready":
        webbrowser.open(url)
        return
    if state == "occupied":
        sys.exit("Port 8742 is already in use. Save open work and close the older SangerVision service before restarting.")
    os.chdir(root)
    os.environ["VISION_DESKTOP_BUILD"] = build
    if sys.platform == "darwin":
        directory = Path.home() / "Library/Application Support/SangerVision/finder-open"
        os.environ["VISION_FINDER_OPEN"] = str(directory)
    threading.Thread(target=browse_when_ready, daemon=True).start()
    uvicorn.run("server:app", host="127.0.0.1", port=port, access_log=False)


if __name__ == "__main__":
    main()
