"""Local app launcher. Works independently of npm and Playwright."""

import os
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

os.chdir(Path(__file__).parent)
import uvicorn

url = "http://127.0.0.1:8741/"


def running():
    try:
        with urllib.request.urlopen(url, timeout=1) as r:
            return b"SangerVision" in r.read(512)
    except OSError:
        return False


def browse():
    for _ in range(80):
        if running():
            webbrowser.open(url)
            return
        time.sleep(0.25)


if __name__ == "__main__":
    if running():
        webbrowser.open(url)
    else:
        threading.Thread(target=browse, daemon=True).start()
        uvicorn.run("server:app", host="127.0.0.1", port=8741, access_log=False)
