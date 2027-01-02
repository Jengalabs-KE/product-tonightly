"""Places that are no place to go out to are hidden: the rule, and the command that puts it on what we hold.

The source's kind is not always enough. A block of flats can come in as a hotel, a school as an event venue, and a
"historic site" that only one source knows is often a shop or a gate. The rule looks at a place under a kind the app
shows, and hides it when

  historic_site  its kind is "historic site", only one source says so, and it is not in the open map (OpenStreetMap);
  home_name      its name says flats, apartments, estate, court or villas (English or Swahili);
  school_name    its name says school or academy (English or Swahili).

It is NOT hidden when
  - the name also says a place to go ("Court Grill", "Old School Bar", "Food Court", "Tennis Court");
  - a second source, or the open map, gives it a kind that is shown;
  - flats are what is offered: serviced apartments, holiday rentals, guest houses;
  - a person spoke: a kind or category set in admin, a place shown again in admin, or a place its venue claimed.

Hidden is stored in the database (private.place_rule_hide): the kind 'everyday', our category value 'other', and a row
in place_rule_hides with the reason and what was there before. The place, its facts and its sources stay, and so does
listing_status, so a plan or a save that holds the place still opens.

Every loader calls `keep_rule` at its end, inside its own transaction: a new place that the rule hides is never shown,
a refresh does not bring a hidden one back, and a second source that comes later does. What somebody undid stays shown.

The command, for the places that are there already:

  python -m tonightly_ingest.going_out --area nairobi --dry-run      # count by rule and kind, 20 names of each
  python -m tonightly_ingest.going_out --area nairobi                # do it, in parts; prints the run's name
  python -m tonightly_ingest.going_out --area nairobi --run NAME     # it was stopped: go on, in the same list
  python -m tonightly_ingest.going_out --list NAME                   # what that run changed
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
from pathlib import Path
from typing import Any

from .areas import AREAS, BBox
from .categories import CATEGORIES

HISTORIC, HOME, SCHOOL = "historic_site", "home_name", "school_name"
RULES = (HISTORIC, HOME, SCHOOL)
OPEN_MAP = "osm"
SAMPLES = 20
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
)
SCHOOL_WORDS = _words(r"schools?", r"academy", r"academies", r"shule", r"akademi", r"akademia", r"chekechea")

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
    _words(rf"{_LESSONS}\s+(?:schools?|academy|academies)"),
    _words(r"(?:wine|coffee|tea|vineyard|safari|game)\s+estates?"),
    _words(r"(?:salt|mud)\s+flats"),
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
    r"hostels?",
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
    # Why a place whose name or kind fits the rule is kept: second_source | open_map | stay | ''.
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
       EXISTS (SELECT 1 FROM public.place_kinds k
                WHERE k.place_id = x.id AND k.method = 'person' AND k.kind = 'everyday'),
       EXISTS (SELECT 1 FROM public.place_rule_hides h WHERE h.place_id = x.id AND h.shown_why = 'undo')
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

WHOLE_WORLD = BBox(-180, -90, 180, 90)
FIRST = "00000000-0000-0000-0000-000000000000"


@dataclass
class Report:
    looked_at: int = 0
    hidden: Counter = field(default_factory=Counter)  # (rule, category, kind) -> places
    shown_again: Counter = field(default_factory=Counter)  # rule or person -> places
    kept: Counter = field(default_factory=Counter)  # second_source | open_map | stay | person | undone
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
) -> Report:
    """Put the rule on the places in the box (default: everywhere). A loader calls it in its own transaction;
    the command sets `commit`, so each part is kept as soon as it is done."""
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
                _part(cur, rows, run, rep, dry_run, again)
        if commit:
            conn.commit()
        if len(rows) < page:
            break
        after = rows[-1][0]
    rep.seconds += time.monotonic() - began
    return rep


def _part(cur: Any, rows: list, run: str, rep: Report, dry_run: bool, again: bool) -> None:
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

    hide: list[tuple[str, str, str]] = []
    show: list[tuple[str, str]] = []
    for pid, name, category, kind, hidden, category_was in maybe:
        person, person_everyday, undone = people[pid]
        if person:
            rep.kept["person"] += 1
            if hidden and not person_everyday:
                show.append((pid, "person"))
                rep.shown_again["person"] += 1
            continue
        verdict = decide(name, kind, sources[pid])
        if not verdict.hide:
            if verdict.kept:
                rep.kept[verdict.kept] += 1
            if hidden:
                show.append((pid, "rule"))
                rep.shown_again["rule"] += 1
        elif hidden and category == "other":
            rep.already += 1
        elif undone and not again:
            rep.kept["undone"] += 1
        else:
            rep.add(verdict.rule, category_was if hidden else category, kind, name)
            hide.append((pid, verdict.rule, verdict.word))
    if dry_run:
        return
    if hide:
        cur.execute(
            HIDE_SQL,
            {
                "ids": [h[0] for h in hide],
                "rules": [h[1] for h in hide],
                "words": [h[2] for h in hide],
                "run": run,
                "again": again,
            },
        )
        other = [r for r in cur.fetchall() if r[1] != "hidden"]
        if other:
            raise RuntimeError(f"{len(other)} places could not be hidden, the first: {other[0]}")
    if show:
        cur.execute(SHOW_SQL, {"ids": [s[0] for s in show], "whys": [s[1] for s in show], "run": run})
        cur.fetchall()


def box_of(points: Iterable[tuple[float, float]], pad: float = 0.0001) -> BBox | None:
    """The box around (lng, lat) points; None for none."""
    pts = list(points)
    if not pts:
        return None
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return BBox(min(xs) - pad, min(ys) - pad, max(xs) + pad, max(ys) + pad)


def refresh_run(source: str, version: str | None = None) -> str:
    """The list a refresh writes its changes to: one for each source and day."""
    return f"refresh-{source}-{datetime.now(UTC):%Y-%m-%d}"[:80]


def undo(conn: Any, run: str, page: int = 500) -> int:
    """Undo exactly what `run` changed, in parts. A place a later run or a person spoke about since is left."""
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
        elif verdict.kept:
            rep.kept[verdict.kept] += 1
    return rep


# Command ----------------------------------------------------------------------------------------------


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
        f"shown again: {sum(rep.shown_again.values()):,}",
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


def main(argv: Iterable[str] | None = None, env: Mapping[str, str] = os.environ) -> int:
    parser = argparse.ArgumentParser(
        prog="tonightly_ingest.going_out", description="Hide places that are no place to go out to, and undo it."
    )
    parser.add_argument("--area", choices=[*sorted(AREAS), "all"], default="nairobi")
    parser.add_argument("--dry-run", action="store_true", help="Count and name; write nothing")
    parser.add_argument("--run", help="Go on with a run that was stopped, in the same list")
    parser.add_argument("--again", action="store_true", help="Also hide places whose hiding was undone before")
    parser.add_argument("--part", type=int, default=PAGE, help=f"Places read and kept at a time (default {PAGE})")
    parser.add_argument("--list", metavar="RUN", help="Print what a run changed")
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
        if args.list:
            rows = conn.execute(
                "SELECT c.change, c.rule, c.word, c.place_id::text, p.name, c.undone_at IS NOT NULL "
                "FROM public.place_rule_changes c JOIN public.places p ON p.id = c.place_id "
                "WHERE c.run_id = %s ORDER BY c.change, c.rule, p.name, c.place_id",
                (args.list,),
            ).fetchall()
            for change, rule, word, pid, name, undone in rows:
                print(f"{change}\t{rule}\t{word or ''}\t{pid}\t{name}" + ("\tundone" if undone else ""))
            print(f"{len(rows):,} changes in {args.list}")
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
