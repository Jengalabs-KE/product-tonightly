#!/usr/bin/env python3
"""Check prototype v3. Fails (exit 1) if:
  1. a screen id lacks a light or a dark shot (or a shot is not 390 x 844);
  2. a link (data-go) on any rendered screen, or a journey step, points to an unknown screen id;
  3. a screen has no way out (no link at all);
  4. any file under design/prototype-v3/ contains the two banned words (the AI vendor's name and the old product name);
  5. an art file is over 40 KB or is not used by any screen.
Renders each screen once with headless Chromium (--dump-dom), so links are read from what a person sees.
Usage: python3 design/prototype-v3/check.py"""
import concurrent.futures as cf
import html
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
text_of = {}
dom_of = {}
top_of = {}
with cf.ThreadPoolExecutor(6) as ex:
    for sid, dom in ex.map(dump, ids):
        if 'class="ph' not in dom:
            problems.append(f"{sid}: did not render")
            continue
        links = set(re.findall(r'data-go="([^"]+)"', dom))
        links_of[sid] = links
        dom_of[sid] = dom
        plain = re.sub(r"<(script|style)[^>]*>.*?</\1>", " ", dom, flags=re.S)
        text_of[sid] = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", plain)))
        # top layer: when a sheet or dialog is drawn, only the text after its dim layer counts for has()
        layer = plain.split('<div class="dim"', 1)
        top_of[sid] = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", layer[1]))) if len(layer) > 1 else text_of[sid]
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


# 6. the review's seven findings (pv3-r1): text and links on the rendered screens, and a fixed list of journeys
def has(sid, *needles):
    t = top_of.get(sid)  # text on top only: the page under a sheet does not count (pv3-r2 finding 10)
    if t is None:
        problems.append(f"[check] screen '{sid}' does not exist")
        return
    for n in needles:
        if n not in t:
            problems.append(f"[check] {sid}: missing text '{n}'")


def lacks(sid, *needles):
    t = text_of.get(sid)
    if t is None:
        problems.append(f"[check] screen '{sid}' does not exist")
        return
    for n in needles:
        if re.search(r"(?<!\w)" + re.escape(n) + r"(?!\w)", t, re.I):
            problems.append(f"[check] {sid}: must not say '{n}'")


def tap(a, b):
    if a not in links_of:
        problems.append(f"[check] screen '{a}' does not exist")
    elif b not in links_of[a]:
        problems.append(f"[check] no tap from {a} to {b}")


# finding 1: each decide path ends on its own "It's on", and the second best has the group's answer step
has("decided", "All 6 voted", "Moto Choma Garden won with 5 yes")
has("decided-pick", "It’s on", "Moto Choma Garden", "organiser picked"); lacks("decided-pick", "won with", "All 6 voted")
has("decided-second", "It’s on", "Mlima Rooftop", "second best"); lacks("decided-second", "won with", "All 6 voted")
has("decided-solo", "It’s on", "Sauti Lounge", "Just you"); lacks("decided-solo", "voted", "won with")
has("decided-tie", "It’s on", "Moto Choma Garden", "tie"); lacks("decided-tie", "won with 5 yes", "All 6 voted")
has("second-best-asked", "asked again", "Mlima Rooftop")
tap("simply-sent", "decided-pick"); tap("second-best", "second-best-asked"); tap("second-best-asked", "decided-second")
tap("plan-solo", "decided-solo"); tap("vote-ended", "decided-tie"); tap("vote-list", "decided")
# finding 2: Leave a Take ends on the right place, with the new Take first and the dish counted
has("take-posted", "Moto Choma Garden", "Your Take is up", "Mbuzi choma", "22 Takes"); lacks("take-posted", "Mlima Rooftop")
# finding 3: sign-in has its own code screen and goes to Today, never to sign-up
tap("signin", "signin-code"); tap("signin-code", "today-back")
has("today-back", "Welcome back"); tap("today-back", "plan-join")
lacks("today-back", "What do friends call you")
if "signup-name" in links_of.get("signin-code", set()) or "signup-code" in links_of.get("signin", set()):
    problems.append("[check] sign-in still goes through the sign-up screens")
tap("signup-code", "signup-name")
# finding 4: one pitch limit (3 each up to 4 people, 2 for 5 to 8, 1 for 9 or more), new pitches show, count goes down
has("plan-join", "1 of 2 pitches left"); has("plan-join-2", "Stage Nine Bar", "0 of 2 pitches left", "Pitched by you")
has("pitch-search", "1 left"); has("new-plan-vote", "2 for 6 people", "1 for 9 or more")
has("add-to-plan", "Already pitched by Zawadi"); lacks("add-to-plan", "of 3 pitches")
has("guest-pitch", "2 left"); has("guest-vote", "Kona Late", "Pitched by you", "1 of 2")
tap("pitch-search", "plan-join-2")
for sid in text_of:
    if re.search(r"of 3 pitches|pitches left.*of 3", text_of[sid]):
        problems.append(f"[check] {sid}: a pitch limit of 3 for a group of 6")
# finding 5: shared screens give counts and no names, and no personal or sensitive fact as a reason
SHARED = ["why-won", "decided", "decided-pick", "decided-second", "decided-solo", "decided-tie", "simply-decide", "second-best", "vote-ended"]
for sid in SHARED:
    lacks(sid, "halal", "pork", "can’t go past", "Westlands only", "Baraka", "Zawadi", "Kip", "Njeri", "Otieno", "Achieng", "Amani")
has("why-won", "everyone’s food needs and travel")
# pr2-r1 finding 1: the shared plan page names only who is going; Maybe, Can't go and not joined are counts
for sid in ["plan-join", "plan-join-2", "plan-join-friend", "plan-calloff-ask"]:
    lacks(sid, "Njeri", "Achieng", "Baraka")
if "Nudge" in text_of.get("plan-join-friend", ""):
    problems.append("[check] plan-join-friend: a friend is offered the organiser's Nudge")
# finding 6: location and health consent drawn and linked from the right places; area-only distances before consent
has("location-consent", "Allow while using Plansy", "Not now"); has("location-consent-now", "Allow while using Plansy", "Not now")
has("health-consent", "health", "Not now")
tap("area-switch", "location-consent"); tap("today", "location-consent-now"); tap("taste-needs", "health-consent")
if "contacts-consent" in links_of.get("taste-needs", set()):
    problems.append("[check] taste-needs: 'How we keep it' still opens the contacts consent")
tap("location-consent", "area-switch"); tap("health-consent", "taste-needs")
for sid in ["today", "today-guest", "explore", "explore-filtered", "explore-map-pin", "place", "why-this", "vote-swipe", "plan-solo", "search"]:
    t = text_of.get(sid, "")
    if re.search(r"\d(\.\d)? km", t):
        problems.append(f"[check] {sid}: shows a distance before location is allowed")
has("today-late", "km")
# finding 7: the four missing plan states are drawn and each says what happens next
has("vote-none", "Nobody voted", "What happens next")
has("second-best-no", "No again", "What happens next")
has("plan-nobody", "Nobody has joined yet", "What happens next")
has("plan-called-off", "Called off", "Undo")
tap("vote-list", "vote-none"); tap("second-best-asked", "second-best-no"); tap("plan-join", "plan-nobody")
tap("plan-calloff-ask", "plan-called-off"); tap("plan-called-off", "plan-join")

# pv3-r2 finding 1: no screen links to a screen with distances, unless it is already located or is a consent sheet's "Allow"
LOCATED = {s for s, t in text_of.items() if re.search(r"· \d+(\.\d)? km", t)}  # a distance on a card, not a filter chip like "Under 2 km"
if "today-late" not in LOCATED:
    problems.append("[check] today-late no longer shows distances")
for s, dom in dom_of.items():
    if s in LOCATED:
        continue
    under, _, over = dom.partition('<div class="dim"')
    pat = r'data-go="(?:' + "|".join(sorted(LOCATED)) + r')"'
    if re.search(pat, under):
        problems.append(f"[check] {s}: links to a screen with distances before location is allowed")
    n_over = len(re.findall(pat, over))
    if n_over and s not in ("location-consent", "location-consent-now"):
        problems.append(f"[check] {s}: a sheet links to a screen with distances, and it is not a location consent")
    if n_over > 1:
        problems.append(f"[check] {s}: more than one way into a located screen")

# pv3-r2 finding 2: health facts. Nothing ticked first; every path that saves a food need passes a health consent
FOODS = "Halal|Vegetarian|No pork|Nut allergy|Gluten-free"


def ticked(sid):
    return re.findall(r'class="chip on[^"]*"[^>]*>(' + FOODS + r")<", dom_of.get(sid, ""))


def food_set(sid):  # the invite's "Food needs" row shows a value (a row, not the chip heading)
    return sid.startswith("join") and bool(re.search(r"Food needs</b></span><span class=\"val\">(" + FOODS + ")<", dom_of.get(sid, "")))


for sid in ("taste-needs", "join", "join-needs", "taste-needs-declined", "join-needs-declined"):
    if sid not in dom_of:
        problems.append(f"[check] screen '{sid}' does not exist")
    elif ticked(sid) or food_set(sid):
        problems.append(f"[check] {sid}: a food need is ticked or set before the person ticks it")
saved = [s for s in dom_of if ticked(s) or food_set(s)]
if not saved:
    problems.append("[check] no screen draws a food need ticked")
CONSENTS = {"health-consent", "health-consent-join"}
for start in ("welcome", "activity"):
    seen, todo = {start}, [start]
    while todo:
        cur = todo.pop()
        for nxt in links_of.get(cur, ()):
            if nxt in seen or nxt in CONSENTS or nxt not in links_of:
                continue
            seen.add(nxt)
            todo.append(nxt)
    for s in sorted(seen & set(saved)):
        problems.append(f"[check] {s}: reachable from {start} without passing a health consent, with a food need set")
tap("taste-needs", "health-consent"); tap("health-consent", "taste-needs-ticked"); tap("health-consent", "taste-needs-declined")
tap("taste-needs-ticked", "move-done"); tap("taste-needs-declined", "move-done")
tap("join", "join-needs"); tap("join-needs", "health-consent-join"); tap("health-consent-join", "join-needs-ticked")
tap("health-consent-join", "join-needs-declined"); tap("join-needs-ticked", "join-ticked"); tap("join-needs-declined", "join")
tap("join", "pitch-search-friend"); tap("join-ticked", "pitch-search-friend")
has("health-consent-join", "Not now", "health"); has("taste-needs-declined", "not saved"); has("join-needs-declined", "not saved")
if "taste-needs" in links_of.get("health-consent-join", set()) or "taste-needs-ticked" in links_of.get("health-consent-join", set()):
    problems.append("[check] health-consent-join: goes into the sign-up screens")
# pv3-r2 finding 3: pitch counts for the friend and for the group of 12
has("pitch-search-friend", "2 left", "2 of 2"); has("plan-join-friend", "1 of 2 pitches left", "Stage Nine Bar", "Pitched by you")
tap("pitch-search-friend", "plan-join-friend")
for sid, bad in (("join", "pitch-search"), ("join-ticked", "pitch-search"), ("plan-12", "pitch-search"), ("pitch-search-friend", "plan-join-2")):
    if bad in links_of.get(sid, ()):
        problems.append(f"[check] {sid}: still links to {bad}, the organiser's screen")
has("pitch-search-12", "1 left", "1 of 1", "12 people"); has("plan-12-after", "Leaf Garden", "Pitched by 3", "0 of 1 pitch")
tap("plan-12", "pitch-search-12"); tap("pitch-search-12", "plan-12-after"); tap("plan-12-after", "plan-12")
has("plan-12", "1 of 1 pitch left")

# the fixed list of journeys that must exist, each ending on the right screen with the right words
# (strict: the journey must END on that screen; the older ones only have to pass through it, pv3-r2 finding 10 left open)
STRICT = {"Sign-up with a food need", "Sign-up, food needs declined", "Friend joins with a food need", "Friend joins, food needs declined", "Group of 12: pitch"}
REQUIRED = [("Sign-up with a food need", "move-done", "You’re set"), ("Sign-up, food needs declined", "move-done", "You’re set"),
            ("Friend joins with a food need", "plan-join-friend", "1 of 2 pitches left"), ("Friend joins, food needs declined", "plan-join-friend", "1 of 2 pitches left"),
            ("Group of 12: pitch", "plan-12-after", "0 of 1 pitch"),("Sign-in", "today-back", "Welcome back"), ("Simply decide, keep", "decided-pick", "Moto Choma Garden"),
            ("second best", "decided-second", "Mlima Rooftop"), ("Group of 1", "decided-solo", "Sauti Lounge"),
            ("tie", "decided-tie", "Moto Choma Garden"), ("Leave a Take", "take-posted", "Moto Choma Garden"),
            ("Full vote: a friend", "decided", "Moto Choma Garden won"), ("rejected too", "second-best-no", "No again")]
journey_list = [(n, re.findall(r"'([\w-]+)'", s)) for n, s in re.findall(r"\['([^']+)', \[([^\]]+)\]\]", journeys.group(1) if journeys else "")]
for frag, last, needle in REQUIRED:
    found = [seq for n, seq in journey_list if frag.lower() in n.lower()]
    if not found:
        problems.append(f"[check] no journey named like '{frag}'")
    elif not any(seq[-1] == last or (frag not in STRICT and last in seq) for seq in found):
        problems.append(f"[check] journey '{frag}' does not reach {last}")
    elif needle not in text_of.get(last, ""):
        problems.append(f"[check] journey '{frag}': {last} lacks '{needle}'")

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
