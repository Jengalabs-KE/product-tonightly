"""Hourly search-trend counts for a city's country (plan/19 2.8 and 2.12): its own job, never the nightly loop.

    discovery search-trends --city nairobi [--dry-run]       # one hourly run (cron), behind a file lock
    discovery search-trends --city nairobi --print-status     # last run, failures in a row, rows kept
    discovery search-trends-takedown --term "..." --reason "..."   # remove a term's rows and keep it out
    discovery purge-source --source gtrends:nairobi --reason "..." # kill switch: every row goes

The route (read 8 Dec 2026; the README has the full verdict):
    https://trends.google.com/trending/rss?geo=KE, the public "Trending now" feed. robots.txt on
    trends.google.com disallows only /explore? and /trends/explore?, and Google's terms (30 Jul 2026,
    Kenya version) forbid automated access only "in violation of the machine-readable instructions on
    our web pages (for example, robots.txt ...)". The feed takes a country code only: geo=KE-30 and
    geo=KE-110 (Nairobi) answer 400, so no permitted route gives Nairobi; rows carry area "KE".
    pytrends, the internal widget endpoints, cookies, a browser and a login are never used; the
    official Trends API needs an application, which is Nilay's decision.

What is kept, per term and hour: the term, the area code, the hour, the approximate traffic number, the
source id, the feed URL, the licence class and when it was fetched. Nothing else from the feed (no news
headlines, links or pictures). A trending search can be a person's name, so a term is kept only when every
word of it is a known place, venue or live event, a going-out word from the city file, or a filler word
("in", "tonight", a year); every other term is dropped before it is stored or logged. Only the number
dropped is kept. Re-reading the same hour changes nothing (one row per source, area, term and hour).

Every request goes through PoliteFetcher (robots.txt, honest user agent, 5 s spacing, stop on 401, 403,
429, a bot check or a login redirect), and only the one feed URL above is ever asked for: any other
Google address is refused here before the fetcher sees it. A disabled, paused, opted-out, purged or
refused source makes no request. A block stops the run with no retry; the next hourly run tries again
(a host that pushed back rests 24 hours in discovery_host_blocks). Three failed runs in a row raise an
alert.
"""

from __future__ import annotations

import argparse
import fcntl
import json
import re
import sys
import unicodedata
import xml.etree.ElementTree as ET
from contextlib import contextmanager
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable, Iterator
from urllib.parse import parse_qsl, urlsplit

from .config import CityConfig, SourceConfig
from .fetch import Blocked, FetchError, PoliteFetcher, ReadRecently, RobotsUnread, SourceBlocked
from .optout import OptOutList, host_of, norm_name

ADAPTER = "search_trends"
FEED_HOST = "trends.google.com"
FEED_PATH = "/trending/rss"
HT_NS = "https://trends.google.com/trending/rss"  # the feed's namespace for ht:approx_traffic
FAIL_ALERT_AFTER = 3
# Filler words a kept term may also contain; they never make a term worth keeping on their own.
FILLER = frozenset("""in at near me the a an and of for to on this tonight today weekend week best top new
                      club clubs vs""".split())
# Country names and the city are filler too: "nairobi" alone says nothing about going out.
YEAR = re.compile(r"^(19|20)\d\d$")
# Latin letters with no plain ASCII form under NFKD, which `norm_name` therefore drops. A term is matched with
# them kept, so it must spell the known name as the name does. FOLD is their usual plain spelling (takedowns).
LETTERS = "øæœßłđðþħŧŋ"
FOLD = str.maketrans({"ø": "o", "æ": "ae", "œ": "oe", "ß": "ss", "ł": "l", "đ": "d", "ð": "d", "þ": "th", "ħ": "h",
                      "ŧ": "t", "ŋ": "n"})

SQLITE_SCHEMA = """
create table if not exists discovery_search_trends (
  id integer primary key autoincrement,
  source_key text not null, source_id text, term text not null, term_key text not null,
  area text not null, hour text not null, approx_traffic integer not null,
  feed_url text not null, licence_class text not null, fetched_at text not null, created_at text not null,
  unique (source_key, area, term_key, hour)
);
"""


class RouteRefused(Exception):
    """The address is not the one permitted feed, or the city file records a refusal: nothing is fetched."""


# ------------------------------------------------------------------ the one permitted address


# The site pushed back or sent a page that is not the feed. The job runner must not ask again (sources.conf).
EXIT_BLOCKED = 3


def feed_url(geo: str) -> str:
    return f"https://{FEED_HOST}{FEED_PATH}?geo={geo}"


def check_feed_url(url: str) -> str:
    """Return the country code when `url` is exactly the public Trending now feed for one country; refuse
    every other address (Google Maps, /explore, the internal widget API, another host, extra parameters)."""
    parts = urlsplit(url or "")
    query = parse_qsl(parts.query, keep_blank_values=True)
    if (parts.scheme != "https" or (parts.hostname or "").lower() != FEED_HOST or parts.port is not None
            or parts.path != FEED_PATH or parts.fragment or parts.username or parts.password):
        raise RouteRefused(f"{url}: only {feed_url('<country>')} is read for search trends")
    if len(query) != 1 or query[0][0] != "geo" or not re.fullmatch(r"[A-Z]{2}", query[0][1]):
        raise RouteRefused(f"{url}: the feed is read with one country code only (geo=KE); no region route was verified")
    return query[0][1]


def only_the_feed(transport, url: str):
    """Wrap a transport so the network is asked for the one feed URL and its host's robots.txt, nothing else
    (not a redirect target, not another Google page). Anything else is refused before it is sent."""
    if getattr(transport, "feed_only", None) == url:
        return transport
    robots = f"https://{FEED_HOST}/robots.txt"

    def guarded(u: str, headers: dict[str, str], timeout: float):
        if u not in (url, robots):
            raise Blocked(f"{u.split('?')[0]}: the search-trends job reads only its one feed; never fetched")
        return transport(u, headers, timeout)

    guarded.feed_only = url  # type: ignore[attr-defined]
    return guarded


# ------------------------------------------------------------------ settings


@dataclass
class TrendSettings:
    source: SourceConfig
    url: str
    geo: str
    refused: str = ""
    keep_words: tuple[str, ...] = ()
    max_terms: int = 50
    fail_alert_after: int = FAIL_ALERT_AFTER

    @property
    def id(self) -> str:
        return self.source.id


def trend_sources(city: CityConfig) -> list[SourceConfig]:
    return [s for s in city.sources if s.adapter == ADAPTER]


def settings_for(city: CityConfig, source_id: str | None = None) -> TrendSettings:
    found = [s for s in trend_sources(city) if source_id in (None, s.id)]
    if not found:
        raise SystemExit(f"no {ADAPTER} source{' ' + source_id if source_id else ''} in {city.id}")
    s = found[0]
    o = s.options
    words = tuple(sorted({spelled(w) for w in o.get("keep_words", []) if spelled(w)}))
    url = str(o.get("url") or "")
    refused = str(o.get("refused") or "").strip()
    geo = ""
    try:
        geo = check_feed_url(url)
    except RouteRefused as e:
        refused = refused or str(e)
    return TrendSettings(source=s, url=url, geo=geo, refused=refused, keep_words=words,
                         max_terms=int(o.get("max_terms", 50)),
                         fail_alert_after=max(1, int(o.get("fail_alert_after", FAIL_ALERT_AFTER))))


# ------------------------------------------------------------------ reading the feed


@dataclass
class FeedEntry:
    term: str
    traffic: int


def parse_traffic(text: str | None) -> int | None:
    """'2,000+' -> 2000, '10K+' -> 10000, '1M+' -> 1000000. Anything else: None."""
    m = re.fullmatch(r"\s*([\d,.]+)\s*([KkMm]?)\s*\+?\s*", text or "")
    if not m:
        return None
    try:
        n = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    return int(n * {"": 1, "k": 1_000, "m": 1_000_000}[m.group(2).lower()])


class NotAFeed(SourceBlocked):
    """The answer was not the RSS feed (a bot check, a consent or sign-in page): stop, never work around it."""


def parse_feed(text: str) -> list[FeedEntry]:
    """Only each item's title and approximate traffic are read. News items, links and pictures are skipped
    without being copied anywhere."""
    head = (text or "").lstrip()[:500].lower()
    if not head.startswith(("<?xml", "<rss")):
        raise NotAFeed("the answer was not the RSS feed (a web page instead); stopped, no retry this run")
    try:
        root = ET.fromstring(text)
    except ET.ParseError as e:
        raise NotAFeed(f"the feed could not be read as RSS ({e.__class__.__name__}); stopped") from e
    if root.tag != "rss" or root.find("channel") is None:
        raise NotAFeed("the answer was not an RSS channel; stopped")
    out = []
    for item in root.find("channel").findall("item"):
        title = (item.findtext("title") or "").strip()
        traffic = parse_traffic(item.findtext(f"{{{HT_NS}}}approx_traffic"))
        if title and traffic is not None:
            out.append(FeedEntry(title, traffic))
    return out


# ------------------------------------------------------------------ which terms may be kept


@dataclass
class Vocabulary:
    """Known names (venues, places, live events, areas) and going-out words, as word tuples (see `spelled`)."""

    anchors: set[tuple[str, ...]] = field(default_factory=set)
    filler: set[str] = field(default_factory=set)
    blocked: set[str] = field(default_factory=set)        # taken-down terms and venues (normalised)

    def add_anchor(self, name: str | None) -> None:
        n = spelled(name)
        if len(n) >= 3:
            self.anchors.add(tuple(n.split()))

    def keep(self, term: str) -> str | None:
        """The normalised term when it may be kept, else None. Every word must be covered by a whole known
        name, a going-out word or a filler word, and at least one known name or going-out word must be there."""
        if has_unchecked_letters(term):
            return None  # a letter normalisation would drop (other script) was never checked: drop the whole term
        key = norm_name(term)  # what is stored, and what takedowns are compared with
        if not key or self.is_blocked(key) or self.is_blocked(folded(term)):
            return None
        words = spelled(term).split()
        longest = max((len(a) for a in self.anchors), default=1)
        i, anchored = 0, False
        while i < len(words):
            for n in range(min(longest, len(words) - i), 0, -1):
                if tuple(words[i:i + n]) in self.anchors:
                    i, anchored = i + n, True
                    break
            else:
                if words[i] in self.filler or YEAR.match(words[i]):
                    i += 1
                    continue
                return None
        return key if anchored else None

    def is_blocked(self, key: str) -> bool:
        padded = f" {key} "
        return any(b and (key == b or f" {b} " in padded) for b in self.blocked)


def spelled(text: str | None) -> str:
    """`norm_name`, but the letters in LETTERS stay."""
    kept = "".join(c for c in unicodedata.normalize("NFKD", text or "") if c.isascii() or c.lower() in LETTERS)
    return " ".join(re.sub(rf"[^a-z0-9{LETTERS}]+", " ", kept.lower()).split())


def folded(text: str | None) -> str:
    """`norm_name` of the plain spelling: "Brød" is "brod" here, where `norm_name` alone says "brd"."""
    return norm_name(spelled(text).translate(FOLD))


def has_unchecked_letters(term: str) -> bool:
    """True when the term has something that `norm_name` silently drops (it keeps ASCII only) and that could
    spell a word: letters or digits of another script, and symbols, invisible characters or combining letters
    shaped like them. Only punctuation, spaces, accents (which leave their ASCII letter behind) and the letters
    in LETTERS (which the match keeps) pass. When unsure the term is not kept (an emoji drops it too)."""
    return any(not (c.isascii() or c.lower() in LETTERS or unicodedata.category(c)[0] in "PZ" or "\u0300" <= c <= "\u0362")
               for c in unicodedata.normalize("NFKD", term))


def vocabulary(city: CityConfig, settings: TrendSettings, store, optout: OptOutList, now: datetime) -> Vocabulary:
    v = Vocabulary(filler=set(FILLER) | {norm_name(city.name), norm_name(city.id), "kenya", city.country.lower()})
    for w in settings.keep_words:
        v.anchors.add(tuple(w.split()))
    for a in city.areas:
        v.add_anchor(a)
    db = store.db
    soon, recent = now + timedelta(days=30), now - timedelta(days=1)
    for r in db.execute("select kind, title, venue_name, start_at from discovery_items where visibility = 'live'").fetchall():
        if r["kind"] == "place":
            v.add_anchor(r["title"])
        elif r["kind"] == "event":
            start = _when(r["start_at"])
            if start is None or recent <= start <= soon:
                v.add_anchor(r["title"])
                v.add_anchor(r["venue_name"])
    if db.is_pg:
        for r in db.execute("select p.name from places p join cities c on c.id = p.city_id "
                            "where c.slug = ? and p.listing_status = 'live'", (city.id,)).fetchall():
            v.add_anchor(r[0])
        for r in db.execute("select title from events where listing_status = 'live' and starts_at between ? and ?",
                            (recent.isoformat(), soon.isoformat())).fetchall():
            v.add_anchor(r[0])
    v.blocked = {norm_name(x) for x in (optout.venues | getattr(optout, "terms", set())) if norm_name(x)}
    v.anchors = {a for a in v.anchors
                 if not (v.is_blocked(norm_name(" ".join(a))) or v.is_blocked(folded(" ".join(a))))}
    return v


def _when(value: Any) -> datetime | None:
    if not value:
        return None
    try:
        d = value if isinstance(value, datetime) else datetime.fromisoformat(str(value))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


# ------------------------------------------------------------------ storage


def ensure_table(db) -> None:
    """SQLite gets the table here; on Postgres it comes from the pdgtr_01 migration."""
    if not db.is_pg:
        db.executescript(SQLITE_SCHEMA)


def hour_of(now: datetime) -> datetime:
    return now.astimezone(timezone.utc).replace(minute=0, second=0, microsecond=0)


def _iso(d: datetime) -> str:
    return d.astimezone(timezone.utc).isoformat()


def source_ref(store, settings: TrendSettings, city: CityConfig, now: datetime,
               create: bool = True) -> tuple[str | None, bool, bool]:
    """(sources.id, paused, opted_out). On SQLite there is no sources table: (None, False, opted_out).
    On Postgres the `sources` row is made the way the live writer makes it, unless `create` is false."""
    db = store.db
    if not db.is_pg:
        row = db.execute("select opted_out from discovery_sources where id = ?", (settings.id,)).fetchone()
        return None, False, bool(row and row[0])
    row = db.execute("""select s.id, s.paused, s.opted_out from discovery_sources d join sources s on s.id = d.source_ref
                         where d.id = ?""", (settings.id,)).fetchone()
    if row is None and not create:
        return None, False, False
    if row is None:
        from .writer import LiveWriter

        store.ensure_sources(city, now)
        LiveWriter(store, city)._ensure_source(settings.source)
        db.commit()
        row = db.execute("""select s.id, s.paused, s.opted_out from discovery_sources d join sources s on s.id = d.source_ref
                             where d.id = ?""", (settings.id,)).fetchone()
    return str(row[0]), bool(row[1]), bool(row[2])


def store_rows(db, settings: TrendSettings, ref: str | None, area: str, hour: datetime, fetched_at: datetime,
               kept: list[tuple[str, str, int]]) -> int:
    """Insert (term, term_key, traffic) rows; a row already there for this hour is left as it is."""
    new = 0
    for term, key, traffic in kept:
        cur = db.execute(
            """insert into discovery_search_trends (source_key, source_id, term, term_key, area, hour, approx_traffic,
                 feed_url, licence_class, fetched_at, created_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               on conflict (source_key, area, term_key, hour) do nothing""",
            (settings.id, ref, term, key, area, _iso(hour), traffic, settings.url, settings.source.licence,
             _iso(fetched_at), _iso(fetched_at)))
        new += max(cur.rowcount, 0)
    return new


def forget(db, *, source_key: str | None = None, blocked: set[str] | None = None) -> int:
    """Delete every row of a source, or every row whose term contains a taken-down term or venue."""
    if not _has_table(db):
        return 0
    if source_key is not None:
        return max(db.execute("delete from discovery_search_trends where source_key = ?", (source_key,)).rowcount, 0)
    n = 0
    probe = Vocabulary(blocked={b for b in (blocked or set()) if b})
    for r in db.execute("select id, term_key, term from discovery_search_trends").fetchall():
        if probe.is_blocked(r[1]) or probe.is_blocked(folded(r[2])):
            n += max(db.execute("delete from discovery_search_trends where id = ?", (r[0],)).rowcount, 0)
    return n


def _has_table(db) -> bool:
    if db.is_pg:
        return db.execute("select to_regclass('public.discovery_search_trends') is not null").fetchone()[0]
    return db.execute("select 1 from sqlite_master where type = 'table' and name = 'discovery_search_trends'").fetchone() is not None


def rows(db, source_key: str) -> list[dict[str, Any]]:
    if not _has_table(db):
        return []
    cur = db.execute("""select source_key, term, area, hour, approx_traffic, feed_url, licence_class, fetched_at
                          from discovery_search_trends where source_key = ? order by hour, term""", (source_key,))
    return [dict(zip(r.keys(), list(r))) for r in cur.fetchall()]


# ------------------------------------------------------------------ run state, lock and alerts


@dataclass
class RunState:
    """var/search-trends-<city>.json: the last good hour and failed runs in a row (no terms, no counts)."""

    path: Path | None
    last_ok_hour: str | None = None
    failures: int = 0
    last_error: str = ""
    last_run_at: str | None = None

    @classmethod
    def load(cls, path: Path | None) -> "RunState":
        if path is None or not path.exists():
            return cls(path=path)
        d = json.loads(path.read_text())
        return cls(path=path, last_ok_hour=d.get("last_ok_hour"), failures=int(d.get("failures", 0)),
                   last_error=str(d.get("last_error", "")), last_run_at=d.get("last_run_at"))

    def save(self) -> None:
        if self.path is None:
            return
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps({"last_ok_hour": self.last_ok_hour, "failures": self.failures,
                                         "last_error": self.last_error[:300], "last_run_at": self.last_run_at},
                                        indent=2) + "\n")


@contextmanager
def run_lock(path: Path) -> Iterator[bool]:
    """One run at a time per city: a second run that finds the lock taken does nothing."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as f:
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            yield False
            return
        try:
            yield True
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)


ALERTS_SQLITE = """create table if not exists discovery_alerts (
  id integer primary key autoincrement, key text not null, severity text not null, kind text not null,
  message text not null, detail text, first_at text, last_at text, times integer not null default 1,
  resolved_at text, notified_at text)"""


def alert_book(db, notifier):
    from .monitor import AlertBook

    if not db.is_pg:
        db.execute(ALERTS_SQLITE)
    return AlertBook(db, notifier)


# ------------------------------------------------------------------ one run


@dataclass
class TrendRun:
    status: str                 # ok, already, skipped, refused, blocked, failed, locked
    message: str = ""
    seen: int = 0
    kept: int = 0
    stored: int = 0
    dropped: int = 0            # terms that matched nothing known: the number only, never the terms
    removed: int = 0            # stored rows removed because of a takedown since the last run
    requests: int = 0
    alerts: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {k: v for k, v in self.__dict__.items()}


def why_not_run(settings: TrendSettings, store, city: CityConfig, now: datetime, optout: OptOutList,
                purged: set[str], create: bool = True) -> str | None:
    """The reason this source makes no request now, or None when it may run."""
    if settings.refused:
        return f"refused: {settings.refused}"
    if not settings.source.enabled:
        return "switched off (enabled = false in the city file)"
    if settings.id in purged:
        return "purged by the kill switch"
    if optout.url_blocked(settings.url):
        return "the feed address is on the opt-out list"
    _, paused, opted_out = source_ref(store, settings, city, now, create=create)
    if paused:
        return "paused by staff"
    if opted_out:
        return "opted out"
    return None


SHORT_WAIT_S = 120  # an hourly job may wait this long for the hour since the last read to be over


def run_once(city: CityConfig, store, fetcher: PoliteFetcher, optout: OptOutList, now: datetime, *,
             state: RunState, dry_run: bool = False, force: bool = False, notifier=None,
             source_id: str | None = None, clock: Callable[[], datetime] | None = None) -> TrendRun:
    """One hourly run. Never raises for a fetch problem: it is recorded, and the next run tries again.
    `clock`: the time for the shared limit of one read an hour (default: `now`)."""
    settings = settings_for(city, source_id)
    db = store.db
    ensure_table(db)
    hour = hour_of(now)
    blocked = {norm_name(x) for x in (optout.venues | getattr(optout, "terms", set())) if norm_name(x)}
    removed = 0 if dry_run else forget(db, blocked=blocked)  # a takedown since the last run is applied first
    purged = store.purged_sources()
    why = why_not_run(settings, store, city, now, optout, purged, create=not dry_run)
    if why is not None:
        if not dry_run:
            db.commit()
        return TrendRun(status="refused" if why.startswith("refused") else "skipped", message=why, removed=removed)
    if not force and state.last_ok_hour == _iso(hour):
        return TrendRun(status="already", message=f"already read for {hour:%Y-%m-%d %H}:00 UTC", removed=removed)

    if settings.geo and check_feed_url(settings.url) != settings.geo:  # pragma: no cover (settings_for checked it)
        raise RouteRefused(settings.url)
    if isinstance(fetcher, PoliteFetcher):
        fetcher.transport = only_the_feed(fetcher.transport, settings.url)
        store.join(fetcher, clock or (lambda: now))
    result = TrendRun(status="ok", removed=removed)
    before = len(fetcher.log) if isinstance(fetcher, PoliteFetcher) else 0
    try:
        check_feed_url(settings.url)
        try:
            resp = fetcher.get(settings.url)
        except ReadRecently as e:  # an hourly job that started some seconds early: wait for the hour, once
            wait = (e.last.again_at - fetcher.reads.clock()).total_seconds() if isinstance(fetcher, PoliteFetcher) else 999
            if wait > SHORT_WAIT_S:
                raise
            fetcher.sleep(max(0.0, wait) + 1)
            resp = fetcher.get(settings.url)
        entries = parse_feed(resp.text)
    except ReadRecently as e:
        result.status, result.message = "already", _short(e)
    except RobotsUnread as e:  # a network fault, not a refusal: the job may try again
        result.status, result.message = "failed", _short(e)
    except (Blocked, SourceBlocked) as e:
        result.status, result.message = "blocked", f"stopped, no retry this run: {_short(e)}"
    except (FetchError, RouteRefused) as e:
        result.status, result.message = "failed", _short(e)
    finally:
        result.requests = (len(fetcher.log) - before) if isinstance(fetcher, PoliteFetcher) else 0

    if result.status == "ok":
        vocab = vocabulary(city, settings, store, optout, now)
        kept: dict[str, tuple[str, str, int]] = {}
        for e in entries[: settings.max_terms]:
            key = vocab.keep(e.term)
            if key is None:
                result.dropped += 1  # the term itself is not kept, printed or logged
                continue
            if key not in kept or kept[key][2] < e.traffic:
                kept[key] = (e.term.strip()[:120], key, e.traffic)
        result.seen = len(entries[: settings.max_terms])
        result.kept = len(kept)
        if not dry_run:
            ref, _, _ = source_ref(store, settings, city, now)
            result.stored = store_rows(db, settings, ref, settings.geo, hour, now, list(kept.values()))
        result.message = (f"{result.seen} trending terms read for {settings.geo} at {hour:%Y-%m-%d %H}:00 UTC: "
                          f"{result.kept} kept, {result.dropped} dropped (matched nothing known), {result.stored} new rows")

    if dry_run:
        return result
    state.last_run_at = _iso(now)
    key = f"search_trends_failing:{settings.id}"
    book = alert_book(db, notifier) if notifier is not None else None
    if result.status == "ok":
        state.last_ok_hour, state.failures, state.last_error = _iso(hour), 0, ""
        if book is not None:
            book.resolve(key, set(), now)
            book.resolve(f"source_blocked:{settings.id}", set(), now)
    else:
        state.failures += 1
        state.last_error = result.message
        if book is not None and result.status == "blocked":
            from .monitor import Alert

            book.raise_(Alert(f"source_blocked:{settings.id}", "warn", "source_blocked",
                              f"{settings.id}: {result.message}"[:500]), now)
            result.alerts.append(f"source_blocked:{settings.id}")
        if book is not None and state.failures >= settings.fail_alert_after:
            from .monitor import Alert

            book.raise_(Alert(key, "warn", "source_failed",
                              f"{settings.id}: {state.failures} hourly runs in a row failed; last: {result.message}"[:500],
                              {"failures": state.failures}), now)
            result.alerts.append(key)
    state.save()
    db.commit()
    return result


def _short(e: Exception) -> str:
    """An error line without a query string (nothing from the feed is echoed)."""
    return re.sub(r"\?\S*", "", str(e))[:300]


def takedown_term(store, optout: OptOutList, term: str, reason: str, now: datetime) -> int:
    """Remove every stored row whose term contains `term` and keep it out of every later run."""
    key = norm_name(term)
    if not key:
        raise ValueError("give a term")
    optout.add("terms", key)
    optout.save()
    ensure_table(store.db)
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values (?, ?, ?, ?) "
                     "on conflict do nothing", ("terms", key, reason[:300], _iso(now)))
    n = forget(store.db, blocked={key})
    store.db.commit()
    return n


# ------------------------------------------------------------------ command line


def _cmd_run(args) -> int:
    from .cli import DEFAULT_OPTOUT, PACKAGE_ROOT, live_store, _now, _store, database_url
    from .config import load_city
    from .fetch import fixture_transport, urllib_transport
    from .monitor import Notifier

    city = load_city(args.city, Path(args.config_dir) if args.config_dir else None)
    now = _now(args, city.tz)
    var = Path(args.var_dir) if args.var_dir else PACKAGE_ROOT / "var"
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    if args.fixtures:
        optout.path = None
    if args.fixtures or args.print_status:
        store = _store(args)
    else:
        store = live_store(args, database_url(getattr(args, "database_url", None)), args.db)
    store.load_optouts_into(optout)
    state_path = var / f"search-trends-{city.id}.json"
    if args.print_status:
        st = RunState.load(state_path)
        s = settings_for(city)
        print(json.dumps({"source": s.id, "enabled": s.source.enabled, "refused": s.refused, "url": s.url,
                          "last_ok_hour": st.last_ok_hour, "failures_in_a_row": st.failures,
                          "rows": len(rows(store.db, s.id))}, indent=2))
        return 0
    transport = fixture_transport(Path(args.fixtures)) if args.fixtures else urllib_transport
    fetcher = PoliteFetcher(transport=transport, optout=optout, min_interval=max(5.0, args.min_interval),
                            sleep=(lambda s: None) if args.fixtures else __import__("time").sleep)
    with run_lock(var / f"search-trends-{city.id}.lock") as got:
        if not got:
            print("Another search-trends run holds the lock; this one does nothing.")
            return 0
        res = run_once(city, store, fetcher, optout, now, state=RunState.load(None if args.dry_run else state_path),
                       dry_run=args.dry_run, force=args.force, notifier=Notifier(var / "alerts.log"),
                       clock=None if args.fixtures else (lambda: datetime.now(timezone.utc)))
    print(json.dumps(res.as_dict(), indent=2) if args.json else f"{res.status}: {res.message}"
          + (f" ({res.removed} rows removed after a takedown)" if res.removed else ""))
    if res.status == "blocked":
        return EXIT_BLOCKED
    return 0 if res.status in ("ok", "already", "skipped", "refused") else 1


def _cmd_takedown(args) -> int:
    from .cli import DEFAULT_OPTOUT, _now, _store
    from .config import load_city

    city = load_city(args.city)
    store = _store(args)
    optout = OptOutList.load(args.optout or DEFAULT_OPTOUT)
    n = takedown_term(store, optout, args.term, args.reason, _now(args, city.tz))
    print(f"Taken down a search term: {n} stored rows removed; it is kept out of every later run.")
    return 0


def add_commands(sub) -> None:
    """Called from cli.build_parser: the two search-trend commands."""
    st = sub.add_parser("search-trends", help="one hourly run of the search-trend counts (its own job, cron hourly)")
    st.add_argument("--city", default="nairobi")
    st.add_argument("--dry-run", action="store_true", help="read and filter, store nothing, change no state")
    st.add_argument("--force", action="store_true", help="read again even if this hour was already read")
    st.add_argument("--print-status", action="store_true", help="print the last run and stop")
    st.add_argument("--json", action="store_true")
    st.add_argument("--db", help="SQLite store (default var/discovery.db)")
    st.add_argument("--database-url", help="the real database (default: DISCOVERY_DATABASE_URL)")
    st.add_argument("--config-dir", help="use cities/<city>.toml from this folder instead of config/")
    st.add_argument("--optout", help="opt-out list (default config/optout.json)")
    st.add_argument("--var-dir", help="where the lock, run state and alert log go (default var/)")
    st.add_argument("--fixtures", help="answer requests from saved pages in this folder (web/index.json)")
    st.add_argument("--min-interval", type=float, default=5.0, help="seconds between requests (never under 5)")
    st.add_argument("--now", help="pretend it is this time (ISO 8601)")
    st.set_defaults(func=_cmd_run)

    td = sub.add_parser("search-trends-takedown", help="remove a search term's rows and keep it out")
    td.add_argument("--term", required=True)
    td.add_argument("--reason", required=True)
    td.add_argument("--city", default="nairobi")
    td.add_argument("--db")
    td.add_argument("--database-url")
    td.add_argument("--optout")
    td.add_argument("--now")
    td.set_defaults(func=_cmd_takedown)


if __name__ == "__main__":  # pragma: no cover
    p = argparse.ArgumentParser(prog="search-trends")
    add_commands(p.add_subparsers(dest="cmd", required=True))
    a = p.parse_args()
    sys.exit(a.func(a))

# The registry guard (SearchTrendsAdapter) lives in adapters/search_trends.py, so this module never imports adapters.
