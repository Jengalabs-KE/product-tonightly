#!/usr/bin/env python3
"""Render every prototype v2 screen, light and dark, with headless Chrome into shots/.
Usage: python3 design/prototype-v2/shoot.py [screen-id ...]   (no ids = all screens)
Needs internet (photos, fonts and icons load from CDNs)."""
import concurrent.futures as cf, pathlib, re, subprocess, sys
HERE = pathlib.Path(__file__).resolve().parent
import os, shutil
CHROME = os.environ.get("CHROME") or next((p for p in ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"] if os.path.exists(p)), None) \
    or shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("chrome")
if not CHROME:
    sys.exit("No Chrome or Chromium found. Set CHROME=/path/to/chrome (Linux: apt install chromium, or npx playwright install chromium).")
SIZES = {"phone": (457, 916), "droid": (472, 952), "desk": (1480, 1000)}
src = "".join(f.read_text() for f in sorted(HERE.glob("screens-*.js")))
found = re.findall(r"^(screen|droid|desk)\('([\w-]+)'", src, re.M)
kinds = {"screen": "phone", "droid": "droid", "desk": "desk"}
items = [(i, kinds[k]) for k, i in found]
want = set(sys.argv[1:])
extra = [("tonight", "phone", "scrolled", "&scroll=420"), ("tonight", "phone", "feed1", "&scroll=700"), ("tonight", "phone", "feed2", "&scroll=1350"), ("tonight", "phone", "feed3", "&scroll=2000"), ("tonight", "phone", "feed4", "&scroll=3000")]
jobs = []
for sid, kind in items:
    if want and sid not in want: continue
    for theme in ("light", "dark"):
        jobs.append((sid, kind, theme, "", ""))
for sid, kind, name, q in extra:
    if want and sid not in want: continue
    for theme in ("light", "dark"):
        jobs.append((sid, kind, theme, name, q))
(HERE / "shots").mkdir(exist_ok=True)
def run(job):
    sid, kind, theme, suffix, q = job
    w, h = SIZES[kind]
    out = HERE / "shots" / f"{sid}{'-' + suffix if suffix else ''}-{theme}.png"
    url = f"file://{HERE}/index.html?screen={sid}&theme={theme}&shoot=1{q}"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1",
                    f"--window-size={w},{h}", "--virtual-time-budget=12000", f"--screenshot={out}", url],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90)
    return out.name
with cf.ThreadPoolExecutor(6) as ex:
    for name in ex.map(run, jobs): print(name)
if not want or "tabs-compare" in want:
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--window-size=1500,1320",
                    "--virtual-time-budget=20000", f"--screenshot={HERE / 'shots' / 'tabs-compare.png'}", f"file://{HERE}/tabs-compare.html"],
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
    print("tabs-compare.png")
