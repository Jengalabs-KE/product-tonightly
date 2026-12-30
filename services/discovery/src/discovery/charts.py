"""Music charts: dated trend counts of what kind of music is charting in a country (pdmus).

Later suggestions use these counts for music nights ("Afro is charting in Nairobi this week"). Per chart
and chart date we keep: the source tag, the chart link, a licence or terms note, a credit line, the fetch
time, the country, track counts by genre (a short list; unknown kept as "other"), and each entry's rank,
public track id and link. Never artist names, track titles, artwork or anything about listeners.

Sources live in `[[music_charts]]` of the city file. A source runs only when all of these hold, and each
is read before any request:
  * `enabled = true` in the config, and
  * its terms verdict is "allowed" (the loader refuses `enabled = true` with any other verdict), and
  * it has a reader (no reader is built for a route that needs a login, an account, a key or a paid token), and
  * it is not stopped in the database: `discovery_sources.opted_out` (set by `purge-source`), or its
    `sources` row `paused` / `opted_out` (staff's switches).

The fetch goes through the run's `PoliteFetcher` (robots.txt by RFC 9309, 5 s per host, a 401, 403 or 429
or a bot check stops the source). An unchanged feed (ETag, or the same bytes) is not parsed again; a chart
date already stored is not written again; a malformed, empty or much shorter chart writes nothing and
raises an alert. The command the scheduler calls (daily) is `discovery charts --city nairobi`.
"""

from __future__ import annotations

import hashlib
import json
import tomllib
from dataclasses import dataclass, field
from datetime import date, datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlsplit
from zoneinfo import ZoneInfo

from .fetch import Blocked, FetchError, ReadRecently, SourceBlocked

# ------------------------------------------------------------------ genres

GENRES = ("afro", "hip_hop", "rnb_soul", "pop", "gospel", "reggae_dancehall", "electronic_dance", "rock", "latin",
          "jazz_blues", "country", "other")

# Store genre names (lower case) -> our short list. Anything not here is "other".
GENRE_MAP: dict[str, str] = {
    "african": "afro", "afrobeats": "afro", "afro-beats": "afro", "afropop": "afro", "afro-pop": "afro",
    "afro house": "afro", "afro-soul": "afro", "amapiano": "afro", "bongo flava": "afro", "gengetone": "afro",
    "benga": "afro", "kwaito": "afro", "highlife": "afro", "alte": "afro", "afro-fusion": "afro",
    "hip-hop/rap": "hip_hop", "hip-hop": "hip_hop", "hip hop": "hip_hop", "rap": "hip_hop", "drill": "hip_hop",
    "trap": "hip_hop", "uk hip-hop": "hip_hop",
    "r&b/soul": "rnb_soul", "r&b": "rnb_soul", "soul": "rnb_soul", "contemporary r&b": "rnb_soul",
    "pop": "pop", "k-pop": "pop", "teen pop": "pop", "singer/songwriter": "pop", "adult contemporary": "pop",
    "christian & gospel": "gospel", "christian": "gospel", "gospel": "gospel", "praise & worship": "gospel",
    "reggae": "reggae_dancehall", "dancehall": "reggae_dancehall", "roots reggae": "reggae_dancehall",
    "dance": "electronic_dance", "electronic": "electronic_dance", "house": "electronic_dance",
    "techno": "electronic_dance", "edm": "electronic_dance",
    "rock": "rock", "alternative": "rock", "hard rock": "rock", "metal": "rock", "indie rock": "rock",
    "latin": "latin", "latin urban": "latin", "reggaeton": "latin", "urbano latino": "latin",
    "jazz": "jazz_blues", "blues": "jazz_blues",
    "country": "country",
}
APPLE_GENERIC_GENRE_IDS = {"34"}  # "Music": says nothing about the kind of music


def map_genre(name: str | None) -> str:
    return GENRE_MAP.get((name or "").strip().lower(), "other")


# ------------------------------------------------------------------ config

VERDICTS = ("allowed", "unclear", "forbidden", "not_checked")


class ChartConfigError(ValueError):
    """The chart config would switch on something it must not."""


class ChartRejected(ValueError):
    """The feed is malformed, empty or much shorter than before: nothing is written."""


@dataclass
class ChartSource:
    id: str                     # source tag, e.g. 'music:apple:ke'
    provider: str               # 'apple_music', 'spotify'
    reader: str                 # key in READERS, or '' when there is no allowed route
    country: str                # ISO 3166 alpha-2, lower case
    chart_url: str
    enabled: bool
    verdict: str                # allowed | unclear | forbidden | not_checked
    verdict_date: str
    verdict_links: list[str]
    licence: str                # licence or terms note stored with each chart
    credit: str                 # credit line stored with each chart
    min_entries: int = 10       # fewer entries than this: rejected
    min_share: float = 0.5      # fewer than this share of the last stored chart: rejected

    @property
    def active(self) -> bool:
        return self.enabled and self.verdict == "allowed" and self.reader in READERS

    def why_off(self) -> str | None:
        if not self.enabled:
            return f"switched off (terms verdict: {self.verdict}, {self.verdict_date})"
        if self.verdict != "allowed":
            return f"terms verdict is {self.verdict}"
        if self.reader not in READERS:
            return "no reader: no allowed route"
        return None


@dataclass
class ChartsConfig:
    city: str
    timezone: str
    sources: list[ChartSource] = field(default_factory=list)

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)


def load_charts(city: str, config_dir: Path) -> ChartsConfig:
    """`[[music_charts]]` of `<config_dir>/cities/<city>.toml`. Refuses a source switched on without an
    "allowed" verdict, without a reader, or with a chart link that is not https."""
    path = Path(config_dir) / "cities" / f"{city}.toml"
    data = tomllib.loads(path.read_text())
    c = data.get("city") or {}
    out = ChartsConfig(city=str(c.get("id", city)), timezone=str(c.get("timezone", "UTC")))
    seen: set[str] = set()
    for s in data.get("music_charts", []):
        src = ChartSource(
            id=str(s["id"]), provider=str(s["provider"]), reader=str(s.get("reader", "")),
            country=str(s["country"]).lower(), chart_url=str(s.get("chart_url", "")),
            enabled=bool(s.get("enabled", False)), verdict=str(s.get("verdict", "not_checked")),
            verdict_date=str(s.get("verdict_date", "")), verdict_links=[str(x) for x in s.get("verdict_links", [])],
            licence=str(s.get("licence", "")), credit=str(s.get("credit", "")),
            min_entries=int(s.get("min_entries", 10)), min_share=float(s.get("min_share", 0.5)),
        )
        if src.id in seen:
            raise ChartConfigError(f"{src.id}: listed twice")
        seen.add(src.id)
        if src.verdict not in VERDICTS:
            raise ChartConfigError(f"{src.id}: verdict must be one of {', '.join(VERDICTS)}")
        if src.enabled and src.verdict != "allowed":
            raise ChartConfigError(f"{src.id}: cannot be enabled while its terms verdict is {src.verdict!r}")
        if src.enabled and src.reader not in READERS:
            raise ChartConfigError(f"{src.id}: cannot be enabled: no reader (a route needing a login, account or key gets none)")
        if src.enabled and (urlsplit(src.chart_url).scheme != "https" or not src.licence or not src.credit):
            raise ChartConfigError(f"{src.id}: an enabled source needs an https chart_url, a licence note and a credit line")
        out.sources.append(src)
    return out


# ------------------------------------------------------------------ parsing


@dataclass
class ChartEntry:
    rank: int
    track_id: str
    track_url: str
    genre: str


@dataclass
class Chart:
    source_id: str
    chart_url: str
    chart_date: date
    country: str
    fetched_at: datetime
    licence: str
    credit: str
    content_hash: str
    entries: list[ChartEntry]

    @property
    def genre_counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for e in self.entries:
            counts[e.genre] = counts.get(e.genre, 0) + 1
        return dict(sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))

    def row(self) -> dict[str, Any]:
        """The stored shape of the chart (one row), every provenance field included."""
        return {"source_id": self.source_id, "chart_date": self.chart_date.isoformat(), "chart_url": self.chart_url,
                "country": self.country, "licence": self.licence, "credit": self.credit,
                "fetched_at": self.fetched_at.isoformat(), "entry_count": len(self.entries),
                "genre_counts": self.genre_counts, "content_hash": self.content_hash}

    def entry_rows(self) -> list[dict[str, Any]]:
        return [{"source_id": self.source_id, "chart_date": self.chart_date.isoformat(), "rank": e.rank,
                 "track_id": e.track_id, "track_url": e.track_url, "genre": e.genre} for e in self.entries]


def content_hash(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8", errors="replace")).hexdigest()


def parse_apple_rss(text: str, src: ChartSource, fetched_at: datetime, tz: ZoneInfo) -> Chart:
    """Apple's keyless "most played" feed (rss.marketingtools.apple.com, JSON). Keeps rank, numeric track id,
    a music.apple.com/<country>/song/<id> link and the mapped genre. Artist and track names, artwork and release dates are
    read past and never kept."""
    try:
        feed = json.loads(text)["feed"]
        results = feed["results"]
        updated = parsedate_to_datetime(feed["updated"])
    except (ValueError, KeyError, TypeError) as e:
        raise ChartRejected(f"{src.id}: malformed feed ({type(e).__name__})") from e
    if not isinstance(results, list):
        raise ChartRejected(f"{src.id}: malformed feed (results is not a list)")
    if str(feed.get("country", "")).lower() != src.country:
        raise ChartRejected(f"{src.id}: feed is for country {feed.get('country')!r}, not {src.country!r}")
    if updated.tzinfo is None:
        raise ChartRejected(f"{src.id}: malformed feed (date without a time zone)")
    entries: list[ChartEntry] = []
    seen: set[str] = set()
    for i, r in enumerate(results, start=1):
        if not isinstance(r, dict):
            raise ChartRejected(f"{src.id}: malformed entry {i}")
        tid, url = str(r.get("id", "")), str(r.get("url", ""))
        parts = urlsplit(url)
        if not tid.isdigit() or len(tid) > 64 or tid in seen:
            raise ChartRejected(f"{src.id}: entry {i} has no usable track id")
        if parts.scheme != "https" or parts.hostname != "music.apple.com":
            raise ChartRejected(f"{src.id}: entry {i} has no music.apple.com link")
        seen.add(tid)
        genres = [g for g in (r.get("genres") or []) if isinstance(g, dict)]
        named = [g for g in genres if str(g.get("genreId", "")) not in APPLE_GENERIC_GENRE_IDS]
        genre = map_genre(named[0].get("name")) if named else "other"
        # The feed's link has the album title in its path; we keep a link built from the id alone.
        entries.append(ChartEntry(rank=i, track_id=tid, track_url=f"https://music.apple.com/{src.country}/song/{tid}",
                                  genre=genre))
    if not entries:
        raise ChartRejected(f"{src.id}: empty chart")
    return Chart(source_id=src.id, chart_url=src.chart_url, chart_date=updated.astimezone(tz).date(), country=src.country,
                 fetched_at=fetched_at, licence=src.licence, credit=src.credit, content_hash=content_hash(text),
                 entries=entries)


Reader = Callable[[str, ChartSource, datetime, ZoneInfo], Chart]
# Only routes with an allowed, keyless, logged-out way in get a reader. Spotify has none (README).
READERS: dict[str, Reader] = {"apple_music_rss": parse_apple_rss}


# ------------------------------------------------------------------ store

SQLITE_SCHEMA = """
create table if not exists discovery_music_charts (
  id integer primary key autoincrement, source_id text not null, chart_date text not null, chart_url text not null,
  country text not null, licence text not null, credit text not null, fetched_at text not null,
  entry_count integer not null, genre_counts text not null, content_hash text not null,
  created_at text not null default current_timestamp, updated_at text not null default current_timestamp,
  unique (source_id, chart_date)
);
create table if not exists discovery_music_chart_entries (
  source_id text not null, chart_date text not null, rank integer not null, track_id text not null,
  track_url text not null, genre text not null, created_at text not null default current_timestamp,
  primary key (source_id, chart_date, rank)
);
create table if not exists discovery_music_feed_state (
  source_id text primary key, etag text, content_hash text, checked_at text not null,
  created_at text not null default current_timestamp, updated_at text not null default current_timestamp
);
"""


class ChartStore:
    """The chart tables on the discovery store's connection (SQLite here; Postgres from migration pdmus)."""

    def __init__(self, db):
        self.db = db
        if not db.is_pg:
            db.executescript(SQLITE_SCHEMA)

    def ensure_source(self, src: ChartSource, now: datetime) -> None:
        """One discovery_sources row per chart source (and, in Postgres, one sources row linked to it), so
        purge-source and staff's switches have something to hold. Never clears a stop."""
        self.db.execute(
            """insert into discovery_sources (id, adapter, source_type, licence, risk_tier, created_at, updated_at)
               values (?, 'music_chart', 'music_chart', ?, 'low', ?, ?) on conflict (id) do nothing""",
            (src.id, src.licence[:200] or "terms note missing", now.isoformat(), now.isoformat()))
        if self.db.is_pg:
            row = self.db.execute("select id from sources where key = ?", (src.id,)).fetchone()
            if row is None:
                row = self.db.execute(
                    """insert into sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule)
                       values (?, 'feed', ?, ?, 2, 0.8, 'public_page', 'daily') returning id""",
                    (src.id, f"Music chart: {src.provider} {src.country.upper()}", src.chart_url)).fetchone()
            self.db.execute("update discovery_sources set source_ref = ? where id = ? and source_ref is distinct from ?",
                            (row[0], src.id, row[0]))

    def stopped(self, source_id: str) -> str | None:
        """Why a source must not run, from the database: None when it may."""
        if self.db.is_pg:
            row = self.db.execute(
                """select d.opted_out, coalesce(s.paused, false) as paused, coalesce(s.opted_out, false) as s_out
                     from discovery_sources d left join sources s on s.id = d.source_ref where d.id = ?""",
                (source_id,)).fetchone()
            if row is None:
                row = self.db.execute("select false as opted_out, paused, opted_out as s_out from sources where key = ?",
                                      (source_id,)).fetchone()
            if row is None:
                return None
            if row["opted_out"] or row["s_out"]:
                return "opted out"
            return "paused" if row["paused"] else None
        row = self.db.execute("select opted_out from discovery_sources where id = ?", (source_id,)).fetchone()
        return "opted out" if row is not None and row["opted_out"] else None

    def feed_state(self, source_id: str) -> dict[str, Any]:
        row = self.db.execute("select etag, content_hash from discovery_music_feed_state where source_id = ?",
                              (source_id,)).fetchone()
        return {"etag": row["etag"], "content_hash": row["content_hash"]} if row else {}

    def save_feed_state(self, source_id: str, etag: str | None, chash: str, now: datetime) -> None:
        self.db.execute(
            """insert into discovery_music_feed_state (source_id, etag, content_hash, checked_at) values (?, ?, ?, ?)
               on conflict (source_id) do update set etag = excluded.etag, content_hash = excluded.content_hash,
                 checked_at = excluded.checked_at""",
            (source_id, etag, chash, now.isoformat()))

    def has_chart(self, source_id: str, chart_date: date) -> bool:
        return self.db.execute("select 1 from discovery_music_charts where source_id = ? and chart_date = ?",
                               (source_id, chart_date.isoformat())).fetchone() is not None

    def last_count(self, source_id: str, before: date) -> int | None:
        row = self.db.execute(
            """select entry_count from discovery_music_charts where source_id = ? and chart_date < ?
                order by chart_date desc limit 1""", (source_id, before.isoformat())).fetchone()
        return int(row[0]) if row else None

    def write(self, chart: Chart) -> None:
        r = chart.row()
        with self.db.savepoint("music_chart"):
            self.db.execute(
                """insert into discovery_music_charts (source_id, chart_date, chart_url, country, licence, credit, fetched_at,
                     entry_count, genre_counts, content_hash) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (r["source_id"], r["chart_date"], r["chart_url"], r["country"], r["licence"], r["credit"], r["fetched_at"],
                 r["entry_count"], json.dumps(r["genre_counts"]), r["content_hash"]))
            for e in chart.entry_rows():
                self.db.execute(
                    """insert into discovery_music_chart_entries (source_id, chart_date, rank, track_id, track_url, genre)
                       values (?, ?, ?, ?, ?, ?)""",
                    (e["source_id"], e["chart_date"], e["rank"], e["track_id"], e["track_url"], e["genre"]))

    def counts(self, source_id: str) -> dict[str, int]:
        q = lambda t: self.db.execute(f"select count(*) from {t} where source_id = ?", (source_id,)).fetchone()[0]  # noqa: E731
        return {"charts": q("discovery_music_charts"), "entries": q("discovery_music_chart_entries"),
                "feed_state": q("discovery_music_feed_state")}

    def purge(self, source_id: str, now: datetime) -> int:
        """Remove every chart row of the source and stop it for good (discovery_sources.opted_out). In
        Postgres the opt-out trigger does the same deletes; doing them here too is harmless."""
        n = self.db.execute("select count(*) from discovery_music_charts where source_id = ?", (source_id,)).fetchone()[0]
        self.db.execute("delete from discovery_music_chart_entries where source_id = ?", (source_id,))
        self.db.execute("delete from discovery_music_charts where source_id = ?", (source_id,))
        self.db.execute("delete from discovery_music_feed_state where source_id = ?", (source_id,))
        self.db.execute(
            """insert into discovery_sources (id, adapter, source_type, licence, risk_tier, opted_out, created_at, updated_at)
               values (?, 'music_chart', 'music_chart', 'purged', 'low', true, ?, ?)
               on conflict (id) do update set opted_out = true, updated_at = excluded.updated_at""",
            (source_id, now.isoformat(), now.isoformat()))
        return int(n)


# ------------------------------------------------------------------ the job


@dataclass
class ChartResult:
    source_id: str
    outcome: str        # off | stopped | blocked | failed | rejected | unchanged | already_stored | written | would_write
    detail: str = ""
    chart_date: str | None = None
    genre_counts: dict[str, int] = field(default_factory=dict)
    requests: int = 0


AlertFn = Callable[[str, str, str], None]  # (key, severity, message)


def run_charts(cfg: ChartsConfig, store: ChartStore, fetcher, now: datetime, *, dry_run: bool = False,
               alert: AlertFn | None = None, only: str | None = None) -> list[ChartResult]:
    """One pass over the city's chart sources. A source that is off or stopped makes no request."""
    alert = alert or (lambda key, sev, msg: None)
    results: list[ChartResult] = []
    for src in cfg.sources:
        if only and only not in ("all", src.id, src.provider):
            continue
        why = src.why_off()
        if why is not None:
            results.append(ChartResult(src.id, "off", why))
            continue
        if not dry_run:
            store.ensure_source(src, now)
        stop = store.stopped(src.id)
        if stop is not None:
            results.append(ChartResult(src.id, "stopped", f"{stop} in the database; nothing fetched"))
            continue
        results.append(_run_one(src, cfg.tz, store, fetcher, now, dry_run, alert))
    if not dry_run:
        store.db.commit()
    return results


def _run_one(src: ChartSource, tz: ZoneInfo, store: ChartStore, fetcher, now: datetime, dry_run: bool,
             alert: AlertFn) -> ChartResult:
    key = f"music_chart:{src.id}"
    state = store.feed_state(src.id)
    headers = {"If-None-Match": state["etag"]} if state.get("etag") else None
    try:
        resp = fetcher.get(src.chart_url, headers=headers) if headers else fetcher.get(src.chart_url)
    except ReadRecently as e:  # another run read it within the hour: nothing is wrong, and nothing is known to be new
        return ChartResult(src.id, "unchanged", f"read {e.last.minutes} min ago; not asked again within the hour")
    except Blocked as e:
        alert(f"source_blocked:{src.id}", "warn", f"{src.id}: refused before fetching ({e}); source stopped this run")
        return ChartResult(src.id, "blocked", str(e), requests=1)
    except SourceBlocked as e:
        alert(f"source_blocked:{src.id}", "warn", f"{src.id}: the site pushed back ({e}); source stopped")
        return ChartResult(src.id, "blocked", str(e), requests=1)
    except FetchError as e:
        alert(f"source_failed:{src.id}", "warn", f"{src.id}: could not read the chart ({e})")
        return ChartResult(src.id, "failed", str(e), requests=1)
    if resp.not_modified:
        return ChartResult(src.id, "unchanged", "304 not modified; not parsed", requests=1)
    chash = content_hash(resp.text)
    if state.get("content_hash") == chash:
        return ChartResult(src.id, "unchanged", "same feed as last time; not parsed", requests=1)
    try:
        chart = READERS[src.reader](resp.text, src, now, tz)
        if len(chart.entries) < src.min_entries:
            raise ChartRejected(f"{src.id}: only {len(chart.entries)} entries (at least {src.min_entries} expected)")
        prev = store.last_count(src.id, chart.chart_date)
        if prev and len(chart.entries) < prev * src.min_share:
            raise ChartRejected(f"{src.id}: {len(chart.entries)} entries, much shorter than the last chart ({prev})")
    except ChartRejected as e:
        alert(f"{key}:rejected", "warn", f"{e}; nothing written")
        return ChartResult(src.id, "rejected", str(e), requests=1)
    out = ChartResult(src.id, "would_write", "", chart.chart_date.isoformat(), chart.genre_counts, requests=1)
    if store.has_chart(src.id, chart.chart_date):
        out.outcome, out.detail = "already_stored", "this chart date is already stored; nothing changed"
    elif not dry_run:
        if store.stopped(src.id) is not None:  # stopped while we were fetching
            return ChartResult(src.id, "stopped", "stopped during the run; nothing written", requests=1)
        store.write(chart)
        out.outcome = "written"
    if not dry_run:
        store.save_feed_state(src.id, resp.headers.get("etag"), chash, now)
    return out
