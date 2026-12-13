#!/usr/bin/env python3
"""Check prototype v3. Fails (exit 1) if:
  1. a screen id lacks a light or a dark shot (or a shot is not 390 x 844);
  2. a link (data-go) on any rendered screen, or a journey step, points to an unknown screen id;
  3. a screen has no way out (no link at all);
  4. any file under design/prototype-v3-data/ contains the two banned words (the AI vendor's name and the old product name);
  5. an art file is over 40 KB or is not used by any screen.
Renders each screen once with headless Chromium (--dump-dom), so links are read from what a person sees.
Usage: python3 design/prototype-v3-data/check.py"""
import concurrent.futures as cf
import pathlib
import re
import struct
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))
from shoot import CHROME, screen_ids  # noqa: E402

BANNED = ["cla" + "ude", "tonight" + "ly"]
problems = []
ids = screen_ids()
known = set(ids)
if len(ids) != len(known):
    problems.append("duplicate screen ids")

# 1. shots
for i in ids:
    for t in ("light", "dark"):
        p = HERE / "shots" / f"{i}-{t}.png"
        if not p.exists():
            problems.append(f"missing shot: shots/{p.name}")
            continue
        w, h = struct.unpack(">II", p.read_bytes()[16:24])
        if (w, h) != (390, 844):
            problems.append(f"shot {p.name} is {w}x{h}, not 390x844")


# 2, 3, 5. links and art, from the rendered DOM
def dump(sid):
    url = f"file://{HERE}/index.html?screen={sid}&theme=light&shoot=1"
    r = subprocess.run([CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000",
                        "--dump-dom", url], capture_output=True, text=True, timeout=120)
    return sid, r.stdout


used_art = set()
links_of = {}
with cf.ThreadPoolExecutor(6) as ex:
    for sid, dom in ex.map(dump, ids):
        if 'class="ph' not in dom:
            problems.append(f"{sid}: did not render")
            continue
        links = set(re.findall(r'data-go="([^"]+)"', dom))
        links_of[sid] = links
        if not links:
            problems.append(f"{sid}: no link out (dead end)")
        for g in sorted(links - known):
            problems.append(f"{sid}: link to unknown screen '{g}'")
        used_art |= set(re.findall(r'art/([\w-]+)\.svg', dom))
app = (HERE / "app.js").read_text()
journeys = re.search(r"const JOURNEYS = \[(.*?)\n\];", app, re.S)
for g in sorted(set(re.findall(r"'([\w-]+)'", journeys.group(1) if journeys else "")) - known):
    problems.append(f"journey step points to unknown screen '{g}'")
# each journey must be tappable: every step links to the next one
for name, steps in re.findall(r"\['([^']+)', \[([^\]]+)\]\]", journeys.group(1) if journeys else ""):
    seq = re.findall(r"'([\w-]+)'", steps)
    for a, b in zip(seq, seq[1:]):
        if a in links_of and b not in links_of[a]:
            problems.append(f"journey '{name}': no tap from {a} to {b}")
    print(f"journey ok to tap: {name} ({len(seq)} screens)" if all(b in links_of.get(a, ()) for a, b in zip(seq, seq[1:])) else f"journey BROKEN: {name}")
for f in sorted((HERE / "art").glob("*.svg")):
    if f.stat().st_size > 40_000:
        problems.append(f"art/{f.name} is over 40 KB")
    if f.stem not in used_art:
        problems.append(f"art/{f.name} is not used on any screen")

# 4. banned words in any text file
for f in sorted(HERE.rglob("*")):
    if f.is_file() and f.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
        text = f.read_text(errors="ignore").lower()
        for w in BANNED:
            if w in text:
                problems.append(f"{f.relative_to(HERE)} contains a banned word")

print(f"{len(ids)} screens, {2 * len(ids)} shots expected, {len(used_art)} art files used")
if problems:
    print("FAIL")
    for p in problems:
        print(" -", p)
    sys.exit(1)
print("PASS")
