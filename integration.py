import os
import subprocess
import sys
import time
import urllib.request

with subprocess.Popen(
    [
        sys.executable,
        "-m",
        "uvicorn",
        "server:app",
        "--host",
        "127.0.0.1",
        "--port",
        "8763",
        "--no-access-log",
    ],
    env={**os.environ, "VISION_DB": ":memory:"},
) as server:
    try:
        for _ in range(80):
            if server.poll() != None:
                raise RuntimeError("Server failed")
            try:
                urllib.request.urlopen("http://127.0.0.1:8763/", timeout=1).close()
                break
            except OSError:
                time.sleep(0.25)
        subprocess.run(["node", "import-ui.cjs"], check=True)
        subprocess.run(["node", "tour-ui.cjs"], check=True)
        subprocess.run(["node", "workspace-ui.cjs"], check=True)
        subprocess.run(["node", "trace-ui.cjs"], check=True)
        subprocess.run(["node", "review-ui.cjs"], check=True)
        subprocess.run(["node", "panel-ui.cjs"], check=True)
        subprocess.run(["node", "integration.cjs"], check=True)
        subprocess.run(
            ["node", "smoke.cjs"], check=True, env={**os.environ, "PORT": "8763"}
        )
    finally:
        server.terminate()
