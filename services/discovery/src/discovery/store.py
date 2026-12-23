"""Local store (SQLite) with the same tables as sql/001_discovery_queue_and_history.sql.

Holds the clean records, every source's own facts, merges, the human check
queue, history, opt-outs, takedowns and re-checks. Postgres (Supabase) takes
over when B01's database is merged; the table and column names match.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

from .config import CityConfig
from .db import Connection, connect_sqlite
from .dedupe import Cluster, KnownVenue, merge_items
from .models import Decision, Event, EventStatus, Item, Place, item_from_json, to_jsonable
from .optout import OptOutList, host_of, norm_name, norm_url
from .scoring import SourceHistory, Verdict
from .trends.schema import TRENDS_SCHEMA, TRENDS_TABLES

SCHEMA = """
create table if not exists discovery_sources (
  id text primary key, adapter text not null, source_type text not null, licence text not null,
  risk_tier text not null default 'low', onboarded integer not null default 0,
  checks integer not null default 0, corrections integer not null default 0,
  opted_out integer not null default 0, created_at text not null, updated_at text not null
);
create table if not exists discovery_items (
  id text primary key, kind text not null, title text not null, category text not null,
  start_at text, end_at text, venue_name text, lat real, lng real, status text not null,
  confidence real not null, decision text not null, visibility text not null,
  human_resolved integer not null default 0, payload text not null,
  score_parts text not null default '{}', reasons text not null default '[]',
  spot_check integer not null default 0, first_seen text not null, last_checked text not null,
  next_check_at text, stale integer not null default 0, hold_until text, page_until text,
  hidden_reason text, checked_status text, checked_at text, updated_at text not null
);
create table if not exists discovery_item_sources (
  item_id text not null, source_id text not null, member_id text not null,
  url text not null, licence text not null, fetched_at text not null, facts text not null,
  hidden integer not null default 0, hidden_at text,
  primary key (item_id, source_id, member_id)
);
create table if not exists discovery_merges (
  id integer primary key autoincrement, canonical_id text not null, member_ids text not null,
  kind text not null, score real not null, reasons text not null, field_winners text not null,
  created_at text not null, undone_at text
);
create table if not exists discovery_merge_rules (
  a text not null, b text not null, rule text not null, created_at text not null,
  created_by text not null, primary key (a, b)
);
create table if not exists discovery_queue (
  id integer primary key autoincrement, item_id text not null, reasons text not null,
  confidence real not null, priority integer not null default 2, due_by text not null,
  created_at text not null, resolved_at text, resolution text, reviewer text
);
create unique index if not exists discovery_queue_open_idx on discovery_queue (item_id) where resolved_at is null;
create table if not exists discovery_history (
  id integer primary key autoincrement, item_id text not null, at text not null,
  action text not null, detail text not null default '{}'
);
create table if not exists discovery_optouts (
  id integer primary key autoincrement, kind text not null, value text not null,
  reason text not null default '', requested_at text not null, unique (kind, value)
);
create table if not exists discovery_takedowns (
  id integer primary key autoincrement, target_kind text not null, target text not null,
  reason text not null, requested_by text not null, requested_at text not null,
  completed_at text not null, items_hidden integer not null default 0,
  sources_hidden integer not null default 0
);
create table if not exists discovery_page_state (
  url_hash text primary key, url text not null, source_id text not null, etag text, last_modified text,
  sitemap_lastmod text, content_hash text, items text not null default '[]', parser_version text, body text,
  checked_at text not null,
  changed_at text not null, created_at text not null, updated_at text not null
);
create table if not exists discovery_extractions (
  key text primary key, source_id text not null, url text not null, tier text not null default 'S',
  status text not null default 'pending', batch_id text, input text, result text, model text, error text,
  cost_micro_usd integer not null default 0, created_at text not null, updated_at text not null
);
create table if not exists discovery_host_blocks (
  host text primary key, until text not null, reason text not null, created_at text not null, updated_at text not null
);
create table if not exists discovery_buzz_observations (
  kind text not null, item_id text not null, source_id text not null, family text not null, channel text not null,
  day text not null, voice_key text not null, voices integer not null default 0, mentions integer not null default 0,
  observed_at text not null, fetched_at text not null,
  primary key (kind, item_id, source_id, channel, day, voice_key)
);
create table if not exists discovery_rechecks (
  id integer primary key autoincrement, item_id text not null, checked_at text not null,
  url text, http_status integer, detected_status text, changed integer not null default 0
);
"""
# pdrdt: Reddit mention counts (reddit_counts.py). Counts only: no username, post id, link or text. Postgres:
# public.reddit_mention_counts (migration pdrdt_01), where source_id is the public.sources uuid.
SCHEMA += """
create table if not exists reddit_mention_counts (
  source_key text not null, source_id text not null, item_kind text not null check (item_kind in ('place', 'event')),
  item_id text not null, subreddit text not null, day text not null, mentions integer not null check (mentions > 0),
  endpoint text not null, licence_class text not null, fetched_at text not null,
  primary key (source_key, subreddit, endpoint, day, item_kind, item_id)
);
"""

VISIBILITY = {Decision.PUBLISH: "live", Decision.QUEUE: "pending"}


def _iso(d: datetime | None) -> str | None:
    """Timestamps are stored in UTC so text comparison orders them correctly."""
    return d.astimezone(timezone.utc).isoformat() if d else None


def _dt(v: Any) -> datetime:
    return v if isinstance(v, datetime) else datetime.fromisoformat(str(v))


def _j(v: Any) -> str:
    return json.dumps(to_jsonable(v), ensure_ascii=False, sort_keys=True)


@dataclass
class TakedownResult:
    target_kind: str
    target: str
    items_hidden: int
    sources_hidden: int
    requested_at: datetime
    completed_at: datetime


_ASKED = re.compile(r"possible duplicate of (\S+) \(score")


def _made(m: Item) -> bool:
    """An event from a feed that gives no ids: we made this one, so a new time gives a new record."""
    return isinstance(m, Event) and m.start is not None and "made_id" in m.flags and bool(m.sources)


def _facts_but_time(e: Event) -> tuple[str, str, str, str]:
    return (norm_name(e.title), norm_name(e.venue_name), norm_name(e.address), norm_url(e.ticket_url))


def _under_url(link: str, target: str) -> bool:
    """A normalised link equals the takedown target or sits under it, on a path-segment boundary
    (the same rule as OptOutList.url_blocked): /group-a hides /group-a/events/1 but not /group-ab/."""
    return bool(target) and (link == target or link.startswith(target + "/"))


class Store:
    def __init__(self, path: Path | str = ":memory:", conn: Connection | None = None):
        """SQLite at `path` (offline runs and tests), or an open Postgres connection (`conn`).

        On Postgres the tables come from supabase/migrations (b08_12 and b26_01).
        """
        self.db = conn or connect_sqlite(path)
        self.hold_commits = False  # the live writer holds commits while it works in savepoints
        if self.db.is_pg:
            return
        self.db.executescript(SCHEMA)
        self.db.executescript(TRENDS_SCHEMA)  # the Instagram trends job's counts (trends/schema.py)
        cols = {r[1] for r in self.db.execute("pragma table_info(discovery_items)").fetchall()}
        for col in ("checked_status", "checked_at"):
            if col not in cols:
                self.db.execute(f"alter table discovery_items add column {col} text")

    def close(self) -> None:
        self.db.close()

    def host_blocks(self, now: datetime) -> dict[str, datetime]:
        """Hosts still resting after a pushback (fetch.py): never asked again before `until`."""
        return {r[0]: _dt(r[1]) for r in self.db.execute(
            "select host, until from discovery_host_blocks where until > ?", (_iso(now),)).fetchall()}

    def block_host(self, host: str, reason: str, until: datetime) -> None:
        self.db.execute(
            """insert into discovery_host_blocks (host, until, reason, created_at, updated_at) values (?, ?, ?, ?, ?)
               on conflict (host) do update set until = excluded.until, reason = excluded.reason,
                 updated_at = excluded.updated_at""",
            (host, _iso(until), reason[:200], _iso(datetime.now(timezone.utc)), _iso(datetime.now(timezone.utc))))
        self._commit()

    def _commit(self) -> None:
        if not self.hold_commits:
            self.db.commit()

    # ------------------------------------------------------------ dialect helpers

    def _latlng(self) -> str:
        """Select list for an item's point: SQLite keeps lat and lng, Postgres a geography."""
        if self.db.is_pg:
            return ("extensions.st_y(location::extensions.geometry) as lat, "
                    "extensions.st_x(location::extensions.geometry) as lng")
        return "lat, lng"

    def _location(self, lat: float | None, lng: float | None) -> tuple[str, str, str, list[Any]]:
        if self.db.is_pg:
            point = f"SRID=4326;POINT({lng} {lat})" if lat is not None and lng is not None else None
            return "location", "?", "location=excluded.location", [point]
        return "lat, lng", "?, ?", "lat=excluded.lat, lng=excluded.lng", [lat, lng]

    # ------------------------------------------------------------ sources

    def ensure_sources(self, city: CityConfig, now: datetime) -> None:
        for s in city.sources:
            self.db.execute(
                """insert into discovery_sources (id, adapter, source_type, licence, risk_tier, onboarded, created_at, updated_at)
                   values (?, ?, ?, ?, ?, ?, ?, ?)
                   on conflict(id) do update set adapter=excluded.adapter, source_type=excluded.source_type,
                     licence=excluded.licence, risk_tier=excluded.risk_tier,
                     onboarded=(discovery_sources.onboarded or excluded.onboarded), updated_at=excluded.updated_at""",
                (s.id, s.adapter, str(s.source_type), s.licence, s.risk_tier, bool(s.onboarded), _iso(now), _iso(now)),
            )
        self._commit()

    def source_history(self) -> dict[str, SourceHistory]:
        rows = self.db.execute("select id, checks, corrections from discovery_sources").fetchall()
        return {r["id"]: SourceHistory(checks=r["checks"], corrections=r["corrections"]) for r in rows}

    def seed_source_checks(self, checks: dict[str, int], now: datetime) -> None:
        """Used by fixtures to stand in for a store that has been running for a while."""
        for sid, n in checks.items():
            self.db.execute(
                """insert into discovery_sources (id, adapter, source_type, licence, checks, created_at, updated_at)
                   values (?, '', '', '', ?, ?, ?)
                   on conflict(id) do update set checks=case when discovery_sources.checks > excluded.checks
                                                         then discovery_sources.checks else excluded.checks end""",
                (sid, n, _iso(now), _iso(now)),
            )
        self._commit()

    # ------------------------------------------------------------ items

    def get(self, item_id: str) -> dict[str, Any] | None:
        r = self.db.execute("select * from discovery_items where id = ?", (item_id,)).fetchone()
        return dict(r) if r else None

    def item(self, item_id: str) -> Item | None:
        r = self.get(item_id)
        return item_from_json(json.loads(r["payload"])) if r else None

    def items(self, visibility: Iterable[str] | None = None) -> list[Item]:
        if visibility:
            vis = list(visibility)
            q = f"select payload from discovery_items where visibility in ({','.join('?' * len(vis))})"
            rows = self.db.execute(q, vis).fetchall()
        else:
            rows = self.db.execute("select payload from discovery_items").fetchall()
        return [item_from_json(json.loads(r["payload"])) for r in rows]

    def member_records(self, item_id: str, include_hidden: bool = False) -> list[Item]:
        q = "select facts from discovery_item_sources where item_id = ?" + ("" if include_hidden else " and hidden = false")
        return [item_from_json(json.loads(r["facts"])) for r in self.db.execute(q, (item_id,)).fetchall()]

    def taken_down_ids(self) -> set[str]:
        rows = self.db.execute(
            """select id from discovery_items where visibility = 'taken_down'
               union select s.member_id from discovery_item_sources s join discovery_items i on i.id = s.item_id
               where i.visibility = 'taken_down'"""
        ).fetchall()
        return {r[0] for r in rows}

    def known_venues(self) -> list[KnownVenue]:
        out = []
        for r in self.db.execute(
            f"select id, title, {self._latlng()}, human_resolved, visibility from discovery_items "
            "where kind = 'place' and visibility = 'live'"
        ).fetchall():
            out.append(KnownVenue(r["id"], r["title"], r["lat"], r["lng"], verified=bool(r["human_resolved"])))
        return out

    def save(self, cluster: Cluster, verdict: Verdict, now: datetime, next_check: datetime | None) -> str:
        """Write a scored cluster. Returns what happened: new, updated, kept (human call stands) or skipped."""
        item = cluster.item
        old = self.get(item.id)
        if old and old["visibility"] == "taken_down":
            return "skipped"
        decision, visibility = verdict.decision, VISIBILITY.get(verdict.decision, "held" if verdict.hold_until else "off")
        outcome = "new" if not old else "updated"
        reasons = list(verdict.reasons)
        page_until = datetime.fromisoformat(old["page_until"]) if old and old["page_until"] else None
        if old and old["human_resolved"]:
            decision, visibility = Decision(old["decision"]), old["visibility"]
            outcome = "kept"
        if old and old["visibility"] == "off" and decision == Decision.REJECT:
            visibility = "off"  # already dropped; the same weak evidence does not bring it back
        if (old and old["visibility"] == "held" and (old["hidden_reason"] or "").startswith("on hold in the console")
                and old["hold_until"] and _dt(old["hold_until"]) > now and outcome != "kept"):
            before = {s["source"] for s in json.loads(old["payload"]).get("sources", [])} if old["payload"] else set()
            if not {s.source for s in item.sources} - before:
                # A curator put it on hold: it stays held until a second source joins or the hold ends.
                decision, visibility = Decision.REJECT, "held"
                reasons.append("on hold in the console; waiting for a second source")
        if old and decision == Decision.PUBLISH and self.has_open_queue(item.id):
            # A person has not looked yet (for example a re-check said "moved"): it stays off the feeds.
            decision, visibility = Decision.QUEUE, "pending"
            reasons.append("waiting for the open human check")
        if isinstance(item, Event) and item.status == EventStatus.CANCELLED and old and old["visibility"] == "live":
            # Cancelled after it was live: off the feeds, page kept 7 days with "Cancelled".
            decision, visibility = Decision.PUBLISH, "live"
            page_until = page_until or now + timedelta(days=7)
        if old and old["first_seen"]:
            item.first_seen = min(item.first_seen or now, datetime.fromisoformat(old["first_seen"]))
        start = getattr(item, "start", None)
        end = getattr(item, "end", None)
        if visibility == "held" and old and old["visibility"] == "held" and old["hold_until"]:
            verdict = Verdict(verdict.decision, verdict.confidence, verdict.parts, verdict.penalties, verdict.reasons,
                              verdict.spot_check, _dt(old["hold_until"]))
        loc_cols, loc_vals, loc_set, loc_params = self._location(item.lat, item.lng)
        self.db.execute(
            f"""insert into discovery_items (id, kind, title, category, start_at, end_at, venue_name, {loc_cols}, status,
                 confidence, decision, visibility, payload, score_parts, reasons, spot_check, first_seen, last_checked,
                 next_check_at, hold_until, page_until, updated_at)
               values (?, ?, ?, ?, ?, ?, ?, {loc_vals}, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               on conflict(id) do update set kind=excluded.kind, title=excluded.title, category=excluded.category,
                 start_at=excluded.start_at, end_at=excluded.end_at, venue_name=excluded.venue_name, {loc_set},
                 status=excluded.status, confidence=excluded.confidence, decision=excluded.decision,
                 visibility=excluded.visibility, payload=excluded.payload, score_parts=excluded.score_parts,
                 reasons=excluded.reasons, spot_check=excluded.spot_check, last_checked=excluded.last_checked,
                 next_check_at=excluded.next_check_at,
                 hold_until=case when discovery_items.visibility = 'held' and excluded.visibility = 'held'
                                 and discovery_items.hold_until is not null then discovery_items.hold_until
                            else excluded.hold_until end,
                 page_until=excluded.page_until,
                 updated_at=excluded.updated_at""",
            (
                item.id, str(item.kind), item.display_name, item.category, _iso(start), _iso(end),
                getattr(item, "venue_name", None) if isinstance(item, Event) else item.name, *loc_params,
                str(item.status), verdict.confidence, str(decision), visibility, _j(item), _j(verdict.parts),
                _j(reasons), bool(verdict.spot_check), _iso(item.first_seen or now), _iso(item.last_checked or now),
                _iso(next_check), _iso(verdict.hold_until), _iso(page_until), _iso(now),
            ),
        )
        member_ids = [m.id for m in cluster.members]
        self.db.execute(
            f"""delete from discovery_item_sources where item_id = ? and hidden = false
                and member_id not in ({','.join('?' * len(member_ids))})""",
            (item.id, *member_ids),
        )
        for m in cluster.members:
            link = m.sources[0]
            self.db.execute(
                """insert into discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
                   values (?, ?, ?, ?, ?, ?, ?)
                   on conflict(item_id, source_id, member_id) do update set url=excluded.url, licence=excluded.licence,
                     fetched_at=excluded.fetched_at, facts=excluded.facts""",
                (item.id, link.source, m.id, link.url, link.licence, _iso(link.fetched_at), _j(m)),
            )
            if m.id != item.id:
                self._absorb(m.id, item.id, now)
        if cluster.merge:
            mr = cluster.merge
            self.db.execute(
                """insert into discovery_merges (canonical_id, member_ids, kind, score, reasons, field_winners, created_at)
                   values (?, ?, ?, ?, ?, ?, ?)""",
                (mr.canonical_id, _j(mr.member_ids), str(mr.kind), mr.score, _j(mr.reasons), _j(mr.field_winners), _iso(now)),
            )
        if visibility in ("off", "held"):
            self.db.execute(
                "update discovery_queue set resolved_at=?, resolution='rejected', reviewer='pipeline' where item_id=? and resolved_at is null",
                (_iso(now), item.id),
            )
        if visibility == "pending":
            self.enqueue(item, Verdict(decision, verdict.confidence, verdict.parts, verdict.penalties, reasons), now)
        self.history(item.id, now, {"new": "discovered", "updated": "updated", "kept": "seen_again"}[outcome],
                     {"decision": str(decision), "confidence": verdict.confidence, "reasons": verdict.reasons,
                      "sources": [s.source for s in item.sources]})
        self._commit()
        return outcome

    def _absorb(self, member_id: str, canonical_id: str, now: datetime) -> None:
        """A record stored on its own before is now part of `canonical_id`."""
        old = self.get(member_id)
        if not old:
            return
        self._hand_over_listing(old, canonical_id)
        self.db.execute("delete from discovery_items where id = ?", (member_id,))
        self.db.execute("delete from discovery_item_sources where item_id = ?", (member_id,))
        self.db.execute(
            "update discovery_queue set resolved_at=?, resolution='merged', reviewer='pipeline' where item_id=? and resolved_at is null",
            (_iso(now), member_id),
        )
        self.history(member_id, now, "merged_into", {"canonical_id": canonical_id, "was": old["visibility"],
                                                      "human_resolved": bool(old["human_resolved"])})

    def _hand_over_listing(self, old: dict[str, Any], canonical_id: str | None) -> None:
        """Postgres: a listing must not be orphaned when its item is merged away or split. The canonical
        item takes it over; if it already has one, a listing the writer made for the old item is hidden."""
        if not self.db.is_pg or not old.get("listing_id"):
            return
        table, lid, role = old["listing_table"], old["listing_id"], old["listing_role"]
        canon = self.get(canonical_id) if canonical_id else None
        if canon is not None and str(canon.get("listing_id")) == str(lid):
            if role == "created" and canon.get("listing_role") != "created":
                # Both pointed at the listing the old item made: the canonical item now owns it.
                self.db.execute(
                    """update discovery_items set listing_role = 'created', listing_write_hash = ?,
                              listing_hidden_by_discovery = ?, listing_hidden_at = ?, listing_status_written = ?,
                              listing_sync_key = null where id = ?""",
                    (old.get("listing_write_hash"), bool(old.get("listing_hidden_by_discovery")), old.get("listing_hidden_at"),
                     old.get("listing_status_written"), canonical_id))
        elif canon is not None and not canon.get("listing_id"):
            self.db.execute(
                """update discovery_items set listing_table = ?, listing_id = ?, listing_role = ?,
                          listing_write_hash = ?, listing_hidden_by_discovery = ?, listing_hidden_at = ?,
                          listing_status_written = ?, listing_sync_key = null where id = ?""",
                (table, lid, role, old.get("listing_write_hash"), bool(old.get("listing_hidden_by_discovery")),
                 old.get("listing_hidden_at"), old.get("listing_status_written"), canonical_id))
        elif role == "created" and table in ("events", "places"):
            self.db.execute(f"update {table} set listing_status = 'hidden' where id = ? and listing_status = 'live'", (lid,))
        self.history(old["id"], datetime.now(timezone.utc), "listing_handed_over",
                     {"listing_table": table, "listing_id": str(lid), "to": canonical_id})

    def stored_members(self) -> list[tuple[str, Item]]:
        """(item id, member record) for every visible source row: the input for re-merging on each run."""
        rows = self.db.execute(
            """select s.item_id, s.facts from discovery_item_sources s join discovery_items i on i.id = s.item_id
               where s.hidden = false and i.visibility != 'taken_down'"""
        ).fetchall()
        return [(r["item_id"], item_from_json(json.loads(r["facts"]))) for r in rows]

    def enqueue(self, item: Item, verdict: Verdict, now: datetime) -> None:
        start = getattr(item, "start", None)
        soon = isinstance(item, Event) and start is not None and start - now <= timedelta(hours=48)
        due = now + (timedelta(hours=2) if soon else timedelta(hours=12))
        self.db.execute(
            """insert into discovery_queue (item_id, reasons, confidence, priority, due_by, created_at)
               values (?, ?, ?, ?, ?, ?)
               on conflict(item_id) where resolved_at is null do update set reasons=excluded.reasons,
                 confidence=excluded.confidence,
                 priority=case when discovery_queue.priority < excluded.priority then discovery_queue.priority else excluded.priority end,
                 due_by=case when discovery_queue.due_by < excluded.due_by then discovery_queue.due_by else excluded.due_by end""",
            (item.id, _j(verdict.reasons), verdict.confidence, 1 if soon else 2, _iso(due), _iso(now)),
        )

    def has_open_queue(self, item_id: str) -> bool:
        return self.db.execute(
            "select 1 from discovery_queue where item_id=? and resolved_at is null", (item_id,)
        ).fetchone() is not None

    def checked_statuses(self) -> dict[str, str]:
        """What the last re-check found, per item. A later run must not undo it."""
        rows = self.db.execute("select id, checked_status from discovery_items where checked_status is not null").fetchall()
        return {r["id"]: r["checked_status"] for r in rows}

    def purged_sources(self) -> set[str]:
        return {r[0] for r in self.db.execute("select id from discovery_sources where opted_out = true").fetchall()}

    def merge_rules(self) -> tuple[set[frozenset[str]], set[frozenset[str]]]:
        apart, same = set(), set()
        for r in self.db.execute("select a, b, rule from discovery_merge_rules").fetchall():
            (apart if r["rule"] == "keep_apart" else same).add(frozenset((r["a"], r["b"])))
        return apart, same

    def add_merge_rule(self, a: str, b: str, rule: str, by: str, now: datetime) -> None:
        x, y = sorted((a, b))
        self.db.execute(
            """insert into discovery_merge_rules (a, b, rule, created_at, created_by) values (?, ?, ?, ?, ?)
               on conflict(a, b) do update set rule=excluded.rule, created_at=excluded.created_at, created_by=excluded.created_by""",
            (x, y, rule, _iso(now), by),
        )

    def undo_merge(self, canonical_id: str, now: datetime, reviewer: str) -> list[str]:
        """Split a merged item back into its records; they are never merged again automatically."""
        members = self.member_records(canonical_id)
        if len(members) < 2:
            raise ValueError(f"{canonical_id} is not a merge of several records")
        for i in range(len(members)):
            for j in range(i + 1, len(members)):
                self.add_merge_rule(members[i].id, members[j].id, "keep_apart", reviewer, now)
        self.db.execute("update discovery_merges set undone_at=? where canonical_id=? and undone_at is null", (_iso(now), canonical_id))
        self.db.execute(
            "update discovery_queue set resolved_at=?, resolution='rejected', reviewer=? where item_id=? and resolved_at is null",
            (_iso(now), reviewer, canonical_id),
        )
        old = self.get(canonical_id)
        if old:
            self._hand_over_listing(old, None)  # the split records each go to a person; the merged listing comes down
        self.db.execute("delete from discovery_item_sources where item_id=?", (canonical_id,))
        self.db.execute("delete from discovery_items where id=?", (canonical_id,))
        self.history(canonical_id, now, "merge_undone", {"members": [m.id for m in members], "reviewer": reviewer})
        for m in members:
            cl = Cluster(item=m, members=[m])
            self.save(cl, Verdict(Decision.QUEUE, 0.0, {}, {}, [f"merge of {canonical_id} undone; check this record"]), now, now)
        self._commit()
        return [m.id for m in members]

    def sweep(self, now: datetime) -> dict[str, int]:
        """Doc 16 lifecycle: cancelled pages go after 7 days; held items are dropped after 7 days."""
        out = {}
        for label, q in (
            ("cancelled_pages_closed", "update discovery_items set visibility='off', hidden_reason='cancelled, page time over', updated_at=? where visibility='live' and page_until is not null and page_until < ?"),
            ("held_dropped", "update discovery_items set visibility='off', hidden_reason='held 7 days, no second source', updated_at=? where visibility='held' and hold_until is not null and hold_until < ?"),
        ):
            out[label] = self.db.execute(q, (_iso(now), _iso(now))).rowcount
        self._commit()
        return out

    def queue(self) -> list[dict[str, Any]]:
        rows = self.db.execute(
            """select q.*, i.title, i.kind, i.start_at from discovery_queue q join discovery_items i on i.id = q.item_id
               where q.resolved_at is null order by q.priority, q.due_by"""
        ).fetchall()
        return [dict(r) for r in rows]

    # ------------------------------------------------------------ what a person was asked

    def current_id(self, item_id: str) -> str | None:
        """The item a record lives in now (following merges), or None when it is gone."""
        seen = set()
        while item_id and item_id not in seen:
            seen.add(item_id)
            if self.get(item_id):
                return item_id
            row = self.db.execute(
                """select detail from discovery_history where item_id = ? and action = 'merged_into'
                    order by id desc limit 1""", (item_id,)).fetchone()
            if not row:
                return None
            d = json.loads(row[0]) if isinstance(row[0], str) else row[0]
            item_id = d.get("canonical_id")
        return None

    def asked_listings(self, item_id: str) -> list[str]:
        """Listings the writer asked "same event?" about for this item."""
        out: list[str] = []
        for r in self.db.execute(
                "select detail from discovery_history where item_id = ? and action = 'same_event_question' order by id",
                (item_id,)).fetchall():
            d = json.loads(r[0]) if isinstance(r[0], str) else r[0]
            out.extend(str(i) for i in d.get("listings", []) if str(i) not in out)
        return out

    def asked_about(self, item_id: str) -> list[str]:
        """The other items a person was asked about together with this one, either way round."""
        found: list[str] = []
        rows = self.db.execute(
            "select item_id, reasons from discovery_queue where item_id = ? or cast(reasons as text) like ? order by id",
            (item_id, f"%possible duplicate of {item_id} %")).fetchall()
        for r in rows:
            if r["item_id"] != item_id:
                found.append(r["item_id"])
                continue
            reasons = json.loads(r["reasons"]) if isinstance(r["reasons"], str) else r["reasons"]
            found.extend(m.group(1) for m in (_ASKED.match(t) for t in reasons) if m)
        listings = self.asked_listings(item_id)
        if listings and self.db.is_pg:  # SQLite has no listings
            for r in self.db.execute(
                    f"""select id from discovery_items where listing_table = 'events'
                         and listing_id::text in ({','.join('?' * len(listings))})""", tuple(listings)).fetchall():
                found.append(r[0])
        out: list[str] = []
        for i in found:
            now_id = self.current_id(i)
            if now_id and now_id != item_id and now_id not in out:
                out.append(now_id)
        return out

    def moved_pair(self, newer_id: str, older_id: str, said_same: bool = False) -> bool:
        """In a feed with no ids: `newer_id` is what the source now lists in place of `older_id`, at
        another start.

        Without `said_same` this is a guess: everything but the start is the same, nobody has said the two
        are different events, and the new one was first seen after the last read that had the old time
        (two times listed together are two showings). With it a person said they are one event, so the
        title, venue, address and link may have changed too, and both times may have been listed for a
        while: the newer one is the one a later read still had."""
        row = self.get(newer_id)
        if not row or not row["first_seen"]:
            return False
        first_seen = _dt(row["first_seen"])
        older = self.member_records(older_id)
        newer = self.member_records(newer_id)
        if not said_same:
            apart, _ = self.merge_rules()
            if any(frozenset((m.id, p.id)) in apart for m in newer for p in older):
                return False
        for m in newer:
            for p in older:
                if not (_made(m) and _made(p)) or (not said_same and _facts_but_time(m) != _facts_but_time(p)):
                    continue
                source = m.sources[0].source
                if source != p.sources[0].source or m.start == p.start:
                    continue
                since = m.sources[0].fetched_at if said_same else first_seen
                if all(q.sources[0].fetched_at < since for q in older if q.sources[0].source == source):
                    return True
        return False

    def moved_from(self, item_id: str) -> list[str]:
        """The items this one looks like a new time for, the listed one first."""
        rows = []
        for other in self.asked_about(item_id):
            row = self.get(other)
            if row and row["visibility"] != "taken_down" and self.moved_pair(item_id, other):
                rows.append(row)
        if len(rows) > 1:
            # Two events (told apart by a person, both on show, or once listed together) are never joined
            # by a new time: it takes the place of the nearest one only.
            apart, _ = self.merge_rules()
            ids = [[m.id for m in self.member_records(r["id"])] for r in rows]
            told = any(frozenset((a, b)) in apart
                       for i, mine in enumerate(ids) for theirs in ids[i + 1:] for a in mine for b in theirs)
            together = any(not (self.moved_pair(a["id"], b["id"]) or self.moved_pair(b["id"], a["id"]))
                           for i, a in enumerate(rows) for b in rows[i + 1:])
            if told or together or sum(r["visibility"] == "live" for r in rows) > 1:
                start = self.item(item_id).start
                rows = [min(rows, key=lambda r: (abs(_dt(r["start_at"]) - start), r["id"]))]
        rows.sort(key=lambda r: (not r.get("listing_id"), r["visibility"] != "live", r["id"]))
        return [r["id"] for r in rows]

    def _told_apart(self, item_id: str, now: datetime) -> None:
        """A person approved this item after being asked about others. Against every one that is itself
        live, they are two events from now on, on every later run."""
        listings = self.asked_listings(item_id)
        if listings:
            self.history(item_id, now, "told_apart", {"listings": listings})
        _, same = self.merge_rules()
        for other in self.asked_about(item_id):
            row = self.get(other)
            if not row or row["visibility"] != "live":
                continue
            for a in self.member_records(item_id):
                for b in self.member_records(other):
                    if a.id != b.id and frozenset((a.id, b.id)) not in same:
                        self.add_merge_rule(a.id, b.id, "keep_apart", "person", now)

    # ------------------------------------------------------------ a person's answer

    def resolve(self, item_id: str, resolution: str, reviewer: str, now: datetime, same_as: str | None = None,
                apart: bool = True) -> str:
        """A person's call on a queued item. Trains the source reliability numbers.

        "merged" needs `same_as`: the item it duplicates. The next run merges the two. Returns the item
        that carries the answer: approving a moved time (feeds with no ids) keeps the item we already
        have and gives it the new time. `apart=False`: an approval that does not mean "different events".
        """
        if resolution not in ("approved", "edited", "merged", "rejected"):
            raise ValueError(resolution)
        if resolution in ("approved", "edited"):
            older = self.moved_from(item_id) if apart else []  # a Merge names its own target
            if older:
                keep = older[0]
                for other in [item_id, *older[1:]]:
                    self.resolve(other, "merged", reviewer, now, same_as=keep)
                item_id = keep
        if resolution == "merged":
            if not same_as:
                raise ValueError("resolution 'merged' needs the ID of the item it duplicates")
            if same_as == item_id:
                raise ValueError("an item cannot be merged into itself")
            moved = (self.moved_pair(item_id, same_as, said_same=True)
                     or self.moved_pair(same_as, item_id, said_same=True))
            mine = self.member_records(item_id)
            theirs = self.member_records(same_as)
            if not mine or not theirs:
                raise ValueError("both items must exist in the store")
            for a in mine:
                for b in theirs:
                    self.add_merge_rule(a.id, b.id, "same", reviewer, now)
            target = self.get(same_as)
            merged = merge_items(theirs + mine, same_as, now, 1.0, ["a person confirmed these are the same"])
            self.db.execute(
                "update discovery_queue set resolved_at=?, resolution='merged', reviewer=? where item_id=? and resolved_at is null",
                (_iso(now), reviewer, item_id),
            )
            self.history(item_id, now, "resolved", {"resolution": "merged", "into": same_as, "reviewer": reviewer})
            gone = self.get(item_id)
            if gone:
                self._hand_over_listing(gone, same_as)
            self.db.execute("delete from discovery_item_sources where item_id=?", (item_id,))
            self.db.execute("delete from discovery_items where id=?", (item_id,))
            for m in merged.members:
                link = m.sources[0]
                self.db.execute(
                    """insert into discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
                       values (?, ?, ?, ?, ?, ?, ?) on conflict(item_id, source_id, member_id) do nothing""",
                    (same_as, link.source, m.id, link.url, link.licence, _iso(link.fetched_at), _j(m)),
                )
            cols: dict[str, Any] = {"title": merged.item.display_name}
            if moved:
                new = merged.item.start
                cols.update(start_at=new, end_at=merged.item.end)
                for old in sorted({_dt(r["start_at"]) for r in (target, gone) if r and r["start_at"]} - {new}):
                    self.history(same_as, now, "time_moved", {"from": old, "to": new, "by": reviewer})
            self.update_item(merged.item, now, **cols)
            self.history(same_as, now, "merged", {"members": merged.merge.member_ids if merged.merge else [], "by": reviewer,
                                                  "visibility": target["visibility"] if target else None})
            # One of the two was already listed: that approval stands for the event, now at its new time. A
            # "same event" answer never lists something nobody has approved.
            if moved and any(r and r["visibility"] == "live" for r in (target, gone)):
                self.db.execute(
                    "update discovery_queue set resolved_at=?, resolution='approved', reviewer=? where item_id=? and resolved_at is null",
                    (_iso(now), reviewer, same_as),
                )
                self.db.execute(
                    "update discovery_items set human_resolved=true, decision='publish', visibility='live', "
                    "checked_status=null, updated_at=? where id=?", (_iso(now), same_as))
            self._commit()
            return same_as
        self.db.execute(
            "update discovery_queue set resolved_at=?, resolution=?, reviewer=? where item_id=? and resolved_at is null",
            (_iso(now), resolution, reviewer, item_id),
        )
        live = resolution in ("approved", "edited")
        if live:
            self.db.execute("update discovery_items set checked_status=null where id=?", (item_id,))
        self.db.execute(
            "update discovery_items set human_resolved=true, decision=?, visibility=?, updated_at=? where id=?",
            ("publish" if live else "reject", "live" if live else "off", _iso(now), item_id),
        )
        for r in self.db.execute("select distinct source_id from discovery_item_sources where item_id=?", (item_id,)).fetchall():
            self.db.execute(
                "update discovery_sources set checks=checks+1, corrections=corrections+? where id=?",
                (0 if resolution == "approved" else 1, r[0]),
            )
        self.history(item_id, now, "resolved", {"resolution": resolution, "reviewer": reviewer})
        if live and apart:
            self._told_apart(item_id, now)
        self._commit()
        return item_id

    def history(self, item_id: str, now: datetime, action: str, detail: dict[str, Any]) -> None:
        self.db.execute(
            "insert into discovery_history (item_id, at, action, detail) values (?, ?, ?, ?)",
            (item_id, _iso(now), action, _j(detail)),
        )

    def history_for(self, item_id: str) -> list[dict[str, Any]]:
        rows = self.db.execute("select * from discovery_history where item_id=? order by id", (item_id,)).fetchall()
        return [dict(r) for r in rows]

    def update_item(self, item: Item, now: datetime, **cols: Any) -> None:
        sets = ["payload=?", "status=?", "last_checked=?", "updated_at=?"]
        vals: list[Any] = [_j(item), str(item.status), _iso(item.last_checked or now), _iso(now)]
        for k, v in cols.items():
            sets.append(f"{k}=?")
            vals.append(_iso(v) if isinstance(v, datetime) else v)
        self.db.execute(f"update discovery_items set {', '.join(sets)} where id=?", (*vals, item.id))
        self._commit()

    def record_recheck(self, item_id: str, now: datetime, url: str | None, http_status: int | None,
                       detected: str | None, changed: bool) -> None:
        self.db.execute(
            "insert into discovery_rechecks (item_id, checked_at, url, http_status, detected_status, changed) values (?, ?, ?, ?, ?, ?)",
            (item_id, _iso(now), url, http_status, detected, bool(changed)),
        )
        self._commit()

    # ------------------------------------------------------------ takedown and purge

    def takedown(
        self,
        optout: OptOutList,
        now: datetime,
        *,
        reason: str,
        requested_by: str,
        item_id: str | None = None,
        domain: str | None = None,
        url: str | None = None,
        venue: str | None = None,
        organiser: str | None = None,
        requested_at: datetime | None = None,
    ) -> TakedownResult:
        """Hide an item (or everything from a domain, URL, venue or organiser) and its sources, now.

        Also adds the target to the opt-out list so no adapter reads or shows it again.
        """
        targets = [(k, v) for k, v in (("item", item_id), ("domain", domain), ("url", url), ("venue", venue), ("organiser", organiser)) if v]
        if len(targets) != 1:
            raise ValueError("give exactly one of item_id, domain, url, venue, organiser")
        kind, target = targets[0]
        ids: set[str] = set()
        rows = self.db.execute("select id, payload, venue_name, title from discovery_items where visibility != 'taken_down'").fetchall()
        for r in rows:
            p = json.loads(r["payload"])
            links = [p.get("ticket_url"), p.get("website")] + [s["url"] for s in p.get("sources", [])]
            if kind == "item" and r["id"] == target:
                ids.add(r["id"])
            elif kind == "domain":
                d = host_of(target) or target.lower()
                if any(host_of(u) == d or host_of(u).endswith("." + d) for u in links if u):
                    ids.add(r["id"])
            elif kind == "url":
                nu = norm_url(target)
                if any(_under_url(norm_url(u), nu) for u in links if u):
                    ids.add(r["id"])
            elif kind == "venue":
                if norm_name(target) in (norm_name(p.get("venue_name")), norm_name(p.get("name"))):
                    ids.add(r["id"])
            elif kind == "organiser" and norm_name(p.get("organiser")) == norm_name(target):
                ids.add(r["id"])
        sources_hidden = 0
        for iid in ids:
            self.db.execute(
                "update discovery_items set visibility='taken_down', hidden_reason=?, updated_at=? where id=?",
                (f"takedown: {reason}", _iso(now), iid),
            )
            cur = self.db.execute(
                "update discovery_item_sources set hidden=true, hidden_at=? where item_id=? and hidden=false", (_iso(now), iid)
            )
            sources_hidden += cur.rowcount
            self.db.execute(
                "update discovery_queue set resolved_at=?, resolution='rejected', reviewer='takedown' where item_id=? and resolved_at is null",
                (_iso(now), iid),
            )
            self.history(iid, now, "taken_down", {"target_kind": kind, "target": target, "reason": reason, "requested_by": requested_by})
            if not self.db.is_pg:  # Instagram hashtag counts of this item (pdmeta). On Postgres the next `ig-hashtags` run does it.
                self.db.execute("delete from discovery_buzz_observations where item_id=?", (iid,))
        self._forget_pages(rows, ids, kind, target)
        self.drop_mention_counts(item_ids=ids)  # pdrdt: a taken-down item keeps no Reddit counts
        # Future runs: never read or show it again.
        if kind == "item":
            item = self.item(target)
            if item is not None:
                for link in (getattr(item, "ticket_url", None), getattr(item, "website", None)):
                    if link and link.startswith("http"):
                        self._optout(optout, "urls", link, reason, now)
                if isinstance(item, Place) and item.google_place_id:
                    self._optout(optout, "place_ids", item.google_place_id, reason, now)
        else:
            self._optout(optout, {"domain": "domains", "url": "urls", "venue": "venues", "organiser": "organisers"}[kind], target, reason, now)
        if kind == "venue":  # pdgtr: search-trend rows naming the venue go too
            from .search_trends import forget as forget_trends

            forget_trends(self.db, blocked={norm_name(target)})
        optout.save()
        self.db.execute(
            """insert into discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at,
                 items_hidden, sources_hidden) values (?, ?, ?, ?, ?, ?, ?, ?)""",
            (kind, target, reason, requested_by, _iso(requested_at or now), _iso(now), len(ids), sources_hidden),
        )
        self._commit()
        return TakedownResult(kind, target, len(ids), sources_hidden, requested_at or now, now)

    def _forget_pages(self, rows, ids: set[str], kind: str, target: str) -> None:
        """A takedown also drops what we remember about the pages behind it and any model reading of them."""
        from .pages import url_key

        urls: set[str] = set()
        for r in rows:
            if r["id"] in ids:
                p = json.loads(r["payload"])
                urls.update(u for u in [p.get("ticket_url"), p.get("website")] + [x["url"] for x in p.get("sources", [])] if u)
        if kind in ("domain", "url"):
            d = host_of(target) or target.lower()
            for r in self.db.execute("select url from discovery_page_state").fetchall():
                h = host_of(r[0])
                if (kind == "domain" and (h == d or h.endswith("." + d))) or (kind == "url" and _under_url(norm_url(r[0]), norm_url(target))):
                    urls.add(r[0])
        from .pages import links_key, recheck_key

        for u in urls:
            self.db.execute("delete from discovery_page_state where url_hash in (?, ?, ?)",
                            (url_key(u), url_key(recheck_key(u)), url_key(links_key(u))))
            self.db.execute("delete from discovery_extractions where url = ?", (u,))

    def _optout(self, optout: OptOutList, kind: str, value: str, reason: str, now: datetime) -> None:
        optout.add(kind, value)
        self.db.execute(
            "insert into discovery_optouts (kind, value, reason, requested_at) values (?, ?, ?, ?) on conflict do nothing",
            (kind, value, reason, _iso(now)),
        )

    def purge_source(self, source_id: str, now: datetime, reason: str) -> TakedownResult:
        """Kill switch (docs/product/08): remove one source everywhere without breaking items that have others.

        Items that came only from this source are taken down. Items with other
        sources are rebuilt from their remaining sources' own facts.
        """
        affected = [r[0] for r in self.db.execute(
            "select distinct item_id from discovery_item_sources where source_id=? and hidden=false", (source_id,)
        ).fetchall()]
        cur = self.db.execute(
            "update discovery_item_sources set hidden=true, hidden_at=? where source_id=? and hidden=false", (_iso(now), source_id)
        )
        sources_hidden = cur.rowcount
        hidden = 0
        for iid in affected:
            remaining = self.member_records(iid)
            if not remaining:
                self.db.execute(
                    "update discovery_items set visibility='taken_down', hidden_reason=?, updated_at=? where id=?",
                    (f"source purged: {reason}", _iso(now), iid),
                )
                hidden += 1
                self.history(iid, now, "purged", {"source": source_id, "reason": reason, "item_hidden": True})
                continue
            rebuilt = merge_items(remaining, iid, now, 1.0, ["rebuilt after source purge"]).item if len(remaining) > 1 else remaining[0]
            rebuilt.id = iid
            self.update_item(rebuilt, now, title=rebuilt.display_name)
            self.history(iid, now, "purged", {"source": source_id, "reason": reason, "item_hidden": False})
        self.db.execute("update discovery_sources set opted_out=true, updated_at=? where id=?", (_iso(now), source_id))
        self.drop_mention_counts(source_key=source_id)  # pdrdt: the kill switch removes its counts too
        if not self.db.is_pg:  # Postgres does this in a trigger (b26_01)
            self.db.execute("delete from discovery_page_state where source_id=?", (source_id,))
            self.db.execute("delete from discovery_extractions where source_id=?", (source_id,))
            # The trends job's counts (Postgres: trigger pdig_01_forget_trends).
            for t in TRENDS_TABLES:
                if t != "discovery_trend_runs":
                    self.db.execute(f"delete from {t} where source_id=?", (source_id,))
            from .search_trends import forget as forget_trends  # pdgtr; Postgres: trigger in pdgtr_01

            forget_trends(self.db, source_key=source_id)
            # Buzz counts (ig:hashtag). On Postgres a trigger on discovery_sources.opted_out does it (pdmeta).
            self.db.execute("delete from discovery_buzz_observations where source_id=?", (source_id,))
        self.db.execute(
            """insert into discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at,
                 items_hidden, sources_hidden) values ('source', ?, ?, 'ops', ?, ?, ?, ?)""",
            (source_id, reason, _iso(now), _iso(now), hidden, sources_hidden),
        )
        self._commit()
        return TakedownResult("source", source_id, hidden, sources_hidden, now, now)

    def drop_mention_counts(self, *, item_ids: Iterable[str] = (), source_key: str | None = None) -> int:
        """pdrdt: delete Reddit mention counts for taken-down items or a purged source. Returns rows removed.
        On a Postgres database without migration pdrdt_01 there is nothing to remove."""
        if self.db.is_pg and not self.db.execute("select to_regclass('public.reddit_mention_counts') is not null").fetchone()[0]:
            return 0
        n = 0
        for iid in item_ids:
            n += self.db.execute("delete from reddit_mention_counts where item_id = ?", (iid,)).rowcount
        if source_key:
            n += self.db.execute("delete from reddit_mention_counts where source_key = ?", (source_key,)).rowcount
        return n

    def load_optouts_into(self, optout: OptOutList) -> None:
        for r in self.db.execute("select kind, value from discovery_optouts").fetchall():
            optout.add(r["kind"], r["value"])

    # ------------------------------------------------------------ freshness helpers

    def due_for_recheck(self, now: datetime) -> list[Item]:
        rows = self.db.execute(
            """select payload from discovery_items where visibility in ('live', 'pending')
               and (next_check_at is null or next_check_at <= ?)""",
            (_iso(now),),
        ).fetchall()
        return [item_from_json(json.loads(r["payload"])) for r in rows]

    def live_items(self) -> list[dict[str, Any]]:
        return [dict(r) for r in self.db.execute("select * from discovery_items where visibility='live'").fetchall()]

