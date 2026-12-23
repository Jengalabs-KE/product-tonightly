"""Wikipedia pageviews job: `python -m tonightly_ingest.wikiviews <command>`.

Commands (WIKIVIEWS.md has the details):
  link --area nairobi                    find which live places and upcoming events have their own article
  run --area nairobi [--limit N] [--dry-run]   fetch daily views by people for linked articles
  takedown --place ID | --event ID | --article URL [--request ID]   delete and never add again
  status                                 the switch, the coverage and the last runs

Before any request: INGEST_CONTACT must be set (Nilay's decision D11), the source row
`wikipedia_pageviews` must exist and be switched on (it is created paused, and only Nilay unpauses
it), and no domain opt-out may cover Wikipedia. Otherwise the job says why and exits 0 with
nothing fetched and nothing written.
"""

from __future__ import annotations

import argparse
import os
import sys
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from typing import Protocol

from ._optout_link import domain_covers
from .areas import AREAS, BBox
from .wikiviews_client import (
    LANGUAGES,
    CapReached,
    Client,
    ItemError,
    Stop,
    contact_ok,
    geosearch_url,
    urllib_transport,
)
from .wikiviews_link import (
    SPLIT_MAX_DEPTH,
    SPLIT_MAX_REQUESTS,
    TILE_LIMIT,
    TILE_RADIUS_M,
    Article,
    Circle,
    Item,
    Link,
    article_url,
    eligible,
    link,
    parse_article_url,
    parse_geosearch,
    reconcile,
    split_circle,
    tiles,
    url_optout_ids,
)
from .wikiviews_views import ViewRow, last_full_day, newest_day, request_url, shape, window

SOURCE_KEY = "wikipedia_pageviews"
SOURCE_NAME = "Wikipedia page views (Wikimedia pageviews API)"
SOURCE_URL = "https://wikimedia.org/api/rest_v1/metrics/pageviews"
SCHEDULE = "daily views at 15:30 Africa/Nairobi (12:30 UTC); links weekly"
CREDIT = "Page view counts: Wikimedia Foundation pageviews API (CC0), wikimedia.org"
CONTACT_ENV = "INGEST_CONTACT"

WAITING_D11 = (
    "Waiting on Nilay's decision D11 (the contact detail named in the User-Agent). "
    f"Set {CONTACT_ENV} to an email address, an https page or User:Name. Nothing was fetched or written."
)


class Stopped(Exception):
    """The kill switch is off for this source (paused or opted out): nothing was written."""


@dataclass(frozen=True)
class SourceState:
    id: str
    paused: bool
    opted_out: bool


@dataclass(frozen=True)
class StoredLink:
    id: str
    link: Link
    checked_through: date | None
    blocked: bool = False
    active: bool = True  # False: dropped by `link`; views kept, nothing fetched until a search finds it again


class Store(Protocol):
    def ensure_source(self) -> SourceState: ...
    def get_source(self) -> SourceState | None: ...
    def domain_opted_out(self) -> bool: ...
    def items(self, bbox: BBox) -> list[Item]: ...
    def links(self) -> list[StoredLink]: ...
    def ineligible_items(self) -> set[tuple[str, str]]: ...
    def apply_links(self, add: list[Link], drop: list[tuple[str, str, int]], src: SourceState,
                    fetched_at: datetime) -> dict: ...
    def refresh_blocked(self) -> int: ...
    def links_due(self, src: SourceState, limit: int | None) -> list[StoredLink]: ...
    def write_views(self, link_id: str, rows: list[ViewRow], through: date | None, fetched_at: datetime) -> int: ...
    def takedown(self, kind: str, item_id: str | None, lang: str | None, title: str | None,
                 request_id: str | None) -> dict: ...
    def start_run(self, command: str, area: str | None, dry_run: bool) -> int: ...
    def finish_run(self, run_id: int, state: str, counts: dict, note: str | None = None) -> None: ...
    def status(self) -> dict: ...


ClientFactory = Callable[[str], Client]


def default_client(contact: str) -> Client:
    return Client(transport=urllib_transport, contact=contact)


@dataclass
class Outcome:
    code: int
    message: str
    counts: dict = field(default_factory=dict)


def gate(store: Store, env: dict, *, create: bool = True) -> tuple[SourceState | None, str | None, Outcome | None]:
    """(source, contact, None) when the job may make requests; else (.., .., the outcome to report).
    The contact is checked first, before the database is touched."""
    contact = (env.get(CONTACT_ENV) or "").strip()
    if not contact_ok(contact):
        return None, None, Outcome(0, WAITING_D11)
    src = store.ensure_source() if create else store.get_source()
    if src is None:
        return None, contact, Outcome(0, f"No source {SOURCE_KEY!r} yet. Nothing was fetched or written.")
    if src.opted_out or src.paused:
        state = "opted out" if src.opted_out else "paused (kill switch)"
        return src, contact, Outcome(0, (
            f"Source {SOURCE_KEY} is {state}. Nothing was fetched or written. "
            "Switching it on is Nilay's decision (WIKIVIEWS.md, 'Who turns it on')."))
    if store.domain_opted_out():
        return src, contact, Outcome(
            0, "A domain opt-out covers Wikipedia or Wikimedia. Nothing was fetched or written.")
    return src, contact, None


@dataclass
class SplitBudget:
    """Extra geosearch requests `link` may still spend on splitting full circles, all languages together."""
    left: int
    used: int = 0


def search_circle(client: Client, lang: str, circle: Circle, articles: dict[tuple[str, int], Article],
                  budget: SplitBudget) -> tuple[list[Circle], bool]:
    """Ask for one circle. If the answer is at the cap, ask again with four smaller circles that cover it,
    down to SPLIT_MAX_DEPTH and while `budget` lasts, at the client's usual slow rate. Returns the circles
    still full when splitting had to stop (their articles may be cut off) and whether the first was full."""
    still_full: list[Circle] = []
    first_full = False
    todo: list[tuple[Circle, int]] = [(circle, 0)]
    while todo:
        c, depth = todo.pop(0)
        found = parse_geosearch(lang, client.get_json(geosearch_url(lang, c[0], c[1], int(c[2]), TILE_LIMIT)))
        for a in found:
            articles[(a.lang, a.page_id)] = a
        if len(found) < TILE_LIMIT:
            continue
        first_full = first_full or depth == 0
        children = split_circle(c)
        if depth >= SPLIT_MAX_DEPTH or budget.left < len(children):
            still_full.append(c)
            continue
        budget.left -= len(children)
        budget.used += len(children)
        todo.extend((ch, depth + 1) for ch in children)
    return still_full, first_full


def cmd_link(store: Store, area: str, env: dict, make_client: ClientFactory = default_client) -> Outcome:
    bbox = AREAS[area]
    src, contact, stop = gate(store, env)
    if stop or src is None or contact is None:
        return stop or Outcome(0, "Nothing was fetched or written.")
    run_id = store.start_run("link", area, False)
    items = store.items(bbox)
    ok, _ = eligible(items, bbox)
    client = make_client(contact)
    articles: dict[tuple[str, int], Article] = {}
    searched: list[str] = []
    full_tiles = 0
    still_full: dict[str, list[Circle]] = {}
    budget = SplitBudget(SPLIT_MAX_REQUESTS)
    note = None
    state = "finished"
    centres = tiles(((it.lat, it.lng) for it in ok), bbox)
    try:
        for lang in LANGUAGES:
            for lat, lng in centres:
                full, was_full = search_circle(client, lang, (lat, lng, float(TILE_RADIUS_M)), articles, budget)
                full_tiles += was_full
                if full:
                    still_full.setdefault(lang, []).extend(full)
            # The language was searched to the end. A circle still full at the split limit was cut off at
            # the cap: reconcile protects only the stored links of items near such a circle.
            searched.append(lang)
    except Stop as exc:
        state, note = "stopped", str(exc)
    except ItemError as exc:
        state, note = "stopped", f"a geosearch request failed: {exc}"
    result = link(items, articles.values(), bbox)
    coords = {(it.kind, it.id): (it.lat, it.lng) for it in items}
    # An inactive link is not "existing": if this search finds it again, it is made active again.
    rec = reconcile((s.link for s in store.links() if s.active), result.links, searched,
                    ineligible=store.ineligible_items(), full_circles=still_full, coords=coords)
    counts = {**result.coverage(), "tiles": len(centres), "full_tiles": full_tiles, "languages_searched": searched,
              "languages_cut_off": sorted(still_full), "circles_still_full": sum(map(len, still_full.values())),
              "split_requests": budget.used, "links_renamed": len(rec.rename), "requests": client.requests_made}
    try:
        counts.update(store.apply_links(rec.add + rec.rename, rec.drop, src, datetime.now(UTC)))
    except Stopped as exc:
        store.finish_run(run_id, "stopped", counts, str(exc))
        return Outcome(0, str(exc), counts)
    store.finish_run(run_id, state, counts, note)
    msg = _coverage_line(counts)
    if state == "stopped":
        return Outcome(3, f"Stopped: {note}\n{msg}", counts)
    return Outcome(0, msg, counts)


def _coverage_line(c: dict) -> str:
    return (f"Coverage: {c.get('items_checked', 0)} items checked, {c.get('items_linked', 0)} linked, "
            f"{c.get('pairs_skipped', 0)} doubtful pairs skipped {c.get('skipped_by_reason', {})}; "
            f"{c.get('items_excluded', 0)} not eligible (removed, held, opted out, not going-out, outside the box).")


def cmd_run(store: Store, area: str, env: dict, *, limit: int | None = None, dry_run: bool = False,
            make_client: ClientFactory = default_client, now: datetime | None = None) -> Outcome:
    if area not in AREAS:
        raise SystemExit(f"unknown area {area!r}")
    newest = last_full_day(now)
    if dry_run:
        src = store.get_source()
        if src is None:
            return Outcome(0, f"Dry run: no source {SOURCE_KEY!r} yet, so no links. Nothing fetched or written.")
        lines = [f"Dry run: source {SOURCE_KEY} paused={src.paused} opted_out={src.opted_out}. Would ask for:"]
        for s in store.links_due(src, limit):
            w = window(s.checked_through, newest)
            if w:
                lines.append("  " + request_url(s.link.lang, s.link.title, w))
        lines.append("Nothing was fetched or written.")
        return Outcome(0, "\n".join(lines))
    src, contact, stop = gate(store, env)
    if stop or src is None or contact is None:
        return stop or Outcome(0, "Nothing was fetched or written.")
    run_id = store.start_run("run", area, False)
    store.refresh_blocked()
    client = make_client(contact)
    counts = {"links_due": 0, "up_to_date": 0, "fetched": 0, "no_data": 0, "rows": 0, "items_dropped": 0,
              "errors": 0}
    state, note = "finished", None
    try:
        for s in store.links_due(src, limit):
            counts["links_due"] += 1
            w = window(s.checked_through, newest)
            if w is None:
                counts["up_to_date"] += 1
                continue
            url = request_url(s.link.lang, s.link.title, w)
            try:
                data = client.get_json(url)
            except ItemError:
                counts["errors"] += 1
                continue
            fetched_at = datetime.now(UTC)
            rows, dropped = shape(data, link_id=s.id, lang=s.link.lang, title=s.link.title, w=w, api_url=url,
                                  source_id=src.id, fetched_at=fetched_at)
            counts["fetched"] += 1
            counts["no_data"] += not rows
            counts["items_dropped"] += dropped
            # checked_through moves only to the newest day the API returned; a 404 or an empty answer
            # leaves it where it was, so a day that loads late is asked for again.
            counts["rows"] += store.write_views(s.id, rows, newest_day(rows), fetched_at)
    except CapReached as exc:
        note = str(exc)
    except Stop as exc:
        state, note = "stopped", str(exc)
    except Stopped as exc:
        state, note = "stopped", str(exc)
    counts["requests"] = client.requests_made
    store.finish_run(run_id, state, counts, note)
    msg = f"Views: {counts}" + (f"\n{note}" if note else "")
    return Outcome(3 if state == "stopped" else 0, msg, counts)


def cmd_takedown(store: Store, *, place: str | None = None, event: str | None = None, article: str | None = None,
                 request: str | None = None) -> Outcome:
    given = [x for x in (place, event, article) if x]
    if len(given) != 1:
        raise SystemExit("give exactly one of --place, --event or --article")
    if article:
        lang, title = parse_article_url(article)
        if lang not in LANGUAGES:
            raise SystemExit(f"only {LANGUAGES} Wikipedias are read; nothing to take down for {lang}")
        counts = store.takedown("article", None, lang, title, request)
    else:
        counts = store.takedown("place" if place else "event", place or event, None, None, request)
    return Outcome(0, f"Taken down: {counts}. It will not be linked again.", counts)


# --- Postgres -------------------------------------------------------------------------------------------

ITEMS_SQL = """
select 'place', p.id::text, p.name, extensions.st_y(p.location::extensions.geometry),
       extensions.st_x(p.location::extensions.geometry), p.category, null::text,
       (p.status = 'closed_permanently' or private.admin_takedown_hold('places', p.id) is not null
        or exists (select 1 from ranking.wikipedia_optouts o where o.kind = 'place' and o.item_id = p.id)
        or exists (select 1 from ranking.buzz_optouts b where b.kind = 'place' and b.id = p.id)) as blocked
  from public.places p
 where p.listing_status = 'live'
   and p.location operator(extensions.&&)
       extensions.st_makeenvelope(%(x0)s, %(y0)s, %(x1)s, %(y1)s, 4326)::extensions.geography
union all
select 'event', e.id::text, e.title, extensions.st_y(l.loc::extensions.geometry),
       extensions.st_x(l.loc::extensions.geometry), e.category, s.title,
       (private.admin_takedown_hold('events', e.id) is not null
        or exists (select 1 from ranking.wikipedia_optouts o where o.kind = 'event' and o.item_id = e.id)
        or exists (select 1 from ranking.buzz_optouts b where b.kind = 'event' and b.id = e.id)) as blocked
  from public.events e
  left join public.places p on p.id = e.place_id
  left join public.event_series s on s.id = e.series_id
 cross join lateral (select coalesce(e.venue_location, p.location) as loc) l
 where e.listing_status = 'live' and e.status not in ('cancelled')
   and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()
   and l.loc is not null
   and l.loc operator(extensions.&&)
       extensions.st_makeenvelope(%(x0)s, %(y0)s, %(x1)s, %(y1)s, 4326)::extensions.geography
"""

LINKS_SQL = """
select id::text, kind, item_id::text, lang, title, page_id, how, distance_m, coalesce(name_score, 0), checked_through,
       blocked, active
  from ranking.wikipedia_article_links
"""

# Stored links whose item can no longer be linked, whatever area is searched: the same state rules as
# ITEMS_SQL (live; a place not closed for good; an event not cancelled and not ended), or the item is gone.
INELIGIBLE_SQL = """
select l.kind, l.item_id::text
  from ranking.wikipedia_article_links l
 where l.active
   and case when l.kind = 'place' then not exists (
               select 1 from public.places p
                where p.id = l.place_id and p.listing_status = 'live'
                  and p.status is distinct from 'closed_permanently')
        else not exists (
               select 1 from public.events e
                where e.id = l.event_id and e.listing_status = 'live' and e.status not in ('cancelled')
                  and coalesce(e.ends_at, e.starts_at + interval '6 hours') > now()) end
"""

URL_OPTOUTS_SQL = "select pattern from public.source_optouts where scope = 'url' and pattern ilike '%%wikipedia.org/%%'"

REFRESH_BLOCKED_SQL = """
update ranking.wikipedia_article_links l set blocked = x.blk
  from (select l2.id,
               coalesce(case when l2.kind = 'place' then
                   (select p.listing_status <> 'live' or p.status = 'closed_permanently'
                           or private.admin_takedown_hold('places', p.id) is not null
                      from public.places p where p.id = l2.place_id)
                 else
                   (select e.listing_status <> 'live' or e.status = 'cancelled'
                           or private.admin_takedown_hold('events', e.id) is not null
                      from public.events e where e.id = l2.event_id) end, true)
               or exists (select 1 from ranking.buzz_optouts b where b.kind = l2.kind and b.id = l2.item_id)
               or l2.id = any(%(url_ids)s::uuid[]) as blk
          from ranking.wikipedia_article_links l2) x
 where x.id = l.id and l.blocked is distinct from x.blk
"""


OUR_HOSTS = ("en.wikipedia.org", "sw.wikipedia.org", "wikimedia.org")


def domains_name_wikipedia(patterns: Iterable[str]) -> bool:
    """A domain opt-out names a host this job reads, however it is typed."""
    return any(domain_covers(p, h) for p in patterns for h in OUR_HOSTS)


class PgStore:
    def __init__(self, conn) -> None:
        self.conn = conn

    def _commit(self) -> None:
        self.conn.commit()

    def _rollback(self) -> None:
        self.conn.rollback()

    def _one(self, sql: str, params: Iterable | dict = ()):
        with self.conn.cursor() as cur:
            cur.execute(sql, params)
            return cur.fetchone()

    def get_source(self) -> SourceState | None:
        row = self._one(
            "select id::text, paused, opted_out, type, licence_class from public.sources where key = %s", (SOURCE_KEY,))
        if not row:
            return None
        if row[3] != "dataset" or row[4] != "open":
            raise SystemExit(f"Source {SOURCE_KEY!r} is not an open dataset source (type {row[3]}, licence {row[4]}).")
        return SourceState(row[0], row[1], row[2])

    def ensure_source(self) -> SourceState:
        """Created on first use, paused. Never unpaused here: that is Nilay's switch."""
        with self.conn.cursor() as cur:
            cur.execute(
                """insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability,
                                               schedule, paused)
                   values (%s, 'dataset', %s, %s, 'open', 1, 0.6, %s, true) on conflict do nothing""",
                (SOURCE_KEY, SOURCE_NAME, SOURCE_URL, SCHEDULE))
        self._commit()
        src = self.get_source()
        if src is None:
            raise SystemExit(f"Could not create source {SOURCE_KEY!r} (another source holds its URL?).")
        return src

    def domain_opted_out(self) -> bool:
        with self.conn.cursor() as cur:
            cur.execute("select pattern from public.source_optouts where scope = 'domain'")
            return domains_name_wikipedia(r[0] for r in cur.fetchall())

    def items(self, bbox: BBox) -> list[Item]:
        with self.conn.cursor() as cur:
            cur.execute(ITEMS_SQL, {"x0": bbox.min_lng, "y0": bbox.min_lat, "x1": bbox.max_lng, "y1": bbox.max_lat})
            return [Item(r[0], r[1], r[2], float(r[3]), float(r[4]), r[5] or "", r[6], bool(r[7]))
                    for r in cur.fetchall()]

    @staticmethod
    def _stored(r) -> StoredLink:
        return StoredLink(r[0], Link(r[1], r[2], r[3], r[4], int(r[5]), r[6], float(r[7]), float(r[8])), r[9],
                          bool(r[10]), bool(r[11]))

    def links(self) -> list[StoredLink]:
        with self.conn.cursor() as cur:
            cur.execute(LINKS_SQL)
            return [self._stored(r) for r in cur.fetchall()]

    def ineligible_items(self) -> set[tuple[str, str]]:
        """(kind, item_id) of stored links whose item is ended, cancelled, closed or no longer live, judged
        from the item's own state and not from the area: an item outside the searched area is not here."""
        with self.conn.cursor() as cur:
            cur.execute(INELIGIBLE_SQL)
            return {(r[0], r[1]) for r in cur.fetchall()}

    def apply_links(self, add, drop, src, fetched_at) -> dict:
        import psycopg

        out = {"links_added": 0, "links_dropped": 0, "links_refused_opted_out": 0}
        try:
            with self.conn.cursor() as cur:
                for kind, item_id, page_id in drop:
                    # Inactive, not deleted: the stored views stay (only a takedown or purge deletes them).
                    cur.execute("""update ranking.wikipedia_article_links set active = false
                                    where kind = %s and item_id = %s and page_id = %s and active""",
                                (kind, item_id, page_id))
                    out["links_dropped"] += cur.rowcount
                for lk in add:
                    try:
                        with self.conn.transaction():
                            # The same article of the same item (a rename, or found again after a drop): the
                            # row takes the new title and is active; its views stay. Nothing is deleted here:
                            # the unique rules cover active links only, so an inactive row never blocks.
                            cur.execute(
                                """update ranking.wikipedia_article_links
                                      set active = true, title = %s, how = %s, distance_m = %s, name_score = %s
                                    where kind = %s and item_id = %s and lang = %s and page_id = %s""",
                                (lk.title, lk.how, lk.distance_m, lk.name_score, lk.kind, lk.item_id, lk.lang,
                                 lk.page_id))
                            if cur.rowcount:
                                out["links_reactivated"] = out.get("links_reactivated", 0) + cur.rowcount
                                continue
                            cur.execute(
                                """insert into ranking.wikipedia_article_links
                                     (kind, place_id, event_id, lang, title, page_id, how, distance_m, name_score,
                                      source_id, fetched_at)
                                   values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                                   on conflict do nothing""",
                                (lk.kind, lk.item_id if lk.kind == "place" else None,
                                 lk.item_id if lk.kind == "event" else None, lk.lang, lk.title, lk.page_id, lk.how,
                                 lk.distance_m, lk.name_score, src.id, fetched_at))
                            out["links_added"] += cur.rowcount
                    except psycopg.errors.UniqueViolation:
                        # Waking an old row would give the item, or the article, a second active link.
                        # The active one wins; the old row stays inactive with its views.
                        out["links_refused_taken"] = out.get("links_refused_taken", 0) + 1
                    except psycopg.errors.RaiseException as exc:
                        if "opted out" not in str(exc):
                            raise
                        out["links_refused_opted_out"] += 1
            self._commit()
        except psycopg.errors.ObjectNotInPrerequisiteState as exc:
            self._rollback()
            raise Stopped(f"Source {SOURCE_KEY} refuses writes (paused or opted out): {exc}") from exc
        return out

    def refresh_blocked(self) -> int:
        """Blocks every link whose item is held, removed or opted out, or whose article URL is in
        public.source_optouts (scope url), whenever that opt-out was added. The stored pattern is
        lower-cased; the match decodes both sides, so the plain and the percent-encoded forms work."""
        with self.conn.cursor() as cur:
            cur.execute(URL_OPTOUTS_SQL)
            patterns = [r[0] for r in cur.fetchall()]
            url_ids: list[str] = []
            if patterns:
                cur.execute("select id::text, lang, title from ranking.wikipedia_article_links")
                url_ids = url_optout_ids(cur.fetchall(), patterns)
            cur.execute(REFRESH_BLOCKED_SQL, {"url_ids": url_ids})
            n = cur.rowcount
        self._commit()
        return n

    def links_due(self, src, limit) -> list[StoredLink]:
        # Oldest attempt first, so a link whose article never returns data cannot starve the others.
        with self.conn.cursor() as cur:
            cur.execute(LINKS_SQL + " where not blocked and active and source_id = %s "
                        "order by updated_at, id limit %s", (src.id, limit))
            return [self._stored(r) for r in cur.fetchall()]

    def write_views(self, link_id, rows, through: date | None, fetched_at) -> int:
        import psycopg

        try:
            with self.conn.cursor() as cur:
                for r in rows:
                    cur.execute(
                        """insert into ranking.wikipedia_views (link_id, day, views, api_url, source_id, fetched_at)
                           values (%s, %s, %s, %s, %s, %s)
                           on conflict (link_id, day) do update set views = excluded.views, api_url = excluded.api_url,
                             fetched_at = excluded.fetched_at
                           where (wikipedia_views.views, wikipedia_views.api_url)
                                 is distinct from (excluded.views, excluded.api_url)""",
                        (r.link_id, r.day, r.views, r.api_url, r.source_id, r.fetched_at))
                if through is None:
                    # Nothing returned (404 or empty): checked_through stays; touch the link so it goes
                    # to the back of the queue (updated_at is set by the touch trigger).
                    cur.execute("update ranking.wikipedia_article_links set updated_at = now() where id = %s",
                                (link_id,))
                else:
                    cur.execute("""update ranking.wikipedia_article_links
                                      set checked_through = greatest(coalesce(checked_through, %s), %s),
                                          fetched_at = %s
                                    where id = %s""", (through, through, fetched_at, link_id))
            self._commit()
        except psycopg.errors.ObjectNotInPrerequisiteState as exc:
            self._rollback()
            raise Stopped(f"Source {SOURCE_KEY} refuses writes (paused or opted out): {exc}") from exc
        return len(rows)

    def takedown(self, kind, item_id, lang, title, request_id) -> dict:
        with self.conn.cursor() as cur:
            if kind == "article":
                cur.execute("select count(*) from ranking.wikipedia_views v join ranking.wikipedia_article_links l "
                            "on l.id = v.link_id where l.lang = %s and l.title = %s", (lang, title))
                views = cur.fetchone()[0]
                cur.execute("delete from ranking.wikipedia_article_links where lang = %s and title = %s", (lang, title))
                links = cur.rowcount
                cur.execute("""insert into ranking.wikipedia_optouts (kind, lang, title, request_id, reason)
                               values ('article', %s, %s, %s, 'takedown') on conflict do nothing""",
                            (lang, title, request_id))
                cur.execute("select private.admin_add_optout(%s, 'url', %s)", (article_url(lang, title), request_id))
            else:
                cur.execute("select count(*) from ranking.wikipedia_views v join ranking.wikipedia_article_links l "
                            "on l.id = v.link_id where l.kind = %s and l.item_id = %s", (kind, item_id))
                views = cur.fetchone()[0]
                cur.execute("delete from ranking.wikipedia_article_links where kind = %s and item_id = %s",
                            (kind, item_id))
                links = cur.rowcount
                cur.execute("""insert into ranking.wikipedia_optouts (kind, item_id, request_id, reason)
                               values (%s, %s, %s, 'takedown') on conflict do nothing""", (kind, item_id, request_id))
            cur.execute("insert into ranking.wikipedia_runs (command, state, counts, finished_at) "
                        "values ('takedown', 'finished', "
                        "jsonb_build_object('links', %s::int, 'views', %s::int), now())",
                        (links, views))
        self._commit()
        return {"links_deleted": links, "views_deleted": views}

    def start_run(self, command, area, dry_run) -> int:
        row = self._one("insert into ranking.wikipedia_runs (command, area, dry_run) values (%s, %s, %s) returning id",
                        (command, area, dry_run))
        self._commit()
        return int(row[0])

    def finish_run(self, run_id, state, counts, note=None) -> None:
        from psycopg.types.json import Jsonb

        self._rollback()  # whatever a failed statement left open; finished work is already committed
        with self.conn.cursor() as cur:
            cur.execute("update ranking.wikipedia_runs set state = %s, counts = %s, note = %s, finished_at = now() "
                        "where id = %s", (state, Jsonb(counts), note, run_id))
        self._commit()

    def status(self) -> dict:
        src = self.get_source()
        out: dict = {"source": SOURCE_KEY, "exists": src is not None,
                     "paused": src.paused if src else None, "opted_out": src.opted_out if src else None,
                     "credit": CREDIT}
        row = self._one("""select count(*) filter (where active), count(*) filter (where active and blocked),
                                  count(*) filter (where active and lang = 'en'),
                                  count(*) filter (where active and lang = 'sw'),
                                  count(distinct (kind, item_id)) filter (where active),
                                  count(*) filter (where not active)
                             from ranking.wikipedia_article_links""")
        out["links"] = {"total": row[0], "blocked": row[1], "en": row[2], "sw": row[3], "items": row[4],
                        "inactive": row[5]}
        row = self._one("select count(*), min(day), max(day) from ranking.wikipedia_views")
        out["views"] = {"rows": row[0], "first_day": str(row[1]) if row[1] else None,
                        "last_day": str(row[2]) if row[2] else None}
        for cmd in ("link", "run"):
            row = self._one("""select state, counts, note, started_at, finished_at from ranking.wikipedia_runs
                                where command = %s order by id desc limit 1""", (cmd,))
            out[f"last_{cmd}"] = None if not row else {
                "state": row[0], "counts": row[1], "note": row[2], "started_at": str(row[3]),
                "finished_at": str(row[4]) if row[4] else None}
        last_link = out["last_link"]
        if last_link:
            out["coverage"] = _coverage_line(last_link["counts"] or {})
        return out


def _connect():
    url = os.environ.get("DATABASE_URL", "")
    if not url:
        raise SystemExit("No database: set DATABASE_URL.")
    import psycopg

    return psycopg.connect(url, connect_timeout=5)


def main(argv: list[str] | None = None, *, store: Store | None = None, env: dict | None = None,
         make_client: ClientFactory = default_client) -> int:
    ap = argparse.ArgumentParser(prog="python -m tonightly_ingest.wikiviews", description=__doc__.splitlines()[0])
    sub = ap.add_subparsers(dest="command", required=True)
    p = sub.add_parser("link", help="find articles for live places and upcoming events")
    p.add_argument("--area", required=True, choices=sorted(AREAS))
    p = sub.add_parser("run", help="fetch daily views by people for linked articles")
    p.add_argument("--area", required=True, choices=sorted(AREAS))
    p.add_argument("--limit", type=int, default=None, help="at most this many links this run")
    p.add_argument("--dry-run", action="store_true", help="list the requests; fetch and write nothing")
    p = sub.add_parser("takedown", help="delete a place's, event's or article's links and views, and never re-add")
    g = p.add_mutually_exclusive_group(required=True)
    g.add_argument("--place")
    g.add_argument("--event")
    g.add_argument("--article", help="https://en.wikipedia.org/wiki/Title")
    p.add_argument("--request", help="the takedown_requests id")
    sub.add_parser("status", help="switch, coverage and last runs")
    args = ap.parse_args(argv)
    env = dict(os.environ) if env is None else env

    if args.command in ("link", "run") and not contact_ok(env.get(CONTACT_ENV)) and not getattr(args, "dry_run", False):
        print(WAITING_D11)
        return 0
    conn = None
    if store is None:
        conn = _connect()
        store = PgStore(conn)
    try:
        if args.command == "link":
            out = cmd_link(store, args.area, env, make_client)
        elif args.command == "run":
            out = cmd_run(store, args.area, env, limit=args.limit, dry_run=args.dry_run, make_client=make_client)
        elif args.command == "takedown":
            out = cmd_takedown(store, place=args.place, event=args.event, article=args.article, request=args.request)
        else:
            import json

            print(json.dumps(store.status(), indent=2, default=str))
            return 0
        print(out.message)
        return out.code
    finally:
        if conn is not None:
            conn.close()


if __name__ == "__main__":
    sys.exit(main())
