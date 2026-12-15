"""Where the trends job keeps its counts, on SQLite (offline) or Postgres (the real database).

Counts are a floor: only what was read. A re-read keeps the larger value and never adds the same posts
twice. Each row carries the source tag and provenance. On Postgres, a venue with a Plansy place id also
gets a row in `ranking.buzz_observations` through `private.trends_record_buzz` (the only buzz function
the writer's role may call): family 'instagram', voice '*', no link.
"""

from __future__ import annotations

import json
from collections import defaultdict
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any

from ..store import Store, _iso
from .config import ADAPTER, LICENCE, TrendsConfig, Venue

COUNT_TABLES = ("discovery_trend_tag_days", "discovery_trend_venue_days", "discovery_trend_area_days",
                "discovery_trend_own_posts")


@dataclass
class Provenance:
    source_id: str
    run_id: str
    tool: str
    fetched_at: datetime
    licence: str = LICENCE


def _bigger(table: str, col: str) -> str:
    """`col` keeps the larger of the stored and the new value (both databases)."""
    return f"{col} = case when excluded.{col} > {table}.{col} then excluded.{col} else {table}.{col} end"


class TrendStore:
    def __init__(self, store: Store, cfg: TrendsConfig):
        self.store = store
        self.db = store.db
        self.cfg = cfg
        self.source_id = cfg.source_id
        self.buzz_sent: list[list[dict[str, Any]]] = []   # what went to record_buzz (tests read it)

    # ------------------------------------------------------------ the source and its switches

    def ensure_source(self, now: datetime) -> None:
        self.db.execute(
            """insert into discovery_sources (id, adapter, source_type, licence, risk_tier, onboarded, created_at, updated_at)
               values (?, ?, 'curated_social', ?, 'high', false, ?, ?) on conflict (id) do nothing""",
            (self.source_id, ADAPTER, LICENCE, _iso(now), _iso(now)))
        if self.db.is_pg:
            row = self.db.execute("select id from sources where key = ?", (self.source_id,)).fetchone()
            if row is None:
                row = self.db.execute(
                    """insert into sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule)
                       values (?, 'social_account', 'Instagram trends (own session, decision 46)', ?, 3, 0.5,
                               'public_page', 'hourly') returning id""",
                    (self.source_id, f"discovery:{self.source_id}")).fetchone()
            self.db.execute("update discovery_sources set source_ref = ? where id = ? and source_ref is distinct from ?",
                            (row[0], self.source_id, row[0]))
        self.db.commit()

    def stopped(self) -> str | None:
        """'paused', 'opted out' or 'purged' when staff or a purge stopped this source; None otherwise."""
        row = self.db.execute("select opted_out from discovery_sources where id = ?", (self.source_id,)).fetchone()
        if row is not None and row[0]:
            return "purged"
        if self.db.is_pg:
            r = self.db.execute(
                """select s.paused, s.opted_out from discovery_sources d join sources s on s.id = d.source_ref
                    where d.id = ?""", (self.source_id,)).fetchone()
            if r is not None and r[0]:
                return "paused"
            if r is not None and r[1]:
                return "opted out"
        return None

    def pause_source(self) -> bool:
        """Set the shared kill switch (public.sources.paused) for this source. Only a person clears it, by hand
        in the console; `trends resume` never does. False when there is no shared table (the SQLite store)."""
        if not self.db.is_pg:
            return False
        self.db.execute(
            """update sources set paused = true where id = (select source_ref from discovery_sources where id = ?)
                   and paused is distinct from true""", (self.source_id,))
        self.db.commit()
        return True

    # ------------------------------------------------------------ targets, least recently read first

    def targets(self, items: list[tuple[str, str]]) -> list[tuple[str, str]]:
        """Order (kind, target) pairs: never read first, then the least recently read."""
        rows = {(r[0], r[1]): r[2] for r in self.db.execute(
            "select kind, target, last_read_at from discovery_trend_targets where source_id = ?", (self.source_id,)).fetchall()}
        return sorted(items, key=lambda kt: (rows.get(kt) is not None, str(rows.get(kt) or ""), kt))

    def mark_target(self, kind: str, target: str, outcome: str, now: datetime) -> None:
        self.db.execute(
            """insert into discovery_trend_targets (source_id, kind, target, last_read_at, last_outcome, updated_at)
               values (?, ?, ?, ?, ?, ?)
               on conflict (source_id, kind, target) do update set last_read_at = excluded.last_read_at,
                 last_outcome = excluded.last_outcome, updated_at = excluded.updated_at""",
            (self.source_id, kind, target, _iso(now), outcome, _iso(now)))
        self.db.commit()

    # ------------------------------------------------------------ runs

    def start_run(self, run_id: str, now: datetime) -> None:
        self.db.execute("insert into discovery_trend_runs (run_id, source_id, started_at) values (?, ?, ?)",
                        (run_id, self.source_id, _iso(now)))
        self.db.commit()

    def finish_run(self, run_id: str, now: datetime, requests: int, outcome: str, note: str = "") -> None:
        self.db.execute("update discovery_trend_runs set finished_at = ?, requests = ?, outcome = ?, note = ? where run_id = ?",
                        (_iso(now), requests, outcome, note[:300], run_id))
        self.db.commit()

    # ------------------------------------------------------------ counts

    def _days(self, facts, tz) -> dict[date, list]:
        by: dict[date, list] = defaultdict(list)
        for f in facts:
            by[f.taken_at.astimezone(tz).date()].append(f)
        return by

    def save_tag(self, tag: str, facts, prov: Provenance) -> dict[str, int]:
        out = {}
        for day, fs in self._days(facts, self.cfg.tz).items():
            self.db.execute(
                f"""insert into discovery_trend_tag_days (source_id, tag, day, posts, read_target, run_id, licence, tool, fetched_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict (source_id, tag, day) do update set {_bigger('discovery_trend_tag_days', 'posts')},
                      read_target = excluded.read_target, run_id = excluded.run_id, licence = excluded.licence,
                      tool = excluded.tool, fetched_at = excluded.fetched_at""",
                (self.source_id, tag, day.isoformat(), len(fs), f"#{tag}", prov.run_id, prov.licence, prov.tool,
                 _iso(prov.fetched_at)))
            out[day.isoformat()] = len(fs)
        self.db.commit()
        return out

    def save_location(self, venue: Venue, facts, prov: Provenance) -> list[dict[str, Any]]:
        """Posts and different posters per venue per day. Poster keys are counted here and dropped."""
        buzz = []
        for day, fs in self._days(facts, self.cfg.tz).items():
            posters = len({f.poster for f in fs if f.poster})
            self.db.execute(
                f"""insert into discovery_trend_venue_days (source_id, venue_id, place_id, area, day, posts, posters,
                      read_target, run_id, licence, tool, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict (source_id, venue_id, day) do update set {_bigger('discovery_trend_venue_days', 'posts')},
                      {_bigger('discovery_trend_venue_days', 'posters')}, place_id = excluded.place_id, area = excluded.area,
                      read_target = excluded.read_target, run_id = excluded.run_id, licence = excluded.licence,
                      tool = excluded.tool, fetched_at = excluded.fetched_at""",
                (self.source_id, venue.id, venue.place_id, venue.area, day.isoformat(), len(fs), posters,
                 f"location:{venue.location_id}", prov.run_id, prov.licence, prov.tool, _iso(prov.fetched_at)))
            if venue.place_id:
                buzz.append({"kind": "place", "item_id": venue.place_id, "family": "instagram", "channel": "hashtag",
                             "voice_key": "*", "voices": posters, "mentions": len(fs), "is_self": False, "url": None,
                             "day": day.isoformat(), "observed_at": _iso(max(f.taken_at for f in fs))})
        self.rebuild_areas(prov)
        self.db.commit()
        return buzz

    def save_own_posts(self, venue: Venue, facts, prov: Provenance) -> list[dict[str, Any]]:
        days: dict[str, list[datetime]] = defaultdict(list)
        for f in facts:
            when = f.taken_at.replace(microsecond=0)
            day = when.astimezone(self.cfg.tz).date().isoformat()
            days[day].append(when)
            self.db.execute(
                """insert into discovery_trend_own_posts (source_id, venue_id, place_id, posted_at, day, read_target,
                     run_id, licence, tool, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                   on conflict (source_id, venue_id, posted_at) do nothing""",
                (self.source_id, venue.id, venue.place_id, _iso(when), day, f"account:{venue.id}", prov.run_id,
                 prov.licence, prov.tool, _iso(prov.fetched_at)))
        self.db.commit()
        if not venue.place_id:
            return []
        out = []
        for day in days:
            n, newest = self.db.execute(
                "select count(*), max(posted_at) from discovery_trend_own_posts where source_id = ? and venue_id = ? and day = ?",
                (self.source_id, venue.id, day)).fetchone()
            out.append({"kind": "place", "item_id": venue.place_id, "family": "instagram", "channel": "own_post",
                        "voice_key": "*", "voices": 1, "mentions": int(n), "is_self": True, "url": None,
                        "day": day, "observed_at": str(newest)})
        return out

    def rebuild_areas(self, prov: Provenance) -> None:
        """Area counts are the sum of the venues' location counts in that area, per day: rebuilt, so never doubled."""
        rows = self.db.execute(
            """select area, day, sum(posts), count(*) from discovery_trend_venue_days
                where source_id = ? and area is not null group by area, day""", (self.source_id,)).fetchall()
        self.db.execute("delete from discovery_trend_area_days where source_id = ?", (self.source_id,))
        for area, day, posts, venues in rows:
            self.db.execute(
                """insert into discovery_trend_area_days (source_id, area, day, posts, venues, read_target, run_id, licence,
                     tool, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (self.source_id, area, str(day), int(posts), int(venues), "location pages of the area's venues",
                 prov.run_id, prov.licence, prov.tool, _iso(prov.fetched_at)))

    def send_buzz(self, rows: list[dict[str, Any]]) -> dict[str, Any] | None:
        if not rows:
            return None
        self.buzz_sent.append(rows)
        if not self.db.is_pg:
            return None
        r = self.db.execute("select private.trends_record_buzz(?::jsonb)", (json.dumps(rows),)).fetchone()
        self.db.commit()
        return json.loads(r[0]) if isinstance(r[0], str) else r[0]

    # ------------------------------------------------------------ takedown and purge

    def forget(self, *, tag: str | None = None, venue: Venue | None = None, handle_only: bool = False,
               location_only: bool = False) -> int:
        """Delete stored counts, post dates and buzz rows of one hashtag or one venue (or only its account, or only
        its location page)."""
        n = 0
        if tag is not None:
            n += self.db.execute("delete from discovery_trend_tag_days where source_id = ? and tag = ?",
                                 (self.source_id, tag)).rowcount
            self.db.execute("delete from discovery_trend_targets where source_id = ? and kind = 'hashtag' and target = ?",
                            (self.source_id, tag))
        if venue is not None:
            if not location_only:
                n += self.db.execute("delete from discovery_trend_own_posts where source_id = ? and venue_id = ?",
                                     (self.source_id, venue.id)).rowcount
                self.db.execute("delete from discovery_trend_targets where source_id = ? and target = ? and kind = 'account'",
                                (self.source_id, venue.id))
            if not handle_only:
                n += self.db.execute("delete from discovery_trend_venue_days where source_id = ? and venue_id = ?",
                                     (self.source_id, venue.id)).rowcount
                if location_only:
                    self.db.execute("delete from discovery_trend_targets where source_id = ? and target = ? and kind = 'location'",
                                    (self.source_id, venue.id))
                else:
                    self.db.execute("delete from discovery_trend_targets where source_id = ? and target = ?",
                                    (self.source_id, venue.id))
                self.rebuild_areas(Provenance(self.source_id, "takedown", "none", datetime.now().astimezone()))
            if venue.place_id and self.db.is_pg:
                channels = ["own_post"] if handle_only else ["hashtag"] if location_only else ["own_post", "hashtag"]
                r = self.db.execute("select private.trends_forget_buzz(?::uuid[], ?::text[])",
                                    ("{" + venue.place_id + "}", "{" + ",".join(channels) + "}")).fetchone()
                n += int(r[0] or 0)
        self.db.commit()
        return n


def forget_source(db, source_id: str) -> int:
    """Every row a trends source wrote, in the local store (Postgres does this in a trigger, pdig_01)."""
    n = 0
    for t in COUNT_TABLES + ("discovery_trend_targets",):
        n += db.execute(f"delete from {t} where source_id = ?", (source_id,)).rowcount
    return n


def row_counts(db, source_id: str) -> dict[str, int]:
    return {t: db.execute(f"select count(*) from {t} where source_id = ?", (source_id,)).fetchone()[0]
            for t in COUNT_TABLES}
