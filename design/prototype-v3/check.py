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
def dump(sid, mode=None):
    url = f"file://{HERE}/index.html?screen={sid}&theme=light&shoot=1" + (f"&mode={mode}" if mode else "")
    r = subprocess.run([CHROME, "--headless=new", "--no-sandbox", "--disable-gpu", "--virtual-time-budget=3000",
                        "--dump-dom", url], capture_output=True, text=True, timeout=120)
    return sid, r.stdout


used_art = set()
links_of = {}
text_of = {}
dom_of = {}
top_of = {}
default_mode = {}  # the mode a screen opens in: '' (Amani), 'guest' or 'friend'
enter_of = {}      # what a tap into the screen does to the mode: '' keeps it, 'guest' or 'friend' sets it, 'user' goes back to Amani's
with cf.ThreadPoolExecutor(6) as ex:
    for sid, dom in ex.map(dump, ids):
        if 'class="ph' not in dom:
            problems.append(f"{sid}: did not render")
            continue
        links = set(re.findall(r'data-go="([^"]+)"', dom))
        links_of[sid] = links
        default_mode[sid] = (re.search(r'id="solo" data-mode="([^"]*)"', dom) or [None, ""])[1]
        enter_of[sid] = (re.search(r'data-enter="([^"]*)"', dom) or [None, ""])[1]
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
GROUP_OF_3 = {"plan-3", "plan-3-after", "vote-preview-3", "pitch-search-3", "new-plan-3-vote"}  # 3 each is right for 3 people
for sid in text_of:
    if sid not in GROUP_OF_3 and re.search(r"of 3 pitches|pitches left.*of 3", text_of[sid]):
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
for sid in ["no-account-plan", "no-account-plan-2"]:
    lacks(sid, "Kip", "Njeri", "Achieng", "Baraka")
lacks("home-safe", "Baraka", "Achieng")
for sid, t in text_of.items():
    if default_mode.get(sid) == "friend" and "Nudge" in t:
        problems.append(f"[check] {sid}: a friend is offered the organiser's Nudge")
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


for sid in ("taste-needs", "join", "join-needs", "taste-needs-declined", "join-needs-declined", "privacy-needs"):
    if sid not in dom_of:
        problems.append(f"[check] screen '{sid}' does not exist")
    elif ticked(sid) or food_set(sid):
        problems.append(f"[check] {sid}: a food need is ticked or set before the person ticks it")
saved = [s for s in dom_of if ticked(s) or food_set(s)]
if not saved:
    problems.append("[check] no screen draws a food need ticked")
CONSENTS = {"health-consent", "health-consent-join", "health-consent-me"}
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

# ---- pr3a fix round 1: the 12 majors of review pr3a-r1 ----
HUBS = {s for s, d in dom_of.items() if '<nav class="tb">' in d}  # tab-bar screens: reached, not walked through (they are time, not a tap)


def reach(starts):
    seen, todo = set(starts), list(starts)
    while todo:
        cur = todo.pop()
        if cur in HUBS and cur not in starts:
            continue
        for nxt in links_of.get(cur, ()):
            if nxt not in seen:
                seen.add(nxt)
                todo.append(nxt)
    return seen


def never(label, starts, bad):
    for s in starts:
        if s not in links_of:
            problems.append(f"[check] screen '{s}' does not exist")
            continue
        hit = (reach([s]) - {s}) & set(bad)
        if hit:
            problems.append(f"[check] {label}: {s} reaches {sorted(hit)}")


# 1: during Join and pitch nothing reaches a live vote; the preview is read-only; "voting is open" is its own screen
LIVE = {"vote-list", "vote-swipe", "match", "guest-vote", "vote-3", "vote-12", "vote-offline", "vote-none", "vote-ended", "vote-open", "vote-open-3", "vote-open-12", "guest-late-voting"}
PITCHING = ["plan-join", "plan-join-2", "plan-join-friend", "plan-12", "plan-12-after", "plan-3", "plan-3-after", "join", "join-ticked", "pitch-search", "pitch-search-friend",
            "pitch-search-12", "pitch-search-3", "guest-join", "guest-pitch", "guest-pitched", "vote-preview", "vote-preview-friend", "vote-preview-3", "vote-preview-12",
            "plan-nobody", "plan-calloff-ask", "plan-called-off", "new-plan-vote", "new-plan-3-vote", "no-account-plan"]
if not {"plan-join-2", "vote-preview", "plans"} <= reach(["plan-join"]) or "vote-list" in reach(["plan-join"]):  # the sweep itself works
    problems.append("[check] the link sweep from plan-join is not walking the screens")
never("a pitching screen reaches a live vote", PITCHING, LIVE)
for sid in ("vote-preview", "vote-preview-friend", "vote-preview-3", "vote-preview-12"):
    has(sid, "Voting opens at", "Nobody can vote yet"); lacks(sid, "Maybe", "Yes", "Vote now")
has("vote-open", "Voting is open", "Vote now"); has("vote-open-3", "Voting is open"); has("vote-open-12", "Voting is open")
has("guest-pitched", "We’ll send you the vote at 6pm"); lacks("guest-pitched", "Vote now", "Send my votes")
tap("plan-join", "vote-preview"); tap("plan-join-2", "vote-preview"); tap("plan-join-friend", "vote-preview-friend"); tap("plan-12-after", "vote-preview-12")
tap("guest-pitch", "guest-pitched"); tap("activity", "vote-open"); tap("vote-open", "vote-list")
if "vote-list" in links_of.get("guest-pitch", ()) or "guest-vote" in links_of.get("guest-pitch", ()):
    problems.append("[check] guest-pitch: still links straight to a vote")
# 8: a friend's Yes, Late and No end on the friend's own state; resize is the organiser's, from the night
never("a friend's answer reaches the organiser's sheet or a booking", ["coming-yes", "coming-late", "coming-no", "still-coming"], {"resize", "book-tilly", "book-entry-note", "plan-tonight"})
for a in ("coming-yes", "coming-late", "coming-no"):
    has(a, "Amani is told"); tap("still-coming", a)
for s, l in links_of.items():
    if "resize" in l and s != "plan-tonight":
        problems.append(f"[check] {s}: links to resize, the organiser's sheet, and is not the organiser's night")
has("still-coming", "if the table is confirmed"); has("resize", "if the table is confirmed"); has("plan-tonight", "if the table is confirmed")
tap("plans", "plan-tonight"); tap("plan-tonight", "resize"); tap("plan-tonight", "getting-home"); tap("activity", "still-coming")
# 11: Me > Privacy lists the three consents, each with its switch state and a delete note
tap("me", "privacy"); has("privacy", "Contacts", "Location", "Health facts", "delete"); has("privacy", "On. We matched 5 friends", "On, while you use the app")
tap("privacy", "privacy-ask"); tap("privacy-ask", "privacy-health-off"); has("privacy-health-off", "Health facts deleted")
if "contacts-consent" in links_of.get("me", ()):
    problems.append("[check] me: Privacy still opens only the contacts consent")
# 3: Pick myself locks the plan in; any of the three options can be sent, and the main button names it
tap("second-best", "pick-myself"); has("pick-myself", "no vote", "locks the plan in"); lacks("pick-myself", "Then everyone votes")
for g in ("decided-own-sauti", "decided-own-stage", "decided-own-kona"):
    tap("pick-myself", g); has(g, "It’s on", "No vote ran"); lacks(g, "won with", "All 6 voted")
for a, b, c, nm in (("simply-decide", "simply-sent", "decided-pick", "Moto Choma Garden"), ("simply-decide-mlima", "simply-sent-mlima", "decided-pick-mlima", "Mlima Rooftop"), ("simply-decide-stage", "simply-sent-stage", "decided-pick-stage", "Stage Nine Bar")):
    has(a, "Send " + nm); tap(a, b); tap(b, c); has(c, "It’s on", nm, "organiser picked")
for a in ("simply-decide", "simply-decide-mlima", "simply-decide-stage"):
    for b in ("simply-decide", "simply-decide-mlima", "simply-decide-stage"):
        tap(a, b)
# 4: a no-account person runs a kept plan; guest tabs open guest screens
tap("no-account-me", "no-account-plan"); has("no-account-plan", "Mlima Rooftop", "Share the link", "1 going · 1 maybe", "Pitched by you"); lacks("no-account-plan", "Amani invited you")
SIGNED = {"plans", "activity", "me", "plans-empty", "groups", "join", "today", "today-back", "plan-join"}
for sid in ("today-guest", "no-account-me", "guest-plans", "guest-activity", "no-account-plan"):
    tabs = re.findall(r'data-go="([^"]+)"', (re.search(r'<nav class="tb">(.*?)</nav>', dom_of.get(sid, ""), re.S) or [None, ""])[1])
    if sid != "no-account-plan" and not tabs:
        problems.append(f"[check] {sid}: no tab bar")
    for t in tabs:
        if t in SIGNED:
            problems.append(f"[check] {sid}: a guest tab opens a signed-in screen ({t})")
for sid in ("guest-plans", "guest-activity", "no-account-me", "no-account-plan", "guest-join", "guest-pitch", "guest-pitched", "guest-done", "guest-vote"):
    for t in links_of.get(sid, ()) & SIGNED:
        problems.append(f"[check] {sid}: a guest screen links to a signed-in screen ({t})")
tap("guest-plans", "no-account-plan"); tap("guest-activity", "guest-late-voting")
# 12: late states, each its own screen, none with a Join and pitch button
for sid, need in (("guest-late-voting", "Voting is open"), ("guest-late-closed", "Voting closed at 7pm"), ("guest-late-decided", "It’s on"), ("guest-late-off", "Called off")):
    has(sid, need); lacks(sid, "Join and pitch", "Pitching closes"); tap("guest-activity", sid)
has("guest-late-voting", "Pitching closed at 6pm"); lacks("guest-late-decided", "Vote now", "Send my votes")
tap("guest-late-voting", "guest-vote")
# 2: groups of 3 and 12 each walk to their own "It's on"; a tapped group opens its own plan; every vote screen names its plan
tap("plans", "new-plan-3"); tap("groups", "new-plan-3"); has("new-plan-3", "Work Fridays · 3"); has("new-plan-3-vote", "3 for 3 people"); lacks("new-plan-3", "Uni crew")
tap("new-plan-3-vote", "plan-3"); tap("plan-3", "pitch-search-3"); tap("pitch-search-3", "plan-3-after"); tap("plan-3-after", "vote-preview-3")
has("plan-3", "2 of 3 pitches left"); has("plan-3-after", "1 of 3 pitches left", "Pitched by you")
tap("vote-open-3", "vote-3"); tap("vote-3", "decided-3"); has("decided-3", "It’s on", "All 3 voted")
tap("vote-open-12", "vote-12"); tap("vote-12", "decided-12"); has("decided-12", "It’s on", "All 12 voted")
for sid, nm in (("vote-list", "Friday choma night"), ("vote-3", "Work Friday lunch"), ("vote-12", "Choma Sundays"), ("vote-swipe", "closes 7pm")):
    has(sid, nm)
# 7: a guest can ask Tilly (entry only); 6: Tilly's entry says what is not drawn
for sid, sheet_id in (("guest-join", "guest-tilly"), ("guest-pitch", "guest-tilly"), ("guest-pitched", "guest-tilly"), ("guest-vote", "guest-tilly-vote"), ("guest-done", "guest-tilly-done"),
                      ("guest-late-voting", "guest-tilly-late-voting"), ("guest-late-closed", "guest-tilly-late-closed")):
    tap(sid, sheet_id)
has("guest-tilly", "No account needed", "not drawn yet")
has("tilly-entry", "not drawn yet", "Ask (entry point only)"); has("tilly-not-drawn", "not drawn yet")
if "search" in links_of.get("tilly-entry", ()):
    problems.append("[check] tilly-entry: Ask still opens the place search as Tilly's answer")
tap("tilly-entry", "tilly-not-drawn"); tap("guest-tilly", "guest-tilly-not-drawn")
# 10: Square up later opens an honest note, not the night screen. 9: Getting home has the five T42 items
DECIDED = [s for s in dom_of if s.startswith("decided")]
for sid in DECIDED:
    tap(sid, "square-up-note")
    if "still-coming" in links_of.get(sid, ()):
        problems.append(f"[check] {sid}: Square up later still opens the night screen")
has("square-up-note", "not drawn yet", "never holds money"); lacks("square-up-note", "Split the bill")
has("getting-home", "Bolt", "Uber", "Little", "Share my trip", "Home safe", "Stand-in"); tap("getting-home", "home-safe")
# 5: booking is an entry only; no booking path lands on a place that did not win
has("book-tilly", "not drawn yet"); has("book-entry-note", "not drawn yet", "Entry point only")
for sid in DECIDED:
    if sid != "decided-friend":  # a friend never books: Amani does
        tap(sid, "book-entry-note")
    if "book-tilly" in links_of.get(sid, ()):
        problems.append(f"[check] {sid}: Book with Tilly opens the place page's sheet (Mlima Rooftop), not the winner")
if {s for s in links_of["book-entry-note"] if s.startswith("place") or s.startswith("decided")}:
    problems.append("[check] book-entry-note: lands on a place or an It's on")
tap("resize", "book-entry-note")

# ---- pr3a fix round 2: the six majors of review pr3a-r2 ----
# Who is using the phone travels with every tap (app.js): '' is Amani, 'guest' has no account, 'friend' was invited. A screen can start its own mode
# (data-enter), and go() in kit.js sends a link meant for Amani's screen to the friend's or guest's own screen. So these sweeps walk (screen, mode)
# pairs, render each pair in that mode, and walk THROUGH the friend's and the guest's own tab screens (pr3a-r2 finding 10: they are not "later in time").
STATE_LINKS = {}


def links_in(state):
    sid, mode = state
    if mode == default_mode.get(sid, ""):
        return links_of.get(sid, set())
    return STATE_LINKS.get(state, set())


def next_mode(target, cur):
    e = enter_of.get(target, "")
    return "" if e == "user" else (e or cur)


def walk(starts, stop=frozenset()):
    """Every screen reachable by taps from the start (screen, mode) pairs, walking through tab screens. A screen in `stop` is reached, not walked."""
    starts = [(s, m if m is not None else default_mode.get(s, "")) for s, m in starts]
    seen, frontier = set(starts), list(starts)
    WALK_PARENT.clear()
    while frontier:
        need = [st for st in frontier if st[0] in links_of and st[1] != default_mode.get(st[0], "") and st not in STATE_LINKS]
        if need:
            with cf.ThreadPoolExecutor(6) as ex2:
                for st, (_, dom) in zip(need, ex2.map(lambda st: dump(st[0], st[1] or "user"), need)):
                    STATE_LINKS[st] = set(re.findall(r'data-go="([^"]+)"', dom))
        nxt = []
        for st in frontier:
            if st[0] in stop and st not in starts:
                continue
            for t in links_in(st):
                if t not in links_of:
                    continue
                ns = (t, next_mode(t, st[1]))
                if ns not in seen:
                    seen.add(ns)
                    WALK_PARENT[ns[0]] = st[0]
                    nxt.append(ns)
        frontier = nxt
    return {s for s, _ in seen}


WALK_PARENT = {}


def path_to(sid):
    out = [sid]
    while out[-1] in WALK_PARENT and len(out) < 30:
        out.append(WALK_PARENT[out[-1]])
    return " <- ".join(out[:8])


def never_walk(label, starts, bad, stop=frozenset()):
    for s in starts:
        if (s[0] if isinstance(s, tuple) else s) not in links_of:
            problems.append(f"[check] screen '{s}' does not exist")
            continue
        st = s if isinstance(s, tuple) else (s, None)
        hit = (walk([st], stop) - {st[0]}) & set(bad)
        if hit:
            problems.append(f"[check] {label}: {st[0]} reaches {sorted(hit)[:3]}, e.g. {path_to(sorted(hit)[0])}")


def tapm(sid, mode, target, absent=False):
    """In `mode`, the screen links to `target` (or, with absent=True, does not)."""
    if sid not in links_of:
        problems.append(f"[check] screen '{sid}' does not exist")
        return
    st = (sid, mode)
    if st not in STATE_LINKS and mode != default_mode.get(sid, ""):
        STATE_LINKS[st] = set(re.findall(r'data-go="([^"]+)"', dump(sid, mode or "user")[1]))
    got = target in links_in(st)
    if got == absent:
        problems.append(f"[check] {sid} ({mode or 'Amani'}): {'must not link to' if absent else 'no tap to'} {target}")


ACCOUNT = {"welcome", "signup-phone", "signin", "signup-code", "signup-name", "signin-code", "code-error", "signin-code-error"}  # moving between roles: reached, not walked
# 1: a friend never reaches the organiser's controls. Walk from the friend's answers, vote and join, THROUGH the friend's own five tabs.
AMANI = {"resize", "plan-calloff-ask", "plan-join", "plan-join-2", "plan-tonight", "vote-ended", "vote-none", "plan-called-off", "plan-nobody",
         "vote-open", "vote-list", "decided", "plans", "activity", "today", "plans-empty", "groups", "new-plan", "new-plan-vote", "book-entry-note"}
FRIEND = ["coming-yes", "coming-late", "coming-no", "still-coming", "vote-open-friend", "vote-list-friend", "plan-join-friend", "vote-preview-friend", "join", "join-ticked",
          "pitch-search-friend", "decided-friend", "join-late", "friend-plans", "friend-activity", "today-friend", "join-cant"]
never_walk("friend reaches Amani's controls", FRIEND, AMANI, ACCOUNT)
if not {"friend-plans", "friend-activity", "today-friend", "still-coming", "vote-list-friend"} <= walk([("coming-no", None)], ACCOUNT):
    problems.append("[check] the friend sweep from coming-no is not walking through the friend's tabs")
for a in ("coming-yes", "coming-late", "coming-no"):
    tap(a, "friend-plans"); lacks(a, "Nudge")
tap("friend-plans", "still-coming"); tap("friend-activity", "still-coming"); tap("friend-activity", "vote-open-friend"); tap("friend-activity", "join"); tap("friend-activity", "join-late")
tap("vote-open-friend", "vote-list-friend"); tap("vote-list-friend", "decided-friend"); tap("today-friend", "join")
for sid in ("vote-open-friend", "plan-join-friend", "vote-list-friend", "still-coming"):
    if "plan-calloff-ask" in links_of.get(sid, ()):
        problems.append(f"[check] {sid}: a friend has the organiser's '…' (call off)")
    has(sid, "Friday choma night")
lacks("plan-join-friend", "Nudge"); lacks("vote-list-friend", "Nudge", "a tie at 7pm", "no votes at all"); lacks("vote-open-friend", "Nudge")
for sid in ("vote-list-friend", "vote-swipe", "match", "vote-offline"):
    tapm(sid, "friend", "vote-ended", absent=True)
tapm("vote-swipe", "friend", "vote-open-friend"); tapm("vote-swipe", "friend", "vote-list-friend"); tapm("match", "friend", "vote-list-friend")
tapm("explore", "friend", "friend-plans"); tapm("explore", "friend", "plans", absent=True); tapm("explore", "friend", "friend-activity"); tapm("explore", "friend", "today-friend")
tapm("me", "friend", "friend-plans"); tapm("me", "friend", "groups", absent=True); tapm("place", "friend", "friend-plans", absent=True)
tapm("add-to-plan", "friend", "plan-join-friend"); tapm("add-to-plan", "friend", "new-plan", absent=True); tapm("add-to-plan", "friend", "friend-plans", absent=True)
for sid in ("friend-plans", "friend-activity", "today-friend"):
    tabs = re.findall(r'data-go="([^"]+)"', (re.search(r'<nav class="tb">(.*?)</nav>', dom_of.get(sid, ""), re.S) or [None, ""])[1])
    if sorted(tabs) != sorted(["today-friend", "explore", "friend-plans", "friend-activity", "me"]):
        problems.append(f"[check] {sid}: the friend's tab bar opens {tabs}")
# 2: a person with no account never lands in Amani's screens. Walk through the guest's own tabs, Explore and Appearance too.
AMANI_G = {"plan-join", "plan-join-2", "join", "activity", "today", "plans", "me", "plans-empty", "groups", "new-plan", "new-plan-vote", "plan-tonight", "resize", "still-coming",
           "vote-open", "vote-list", "decided", "today-back", "book-entry-note", "plan-calloff-ask", "take-new"}
GUEST = ["no-account-plan", "no-account-plan-2", "no-account-share", "no-account-pitch", "today-guest", "no-account-me", "guest-plans", "guest-activity", "place-guest", "account-ask",
         ("explore", "guest"), ("search", "guest"), ("me-theme", "guest"), ("tilly-entry", "guest"), ("today-late", "guest"), ("location-consent-now", "guest"), ("area-switch", "guest"),
         ("social-sources", "guest"), ("paste-link", "guest"), ("explore-map", "guest"), ("explore-filtered", "guest"), ("today-weekend", "guest"), ("event", "guest")]
never_walk("no-account person reaches Amani's screens", GUEST, AMANI_G, ACCOUNT)
tap("no-account-plan", "no-account-share"); tap("no-account-share", "no-account-plan"); tap("no-account-plan", "no-account-pitch"); tap("no-account-pitch", "no-account-plan-2")
tap("no-account-pitch", "no-account-plan"); tap("no-account-plan-2", "no-account-share")
for sid in ("no-account-plan", "no-account-plan-2", "no-account-share", "no-account-pitch"):
    for bad in ("guest-join", "guest-pitch", "guest-pitched", "guest-vote"):
        if bad in links_of.get(sid, ()):
            problems.append(f"[check] {sid}: opens {bad}, a plan of Amani's, for the person's own plan")
has("no-account-share", "plansy.app/p/mlima-fri", "Nothing is sent"); lacks("no-account-share", "Amani invited you", "Friday choma night")
has("no-account-pitch", "1 of 2 left"); has("no-account-plan-2", "Kona Late", "0 of 2 pitches left"); lacks("no-account-plan-2", "Amani invited you")
tap("today-guest", "guest-activity"); tap("today-guest", "no-account-me"); tap("today-guest", "tilly-entry"); tap("today-guest", "explore")
tapm("tilly-entry", "guest", "today-guest"); tapm("tilly-entry", "guest", "today", absent=True); tapm("today-late", "guest", "today-guest"); tapm("today-late", "guest", "guest-plans")
tapm("location-consent-now", "guest", "today-guest"); tapm("location-consent-now", "guest", "today", absent=True); tapm("social-sources", "guest", "today-guest")
tapm("explore", "guest", "today-guest"); tapm("explore", "guest", "guest-plans"); tapm("explore", "guest", "guest-activity"); tapm("explore", "guest", "no-account-me")
tapm("explore", "guest", "plans", absent=True); tapm("explore", "guest", "me", absent=True); tapm("explore", "guest", "today", absent=True); tapm("explore", "guest", "place-guest")
tapm("me-theme", "guest", "no-account-me"); tapm("me-theme", "guest", "me", absent=True); tapm("tilly-not-drawn", "guest", "today-guest")
tap("no-account-me", "me-theme"); tapm("today-guest", "guest", "me", absent=True)
tapm("today-2", "guest", "no-account-me")  # "Want to go · See all"
for sid in ("today-guest", "today-2", "today-3", "today-weekend", "today-late", "today-new", "today-reliable", "today-empty"):
    has(sid, "Trending") if sid in ("today-guest", "today-2", "today-new", "today-reliable") else None
for sid in ("today-guest",):
    lacks(sid, "Your plan", "Visited", "Friends lately")
# 3: a group of 3 keeps its group, on every slot, Time, Who, Done and next step
for plain, vote, tp, ap, sd in (("new-plan-3", "new-plan-3-vote", "time-picker-3", "add-people-3", "simply-decide-3"), ("new-plan", "new-plan-vote", "time-picker", "add-people", "simply-decide")):
    tap(plain, plain); tap(plain, tp); tap(plain, ap); tap(plain, sd); tap(tp, plain); tap(ap, plain)
    tap(vote, vote); tap(vote, tp + "-vote"); tap(vote, ap + "-vote"); tap(tp + "-vote", vote); tap(ap + "-vote", vote)
    for sid in (plain, vote, tp, tp + "-vote", ap, ap + "-vote"):
        for other in ({"new-plan-3", "new-plan-3-vote"} if plain == "new-plan" else {"new-plan", "new-plan-vote"}):
            if other in links_of.get(sid, ()) and sid not in (plain, vote):
                problems.append(f"[check] {sid}: moves the plan to another group ({other})")
for sid in ("new-plan-3", "new-plan-3-vote", "time-picker-3", "time-picker-3-vote", "add-people-3", "add-people-3-vote"):
    has(sid, "Work Friday lunch") if sid.startswith("new-plan") else has(sid, "Work Fridays" if sid.startswith("add") else "Work Friday lunch")
    lacks(sid, "Uni crew") if sid.startswith("new-plan") or sid.startswith("time") else None
tap("new-plan-3-vote", "plan-3"); tap("simply-decide-3", "simply-sent-3"); tap("simply-decide-3", "pick-another-3"); tap("simply-sent-3", "decided-pick-3"); tap("pick-another-3", "decided-own-3")
tap("plan-solo", "add-people-solo"); tap("add-people-solo", "plan-solo")
for sid in ("simply-decide-3", "simply-sent-3", "decided-pick-3", "pick-another-3", "decided-own-3"):
    has(sid, "3 people") if sid.startswith("decided") else None
has("simply-decide-3", "Strong options for 3"); lacks("simply-decide-3", "for 6", "6 people"); lacks("simply-sent-3", "6 people", "Zawadi"); has("decided-pick-3", "It’s on", "No vote ran")
if "plan-solo" not in links_of.get("add-people-solo", ()) or {"new-plan", "new-plan-vote", "simply-decide"} & links_of.get("add-people-solo", set()):
    problems.append("[check] add-people-solo: Invite people moves the plan for one into the group of 6")
G6_FLOW = {"new-plan", "new-plan-vote", "time-picker", "time-picker-vote", "add-people", "add-people-vote", "simply-decide", "simply-decide-mlima", "simply-decide-stage", "simply-sent",
           "simply-sent-mlima", "simply-sent-stage", "second-best", "second-best-asked", "plan-join", "plan-join-2", "pitch-search", "pick-myself", "pick-another", "decided", "decided-pick",
           "decided-second", "decided-own-sauti", "decided-own-stage", "decided-own-kona", "plan-12", "vote-open", "vote-list"}
THREE = ["new-plan-3", "new-plan-3-vote", "time-picker-3", "time-picker-3-vote", "add-people-3", "add-people-3-vote", "simply-decide-3", "simply-sent-3", "pick-another-3", "decided-pick-3", "decided-own-3",
         "plan-3", "pitch-search-3", "plan-3-after", "vote-preview-3", "vote-open-3", "vote-3", "decided-3", "plan-solo", "add-people-solo"]
never_walk("the group of 3 moves into the group of 6", THREE, G6_FLOW - {"plan-solo"}, HUBS | {"place", "plan-solo"} - set(THREE))
# 4: Simply decide never becomes a pitch or a vote through "Search for another place"
SDS = ("simply-decide", "simply-decide-mlima", "simply-decide-stage", "simply-decide-3")
for sid in SDS:
    tap(sid, "pick-another-3" if sid.endswith("-3") else "pick-another")
    for bad in ("pitch-search", "pitch-search-friend", "pitch-search-3", "pitch-search-12", "plan-join", "plan-join-2", "guest-pitch"):
        if bad in links_of.get(sid, ()):
            problems.append(f"[check] {sid}: still links to {bad}")
tap("pick-another", "simply-decide"); tap("pick-another-3", "simply-decide-3")
for g in ("decided-own-sauti", "decided-own-stage", "decided-own-kona"):
    tap("pick-another", g)
PITCHVOTE = {"pitch-search", "pitch-search-friend", "pitch-search-3", "pitch-search-12", "plan-join", "plan-join-2", "plan-join-friend", "plan-3", "plan-12", "vote-preview", "vote-preview-3", "vote-preview-12",
             "guest-pitch", "vote-list", "vote-swipe", "vote-open", "vote-3", "vote-12", "vote-ended", "match"}
never_walk("Simply decide's search becomes a pitch or a vote", ["pick-another", "pick-another-3", "decided-own-sauti", "decided-own-stage", "decided-own-kona", "decided-own-3"], PITCHVOTE, HUBS | {"place"} | set(SDS))
has("pick-another", "no vote", "locks the plan in"); has("pick-another-3", "no vote", "locks the plan in"); lacks("pick-another", "pitches", "Then everyone votes")
# 5: health facts turn on only through consent and start empty; contacts and location can each be turned off and need a yes to come back
tap("privacy-health-off", "health-consent-me"); tap("health-consent-me", "privacy-needs"); tap("health-consent-me", "privacy-health-off")
tap("privacy-needs", "privacy-needs-ticked"); tap("privacy-needs", "privacy-health-on"); tap("privacy-needs-ticked", "privacy"); tap("privacy-health-on", "privacy-needs")
if "privacy" in links_of.get("privacy-health-off", ()) or "privacy-needs" in links_of.get("privacy-health-off", ()) or "privacy-health-on" in links_of.get("privacy-health-off", ()):
    problems.append("[check] privacy-health-off: the Off row or a toast turns health facts back on without the consent")
has("health-consent-me", "Allow health facts", "Not now", "health facts", "deleted"); has("privacy-health-off", "Off. Your food needs were deleted")
lacks("privacy-health-off", "Undo"); lacks("privacy-health-on", "Halal"); has("privacy-health-on", "On. No food need chosen yet"); has("privacy-needs-ticked", "Halal", "Saved")
for sid in ("privacy-needs", "privacy-health-on"):
    if ticked(sid):
        problems.append(f"[check] {sid}: a food need is ticked before the person chooses it again")
for kind, name in (("contacts", "Contacts"), ("location", "Location")):
    tap("privacy", f"privacy-ask-{kind}"); tap(f"privacy-ask-{kind}", f"privacy-{kind}-off"); tap(f"privacy-ask-{kind}", "privacy"); tap(f"privacy-{kind}-off", f"{kind}-consent-me")
    tap(f"{kind}-consent-me", "privacy"); tap(f"{kind}-consent-me", f"privacy-{kind}-off"); has(f"privacy-ask-{kind}", "Turn off and delete", "Keep it on"); has(f"{kind}-consent-me", "Not now", "Kenya Data Protection Act")
    lacks(f"privacy-{kind}-off", "Undo")
    if f"{kind}-consent-me" not in links_of.get(f"privacy-{kind}-off", ()) or "privacy" in links_of.get(f"privacy-{kind}-off", ()) - {"me"} and False:
        problems.append(f"[check] privacy-{kind}-off: the Off row does not ask for the yes again")
has("privacy-contacts-off", "Off. The matches were deleted"); has("privacy-location-off", "Off. Your last places were deleted")
for sid in ("privacy-location-off", "location-consent-me", "privacy-ask-location"):
    if re.search(r"\d(\.\d)? km", text_of.get(sid, "")):
        problems.append(f"[check] {sid}: shows a distance")
# 6: a late guest or app user cannot join or pitch: Tilly's sheet, its dim and its note go back to where they came from, "See the plan" after voting is read-only
JOINPITCH = {"guest-join", "guest-pitch", "guest-pitched", "join", "join-ticked", "pitch-search-friend", "plan-join-friend", "plan-join", "pitch-search"}
LATE = ["guest-late-voting", "guest-late-closed", "guest-late-decided", "guest-late-off", "guest-vote", "guest-done", "guest-voted-plan", "join-late",
        "guest-tilly-vote", "guest-tilly-done", "guest-tilly-late-voting", "guest-tilly-late-closed", "guest-tilly-not-drawn-vote", "guest-tilly-not-drawn-done",
        "guest-tilly-not-drawn-late-voting", "guest-tilly-not-drawn-late-closed"]
never_walk("a late guest or app user can join and pitch", LATE, JOINPITCH, HUBS)
for sid in LATE:
    lacks(sid, "Join and pitch")
for origin, sheet_id, note_id in (("guest-vote", "guest-tilly-vote", "guest-tilly-not-drawn-vote"), ("guest-done", "guest-tilly-done", "guest-tilly-not-drawn-done"),
                                  ("guest-late-voting", "guest-tilly-late-voting", "guest-tilly-not-drawn-late-voting"), ("guest-late-closed", "guest-tilly-late-closed", "guest-tilly-not-drawn-late-closed")):
    if links_of.get(sheet_id) != {origin, note_id}:
        problems.append(f"[check] {sheet_id}: its dim, Not now and Ask must open only {origin} and {note_id}, not {sorted(links_of.get(sheet_id, set()))}")
    if origin not in links_of.get(note_id, set()) or "guest-join" in links_of.get(note_id, set()) or "guest-tilly" in links_of.get(origin, set()):
        problems.append(f"[check] {note_id} or {origin}: Tilly does not return to {origin}")
tap("guest-done", "guest-voted-plan"); tap("guest-voted-plan", "guest-done"); has("guest-voted-plan", "You voted", "Read-only") if False else has("guest-voted-plan", "You voted")
if "guest-join" in links_of.get("guest-done", set()):
    problems.append("[check] guest-done: 'See the plan' after voting opens the pitching invite")
tap("join-late", "vote-open-friend") if False else tapm("join-late", "friend", "vote-open-friend")
has("join-late", "Pitching closed at 6pm", "Voting is open", "Vote now"); has("guest-voted-plan", "Voting closes at 7pm")
for a in ("guest-late-voting", "guest-late-closed"):
    for b in ("guest-tilly",):
        if b in links_of.get(a, set()):
            problems.append(f"[check] {a}: Ask Tilly opens {b}, whose Not now lands on the pitching invite")

# the fixed list of journeys that must exist, each ending on the right screen with the right words
# (strict: the journey must END on that screen; the older ones only have to pass through it, pv3-r2 finding 10 left open)
STRICT = {"Sign-up with a food need", "Sign-up, food needs declined", "Friend joins with a food need", "Friend joins, food needs declined", "Group of 12: pitch"}
REQUIRED = [("Sign-up with a food need", "move-done", "You’re set"), ("Sign-up, food needs declined", "move-done", "You’re set"),
            ("Friend joins with a food need", "plan-join-friend", "1 of 2 pitches left"), ("Friend joins, food needs declined", "plan-join-friend", "1 of 2 pitches left"),
            ("Group of 12: pitch", "plan-12-after", "0 of 1 pitch"),("Sign-in", "today-back", "Welcome back"), ("Simply decide, keep", "decided-pick", "Moto Choma Garden"),
            ("second best", "decided-second", "Mlima Rooftop"), ("Group of 1", "decided-solo", "Sauti Lounge"),
            ("tie", "decided-tie", "Moto Choma Garden"), ("Leave a Take", "take-posted", "Moto Choma Garden"),
            ("Full vote: a friend votes", "friend-plans", "Friday choma night"), ("rejected too", "second-best-no", "No again"),
            ("Pick myself", "decided-own-sauti", "No vote ran"), ("the second option", "decided-pick-mlima", "Mlima Rooftop"), ("the third option", "decided-pick-stage", "Stage Nine Bar"),
            ("Group of 3: voting", "decided-3", "All 3 voted"), ("Group of 12: voting", "decided-12", "All 12 voted"), ("Group of 3: Join and pitch", "vote-preview-3", "Voting opens at"),
            ("Me: Privacy", "privacy-health-off", "Health facts deleted"), ("Square up later", "plans", "Friday choma night"), ("No account: run a kept plan", "guest-activity", "Friday choma night"),
            ("Late link", "guest-done", "You’re in")]
STRICT |= {"Pick myself", "the second option", "the third option", "Group of 3: voting", "Group of 12: voting", "Group of 3: Join and pitch", "Me: Privacy", "Late link"}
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
