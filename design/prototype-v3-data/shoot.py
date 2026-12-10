#!/usr/bin/env python3
"""Shoot every prototype v3-data screen, light and dark, at 390 x 844 into shots/<id>-light.png and shots/<id>-dark.png.
Usage: python3 design/prototype-v3-data/shoot.py [screen-id ...]   (no ids = every screen)
Works offline: the prototype loads nothing from the internet."""
import concurrent.futures as cf
import os
import pathlib
import re
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
CANDIDATES = [os.environ.get("CHROME"), "/opt/pw-browsers/chromium",
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
              shutil.which("google-chrome"), shutil.which("chromium"), shutil.which("chromium-browser"), shutil.which("chrome")]
CHROME = next((c for c in CANDIDATES if c and os.path.exists(c)), None)
if not CHROME:
    sys.exit("No Chrome or Chromium found. Set CHROME=/path/to/chrome.")


def screen_ids():
    src = "".join(f.read_text() for f in sorted(HERE.glob("screens-*.js")))
    return re.findall(r"^screen\('([\w-]+)'", src, re.M)


def run(job):
    sid, theme = job
    out = HERE / "shots" / f"{sid}-{theme}.png"
    url = f"file://{HERE}/index.html?screen={sid}&theme={theme}&shoot=1"
    subprocess.run([CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                    "--force-device-scale-factor=1", "--window-size=390,844", "--virtual-time-budget=4000",
                    f"--screenshot={out}", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    return out.name


if __name__ == "__main__":
    want = set(sys.argv[1:])
    ids = [i for i in screen_ids() if not want or i in want]
    (HERE / "shots").mkdir(exist_ok=True)
    jobs = [(i, t) for i in ids for t in ("light", "dark")]
    with cf.ThreadPoolExecutor(6) as ex:
        for name in ex.map(run, jobs):
            print(name)
    print(f"{len(jobs)} shots for {len(ids)} screens")
