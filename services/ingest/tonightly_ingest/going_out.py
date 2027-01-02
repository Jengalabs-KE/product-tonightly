"""Places that are no place to go out to are hidden: the rule, and the command that puts it on what we hold.

The source's kind is not always enough. A block of flats can come in as a hotel, a school as an event venue, and a
"historic site" that only one source knows is often a shop or a gate. The rule looks at a place under a kind the app
shows, and hides it when

  historic_site  its kind is "historic site", only one source says so, and it is not in the open map (OpenStreetMap);
  home_name      its name says flats, apartments, estate, court, villas, residences or hostel (English or Swahili);
  school_name    its name says school, academy, university, college, kindergarten, nursery or day care (the same).

It is NOT hidden when
  - the name also says a place to go ("Court Grill", "Old School Bar", "Food Court", "Tennis Court");
  - a second source, or the open map, gives it a kind that is shown;
  - flats are what is offered: serviced apartments, holiday rentals, guest houses;
  - a person spoke: private.place_rule_person says which acts of staff or the venue count, such as an approval in the
    queue, a claim, an edit or a place in a collection.

It is not hidden either, but goes on the list for a person ("needs a person", in the report and in --list), when
  - only the name fits and a source gives a kind that is plainly a place to go: a restaurant, a theatre, a museum
    (kinds_to_go.py marks every kind). A name alone decides only with a vague kind ("event venue") or none;
  - an old value of ours stands in the way, or the step fails for that one place. The load goes on.

Hidden is stored in the database (private.place_rule_hide): the kind 'everyday', our category value 'other', and a row
in place_rule_hides with the reason and what was there before. The place, its facts and its sources stay, and so does
listing_status, so a plan or a save that holds the place still opens.

Every loader calls `after_load` at its end, inside its own transaction: a new place that the rule hides is never shown,
a refresh does not bring a hidden one back, and a second source that comes later does. What somebody undid stays shown.

The command, for the places that are there already:

  python -m tonightly_ingest.going_out --area nairobi --dry-run      # count by rule and kind, 20 names of each
  python -m tonightly_ingest.going_out --area nairobi                # do it, in parts; prints the run's name
  python -m tonightly_ingest.going_out --area nairobi --run NAME     # it was stopped: go on, in the same list
  python -m tonightly_ingest.going_out --runs                        # the names of the last runs, refreshes too
  python -m tonightly_ingest.going_out --list NAME                   # what that run changed, and what needs a person
  python -m tonightly_ingest.going_out --undo NAME                   # undo exactly that
  python -m tonightly_ingest.going_out --show PLACE_ID               # bring one back
  python -m tonightly_ingest.going_out --file places.ndjson          # try it on a file in Overture's shape; no database
"""

from __future__ import annotations

import argparse
import os
import re
import sys
import time
import unicodedata
from collections import Counter, defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from itertools import islice
from pathlib import Path
from typing import Any
from uuid import uuid4

from .areas import AREAS, BBox
from .categories import CATEGORIES
from .kinds_to_go import GO, KINDS

HISTORIC, HOME, SCHOOL = "historic_site", "home_name", "school_name"
RULES = (HISTORIC, HOME, SCHOOL)
OPEN_MAP = "osm"
SAMPLES = 20
LISTED = 500  # places for a person that the report names
PAGE = 1000

HISTORIC_KINDS = frozenset({"historic_site", "historic_sites", "historical_site"})
# Flats are the thing that is offered.
STAY_KINDS = frozenset(
    {
        "service_apartment",
        "service_apartments",
        "serviced_apartment",
        "serviced_apartments",
        "holiday_rental",
        "holiday_rental_home",
        "holiday_home",
        "vacation_rental",
        "guest_house",
        "guesthouse",
        "bed_and_breakfast",
        "self_catering_accommodation",
        "cottage",
        "cabin",
        "private_lodging",
        "staycation",
    }
)
# A kind that is not in kinds_to_go.py (the sources have some two thousand) says a place to go by one of these words.
CLEAR_KIND = re.compile(
    r"(?:^|_)(?:restaurants?|eater(?:y|ies)|diners?|bistros?|grills?|steakhouses?|pizzerias?|food_(?:courts?|halls?|trucks?)|"
    r"bars?|pubs?|gastropubs?|brewpubs?|taprooms?|taverns?|speakeas(?:y|ies)|brewer(?:y|ies)|distiller(?:y|ies)|winer(?:y|ies)|"
    r"cafes?|coffee_shops?|tea_(?:rooms?|houses?)|baker(?:y|ies)|(?:night)?clubs?|lounges?|discos?|karaoke|"
    r"(?:concert|music|dance)_halls?|music_venues?|opera_houses?|theat(?:re|er)s?|cinemas?|museums?|galler(?:y|ies)|"
    r"stadiums?|arenas?|bowling|arcades?|zoos?|aquariums?|(?:water|theme|amusement|safari)_parks?|"
    r"spas?|gyms?|hotels?|motels?|resorts?|lodges?)(?:_|$)"
)
# For a file without a database; private.is_going_out is the real answer, and a test holds the two together.
NOT_SHOWN_KINDS = frozenset({"coworking", "coworking_space", "business_center", "business_centre"})


def _words(*parts: str) -> re.Pattern[str]:
    return re.compile(r"(?<!\w)(?:" + "|".join(parts) + r")(?!\w)")


_TO_RENT = r"(?:za|ya|vya|wa)\s+(?:kupangisha|kukodi|kukodisha|kupanga)"
HOME_WORDS = _words(
    r"flats",
    r"apartments?",
    r"appartments?",
    r"apts?",
    r"estates?",
    r"courts?",
    r"villas",
    r"fleti",
    r"maghorofa",
    rf"(?:nyumba|vyumba|chumba|fleti|ghorofa)\s+{_TO_RENT}",
    r"residences",
    r"hostels?",
    r"makazi",
    r"hosteli",
    r"(?:ma)?bweni",
)
SCHOOL_WORDS = _words(
    r"schools?",
    r"academy",
    r"academies",
    r"universit(?:y|ies)",
    r"colleges?",
    r"kindergartens?",
    r"nursery",
    r"nurseries",
    r"day[\s-]?cares?",
    r"shule",
    r"akademi",
    r"akademia",
    r"chekechea",
    r"chuo",
    r"vyuo",
    r"kituo\s+cha\s+(?:kulelea\s+)?watoto",
)

# The word is part of a place to go: these are taken out of the name before the rule reads it.
_SPORTS = (
    r"(?:tennis|squash|badminton|basket\s?ball|volley\s?ball|net\s?ball|padel|paddle|pickle\s?ball|"
    r"futsal|beach|ball|sports?)"
)
_LESSONS = (
    r"(?:danc(?:e|ing)|salsa|ballet|cook(?:ing|ery)|culinary|yoga|pilates|pottery|riding|horse\s?riding|surf(?:ing)?|"
    r"kite(?:\s?surf(?:ing)?)?|div(?:e|ing)|scuba|sailing|climbing|ski(?:ing)?|wine|cocktail|barista|circus)"
)
PARTS_OF_A_PLACE = (
    _words(r"food\s+courts?"),
    _words(r"old\s+skool", r"old\s+school"),
    _words(rf"{_SPORTS}\s+courts?"),
    _words(rf"{_LESSONS}\s+(?:schools?|academy|academies)", rf"(?:school|academy)\s+of\s+{_LESSONS}"),
    _words(r"(?:wine|coffee|tea|vineyard|safari|game)\s+estates?"),
    _words(r"(?:salt|mud)\s+flats"),
    _words(r"(?:college|university)\s+(?:arms|green|parks?|gardens?|squares?|way|road|street|avenue|lane|hill)"),
    # Grounds for weddings and concerts. "Green Lawns Estate" is no such place and stays with the rule.
    _words(r"(?:academy|school|college|university|estate|court|villas)\s+lawns"),
    _words(r"(?:plant|tree|garden|flower|orchid|rose|cactus)\s+nurser(?:y|ies)", r"nursery\s+gardens?"),
    _words(r"(?:youth|backpackers?|travell?ers?|surf(?:ers)?|beach|safari)\s+hostels?"),
)
# The name also says what one goes there for, or that the flats are let by the night.
PLACE_WORDS = _words(
    r"bars?",
    r"restaurants?",
    r"restaurante?",
    r"resto",
    r"grills?",
    r"caf[e]s?",
    r"cafeteria",
    r"coffee",
    r"lounges?",
    r"(?:night\s?)?clubs?",
    r"food\s?halls?",
    r"tap\s?rooms?",
    r"speakeas(?:y|ies)",
    r"live",
    r"jazz",
    r"cocktails?",
    r"wines?",
    r"hotels?",
    r"aparthotels?",
    r"spas?",
    r"galler(?:y|ies)",
    r"theatres?",
    r"theaters?",
    r"pubs?",
    r"bistros?",
    r"brasserie",
    r"kitchens?",
    r"pizza",
    r"pizzeria",
    r"steakhouse",
    r"diner",
    r"eatery",
    r"eateries",
    r"bakery",
    r"tavern",
    r"taverna",
    r"brewery",
    r"distillery",
    r"winery",
    r"choma",
    r"museums?",
    r"cinemas?",
    r"gyms?",
    r"fitness",
    r"resorts?",
    r"lodges?",
    r"inn",
    r"backpackers?",
    r"motels?",
    r"guest\s?houses?",
    r"b\s?&\s?b",
    r"bnb",
    r"airbnb",
    r"serviced",
    r"furnished",
    r"holiday",
    r"vacation",
    r"short\s+stays?",
    r"self\s+catering",
    r"suites",
    r"brunch",
    r"rooftop",
    r"karaoke",
    r"disco",
    r"bowling",
    r"comedy",
    r"concerts?",
    r"arcade",
    r"mkahawa",
    r"mikahawa",
    r"mgahawa",
    r"migahawa",
    r"hoteli",
    r"baa",
    r"klabu",
    r"makumbusho",
    r"sinema",
)


def plain(text: str | None) -> str:
    """Lower case, without accents, runs of space as one: what the word lists are written in."""
    flat = unicodedata.normalize("NFKD", text or "")
    flat = "".join(c for c in flat if not unicodedata.combining(c)).casefold()
    return re.sub(r"[\s_]+", " ", flat).strip()


def kind_key(kind: str | None) -> str:
    return re.sub(r"[^a-z0-9]+", "_", plain(kind)).strip("_")


def plainly_to_go(kind: str | None) -> bool:
    """Does this kind alone say that one goes there? Then a name hides nothing and a person looks."""
    key = kind_key(kind)
    return KINDS[key] == GO if key in KINDS else bool(CLEAR_KIND.search(key))


def name_rule(name: str | None) -> tuple[str, str] | None:
    """(rule, word) when the name says homes or a school and nothing in it says a place to go; else None."""
    text = plain(name)
    for part in PARTS_OF_A_PLACE:
        text = part.sub(" ", text)
    if PLACE_WORDS.search(text):
        return None
    found = HOME_WORDS.search(text)
    if found:
        return HOME, found.group(0)
    found = SCHOOL_WORDS.search(text)
    return (SCHOOL, found.group(0)) if found else None


@dataclass(frozen=True)
class SourceKind:
    """What one source says the place is. `shown`: the app shows that kind (private.is_going_out)."""

    source: str
    kind: str | None
    shown: bool


@dataclass(frozen=True)
class Verdict:
    hide: bool
    rule: str | None = None
    word: str | None = None
    # Why a place whose name or kind fits the rule is kept: second_source | open_map | stay | clear_kind | ''.
    # clear_kind: kept, and named for a person.
    kept: str = ""


KEEP = Verdict(False)


def decide(name: str | None, kind: str | None, sources: Sequence[SourceKind]) -> Verdict:
    """The rule for one place under a kind that is shown. `kind` is the place's own (its subcategory)."""
    key = kind_key(kind)
    shown = {s.source for s in sources if s.shown}
    historic = {s.source for s in sources if kind_key(s.kind) in HISTORIC_KINDS}
    found: tuple[str, str] | None = None
    if key in HISTORIC_KINDS and OPEN_MAP not in historic and len(historic | shown) < 2:
        return Verdict(True, HISTORIC, "historic site")
    found = name_rule(name)
    if not found:
        return KEEP
    rule, word = found
    if rule == HOME and key in STAY_KINDS:
        return Verdict(False, rule, word, "stay")
    if OPEN_MAP in shown:
        return Verdict(False, rule, word, "open_map")
    if len(shown) >= 2:
        return Verdict(False, rule, word, "second_source")
    if plainly_to_go(kind) or any(s.shown and plainly_to_go(s.kind) for s in sources):
        return Verdict(False, rule, word, "clear_kind")
    return Verdict(True, rule, word)


def shown_kind(category: str | None, kind: str | None) -> bool:
    """private.is_going_out, for a file read without a database."""
    return category in CATEGORIES and kind_key(kind) not in NOT_SHOWN_KINDS


# Database -------------------------------------------------------------------------------------------

# For the loaders' match lists: the category the sources gave a hidden place, not the 'other' the rule wrote.
# Without it a hidden place looks like "could be anything" and joins records it should not.
SOURCE_CATEGORY = (
    "coalesce((SELECT h.was ->> 'category' FROM public.place_rule_hides h "
    "WHERE h.place_id = p.id AND h.state = 'hidden'), p.category)"
)

# One part of the places, by id: those shown now, and those the rule hid. Names and kinds only.
PART_SQL = """
SELECT p.id::text, p.name, p.category, p.subcategory, h.place_id IS NOT NULL AS hidden, h.was ->> 'category'
FROM public.places p
LEFT JOIN public.place_rule_hides h ON h.place_id = p.id AND h.state = 'hidden'
WHERE p.id > %(after)s::uuid AND p.listing_status = 'live'
  AND (h.place_id IS NOT NULL OR private.is_going_out(p.category, p.subcategory))
  AND (%(all)s OR p.location OPERATOR(extensions.&&)
       extensions.st_makeenvelope(%(a)s, %(b)s, %(c)s, %(d)s, 4326)::extensions.geography)
ORDER BY p.id LIMIT %(page)s
"""

# What each source that may be used says now, for the few places the rule could touch. Our own job's value is no source.
SOURCES_SQL = """
SELECT v.place_id::text, s.key,
       (array_agg(v.value #>> '{}' ORDER BY v.fetched_at DESC, v.created_at DESC)
          FILTER (WHERE v.field = 'category'))[1],
       (array_agg(v.value #>> '{}' ORDER BY v.fetched_at DESC, v.created_at DESC)
          FILTER (WHERE v.field = 'subcategory'))[1]
FROM public.place_field_values v
JOIN public.sources s ON s.id = v.source_id
WHERE v.place_id = ANY(%(ids)s::uuid[]) AND v.field IN ('category', 'subcategory')
  AND s.key NOT IN ('staff', 'venue') AND NOT s.paused AND NOT s.opted_out
GROUP BY v.place_id, s.key
"""

PERSON_SQL = """
SELECT x.id::text, private.place_rule_person(x.id),
       EXISTS (SELECT 1 FROM public.place_rule_hides h WHERE h.place_id = x.id AND h.shown_why = 'undo'),
       private.place_rule_left_over(x.id)
FROM unnest(%(ids)s::uuid[]) x(id)
"""

HIDE_SQL = """
SELECT x.id::text, private.place_rule_hide(x.id, x.rule, x.word, %(run)s, %(again)s)
FROM unnest(%(ids)s::uuid[], %(rules)s::text[], %(words)s::text[]) WITH ORDINALITY x(id, rule, word, n) ORDER BY x.n
"""
SHOW_SQL = """
SELECT x.id::text, private.place_rule_show(x.id, x.why, %(run)s)
FROM unnest(%(ids)s::uuid[], %(whys)s::text[]) x(id, why)
"""
ASK_SQL = """
SELECT x.id::text, private.place_rule_ask(x.id, x.rule, x.word, %(run)s, x.why)
FROM unnest(%(ids)s::uuid[], %(rules)s::text[], %(words)s::text[], %(whys)s::text[]) x(id, rule, word, why)
"""

# Of these places, the ones no other run is writing; they are ours until the transaction ends.
FREE_SQL = (
    "SELECT p.id::text FROM public.places p WHERE p.id = ANY(%(ids)s::uuid[]) ORDER BY p.id FOR UPDATE SKIP LOCKED"
)
# One load at a time puts the rule on. Any fixed number: nothing else takes this one.
ONE_LOAD_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('tonightly_ingest.going_out.after_load', 0))"

WHOLE_WORLD = BBox(-180, -90, 180, 90)
FIRST = "00000000-0000-0000-0000-000000000000"


@dataclass
class Report:
    looked_at: int = 0
    hidden: Counter = field(default_factory=Counter)  # (rule, category, kind) -> places
    shown_again: Counter = field(default_factory=Counter)  # rule or person -> places
    kept: Counter = field(default_factory=Counter)  # second_source | open_map | stay | person | undone | held
    needs_person: list[tuple[str, str, str, str, str]] = field(default_factory=list)  # why, rule, word, place, name
    already: int = 0
    names: dict[tuple[str, str, str], list[str]] = field(default_factory=lambda: defaultdict(list))
    seconds: float = 0.0

    def add(self, rule: str, category: str | None, kind: str | None, name: str) -> None:
        key = (rule, category or "", kind or "")
        self.hidden[key] += 1
        if len(self.names[key]) < SAMPLES:
            self.names[key].append(name)

    def changed(self) -> tuple[int, int]:
        return sum(self.hidden.values()), sum(self.shown_again.values())


def keep_rule(
    conn: Any,
    run: str,
    bbox: BBox | None = None,
    *,
    dry_run: bool = False,
    again: bool = False,
    page: int = PAGE,
    commit: bool = False,
    report: Report | None = None,
    pass_held: bool = False,
) -> Report:
    """Put the rule on the places in the box (default: everywhere). A loader calls it in its own transaction;
    the command sets `commit`, so each part is kept as soon as it is done. `pass_held`: do not wait for a place that
    another run is writing just now, pass it by."""
    rep = report or Report()
    began = time.monotonic()
    box = bbox or WHOLE_WORLD
    after = FIRST
    while True:
        with conn.cursor() as cur:
            cur.execute(
                PART_SQL,
                {
                    "after": after,
                    "all": bbox is None,
                    "a": box.min_lng,
                    "b": box.min_lat,
                    "c": box.max_lng,
                    "d": box.max_lat,
                    "page": page,
                },
            )
            rows = cur.fetchall()
            if rows:
                _part(cur, rows, run, rep, dry_run, again, pass_held)
        if commit:
            conn.commit()
        if len(rows) < page:
            break
        after = rows[-1][0]
    rep.seconds += time.monotonic() - began
    return rep


def _part(cur: Any, rows: list, run: str, rep: Report, dry_run: bool, again: bool, pass_held: bool) -> None:
    rep.looked_at += len(rows)
    maybe = [r for r in rows if r[4] or kind_key(r[3]) in HISTORIC_KINDS or name_rule(r[1])]
    if not maybe:
        return
    ids = [r[0] for r in maybe]
    cur.execute(SOURCES_SQL, {"ids": ids})
    said: dict[str, list[tuple]] = defaultdict(list)
    for place_id, source, category, kind in cur.fetchall():
        said[place_id].append((source, category, kind))
    flat = [(pid, *s) for pid, ss in said.items() for s in ss]
    cur.execute(
        "SELECT private.is_going_out(c, k) FROM unnest(%s::text[], %s::text[]) WITH ORDINALITY x(c, k, n) ORDER BY n",
        ([f[2] for f in flat], [f[3] for f in flat]),
    )
    sources: dict[str, list[SourceKind]] = defaultdict(list)
    for (pid, source, _, kind), (shown,) in zip(flat, cur.fetchall(), strict=True):
        sources[pid].append(SourceKind(source, kind, shown))
    cur.execute(PERSON_SQL, {"ids": ids})
    people = {r[0]: r[1:] for r in cur.fetchall()}

    hide: list[dict] = []
    show: list[dict] = []
    ask: list[dict] = []
    about: dict[str, tuple] = {}
    for pid, name, category, kind, hidden, category_was in maybe:
        person, undone, left_over = people[pid]
        if person:
            rep.kept["person"] += 1
            if hidden:
                show.append({"ids": pid, "whys": "person"})
            continue
        verdict = decide(name, kind, sources[pid])
        about[pid] = (verdict.rule, verdict.word, category_was if hidden else category, kind, name)
        if not verdict.hide:
            if verdict.kept == "clear_kind":
                ask.append({"ids": pid, "rules": verdict.rule, "words": verdict.word, "whys": "clear_kind"})
            elif verdict.kept:
                rep.kept[verdict.kept] += 1
            if hidden:
                show.append({"ids": pid, "whys": "rule"})
        elif hidden and category == "other":
            rep.already += 1
        elif undone and not again:
            rep.kept["undone"] += 1
        elif left_over and dry_run:
            ask.append({"ids": pid, "rules": verdict.rule, "words": verdict.word, "whys": "left_over"})
        else:
            hide.append({"ids": pid, "rules": verdict.rule, "words": verdict.word})

    def needs_person(pid: str, why: str) -> None:
        rule, word, _, _, name = about.get(pid, (None, None, None, None, names[pid]))
        rep.needs_person.append((why, rule or "", word or "", pid, name))

    names = {r[0]: r[1] for r in maybe}
    if dry_run:
        for h in hide:
            rule, _, category, kind, name = about[h["ids"]]
            rep.add(rule, category, kind, name)
        for s in show:
            rep.shown_again[s["whys"]] += 1
        for a in ask:
            needs_person(a["ids"], a["whys"])
        return
    if pass_held and (hide or show or ask):
        cur.execute(FREE_SQL, {"ids": [x["ids"] for x in (*hide, *show, *ask)]})
        free = {r[0] for r in cur.fetchall()}
        rep.kept["held"] += sum(x["ids"] not in free for x in (*hide, *show, *ask))
        hide, show, ask = ([x for x in part if x["ids"] in free] for part in (hide, show, ask))
    # Another run may have been here since this one looked: 'already' and the like are fine, its word stands.
    for pid, answer in _each(cur, HIDE_SQL, hide, {"run": run, "again": again}):
        if answer == "hidden":
            rule, _, category, kind, name = about[pid]
            rep.add(rule, category, kind, name)
        elif answer == "already":
            rep.already += 1
        elif answer == "needs_person":
            needs_person(pid, "left_over")
        elif answer is None:
            ask.append({"ids": pid, "rules": about[pid][0], "words": about[pid][1], "whys": "error"})
    for (pid, answer), s in zip(_each(cur, SHOW_SQL, show, {"run": run}), show, strict=True):
        if answer == "shown":
            rep.shown_again[s["whys"]] += 1
        elif answer is None:
            needs_person(pid, "error")
    for (pid, _), a in zip(_each(cur, ASK_SQL, ask, {"run": run}), ask, strict=True):
        needs_person(pid, a["whys"])


def _each(cur: Any, sql: str, items: list[dict], more: dict) -> list[tuple[str, str | None]]:
    """(place, answer) for each item, in order, all in one statement. When that fails, one by one: a place that the
    database refuses gets the answer None and the others go on. A load never fails because of one place."""
    if not items:
        return []
    from psycopg import Error

    # The connection, a deadlock, no room, a stop: not about one place, so the caller hears of it.
    def not_one_place(exc: Error) -> bool:
        return cur.connection.closed or (exc.sqlstate or "08")[:2] in ("08", "40", "53", "57", "58")

    def run(part: list[dict]) -> dict[str, str]:
        with cur.connection.transaction():  # inside a transaction this is a savepoint
            cur.execute(sql, {k: [i[k] for i in part] for k in part[0]} | more)
            return dict(cur.fetchall())

    try:
        said = run(items)
        return [(i["ids"], said[i["ids"]]) for i in items]
    except Error as exc:
        if not_one_place(exc):
            raise
    out: list[tuple[str, str | None]] = []
    for item in items:
        try:
            out.append((item["ids"], run([item])[item["ids"]]))
        except Error as exc:
            if not_one_place(exc):
                raise
            out.append((item["ids"], None))
    return out


def box_of(points: Iterable[tuple[float, float]], pad: float = 0.0001) -> BBox | None:
    """The box around (lng, lat) points; None for none."""
    pts = list(points)
    if not pts:
        return None
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return BBox(min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)


def refresh_run(source: str) -> str:
    """The list a refresh writes to. Each run has its own, so an undo gives back the state before that run."""
    return f"refresh-{source[:40]}-{datetime.now(UTC):%Y%m%d-%H%M%S}-{uuid4().hex[:6]}"


def after_load(conn: Any, source: str, bbox: BBox | None, report: Any) -> None:
    """What every loader calls at its end, in its own transaction. Fills the report's counts and, when there is
    something to say, prints the run's name: --list and --undo take it.

    Two loads at once: the second waits here for the first to end. The first may find places that the second has
    written and holds; it passes them by, or each would wait for the other. The second comes to them right after."""
    with conn.cursor() as cur:
        cur.execute(ONE_LOAD_SQL)
    run = refresh_run(source)
    rule = keep_rule(conn, run, bbox, pass_held=True)
    report.hidden_by_rule, report.shown_again = rule.changed()
    report.needs_person = len(rule.needs_person)
    if any(rule.changed()) or rule.needs_person:
        print(f"  no place to go out to: list {run}")
    if rule.kept["held"]:
        print(f"  another run was writing {rule.kept['held']:,} places: they get the rule there or with the next load")
    for why, _, _, place, name in rule.needs_person[:SAMPLES]:
        print(f"    needs a person ({WHY[why]}): {name} {place}")
    if report.needs_person > SAMPLES:
        print(f"    and {report.needs_person - SAMPLES:,} more: python -m tonightly_ingest.going_out --list {run}")


def undo(conn: Any, run: str, page: int = 500) -> int:
    """Undo exactly what `run` changed, in parts: each place is as it was before that run. A place a later run
    or a person spoke about since is left."""
    total = 0
    while True:
        with conn.cursor() as cur:
            cur.execute("SELECT private.place_rule_undo(%s, %s)", (run, page))
            n = cur.fetchone()[0]
        conn.commit()
        total += n
        if n == 0:
            return total


# A file, without a database ---------------------------------------------------------------------------


def from_file(path: Path) -> Report:
    """What the rule would do to a file in Overture's shape. One source: nothing can be kept by a second one."""
    import duckdb

    from . import overture

    con = duckdb.connect()
    if path.suffix == ".parquet":
        overture.load_parquet_as_src(con, path)
    else:
        con.execute(f"CREATE OR REPLACE TABLE src AS SELECT * FROM read_json('{path}', format = 'newline_delimited')")
    rep = Report()
    for row in overture.transform(con, WHOLE_WORLD, "file"):
        if not shown_kind(row.category, row.subcategory):
            continue
        rep.looked_at += 1
        verdict = decide(row.name, row.subcategory, [SourceKind("overture", row.subcategory, True)])
        if verdict.hide:
            rep.add(verdict.rule, row.category, row.subcategory, row.name)
        elif verdict.kept == "clear_kind":
            rep.needs_person.append(("clear_kind", verdict.rule, verdict.word, row.overture_id, row.name))
        elif verdict.kept:
            rep.kept[verdict.kept] += 1
    return rep


# Command ----------------------------------------------------------------------------------------------


WHY = {
    "clear_kind": "the name fits the rule, but the source gives a kind that is plainly a place to go",
    "left_over": "an old value of ours stands in the way",
    "error": "the database refused the step",
}


def print_report(title: str, rep: Report, dry_run: bool, out=None) -> None:
    out = out or sys.stdout
    say = "would be hidden" if dry_run else "hidden"
    print(f"\n{title}", file=out)
    print(
        f"  looked at {rep.looked_at:,} places that are shown or were hidden by the rule, in {rep.seconds:.1f} s",
        file=out,
    )
    print(
        f"  {say}: {sum(rep.hidden.values()):,}   already hidden: {rep.already:,}   "
        f"shown again: {sum(rep.shown_again.values()):,}   needs a person: {len(rep.needs_person):,}",
        file=out,
    )
    for reason in sorted(rep.kept):
        print(f"  kept, {reason.replace('_', ' ')}: {rep.kept[reason]:,}", file=out)
    for rule in RULES:
        rows = sorted(((k, n) for k, n in rep.hidden.items() if k[0] == rule), key=lambda x: (-x[1], x[0]))
        if not rows:
            continue
        print(f"\n  {rule}: {sum(n for _, n in rows):,}", file=out)
        for key, n in rows:
            print(f"    {key[1]} / {key[2] or 'no kind'}: {n:,}", file=out)
            for name in rep.names[key]:
                print(f"      - {name}", file=out)
    for why, text in WHY.items():
        rows = sorted((r for r in rep.needs_person if r[0] == why), key=lambda r: (r[4] or "", r[3]))
        if not rows:
            continue
        print(f"\n  needs a person, {text}: {len(rows):,}", file=out)
        print("  Not changed. Open the place in admin and say what it is.", file=out)
        for _, _, word, place, name in islice(rows, LISTED):
            print(f"      - {name} ({word or 'no word'}) {place}", file=out)
        if len(rows) > LISTED:
            print(f"      and {len(rows) - LISTED:,} more: --list names them all after a real run", file=out)


def main(argv: Iterable[str] | None = None, env: Mapping[str, str] = os.environ) -> int:
    parser = argparse.ArgumentParser(
        prog="tonightly_ingest.going_out", description="Hide places that are no place to go out to, and undo it."
    )
    parser.add_argument("--area", choices=[*sorted(AREAS), "all"], default="nairobi")
    parser.add_argument("--dry-run", action="store_true", help="Count and name; write nothing")
    parser.add_argument("--run", help="Go on with a run that was stopped, in the same list")
    parser.add_argument("--again", action="store_true", help="Also hide places whose hiding was undone before")
    parser.add_argument("--part", type=int, default=PAGE, help=f"Places read and kept at a time (default {PAGE})")
    parser.add_argument("--runs", action="store_true", help="Print the last 30 runs, refreshes too")
    parser.add_argument("--list", metavar="RUN", help="Print what a run changed, and the places that need a person")
    parser.add_argument("--undo", metavar="RUN", help="Undo exactly what a run changed")
    parser.add_argument("--show", metavar="PLACE_ID", help="Bring one hidden place back")
    parser.add_argument("--file", help="Try the rule on a file in Overture's shape; needs no database")
    parser.add_argument("--db-url", help="Postgres URL (default: $DATABASE_URL)")
    args = parser.parse_args(list(argv) if argv is not None else None)
    if args.part < 1:
        parser.error("--part must be 1 or more")
    if args.file:
        print_report(f"{args.file} (nothing written)", from_file(Path(args.file)), True)
        return 0

    db_url = args.db_url or env.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set.", file=sys.stderr)
        return 2
    import psycopg

    with psycopg.connect(db_url) as conn:
        if args.runs:
            for run, at, hidden, shown, waiting in conn.execute(
                "SELECT run_id, max(at), count(*) FILTER (WHERE change = 'hidden' AND undone_at IS NULL), "
                "count(*) FILTER (WHERE change = 'shown' AND undone_at IS NULL), "
                "count(*) FILTER (WHERE change = 'needs_person') "
                "FROM public.place_rule_changes GROUP BY run_id ORDER BY 2 DESC, 1 LIMIT 30"
            ):
                print(f"{at:%Y-%m-%d %H:%M}\t{run}\thidden {hidden:,}\tshown {shown:,}\tneeds a person {waiting:,}")
            return 0
        if args.list:
            rows = conn.execute(
                "SELECT c.change, c.rule, c.word, c.place_id::text, p.name, c.undone_at IS NOT NULL, c.why "
                "FROM public.place_rule_changes c JOIN public.places p ON p.id = c.place_id "
                "WHERE c.run_id = %s ORDER BY c.change, c.rule, p.name, c.place_id",
                (args.list,),
            ).fetchall()
            for change, rule, word, pid, name, undone, why in rows:
                end = "\tundone" if undone else f"\t{WHY[why]}" if why else ""
                print(f"{change}\t{rule}\t{word or ''}\t{pid}\t{name}{end}")
            waiting = sum(r[0] == "needs_person" for r in rows)
            print(f"{len(rows) - waiting:,} changes in {args.list}; {waiting:,} places need a person")
            return 0
        if args.undo:
            print(f"{args.undo}: {undo(conn, args.undo):,} changes undone")
            return 0
        if args.show:
            answer = conn.execute("SELECT private.place_rule_show(%s::uuid, 'undo')", (args.show,)).fetchone()[0]
            print(f"{args.show}: {answer.replace('_', ' ')}")
            return 0 if answer == "shown" else 1
        run = args.run or f"hide-{args.area}-{datetime.now(UTC):%Y%m%d-%H%M%S}"
        if not args.dry_run:
            print(f"Run {run}. Stopped half way? Go on with --run {run}. To undo it: --undo {run}", flush=True)
        rep = keep_rule(
            conn,
            run,
            None if args.area == "all" else AREAS[args.area],
            dry_run=args.dry_run,
            again=args.again,
            page=args.part,
            commit=not args.dry_run,
        )
        if args.dry_run:
            conn.rollback()
    print_report(f"Places in {args.area}" + (" (dry run: nothing written)" if args.dry_run else ""), rep, args.dry_run)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
