"""Writing venue facts to the place store, with provenance, the kill switch and the takedown path.

- Only a place we already know is updated: its website host is the page's host and its name is the
  page's venue. No new places. Several matches (a chain on one site) go to a person, not to all of them.
- A place that is removed, or under a takedown hold, is never updated.
- Hours and the price band go in as `place_field_values` from the `venue_site` source with the
  `public_page` licence class, then the winners are recomputed: a venue's own claim and our checks rank
  above a public page, so this job never replaces them.
- Hours: once a venue_site value exists, only an `hours` page can replace it, and never with a read that
  leaves a stored day not read (that case goes to a person's review and no hours change).
- A menu is written only when the page gave at least one certain item, and never over a menu the
  venue uploaded or confirmed. An empty or broken read writes nothing, so the last good menu and hours
  stay.
- Provenance: a `place_sources` row per page (source `venue_site`, the page URL, the licence class, the
  credit with the venue's name and link, fetch time, extract version); menus keep the page hash.
- A paused or opted-out source writes nothing; the database also refuses (55000) and that stops the run.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from discovery.optout import host_of, norm_name

from .facts import Facts
from .sites import Page, Site
from .text import EXTRACT_VERSION

SOURCE_KEY = "venue_site"
LICENCE_CLASS = "public_page"
LICENCE_TEXT = "Venue's own public page: facts and links only (repo rule 1)"
CONFIDENCE = 0.7
DAY_NAMES = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")  # keys "0".."6"


class SourceOff(Exception):
    """The venue_site source is paused, opted out or missing. Nothing is written."""


@dataclass
class Source:
    id: str
    paused: bool
    opted_out: bool

    @property
    def off(self) -> bool:
        return self.paused or self.opted_out


def source(conn: Any) -> Source | None:
    with conn.cursor() as cur:
        cur.execute("SELECT id::text, paused, opted_out FROM public.sources WHERE key = %s", (SOURCE_KEY,))
        row = cur.fetchone()
    return Source(row[0], bool(row[1]), bool(row[2])) if row else None


def require_on(conn: Any) -> Source:
    src = source(conn)
    if src is None or src.off:
        raise SourceOff("the venue_site source is " + ("missing (run the migrations)" if src is None else
                                                         "opted out" if src.opted_out else "paused"))
    return src


MATCH = """
SELECT p.id::text, p.name, p.website, p.listing_status, private.admin_takedown_hold('places', p.id)
FROM public.places p
WHERE p.website ILIKE %(pattern)s
"""


@dataclass
class Match:
    place_id: str
    name: str
    taken_down: bool


def matches(conn: Any, page: Page) -> list[Match]:
    host = host_of(page.url)
    want = norm_name(page.venue)
    with conn.cursor() as cur:
        cur.execute(MATCH, {"pattern": f"%{host}%"})
        rows = cur.fetchall()
    out = []
    for pid, name, website, listing, hold in rows:
        if host_of(website) == host and norm_name(name) == want:
            out.append(Match(pid, name, listing == "removed" or hold is not None))
    return out


def credit(site: Site, page: Page) -> str:
    return f"{page.venue} ({page.url.split('/', 3)[0]}//{site.host})"


@dataclass
class Written:
    outcome: str  # written | unchanged | no_match | review | taken_down | empty | venue_menu_kept
    hours: bool = False
    menu_items: int = 0


UPSERT_SOURCE_ROW = """
INSERT INTO public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
VALUES (%(place)s::uuid, 'venue_site', %(url)s, %(licence)s, %(credit)s, %(at)s, %(version)s, %(facts)s::jsonb)
ON CONFLICT (source, source_id) DO UPDATE
   SET fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts,
       attribution = excluded.attribution
"""

INSERT_VALUE = """
INSERT INTO public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence)
VALUES (%(place)s::uuid, %(field)s, %(value)s::jsonb, %(src)s::uuid, 'public_page', %(at)s, %(conf)s)
"""

VENUE_MENU = """
SELECT 1 FROM public.menus WHERE place_id = %(place)s::uuid
   AND (source = 'venue_upload' OR confirmed_by_venue_at IS NOT NULL) LIMIT 1
"""
LAST_SITE_MENU = """
SELECT page_hash FROM public.menus WHERE place_id = %(place)s::uuid AND source = 'venue_site'
ORDER BY fetched_at DESC LIMIT 1
"""
INSERT_MENU = """
INSERT INTO public.menus (place_id, source, fetched_at, page_hash) VALUES (%(place)s::uuid, 'venue_site', %(at)s, %(hash)s)
RETURNING id
"""
INSERT_ITEM = """
INSERT INTO public.menu_items (menu_id, name, section, price_minor, currency)
VALUES (%(menu)s, %(name)s, %(section)s, %(price)s, %(currency)s)
"""

LAST_SITE_HOURS = """
SELECT value FROM public.place_field_values
WHERE place_id = %(place)s::uuid AND field = 'hours' AND source_id = %(src)s::uuid
ORDER BY fetched_at DESC LIMIT 1
"""

OPEN_REVIEW = """
SELECT 1 FROM public.candidates c JOIN public.verification_queue q ON q.candidate_id = c.id
WHERE c.source_id = %(src)s::uuid AND c.fields ->> 'type' = %(type)s AND c.fields ->> 'url' = %(url)s
  AND q.state <> 'decided' LIMIT 1
"""
# A person already said no (or "hold") to these same hours for this page: do not ask again until they change.
DECIDED_NO = """
SELECT 1 FROM public.candidates c JOIN public.verification_queue q ON q.candidate_id = c.id
WHERE c.source_id = %(src)s::uuid AND c.fields ->> 'type' = %(type)s AND c.fields ->> 'url' = %(url)s
  AND c.fields -> 'new_hours' = %(new)s::jsonb AND q.state = 'decided' AND q.decision IN ('reject', 'hold') LIMIT 1
"""
INSERT_REVIEW = """
INSERT INTO public.candidates (kind, fields, evidence, source_id, decision)
VALUES ('venue_change', %(fields)s::jsonb, %(evidence)s::jsonb, %(src)s::uuid, 'queued') RETURNING id
"""
INSERT_QUEUE = """
INSERT INTO public.verification_queue (candidate_id, reason_codes, due_by)
VALUES (%(cand)s, ARRAY['mid_confidence'], now() + interval '7 days')
"""


def _queue(cur: Any, src: Source, page: Page, fields: dict, kind: str, text: str) -> None:
    cur.execute(OPEN_REVIEW, {"src": src.id, "url": page.url, "type": fields["type"]})
    if cur.fetchone():
        return
    if fields["type"] == "venue_site_hours":
        cur.execute(DECIDED_NO, {"src": src.id, "url": page.url, "type": fields["type"],
                                 "new": json.dumps(fields["new_hours"])})
        if cur.fetchone():
            return
    cur.execute(INSERT_REVIEW, {"fields": json.dumps({**fields, "url": page.url, "venue": page.venue, "kind": page.kind}),
                                "evidence": json.dumps({"kind": kind, "text": text, "note": text}), "src": src.id})
    cur.execute(INSERT_QUEUE, {"cand": cur.fetchone()[0]})


def _send_to_review(conn: Any, src: Source, page: Page, found: list[Match]) -> None:
    with conn.cursor() as cur:
        text = f"{len(found)} places match {page.venue} on {host_of(page.url)}; a person picks the one this page is about."
        _queue(cur, src, page, {"type": "venue_site_match", "places": [m.place_id for m in found]}, "several_matches", text)


def stored_week(read: dict) -> dict:
    """All seven days as places.hours holds them: times, [] when the site says closed, and null when the
    day was not read. Screens show null as "Not known"; a missing key would read as "Closed"."""
    return {str(d): read.get(str(d)) for d in range(7)}


def _days_known(week: dict) -> int:
    return sum(v is not None for v in week.values())


def _days_lost(current: dict, new: dict) -> list[str]:
    """The days the stored week knows (times or closed) that the new read does not."""
    return [name for d, name in enumerate(DAY_NAMES) if current.get(str(d)) is not None and new.get(str(d)) is None]


def _hours_decision(cur: Any, src: Source, page: Page, place_id: str, new: dict) -> bool:
    """True when these hours may be written. Hours are taken from `hours` pages only while a venue_site value
    exists; and a value that leaves any stored day not read is never written without a person, however many
    days it covers."""
    cur.execute(LAST_SITE_HOURS, {"place": place_id, "src": src.id})
    row = cur.fetchone()
    if row is None:
        return True
    current = row[0] if isinstance(row[0], dict) else json.loads(row[0])
    if page.kind != "hours":
        return False  # a menu or prices page never replaces hours that the hours page gave
    lost = _days_lost(current, new)
    if not lost:
        return True
    text = (f"{page.venue}: the hours page now gives {_days_known(new)} days, the stored hours give "
            f"{_days_known(current)}. It would lose: {', '.join(lost)}. Not changed; a person decides.")
    _queue(cur, src, page, {"type": "venue_site_hours", "place_id": place_id, "new_hours": new, "current_hours": current},
           "fewer_days", text)
    return False


def write(conn: Any, site: Site, page: Page, facts: Facts, page_hash: str, now: datetime | None = None) -> Written:
    """Write one page's facts in the caller's transaction. Raises SourceOff when the source is off."""
    src = require_on(conn)
    if facts.empty():
        return Written("empty")
    found = matches(conn, page)
    if not found:
        return Written("no_match")
    if len(found) > 1:
        _send_to_review(conn, src, page, found)
        return Written("review")
    m = found[0]
    if m.taken_down:
        return Written("taken_down")
    at = now or datetime.now(UTC)
    written = Written("written")
    with conn.cursor() as cur:
        cur.execute("SELECT set_config('tonightly.source', %s, true)", (SOURCE_KEY,))
        raw = {"kind": page.kind, "page_hash": page_hash, "credit": credit(site, page), "licence_class": LICENCE_CLASS}
        if facts.menu_url:
            raw["menu_url"] = facts.menu_url
        cur.execute(UPSERT_SOURCE_ROW, {"place": m.place_id, "url": page.url, "licence": LICENCE_TEXT,
                                        "credit": credit(site, page), "at": at, "version": EXTRACT_VERSION,
                                        "facts": json.dumps(raw)})
        week = stored_week(facts.hours) if facts.hours else {}
        values = {"hours": week} if week and _hours_decision(cur, src, page, m.place_id, week) else {}
        if facts.price_band:
            values["price_band"] = facts.price_band
        for field_name, value in values.items():
            cur.execute(INSERT_VALUE, {"place": m.place_id, "field": field_name, "value": json.dumps(value),
                                       "src": src.id, "at": at, "conf": CONFIDENCE})
        written.hours = "hours" in values
        if facts.items:
            cur.execute(VENUE_MENU, {"place": m.place_id})
            if cur.fetchone():
                written.outcome = "venue_menu_kept" if not values else "written"
            else:
                cur.execute(LAST_SITE_MENU, {"place": m.place_id})
                last = cur.fetchone()
                if last and last[0] == page_hash:
                    written.outcome = "unchanged" if not values else "written"
                else:
                    cur.execute(INSERT_MENU, {"place": m.place_id, "at": at, "hash": page_hash})
                    menu_id = cur.fetchone()[0]
                    for it in facts.items:
                        cur.execute(INSERT_ITEM, {"menu": menu_id, "name": it.name, "section": it.section,
                                                  "price": it.price_minor, "currency": it.currency})
                    written.menu_items = len(facts.items)
        if values:
            cur.execute("SELECT private.recompute_place_fields(%s::uuid)", (m.place_id,))
        elif written.outcome == "written" and not written.menu_items:
            written.outcome = "hours_held"  # the hours were kept back (see _hours_decision); nothing else to write
    return written


# Opt-outs in the database -------------------------------------------------------------------------------

DISCOVERY_OPTOUTS = "SELECT kind, value FROM public.discovery_optouts WHERE kind IN ('domains', 'urls', 'venues')"
SOURCE_OPTOUTS = "SELECT scope, pattern FROM public.source_optouts WHERE scope IN ('domain', 'url', 'venue')"
SCOPE_TO_KIND = {"domain": "domains", "url": "urls", "venue": "venues"}
KIND_TO_SCOPE = {"domains": "domain", "urls": "url", "venues": "venue"}


def read_optouts(conn: Any) -> list[tuple[str, str]]:
    """(kind, value) for every domain, URL and venue opt-out in the database: the admin console's takedowns
    (discovery_optouts) and the source-wide list (source_optouts). Raises when it cannot be read."""
    out: list[tuple[str, str]] = []
    with conn.cursor() as cur:
        cur.execute(DISCOVERY_OPTOUTS)
        out += [(str(k), str(v)) for k, v in cur.fetchall()]
        cur.execute(SOURCE_OPTOUTS)
        out += [(SCOPE_TO_KIND[str(s)], str(p)) for s, p in cur.fetchall() if str(s) in SCOPE_TO_KIND]
    return out


def record_optout(conn: Any, host: str) -> None:
    """Record a host opt-out in the database, the same way the admin console's takedown does."""
    with conn.cursor() as cur:
        cur.execute("SELECT private.admin_add_optout(%s, 'domain', NULL)", (host_of(host) or host.strip().lower(),))


# Takedown ----------------------------------------------------------------------------------------------

PLACES_OF_HOST = """
SELECT DISTINCT place_id::text FROM public.place_sources
WHERE source = 'venue_site' AND (source_id LIKE %(a)s OR source_id LIKE %(b)s OR source_id = %(c)s OR source_id = %(d)s)
"""


def takedown_host(conn: Any, host: str) -> dict[str, int]:
    """Remove one site's menus, values and provenance rows. The caller also adds the host to the opt-out
    list, so it is never fetched again. Works with the source on or off."""
    src = source(conn)
    h = host.strip().lower()
    with conn.cursor() as cur:
        cur.execute(PLACES_OF_HOST, {"a": f"https://{h}/%", "b": f"http://{h}/%", "c": f"https://{h}",
                                     "d": f"http://{h}"})
        places = [r[0] for r in cur.fetchall()]
        counts = {"places": len(places), "menus": 0, "values": 0, "source_rows": 0}
        if not places:
            return counts
        cur.execute("DELETE FROM public.menus WHERE source = 'venue_site' AND place_id = ANY(%s::uuid[])", (places,))
        counts["menus"] = cur.rowcount
        if src is not None:
            cur.execute("DELETE FROM public.place_field_values WHERE source_id = %s::uuid AND place_id = ANY(%s::uuid[])",
                        (src.id, places))
            counts["values"] = cur.rowcount
        cur.execute("DELETE FROM public.place_sources WHERE source = 'venue_site' AND place_id = ANY(%s::uuid[]) "
                    "AND (source_id LIKE %s OR source_id LIKE %s)", (places, f"https://{h}/%", f"http://{h}/%"))
        counts["source_rows"] = cur.rowcount
        for pid in places:
            cur.execute("SELECT private.recompute_place_fields(%s::uuid, ARRAY['hours', 'price_band'])", (pid,))
    return counts


def takedown_all(conn: Any) -> dict[str, Any]:
    """The whole source: the shared purge (it pauses the source and removes its values, provenance rows
    and candidates, with a purge_runs record), then every venue_site menu."""
    src = source(conn)
    report: dict[str, Any] = {}
    with conn.cursor() as cur:
        if src is not None:
            cur.execute("SELECT private.purge_source(%s::uuid)", (src.id,))
            report["purge"] = cur.fetchone()[0]
        cur.execute("DELETE FROM public.menus WHERE source = 'venue_site'")
        report["menus"] = cur.rowcount
    return report
