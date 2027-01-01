"""The live writer: what discovery decided becomes listings and queue items in the real database.

Runs on Postgres only, after each run, re-check and sweep (scheduler.py). It reconciles the
discovery store (discovery_*, B02 tables folded in by B08) with the tables people see:

  publish  an item discovery auto-published becomes a live row in events, places or venue_changes,
           with one event_sources row (or this source's place_field_values) per source, so a purge
           or takedown of one source reaches it. A listing someone else already has (same ticket
           link, a place we know) gets our sighting instead of a second row.
  update   later runs and re-checks change the listing: status (sold out, cancelled, moved),
           last_checked, fields while no person has edited it.
  hide     an item that went off, held or taken down hides the listing the writer made (and only
           those); a takedown removes our sightings from listings others made.
  queue    every open discovery_queue row is one candidate plus one verification_queue row, in the
           shape the console expects (apps/admin/src/lib/queue.ts on B21's branch).
  pull     a curator's decision in the console (publish, edit and publish, merge, reject, hold)
           flows back into the discovery store, so the next run does not undo it.

The writer never changes a listing that staff hid or removed, never sets `verified` on its own
finding unless plan/03 10.3 allows it, and refuses (and logs) anything an opt-out covers.
"""

from __future__ import annotations

import json
import re
import unicodedata
import uuid as uuidlib
from dataclasses import dataclass, field, replace
from datetime import datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from .config import CityConfig, SourceConfig
from .dedupe import (
    ASK,
    MERGE_TITLE,
    SAME,
    SAME_START,
    KnownVenue,
    LiveEvent,
    LiveMatch,
    VenueRegistry,
    distance_m,
    generic_link,
    match_live_event,
    similarity,
)
from .models import (
    BASE_RELIABILITY,
    ChangeType,
    Decision,
    Event,
    EventStatus,
    Item,
    ItemKind,
    Place,
    PlaceStatus,
    SourceType,
    item_from_json,
)
from .normalise import describe_event
from .optout import OptOutList, norm_name, norm_url
from .scoring import Verdict
from .series import sync_series
from .store import Store, _iso

# ------------------------------------------------------------------ mappings

EVENT_STATUS = {
    EventStatus.SCHEDULED: "scheduled",
    EventStatus.SOLD_OUT: "sold_out",
    EventStatus.CANCELLED: "cancelled",
    EventStatus.POSTPONED: "postponed",
    EventStatus.MOVED: "moved",
}
PLACE_STATUS = {
    PlaceStatus.OPEN: "open",
    PlaceStatus.OPENING_SOON: "opening_soon",
    PlaceStatus.TEMPORARILY_CLOSED: "closed_temporarily",
    PlaceStatus.CLOSED: "closed_permanently",
}
CHANGE_TYPE = {
    ChangeType.OPENING: "opening",
    ChangeType.OPENING_SOON: "opening_soon",
    ChangeType.POP_UP: "pop_up",
    ChangeType.NEW_MENU: "new_menu",
    ChangeType.NEW_CHEF: "chef_move",
    ChangeType.RENOVATION: "renovation",
    ChangeType.TEMPORARY_CLOSURE: "closure_temporary",
    ChangeType.PERMANENT_CLOSURE: "closure_permanent",
    ChangeType.MOVED: "moved",
}
AGE = {"18+": 18, "21+": 21, "all_ages": 0, "family": 0}
# The listing columns the writer writes on an event it made: if they differ from what it wrote last,
# staff edited the event and the writer only updates status and last check from then on.
EVENT_HASH = ("md5(concat_ws('|', title, category, subcategories::text, description, starts_at::text, ends_at::text, "
              "place_id::text, venue_text, venue_location::text, ticket_url, price_from_minor::text, currency, "
              "organiser_name, performers::text, age_limit::text))")

# discovery adapter -> sources.type and licence class (B08: sources)
SOURCE_KIND = {
    "luma": ("feed", "public_page"),
    "ical": ("feed", "public_page"),
    "rss": ("feed", "public_page"),
    "jsonld": ("site", "public_page"),
    "page": ("site", "public_page"),
    "vendor": ("vendor", "vendor"),
    "poster": ("form", "public_page"),
    "whatsapp_posters": ("form", "public_page"),
    "submissions": ("form", "public_page"),
    "reddit_counts": ("feed", "public_page"),  # pdrdt: counts only; "partner" is for a signed agreement
    "search_trends": ("feed", "public_page"),  # pdgtr: hourly search-trend counts
}
RISK = {"low": 1, "low-medium": 2, "medium": 2, "medium-high": 3, "high": 3}


def source_kind(s: SourceConfig) -> tuple[str, str, str]:
    """(sources.type, licence class, name shown as the credit) for a discovery source. A partner's own
    feed, read under a written agreement, is the `partner` type and licence, credited by the partner's
    name (config.check_partner_source makes sure it has one); every other source goes by its adapter."""
    if s.source_type == SourceType.PARTNER_FEED:
        # a switched-off one may still be waiting for its name, and the writer files switched-off sources too
        return "partner", "partner", str(s.options.get("name") or f"Discovery: {s.id}").strip()
    stype, licence = SOURCE_KIND.get(s.adapter, ("site", "public_page"))
    return stype, licence, s.options.get("name") or f"Discovery: {s.id}"

# B02 reason text -> the reason codes plan/02 allows on a verification_queue row.
REASON_RULES: list[tuple[str, str]] = [
    (r"^new source ", "new_source"),
    (r"personal m-pesa", "payment_to_personal_number"),
    (r"private party", "private_party_like"),
    (r"aimed at children", "children"),
    (r"free event at a new venue", "free_at_new_venue"),
    (r"^business event with", "paid_business_event_unknown_organiser"),
    (r"partnership", "government_or_brand_claim"),
    (r"^new venue$", "new_venue"),
    (r"venue change: (opening_soon|pop_up|opening)", "opening_soon"),
    (r"venue change: (temporary_closure|permanent_closure)|closure|closed", "closure"),
    (r"18\+ .*imagery", "age_18_imagery"),
]
QUEUE_DECISION = {  # console decision -> discovery store resolution
    "publish": "approved",
    "edit_publish": "edited",
    "merge": "approved",
    "reject": "rejected",
}


def reason_codes(reasons: list[str]) -> list[str]:
    out: list[str] = []
    for text in reasons:
        low = text.lower()
        for pattern, code in REASON_RULES:
            if re.search(pattern, low) and code not in out:
                out.append(code)
    if not out:
        out.append("mid_confidence")
    return out


def _describe(e: Exception) -> str:
    """Error text for the run report, with where in the database it happened."""
    diag = getattr(e, "diag", None)
    where = f" ({diag.context.splitlines()[0]})" if diag is not None and diag.context else ""
    return f"{type(e).__name__}: {str(e).splitlines()[0]}{where}"


def _name_shown(name: str | None) -> str:
    """A name for "is it still the same one?". `norm_name` keeps Latin letters and digits only, so when it would drop a
    letter, or leaves nothing, the name counts as it is written."""
    whole = " ".join(unicodedata.normalize("NFKD", name or "").casefold().split())
    short = norm_name(name)
    return whole if not short or any(c.isalpha() and not c.isascii() for c in whole) else short


def _uuid(v: str | None) -> str | None:
    try:
        return str(uuidlib.UUID(str(v))) if v else None
    except ValueError:
        return None


def _point(lat: float | None, lng: float | None) -> str | None:
    return f"SRID=4326;POINT({lng} {lat})" if lat is not None and lng is not None else None


def _minor(amount: float | None) -> int | None:
    return int(round(amount * 100)) if amount is not None and amount >= 0 else None


def _dt(v: Any) -> datetime | None:
    if v is None or isinstance(v, datetime):
        return v
    return datetime.fromisoformat(str(v))


def due_by(start: datetime | None, now: datetime, tz: ZoneInfo, hours: tuple[str, str] = ("09:00", "23:00"),
           urgent_within_h: int = 48, urgent_due_h: int = 2) -> tuple[bool, datetime]:
    """plan/03 10.1: events within 48 hours are due within 2 hours of verifier time (09:00-23:00);
    others the same day (23:00), or the next day when it is already past 21:00."""
    local = now.astimezone(tz)
    open_t, close_t = (time.fromisoformat(h) for h in hours)
    urgent = start is not None and now - timedelta(hours=6) <= start <= now + timedelta(hours=urgent_within_h)
    if urgent:
        t = local
        if t.time() < open_t:
            t = datetime.combine(t.date(), open_t, tzinfo=tz)
        elif t.time() >= close_t:
            t = datetime.combine(t.date() + timedelta(days=1), open_t, tzinfo=tz)
        due = t + timedelta(hours=urgent_due_h)
        end = datetime.combine(t.date(), close_t, tzinfo=tz)
        if due > end:  # what is left of today's shift carries over to tomorrow morning
            due = datetime.combine(t.date() + timedelta(days=1), open_t, tzinfo=tz) + (due - end)
        return True, due.astimezone(timezone.utc)
    day = local.date() + (timedelta(days=1) if local.time() >= time(21, 0) else timedelta(0))
    return False, datetime.combine(day, close_t, tzinfo=tz).astimezone(timezone.utc)


# ------------------------------------------------------------------ shapes


@dataclass
class SourceControl:
    id: str          # discovery source id, e.g. 'luma:nairobi'
    uuid: str        # sources.id
    paused: bool = False
    opted_out: bool = False
    human_only: bool = False

    @property
    def stopped(self) -> bool:
        return self.paused or self.opted_out


@dataclass
class SyncReport:
    published: int = 0
    attached: int = 0
    updated: int = 0
    hidden: int = 0
    queued: int = 0
    queue_updated: int = 0
    posters: int = 0
    closed: int = 0
    decisions: int = 0
    spot_checks: int = 0
    series_created: int = 0
    nights_linked: int = 0
    sessions_written: int = 0
    asked: int = 0  # sightings held back because a live listing may be the same event: a person decides
    refused: list[tuple[str, str]] = field(default_factory=list)   # (item id, why)
    errors: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {k: (v if not isinstance(v, list) else [list(x) if isinstance(x, tuple) else x for x in v])
                for k, v in self.__dict__.items()}


# What a curator reads on a find that may be something we took down (evidence.notes in the console).
TWIN_NOTE = "may be a removed listing: check before publishing"
VENUE_NOTE = "the venue may be a removed listing: check before publishing"
# Hidden by staff, because its source was switched off or purged, or merged into another place: the list
# (discovery_held_places) does not say which, so the note does not either.
HIDDEN_NOTE = "may be a place that is hidden: check before publishing"

SAME_NAME_M = 500  # a find this near a removed place, with the same full name, is a question for a curator
SAME_PLACE_M = 50  # a find this near a removed place, with the same full name, is that place
LIVE_WINDOW = timedelta(days=1)  # live listings read for a sighting: 1 day before to 1 day after its start


def find_live_match(item: Event, place_id: str | None, rows: list[Any]) -> tuple[LiveMatch | None, dict[str, str]]:
    """Match a sighting against the listing rows read for it (any status).

    Returns (match, listing status by listing id). `place_id` is the venue's place UUID, so it compares
    with `events.place_id`. Pure: the rows come from the caller, so this runs without a database.
    """
    live = [
        LiveEvent(
            id=str(r["id"]), title=r["title"], start=_dt(r["starts_at"]),
            place_id=str(r["place_id"]) if r["place_id"] else None, venue_name=r["venue_text"],
            lat=r["lat"], lng=r["lng"], ticket_url=r["ticket_url"], performers=list(r["performers"] or []),
        )
        for r in rows
    ]
    status = {str(r["id"]): r["listing_status"] for r in rows}
    return match_live_event(replace(item, venue_place_id=place_id), live), status


class SourceStopped(Exception):
    """The database refused a row from a paused or opted-out source (B08 error 55000)."""


# ------------------------------------------------------------------ the writer


class LiveWriter:
    def __init__(self, store: Store, city: CityConfig):
        if not store.db.is_pg:
            raise RuntimeError("the live writer needs the Postgres store")
        self.store = store
        self.db = store.db
        self.city = city
        row = self.db.execute("select id from cities where slug = ?", (city.id,)).fetchone()
        self.city_uuid: str | None = str(row[0]) if row else None
        self.controls: dict[str, SourceControl] = {}
        self.misfiled: set[str] = set()  # partner feeds whose sources row is filed as another kind: not read
        self._registry: VenueRegistry | None = None
        self._held_registry: VenueRegistry | None = None
        self._hidden_registry: VenueRegistry | None = None

    # -------------------------------------------------------------- sources

    def ensure_sources(self, now: datetime) -> dict[str, SourceControl]:
        """One `sources` row per discovery source (key = the discovery id), linked by source_ref.

        Pausing, opting out and the human-only breaker belong to staff (B21); the writer only reads them.
        """
        self.store.ensure_sources(self.city, now)
        for s in self.city.sources:
            self._ensure_source(s)
        self.db.commit()
        return self.load_controls()

    def _ensure_source(self, s: SourceConfig) -> None:
        stype, licence, name = source_kind(s)
        risk = RISK.get(s.risk_tier.split(" ")[0].lower(), 2)
        reliability = BASE_RELIABILITY.get(s.source_type, 0.5)
        schedule = s.options.get("cadence")
        row = self.db.execute("select id, schedule, reliability, type, licence_class, name from sources where key = ?",
                              (s.id,)).fetchone()
        if row is None:
            row = self.db.execute(
                """insert into sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule)
                   values (?, ?, ?, ?, ?, ?, ?, ?) returning id, schedule, reliability""",
                (s.id, stype, name, f"discovery:{s.id}", risk, reliability, licence, schedule),
            ).fetchone()
        else:
            if row["schedule"] != schedule:
                self.db.execute("update sources set schedule = ? where id = ?", (schedule, row["id"]))
            if stype == "partner" and (row["type"], row["licence_class"]) != (stype, licence):
                # Filed before as something else. The writer may not change a source's type or licence
                # (only staff may), so this feed is not read until staff file it as the partner's.
                self.misfiled.add(s.id)
            elif (stype == "partner" or s.options.get("name")) and row["name"] != name:
                # The credit people see: the config's name wins on a database that already has the row.
                self.db.execute("update sources set name = ? where id = ?", (name, row["id"]))
        self.db.execute("update discovery_sources set source_ref = ? where id = ? and source_ref is distinct from ?",
                        (row["id"], s.id, row["id"]))

    def load_controls(self) -> dict[str, SourceControl]:
        rows = self.db.execute(
            """select d.id, s.id as ref, s.paused, s.opted_out, s.human_only
                 from discovery_sources d join sources s on s.id = d.source_ref"""
        ).fetchall()
        self.controls = {r["id"]: SourceControl(r["id"], str(r["ref"]), bool(r["paused"]), bool(r["opted_out"]),
                                                bool(r["human_only"])) for r in rows}
        return self.controls

    def stopped(self) -> set[str]:
        return {k for k, c in self.controls.items() if c.stopped} | self.misfiled

    def human_only(self) -> set[str]:
        return {k for k, c in self.controls.items() if c.human_only}

    # -------------------------------------------------------------- opt-outs and known places

    def load_optouts(self, optout: OptOutList) -> None:
        """The database's opt-outs join the list before anything is fetched."""
        self.store.load_optouts_into(optout)

    def known_venues(self) -> list[KnownVenue]:
        """Live places in the city (B01's Overture load, claimed venues, published finds).

        A place a venue claimed or staff checked counts as verified (docs/product/16, venue known).
        """
        s, w, n, e = self.city.bbox
        rows = self.db.execute(
            """select id, name, extensions.st_y(location::extensions.geometry) as lat,
                      extensions.st_x(location::extensions.geometry) as lng,
                      (is_claimed or last_verified is not null) as verified
                 from places
                where listing_status = 'live'
                  and location operator(extensions.&&) extensions.st_makeenvelope(?, ?, ?, ?, 4326)::extensions.geography""",
            (w, s, e, n),
        ).fetchall()
        return [KnownVenue(str(r["id"]), r["name"], r["lat"], r["lng"], bool(r["verified"])) for r in rows]

    def registry(self) -> VenueRegistry:
        if self._registry is None:
            self._registry = VenueRegistry(self.known_venues())
        return self._registry

    # -------------------------------------------------------------- taken-down listings

    def _read_closed_places(self) -> None:
        """The places that are removed or under a takedown, and those hidden for any other reason, read once per sync."""
        if self._held_registry is None or self._hidden_registry is None:
            s, w, n, e = self.city.bbox
            rows = self.db.execute("select id, name, lat, lng, state from private.discovery_held_places(?, ?, ?, ?)",
                                   (s, w, n, e)).fetchall()
            closed, hidden = [], []
            for r in rows:
                (hidden if r["state"] == "hidden" else closed).append(KnownVenue(str(r["id"]), r["name"], r["lat"], r["lng"], False))
            self._held_registry, self._hidden_registry = VenueRegistry(closed), VenueRegistry(hidden)

    def _held_places(self) -> VenueRegistry:
        self._read_closed_places()
        return self._held_registry

    def _hidden_places(self) -> VenueRegistry:
        self._read_closed_places()
        return self._hidden_registry

    def _taken_down_twin(self, item: Item) -> tuple[str, str, bool] | None:
        """(table, id, sure) when this find may be a place or event that is removed or under a takedown, seen
        under a new ID. Sure: a clear match and no open listing it could be instead. Anything less is for a person."""
        if isinstance(item, Place):
            if self.registry().match(item.name, item.lat, item.lng):
                return None  # an open place matches: it is that one
            venue = self._held_places().match(item.name, item.lat, item.lng)
            if venue is None:
                # Further off than a match goes, but the same full name: a branch, or a poor map point.
                far = next((v for v in self._held_places().venues if norm_name(item.name) == norm_name(v.name) != ""
                            and (distance_m(item.lat, item.lng, v.lat, v.lng) or 0) <= SAME_NAME_M), None)
                return ("places", far.id, False) if far else None
            # Sure only for the same full name within 50 m: "Zebra Bar" and "Zebra Restaurant" can be neighbours, a
            # branch of a chain can share the name (no map point), and a place staff only hid may be the match.
            d = distance_m(item.lat, item.lng, venue.lat, venue.lng)
            sure = (d is not None and d <= SAME_PLACE_M and norm_name(item.name) == norm_name(venue.name) != ""
                    and self._hidden_places().match(item.name, item.lat, item.lng) is None)
            return "places", venue.id, sure
        if not isinstance(item, Event) or item.start is None:
            return None
        place_id = self._usable_place(self._place_uuid(item))
        open_match, _, closed = self._match_events(item, place_id)
        same = [i for i, outcome in closed if outcome == SAME]
        if open_match is not None and open_match.outcome == SAME and not same:
            return None  # one open listing matches clearly, a removed one only in part
        if closed:
            return "events", (same or [closed[0][0]])[0], bool(same) and open_match is None
        link = self._existing_event_by_ticket(item.ticket_url, item.start)
        if link is None or not (link["listing_status"] == "removed" or self._held("events", str(link["id"]))):
            return None
        # The same ticket link and time. An organiser's page or a later start on the same link may be another event.
        gap = abs(_dt(link["starts_at"]) - item.start) if link["starts_at"] else None
        sure = gap is not None and gap <= SAME_START and not generic_link(item.ticket_url)
        return "events", str(link["id"]), sure and open_match is None

    def _refuse_taken_down_twin(self, item: Item, rep: SyncReport) -> bool | None:
        """True: the find is a listing we took down. It is not queued or published, and our copy of a removed one is
        emptied for good. None: it may be one, so a person decides. False: it is not."""
        twin = self._taken_down_twin(item)
        if twin is None:
            return False
        table, lid, sure = twin
        if not sure:
            return None
        if self.db.execute("select listing_status from " + table + " where id = ?", (lid,)).fetchone()[0] == "removed":
            self.db.execute("select private.discovery_forget_twin(?, ?, ?)", (item.id, table, lid))
        rep.refused.append((item.id, "it is a listing that is removed or under a takedown"))
        return True

    def _at_held_venue(self, item: Event) -> bool:
        """The event's venue is (or by its name may be) a place that is removed or under a takedown."""
        pid = self._place_uuid(item)
        if pid:
            row = self.db.execute("select listing_status from places where id = ?", (pid,)).fetchone()
            return self._held("places", pid) or (row is not None and row["listing_status"] == "removed")
        return self._held_places().match(item.venue_name, item.lat, item.lng) is not None

    def _ask_curator(self, r: Any, item: Item, why: str, now: datetime, rep: SyncReport) -> None:
        """Not published: a person decides in the console."""
        self.db.execute(
            "update discovery_items set visibility = 'pending', decision = ?, hidden_reason = ?, updated_at = ? where id = ?",
            (str(Decision.QUEUE), why, _iso(now), item.id))
        self.store.enqueue(item, Verdict(Decision.QUEUE, float(r["confidence"]), {}, {}, [why]), now)
        rep.asked += 1

    # -------------------------------------------------------------- the whole reconcile

    def sync(self, now: datetime, optout: OptOutList | None = None) -> SyncReport:
        """One reconcile, in one transaction (the store's own commits wait until the end)."""
        rep = SyncReport()
        self._held_registry = self._hidden_registry = None
        if not self.controls:
            self.load_controls()
        optout = optout or OptOutList()
        self.store.hold_commits = True
        try:
            self.pull_decisions(now, rep)
            self.close_pipeline_resolved(now, rep)
            self.close_purged_candidates(now, rep)
            self.intake_posters(now, rep)
            self.optout_sweep(now, rep, optout)
            self.sync_listings(now, rep, optout)
            self.sync_series(now, rep)
            self.sync_queue(now, rep)
        finally:
            self.store.hold_commits = False
        self.db.commit()
        return rep

    def pull(self, now: datetime) -> SyncReport:
        """Only the console's decisions, before a run, so the run cannot close a queue row a person decided."""
        rep = SyncReport()
        if not self.controls:
            self.load_controls()
        self.store.hold_commits = True
        try:
            self.pull_decisions(now, rep)
        finally:
            self.store.hold_commits = False
        self.db.commit()
        return rep

    def optout_sweep(self, now: datetime, rep: SyncReport, optout: OptOutList) -> None:
        """An opt-out added after publishing takes the listing down on the next tick, not the next re-read."""
        if not any((optout.domains, optout.urls, optout.venues, optout.organisers, optout.place_ids, optout.handles)):
            return
        for r in self.db.execute(
                "select id, payload from discovery_items where listing_id is not null and visibility = 'live'").fetchall():
            if not r["payload"] or r["payload"] in ("{}", {}):
                continue
            try:
                why = optout.record_blocked(item_from_json(json.loads(r["payload"])))
            except Exception as e:  # noqa: BLE001
                rep.errors.append(f"{r['id']}: {_describe(e)}")
                continue
            if why:
                self.db.execute(
                    "update discovery_items set visibility = 'off', hidden_reason = ?, updated_at = ? where id = ?",
                    (f"opt-out: {why}", _iso(now), r["id"]))
                rep.refused.append((r["id"], why))

    def sync_series(self, now: datetime, rep: SyncReport) -> None:
        """Weekly nights into one series, festival days into sessions (series.py)."""
        try:
            with self.db.savepoint("series"):
                done = sync_series(self.db, self.city_uuid, now, lambda eid: self._held("events", eid),
                                   lambda item_id, action, detail: self.store.history(item_id, now, action, detail))
        except Exception as e:  # noqa: BLE001 (grouping must not stop the listings)
            rep.errors.append(f"series: {_describe(e)}")
            return
        rep.series_created += done.series_created
        rep.nights_linked += done.nights_linked
        rep.sessions_written += done.sessions_written

    # -------------------------------------------------------------- listings

    def _items_to_sync(self) -> list[Any]:
        return self.db.execute(
            """select id, kind, visibility, human_resolved, decision, spot_check, payload, confidence, updated_at,
                      listing_table, listing_id, listing_role, listing_hidden_by_discovery, listing_write_hash,
                      listing_hidden_at, listing_status_written
                 from discovery_items
                where listing_sync_key is distinct from md5(visibility || ':' || human_resolved::text || ':' || coalesce(checked_status, '') || ':' || payload::text)
                  and (visibility = 'live' or listing_id is not null)
                order by updated_at"""
        ).fetchall()

    def sync_listings(self, now: datetime, rep: SyncReport, optout: OptOutList) -> None:
        for r in self._items_to_sync():
            try:
                with self.db.savepoint("listing"):
                    self._sync_one(r, now, rep, optout)
                    self.db.execute("update discovery_items set listing_sync_key = md5(visibility || ':' || human_resolved::text || ':' || coalesce(checked_status, '') || ':' || payload::text) where id = ?", (r["id"],))
            except SourceStopped as e:
                rep.refused.append((r["id"], str(e)))
            except Exception as e:  # noqa: BLE001 (one listing must not stop the rest)
                rep.errors.append(f"{r['id']}: {_describe(e)}")

    def _sync_one(self, r: Any, now: datetime, rep: SyncReport, optout: OptOutList) -> None:
        if not r["payload"] or r["payload"] in ("{}", {}):
            return  # emptied by a purge; the re-merge brings it back
        item = item_from_json(json.loads(r["payload"]))
        live = r["visibility"] == "live"
        if not live:
            if r["listing_id"]:
                self._hide(r, item, now, rep, taken_down=r["visibility"] == "taken_down")
            return
        why = optout.record_blocked(item)
        if why:
            self.store.db.execute(
                "update discovery_items set visibility = 'off', hidden_reason = ?, updated_at = ? where id = ?",
                (f"opt-out at publish: {why}", _iso(now), item.id))
            rep.refused.append((item.id, why))
            if r["listing_id"]:
                self._hide(r, item, now, rep, taken_down=True)
            return
        stopped = [s.source for s in item.sources if s.source in self.controls and self.controls[s.source].stopped]
        if r["listing_id"]:
            # With a paused source in the mix, only what the others confirm changes (status, last check).
            self._update(r, item, now, rep, status_only=bool(stopped))
        elif stopped:
            raise SourceStopped(f"source {stopped[0]} is paused or opted out; not published until it is back or gone")
        elif r["human_resolved"] and self._decided_in_console(item.id):
            # A person published it in the console; that listing is linked by pull_decisions.
            return
        elif isinstance(item, Event):
            self._publish_event(r, item, now, rep)
        elif item.kind == ItemKind.VENUE_CHANGE:
            self._publish_change(r, item, now, rep)
        else:
            self._publish_place(r, item, now, rep)

    def _decided_in_console(self, item_id: str) -> bool:
        """A person published or merged it in the console: that listing is the console's, linked by pull."""
        return self.db.execute(
            """select 1 from discovery_queue q join verification_queue v on v.candidate_id = q.candidate_id
                where q.item_id = ? and q.pulled_at is not null and v.decided_by is not null
                  and v.decision in ('publish', 'edit_publish', 'merge') limit 1""",
            (item_id,)).fetchone() is not None

    def _held(self, table: str, listing_id: str) -> bool:
        """Under a takedown (open or removed): never revived, updated or added to."""
        if table not in ("places", "events"):
            return False
        return bool(self.db.execute("select private.discovery_listing_held(?, ?)", (table, listing_id)).fetchone()[0])

    def _remember_write(self, item_id: str, table: str, listing_id: str) -> None:
        if table == "events":
            self.db.execute(
                f"""update discovery_items set listing_write_hash = (select {EVENT_HASH} from events where id = ?)
                     where id = ?""", (listing_id, item_id))

    def _link(self, item_id: str, table: str, listing_id: str, role: str) -> None:
        self.db.execute(
            """update discovery_items set listing_table = ?, listing_id = ?, listing_role = ?,
                      listing_hidden_by_discovery = false where id = ?""",
            (table, listing_id, role, item_id))

    def _primary_source(self, item: Item) -> SourceControl | None:
        best = sorted(item.sources, key=lambda s: -BASE_RELIABILITY.get(s.source_type, 0))
        for link in best:
            if link.source in self.controls:
                return self.controls[link.source]
        return None

    def _members(self, item_id: str) -> list[Item]:
        return self.store.member_records(item_id)

    def _spot_check(self, table: str, listing_id: str, item: Item, spot: bool, rep: SyncReport) -> None:
        if not spot:
            return
        src = self._primary_source(item)
        self.db.execute("insert into spot_checks (item_table, item_id, source_id) values (?, ?, ?)",
                        (table, listing_id, src.uuid if src else None))
        rep.spot_checks += 1

    # ----- events

    def _label(self, item: Event, human: bool) -> str:
        independent = len({s.source for s in item.sources})
        if human or independent >= 2:
            return "verified"  # plan/03 10.3: a second independent source, or a person
        return "found"

    def _place_uuid(self, item: Event) -> str | None:
        vid = item.venue_place_id
        if _uuid(vid):
            return _uuid(vid)
        if vid:  # a place discovery published itself
            row = self.db.execute(
                "select listing_id from discovery_items where id = ? and listing_table = 'places'", (vid,)).fetchone()
            if row and row[0]:
                return str(row[0])
        if item.venue_name or item.lat is not None:
            v = self.registry().match(item.venue_name, item.lat, item.lng)
            if v and _uuid(v.id):
                return v.id
        return None

    def _usable_place(self, place_id: str | None) -> str | None:
        """A venue to link to: live and not under a takedown (B21 refuses the same)."""
        if not place_id:
            return None
        row = self.db.execute("select listing_status from places where id = ?", (place_id,)).fetchone()
        if row is None or row[0] != "live" or self._held("places", place_id):
            return None
        return place_id

    def _event_cols(self, item: Event, human: bool) -> dict[str, Any]:
        category = item.category if item.category and item.category != "other" else "events"
        return {
            "title": item.title,
            "category": category,
            "subcategories": list(item.subcategories),
            "description": item.short_description,
            "starts_at": _iso(item.start),
            "ends_at": _iso(item.end),
            "place_id": self._usable_place(self._place_uuid(item)),
            "venue_text": item.venue_name,
            "venue_location": _point(item.lat, item.lng),
            "ticket_url": item.ticket_url,
            "price_from_minor": 0 if item.is_free else _minor(item.price_min),
            "currency": (item.currency or self.city.currency)[:3],
            "organiser_name": item.organiser,
            "performers": list(item.performers),
            "age_limit": AGE.get(item.age_limit or ""),
            "time_zone": item.timezone or self.city.timezone,
            "status": EVENT_STATUS.get(item.status, "scheduled"),
            "label": self._label(item, human),
            "confidence": None,  # filled by the caller
        }

    def _event_with_ticket(self, url: str | None) -> Any:
        """The event that holds this ticket link (the schema allows one per link), whatever its date."""
        if not url:
            return None
        return self.db.execute(
            """select id, listing_status, starts_at from events
                where ticket_url_normalised = nullif(lower(regexp_replace(regexp_replace(?, '[?#].*$', ''),
                                                   '^https?://(www\\.)?|/+$', '', 'g')), '')""",
            (url,)).fetchone()

    def _existing_event_by_ticket(self, url: str | None, start: datetime | None = None) -> Any:
        """The same event: same ticket link and a start within 3 hours (a weekly series shares one link)."""
        row = self._event_with_ticket(url)
        if row is None:
            return None
        if start is not None and row["starts_at"]:
            if abs(datetime.fromisoformat(row["starts_at"]) - start) > timedelta(hours=3):
                return None
        return row

    def _events_near(self, start: datetime) -> list[Any]:
        """Event listings that could be this sighting: live, hidden and removed ones, 1 day either side.

        Hidden and removed rows are read on purpose: a removed or taken-down event must not come back
        under a new ID, and one staff hid must not be listed twice.
        """
        return self.db.execute(
            """select id, title, starts_at, place_id, venue_text, listing_status, ticket_url, performers,
                      extensions.st_y(venue_location::extensions.geometry) as lat,
                      extensions.st_x(venue_location::extensions.geometry) as lng
                 from events
                where listing_status in ('live', 'hidden', 'removed') and starts_at between ? and ?""",
            (_iso(start - LIVE_WINDOW), _iso(start + LIVE_WINDOW))).fetchall()

    def _match_events(self, item: Event, place_id: str | None) -> tuple[LiveMatch | None, dict[str, str], list[tuple[str, str]]]:
        """(match, status by ID, closed): the match among the open listings (live or hidden, no takedown), and
        every removed or held listing it could be, each with its own outcome (SAME or ASK)."""
        if item.start is None:
            return None, {}, []
        rows = self._events_near(item.start)
        closed = [r for r in rows if r["listing_status"] == "removed"]
        rows = [r for r in rows if r["listing_status"] != "removed"]
        while True:
            m, status = find_live_match(item, place_id, rows)
            held = {i for i in m.listing_ids if self._held("events", i)} if m is not None else set()
            if not held:
                break
            closed += [r for r in rows if str(r["id"]) in held]
            rows = [r for r in rows if str(r["id"]) not in held]
        twins = []
        for r in closed:
            c, _ = find_live_match(item, place_id, [r])
            if c is not None:
                twins.append((str(r["id"]), c.outcome))
        return m, status, twins

    def _ask_which_listing(self, r: Any, item: Event, m: LiveMatch, now: datetime, rep: SyncReport) -> None:
        """The sighting may be a listing we already show, but the facts disagree: not published; a person
        decides in the console, where the listing is the suggested match (see `_candidate_fields`)."""
        self.store.history(item.id, now, "same_event_question", {"listings": m.listing_ids, "why": m.why})
        self._ask_curator(r, item, f"same event as a live listing? {m.why}", now, rep)

    def _suggested_live_match(self, item: Event) -> str | None:
        """A live or hidden listing this sighting may be: the console merges into it, not a second listing."""
        m, _, _ = self._match_events(item, self._usable_place(self._place_uuid(item)))
        return m.listing_ids[0] if m is not None else None

    def _publish_event(self, r: Any, item: Event, now: datetime, rep: SyncReport) -> None:
        if item.start is None:
            return
        # A person who approved this find has answered the questions below; a clear match to a removed one stays out.
        human = bool(r["human_resolved"])
        twin = self._refuse_taken_down_twin(item, rep)
        if twin:
            return
        if twin is None and not human:
            self._ask_curator(r, item, TWIN_NOTE, now, rep)
            return
        cols = self._event_cols(item, human)
        if not (cols["place_id"] or cols["venue_text"] or cols["venue_location"]):
            rep.refused.append((item.id, "no venue to show"))
            return
        m, status, _ = self._match_events(item, cols["place_id"])
        same: Any = None
        if m is not None and m.outcome == ASK:
            self._ask_which_listing(r, item, m, now, rep)
            return
        if m is not None:
            lid = m.listing_ids[0]
            same = {"id": lid, "listing_status": status[lid]}
        else:
            link = self._existing_event_by_ticket(item.ticket_url, item.start)
            if link is not None and link["listing_status"] != "removed" and not self._held("events", str(link["id"])):
                same = link  # an open listing the date window did not read
        if same is not None:
            self._link(item.id, "events", str(same["id"]), "attached")
            self._event_sources(str(same["id"]), item, float(r["confidence"]), now)
            read = _iso(item.last_checked or now)
            self.db.execute("""update events set last_seen = greatest(last_seen, ?),
                                  last_checked = case when ? then greatest(last_checked, ?) else last_checked end
                                where id = ? and listing_status = 'live'""",
                            (read, self._shows_what_was_read(str(same["id"]), cols), read, same["id"]))
            rep.attached += 1
            return
        if not human and not cols["place_id"] and self._at_held_venue(item):
            self._ask_curator(r, item, VENUE_NOTE, now, rep)  # a new listing would show the removed venue's name
            return
        cols["confidence"] = float(r["confidence"])
        if self._event_with_ticket(item.ticket_url) is not None:
            cols["ticket_url"] = None  # another date of the series holds the link; ours stays on the sighting
        new = self.db.execute(
            """insert into events (title, category, subcategories, description, starts_at, ends_at, place_id, venue_text,
                 venue_location, ticket_url, price_from_minor, currency, organiser_name, performers, age_limit, time_zone,
                 status, label, confidence, city_id, listing_status, first_seen, last_seen, last_checked)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', ?, ?, ?) returning id""",
            (cols["title"], cols["category"], cols["subcategories"], cols["description"], cols["starts_at"], cols["ends_at"],
             cols["place_id"], cols["venue_text"], cols["venue_location"], cols["ticket_url"], cols["price_from_minor"],
             cols["currency"], cols["organiser_name"], cols["performers"], cols["age_limit"], cols["time_zone"],
             cols["status"], cols["label"], cols["confidence"], self.city_uuid, _iso(item.first_seen or now),
             _iso(item.last_checked or now), _iso(item.last_checked or now)),
        ).fetchone()
        eid = str(new[0])
        self._link(item.id, "events", eid, "created")
        self._remember_write(item.id, "events", eid)
        self._remember_text(item.id, eid, cols["description"], now)
        self.db.execute("update discovery_items set listing_status_written = ? where id = ?", (cols["status"], item.id))
        self._event_sources(eid, item, cols["confidence"], now)
        self._spot_check("events", eid, item, bool(r["spot_check"]), rep)
        self.store.history(item.id, now, "listed", {"table": "events", "listing_id": eid, "label": cols["label"]})
        rep.published += 1

    def _event_sources(self, event_id: str, item: Item, confidence: float, now: datetime) -> None:
        for m in self._members(item.id):
            link = m.sources[0]
            ctl = self.controls.get(link.source)
            if ctl is None or ctl.stopped:
                continue  # a paused source adds nothing new (B08 refuses it anyway)
            self.db.execute(
                """insert into event_sources (event_id, source_id, url, first_seen, last_checked, evidence, confidence)
                   values (?, ?, ?, ?, ?, ?, ?)
                   on conflict (event_id, url) do update set last_checked = excluded.last_checked,
                     evidence = excluded.evidence, confidence = excluded.confidence""",
                (event_id, ctl.uuid, link.url, _iso(m.first_seen or now), _iso(m.last_checked or link.fetched_at),
                 json.dumps(m.evidence), confidence))

    # ----- our own short text

    def _own_texts(self, item_ids: list[str], event_id: str) -> set[str]:
        """The short texts that we know the program wrote on this listing."""
        rows = self.db.execute(
            f"select detail from discovery_history where action = 'own_text' and item_id in ({','.join('?' * len(item_ids))})",
            tuple(item_ids)).fetchall()
        details = (json.loads(r[0]) if isinstance(r[0], str) else r[0] for r in rows)
        return {d["text"] for d in details if d["listing_id"] == event_id}

    def _remember_text(self, item_id: str, event_id: str, text: str | None, now: datetime) -> None:
        """Keeps `text` as ours when the listing shows it now. A text that a person typed is never the same."""
        row = self.db.execute("select description from events where id = ?", (event_id,)).fetchone()
        if text and row is not None and row["description"] == text and text not in self._own_texts([item_id], event_id):
            self.store.history(item_id, now, "own_text", {"listing_id": event_id, "text": text})

    def _rewrite_own_text(self, item: Event, event_id: str, now: datetime) -> None:
        """Staff may change what a listing shows. While its short text is still one that the program wrote, it is
        written again from the facts now shown. Any other text stays as it is."""
        row = self.db.execute(
            """select e.description, e.category, e.price_from_minor, e.currency, coalesce(e.venue_text, p.name) as venue
                 from events e left join places p on p.id = e.place_id where e.id = ?""", (event_id,)).fetchone()
        if row is None or not row["description"]:
            return
        ids = [item.id, *(m.id for m in self._members(item.id) if m.id != item.id)]
        if row["description"] not in self._own_texts(ids, event_id):
            return
        price = row["price_from_minor"]
        shown = replace(
            item,
            # the listing calls our "other" by another word; and the area is that of the page's venue only
            category=item.category if row["category"] == self._event_cols(item, False)["category"] else row["category"],
            venue_name=row["venue"],
            area=item.area if _name_shown(row["venue"]) == _name_shown(item.venue_name) else None,
            is_free=price == 0,
            price_min=price / 100 if price else None,
            currency=row["currency"],
        )
        text = describe_event(shown)
        if text != row["description"]:
            self.db.execute("update events set description = ? where id = ?", (text, event_id))
            self._remember_text(item.id, event_id, text, now)

    def _shows_what_was_read(self, event_id: str, cols: dict[str, Any]) -> bool:
        """Does this listing show the facts of our record (`cols`)? Its "last checked" may move on only then: a listing
        that a person approved or edited, or that somebody else made, keeps its own facts. Price and start must be the
        same, and so must the short text, which names the price and the venue. Anything else it shows must be what we read; what it does not show is no old fact."""
        row = self.db.execute(
            """select title, starts_at, ends_at, price_from_minor, currency, place_id, venue_text, ticket_url, organiser_name, performers,
                      age_limit, description from events where id = ?""", (event_id,)).fetchone()
        if row is None or row["price_from_minor"] != cols["price_from_minor"] or _dt(row["starts_at"]) != _dt(cols["starts_at"]):
            return False
        same_venue = (str(row["place_id"]) == str(cols["place_id"]) if row["place_id"] and cols["place_id"]
                      else _name_shown(row["venue_text"]) == _name_shown(cols["venue_text"]))
        return (
            similarity(row["title"], cols["title"]) >= MERGE_TITLE  # a curator may tidy a title
            and same_venue
            and (row["price_from_minor"] in (None, 0) or row["currency"] == cols["currency"])
            and (not row["description"] or row["description"] == cols["description"])
            and (not row["ends_at"] or _dt(row["ends_at"]) == _dt(cols["ends_at"]))
            and (not row["ticket_url"] or norm_url(row["ticket_url"]) == norm_url(cols["ticket_url"]))
            and (not row["organiser_name"] or _name_shown(row["organiser_name"]) == _name_shown(cols["organiser_name"]))
            and (not row["performers"] or {_name_shown(p) for p in row["performers"]} == {_name_shown(p) for p in cols["performers"]})
            and (row["age_limit"] is None or row["age_limit"] == cols["age_limit"]))

    def _may_touch(self, r: Any, table: str, lid: str) -> tuple[bool, Any]:
        """(allowed, row). Never a removed listing, one under a takedown, or one staff hid. A listing the
        writer hid comes back only if nobody has changed it since."""
        cols = f"listing_status, updated_at{', label, ' + EVENT_HASH + ' as h' if table == 'events' else ''}"
        row = self.db.execute(f"select {cols} from {table} where id = ?", (lid,)).fetchone()
        if row is None or row["listing_status"] == "removed" or self._held(table, lid):
            return False, row
        if row["listing_status"] == "hidden":
            if not r["listing_hidden_by_discovery"] or (r["listing_hidden_at"] and row["updated_at"] != r["listing_hidden_at"]):
                return False, row
        return True, row

    def _update(self, r: Any, item: Item, now: datetime, rep: SyncReport, status_only: bool = False) -> None:
        table, lid, role = r["listing_table"], str(r["listing_id"]), r["listing_role"]
        if table == "events" and isinstance(item, Event):
            ok, row = self._may_touch(r, "events", lid)
            if not ok:
                return  # staff hid or removed it, or a takedown holds it: the writer never brings it back
            self._event_sources(lid, item, float(r["confidence"]), now)
            if item.status == EventStatus.REMOVED:
                self._hide(r, item, now, rep, taken_down=False)
                return
            if role == "created":
                # A person checked it, or staff edited what we wrote, or a paused source is in the mix:
                # only the facts a re-check finds change.
                edited = r["listing_write_hash"] is not None and row["h"] != r["listing_write_hash"]
                human = bool(r["human_resolved"]) or edited or status_only
                cols = self._event_cols(item, bool(r["human_resolved"]))
                label = "verified" if row["label"] == "verified" else cols["label"]
                # Status changes only when discovery's own status changed since it last wrote one, so a status
                # staff set (cancelled by phone, say) is never flipped back by the same old source facts.
                new_status = cols["status"] != r["listing_status_written"]
                read = _iso(item.last_checked or now)
                if human:
                    self._rewrite_own_text(item, lid, now)
                    # A person checked (and may have edited) it: only the facts a re-check finds change. Its date moves
                    # on only when what it shows is what was read. Otherwise its facts are older than this read.
                    self.db.execute(
                        """update events set status = case when ? then ? else status end,
                                  last_checked = case when ? then ? else least(last_checked, ?) end,
                                  last_seen = greatest(last_seen, ?), label = ?, listing_status = 'live' where id = ?""",
                        (new_status, cols["status"], self._shows_what_was_read(lid, cols), read, read, read, label, lid))
                else:
                    same = self._event_with_ticket(item.ticket_url)
                    ticket = item.ticket_url if same is None or str(same["id"]) == lid else None
                    self.db.execute(
                        """update events set title = ?, category = ?, subcategories = ?, description = ?, starts_at = ?,
                                  ends_at = ?, place_id = ?, venue_text = ?, venue_location = ?,
                                  ticket_url = coalesce(?, ticket_url), price_from_minor = ?, currency = ?,
                                  organiser_name = ?, performers = ?, age_limit = ?,
                                  status = case when ? then ? else status end, label = ?, confidence = ?,
                                  last_checked = ?, last_seen = greatest(last_seen, ?), listing_status = 'live'
                            where id = ?""",
                        (cols["title"], cols["category"], cols["subcategories"], cols["description"], cols["starts_at"],
                         cols["ends_at"], cols["place_id"], cols["venue_text"], cols["venue_location"], ticket,
                         cols["price_from_minor"], cols["currency"], cols["organiser_name"], cols["performers"],
                         cols["age_limit"], new_status, cols["status"], label, float(r["confidence"]),
                         read, read, lid))
                    self._remember_write(item.id, "events", lid)
                    self._remember_text(item.id, lid, cols["description"], now)
                self.db.execute("update discovery_items set listing_status_written = ? where id = ?", (cols["status"], item.id))
                self.db.execute("update discovery_items set listing_hidden_by_discovery = false, listing_hidden_at = null where id = ?",
                                (item.id,))
            else:
                # Somebody else's listing: its date moves on, as on the first night, only when it shows what was read.
                read = _iso(item.last_checked or now)
                self._rewrite_own_text(item, lid, now)
                self.db.execute("""update events set last_seen = greatest(last_seen, ?),
                                      last_checked = case when ? then greatest(last_checked, ?) else last_checked end where id = ?""",
                                (read, self._shows_what_was_read(lid, self._event_cols(item, bool(r["human_resolved"]))), read, lid))
            rep.updated += 1
        elif table == "places" and isinstance(item, Place):
            ok, row = self._may_touch(r, "places", lid)
            if not ok:
                return
            self._place_values(lid, item, float(r["confidence"]), now)
            if role == "created" and row["listing_status"] == "hidden" and not status_only:
                self.db.execute("update places set listing_status = 'live' where id = ?", (lid,))
                self.db.execute("update discovery_items set listing_hidden_by_discovery = false, listing_hidden_at = null where id = ?",
                                (item.id,))
            rep.updated += 1
        # venue_changes rows are append-only: written once.

    def _hide(self, r: Any, item: Item, now: datetime, rep: SyncReport, taken_down: bool) -> None:
        table, lid, role = r["listing_table"], str(r["listing_id"]), r["listing_role"]
        if table == "venue_changes":
            return  # append-only; staff handle a wrong change through the takedown flow
        if role == "created":
            row = self.db.execute(
                f"update {table} set listing_status = 'hidden' where id = ? and listing_status = 'live' returning updated_at",
                (lid,)).fetchone()
            # A source switch may have hidden it first: this hide must still stand when the source is back on.
            decided = self.db.execute("select private.pu2_decided(?, ?)", (table, lid)).fetchone()[0]
            if row is None and decided:
                row = self.db.execute(f"select updated_at from {table} where id = ?", (lid,)).fetchone()
            if row is not None:
                self.db.execute(
                    "update discovery_items set listing_hidden_by_discovery = true, listing_hidden_at = ? where id = ?",
                    (row[0], item.id))
                rep.hidden += 1
        if taken_down or role == "attached":
            # Our sightings go; the listing someone else made stays as it is.
            srcs = [c.uuid for c in self.controls.values()]
            urls = [s.url for s in item.sources]
            if table == "events" and urls:
                self.db.execute(
                    f"delete from event_sources where event_id = ? and url in ({','.join('?' * len(urls))})"
                    f" and source_id in ({','.join('?' * len(srcs))})", (lid, *urls, *srcs))
            elif table == "places" and role == "attached":
                ids = [self.controls[s.source].uuid for s in item.sources if s.source in self.controls]
                if ids:
                    self.db.execute(
                        f"delete from place_field_values where place_id = ? and source_id in ({','.join('?' * len(ids))})",
                        (lid, *ids))
                    self.db.execute("select private.recompute_place_fields(?, ?, false)", (lid, []))

    # ----- places

    def _place_fields(self, item: Place) -> dict[str, Any]:
        out: dict[str, Any] = {
            "name": item.name,
            "category": item.category,
            "address": item.address,
            "locality": item.area,
            "website": item.website,
            "instagram": item.instagram,
            "status": PLACE_STATUS.get(item.status) if item.status != PlaceStatus.CLOSED else None,
        }
        if item.phone:  # B02 keeps a phone only on a place sent by the venue itself (business number)
            out["phone"] = item.phone
        if item.lat is not None and item.lng is not None:
            out["location"] = _point(item.lat, item.lng)
        return {k: v for k, v in out.items() if v not in (None, "", [])}

    def _place_values(self, place_id: str, item: Place, confidence: float, now: datetime) -> None:
        """This source's values on the place (all versions kept; the winner is recomputed)."""
        wrote = False
        for m in self._members(item.id):
            link = m.sources[0]
            ctl = self.controls.get(link.source)
            if ctl is None or not isinstance(m, Place) or ctl.stopped:
                continue
            licence = self.db.execute("select licence_class from sources where id = ?", (ctl.uuid,)).fetchone()[0]
            have = {row["field"]: row["value"] for row in self.db.execute(
                """select distinct on (field) field, value::text as value from place_field_values
                    where place_id = ? and source_id = ? order by field, fetched_at desc, created_at desc""",
                (place_id, ctl.uuid)).fetchall()}
            for k, v in self._place_fields(m).items():
                value = json.dumps(v)
                if k in have and json.loads(have[k]) == v:
                    continue
                self.db.execute(
                    """insert into place_field_values (place_id, field, value, source_id, licence_class, fetched_at,
                         confidence, is_current) values (?, ?, ?, ?, ?, ?, ?, false)""",
                    (place_id, k, value, ctl.uuid, licence, _iso(link.fetched_at), confidence))
                wrote = True
        if wrote:
            self.db.execute("select private.recompute_place_fields(?, ?, false)", (place_id, []))
        self.db.execute("update places set last_seen = greatest(last_seen, ?) where id = ?", (_iso(item.last_checked or now), place_id))

    def _stop_taken_down_place(self, r: Any, item: Place, now: datetime, rep: SyncReport) -> bool:
        twin = self._refuse_taken_down_twin(item, rep)
        if twin is None and not r["human_resolved"]:
            self._ask_curator(r, item, TWIN_NOTE, now, rep)
            return True
        return bool(twin)

    def _publish_place(self, r: Any, item: Place, now: datetime, rep: SyncReport) -> None:
        if self._stop_taken_down_place(r, item, now, rep):
            return
        match = self.registry().match(item.name, item.lat, item.lng)
        if match and _uuid(match.id):
            row = self.db.execute("select listing_status from places where id = ?", (match.id,)).fetchone()
            if (row and row["listing_status"] == "removed") or self._held("places", match.id):
                rep.refused.append((item.id, "that place is removed or under a takedown"))
                return
            self._link(item.id, "places", match.id, "attached")
            self._place_values(match.id, item, float(r["confidence"]), now)
            rep.attached += 1
            return
        if not r["human_resolved"] and self._hidden_places().match(item.name, item.lat, item.lng):
            self._ask_curator(r, item, HIDDEN_NOTE, now, rep)
            return
        if item.lat is None or item.lng is None:
            rep.refused.append((item.id, "a new place needs a map point"))
            return
        src = self._primary_source(item)
        if src is None:
            rep.refused.append((item.id, "no known source"))
            return
        f = self._place_fields(item)
        self.db.execute("select set_config('tonightly.source', ?, true)", (src.id,))
        new = self.db.execute(
            """insert into places (name, category, location, address, locality, country, phone, website, instagram, status,
                 city_id, confidence, listing_status, first_seen, last_seen, source_ids)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', ?, ?, '{}'::jsonb) returning id""",
            (item.name, item.category, f.get("location"), f.get("address"), f.get("locality"), self.city.country,
             f.get("phone"), f.get("website"), f.get("instagram"), f.get("status", "open"), self.city_uuid,
             float(r["confidence"]), _iso(item.first_seen or now), _iso(item.last_checked or now)),
        ).fetchone()
        self.db.execute("select set_config('tonightly.source', '', true)")
        pid = str(new[0])
        self._link(item.id, "places", pid, "created")
        self._registry = None
        self._spot_check("places", pid, item, bool(r["spot_check"]), rep)
        self.store.history(item.id, now, "listed", {"table": "places", "listing_id": pid})
        rep.published += 1

    # ----- venue changes

    def _publish_change(self, r: Any, item: Place, now: datetime, rep: SyncReport) -> None:
        if self._stop_taken_down_place(r, item, now, rep):
            return
        match = self.registry().match(item.name, item.lat, item.lng)
        if not (match and _uuid(match.id)) or item.change_type is None:
            rep.refused.append((item.id, "a venue change needs a place we know"))
            return
        src = self._primary_source(item)
        new = self.db.execute(
            """insert into venue_changes (place_id, city_id, type, effective_date, source_id, evidence, confidence)
               values (?, ?, ?, ?, ?, ?, ?) returning id""",
            (match.id, self.city_uuid, CHANGE_TYPE[item.change_type],
             item.change_date.date().isoformat() if item.change_date else None, src.uuid if src else None,
             json.dumps({"sources": [s.url for s in item.sources], "fields": item.evidence}), float(r["confidence"])),
        ).fetchone()
        self._link(item.id, "venue_changes", str(new[0]), "created")
        rep.published += 1

    # -------------------------------------------------------------- the queue the console works

    def _candidate_fields(self, item: Item, listing: tuple[str, str] | None = None) -> tuple[str, dict[str, Any], str | None]:
        """(kind, fields, match id) in the console's shape (FIELD_ORDER in apps/admin/src/lib/queue.ts)."""
        if isinstance(item, Event):
            f = {
                "title": item.title, "category": item.category if item.category != "other" else "events",
                "subcategories": item.subcategories, "starts_at": _iso(item.start), "ends_at": _iso(item.end),
                "venue_text": item.venue_name, "place_id": self._usable_place(self._place_uuid(item)), "lat": item.lat, "lng": item.lng,
                "organiser_name": item.organiser, "price_from_minor": 0 if item.is_free else _minor(item.price_min),
                "currency": item.currency, "ticket_url": item.ticket_url, "age_limit": AGE.get(item.age_limit or ""),
                "performers": item.performers, "description": item.short_description,
                "status": EVENT_STATUS.get(item.status, "scheduled"),
                "source_url": item.sources[0].url if item.sources else None,
            }
            # The venue goes in fields.place_id. match_id: a listing this may duplicate, so the curator merges
            # into it rather than publishing a second one (our own listing, or the event holding the ticket link).
            match = listing[1] if listing and listing[0] == "events" else None
            if match is None:
                match = self._suggested_live_match(item)
            if match is None:
                same = self._existing_event_by_ticket(item.ticket_url, item.start)
                if same is not None and same["listing_status"] != "removed" and not self._held("events", str(same["id"])):
                    match = str(same["id"])  # a removed or held listing is never a suggested merge target
            return "event", {k: v for k, v in f.items() if v not in (None, "", [])}, match
        match = self.registry().match(item.name, item.lat, item.lng)
        mid = match.id if match and _uuid(match.id) else None
        if item.kind == ItemKind.VENUE_CHANGE and item.change_type is not None:
            f = {"place_id": mid, "type": CHANGE_TYPE[item.change_type], "venue_text": item.name,
                 "effective_date": item.change_date.date().isoformat() if item.change_date else None,
                 "opens_on": item.change_date.date().isoformat()
                 if item.change_date and item.change_type in (ChangeType.OPENING_SOON, ChangeType.OPENING) else None,
                 "source_url": item.sources[0].url if item.sources else None}
            return "venue_change", {k: v for k, v in f.items() if v not in (None, "", [])}, mid
        f = self._place_fields(item)
        f.pop("location", None)
        f.update({"lat": item.lat, "lng": item.lng, "subcategory": (item.subcategories or [None])[0],
                  "source_url": item.sources[0].url if item.sources else None, "currency": self.city.currency})
        return "place", {k: v for k, v in f.items() if v not in (None, "", [])}, mid

    def sync_queue(self, now: datetime, rep: SyncReport) -> None:
        rows = self.db.execute(
            """select q.id, q.item_id, q.reasons, q.confidence, q.candidate_id, i.payload, i.score_parts,
                      i.listing_table, i.listing_id, v.id as vq_id, v.state as vq_state
                 from discovery_queue q join discovery_items i on i.id = q.item_id
                 left join verification_queue v on v.candidate_id = q.candidate_id
                where q.resolved_at is null and i.visibility = 'pending'"""
        ).fetchall()
        for r in rows:
            try:
                with self.db.savepoint("queue"):
                    self._queue_one(r, now, rep)
            except Exception as e:  # noqa: BLE001
                rep.errors.append(f"queue {r['item_id']}: {_describe(e)}")

    def _queue_one(self, r: Any, now: datetime, rep: SyncReport) -> None:
        if not r["payload"] or r["payload"] in ("{}", {}):
            return  # emptied by a purge; the re-merge from the other sources queues it again
        item = item_from_json(json.loads(r["payload"]))
        reasons = json.loads(r["reasons"]) if isinstance(r["reasons"], str) else r["reasons"]
        if not r["listing_id"]:
            twin = self._refuse_taken_down_twin(item, rep)
            if twin:
                # No candidate for something we took down: a removed listing's is gone by now. One only under a
                # takedown may be shown again, so its question stays, with the warning.
                self._warn_curator(r["candidate_id"], [TWIN_NOTE])
                return
            notes = [TWIN_NOTE] if twin is None else []
            if isinstance(item, Event) and self._at_held_venue(item):
                notes.append(VENUE_NOTE)
            reasons = reasons + [n for n in notes if n not in reasons]
            if r["vq_state"] == "assigned":
                self._warn_curator(r["candidate_id"], notes)  # a person has it: the facts stay as they read them
        src = self._primary_source(item)
        if src is None:
            rep.errors.append(f"queue {item.id}: no known source")
            return
        if src.human_only and "source breaker: human only" not in reasons:
            reasons = reasons + ["source breaker: human only"]
        listing = (r["listing_table"], str(r["listing_id"])) if r["listing_id"] else None
        kind, fields, match_id = self._candidate_fields(item, listing)
        tz = self.city.tz
        urgent, due = due_by(getattr(item, "start", None), now, tz)
        evidence = {
            "url": item.sources[0].url if item.sources else None,
            # Where each field came from ("ics:DTSTART", "jsonld:location"). Not quotes: we keep no page
            # text, so evidence.fields (the console's quotes to highlight) stays empty.
            "where": {k: v for k, v in item.evidence.items() if isinstance(v, str)},
            "fields": {},
            "notes": reasons,
            "sources": sorted({s.source for s in item.sources}),
            "discovery_item_id": item.id,
            "suggested_match_id": match_id,
            # Every source whose facts are in these fields, so a purge of any of them reaches the candidate.
            "source_refs": sorted({self.controls[s.source].uuid for s in item.sources if s.source in self.controls}),
        }
        parts = json.loads(r["score_parts"]) if isinstance(r["score_parts"], str) else (r["score_parts"] or {})
        codes = reason_codes(reasons)
        fetched = max((s.fetched_at for s in item.sources), default=now)
        if isinstance(item, Event):  # the console dates the event it makes by this: the oldest read of its facts
            fetched = item.last_checked or fetched
        if r["candidate_id"] is None:
            held = self._held_without_new_source(item, now)
            if held:
                self.store.db.execute(
                    "update discovery_queue set resolved_at = ?, resolution = 'rejected', reviewer = 'pipeline' where id = ?",
                    (_iso(now), r["id"]))
                self.store.db.execute(
                    """update discovery_items set visibility = 'held', hold_until = ?, hidden_reason = ?, updated_at = ?
                        where id = ?""",
                    (held, "on hold in the console; waiting for a second source", _iso(now), item.id))
                return
            cand = self.db.execute(
                """insert into candidates (kind, fields, evidence, source_id, fetched_at, confidence, confidence_parts,
                     match_id, decision) values (?, ?, ?, ?, ?, ?, ?, ?, 'queued') returning id""",
                (kind, json.dumps(fields), json.dumps(evidence), src.uuid, _iso(fetched), float(r["confidence"]),
                 json.dumps(parts), match_id),
            ).fetchone()
            cid = str(cand[0])
            self.db.execute(
                "insert into verification_queue (candidate_id, reason_codes, urgent, due_by) values (?, ?, ?, ?)",
                (cid, codes, urgent, _iso(due)))
            self.db.execute("update discovery_queue set candidate_id = ? where id = ?", (cid, r["id"]))
            rep.queued += 1
        elif r["vq_state"] == "open":
            # Nobody has taken it yet: keep it current with what tonight's run found.
            self.db.execute(
                """update candidates set fields = ?, evidence = ?, confidence = ?, confidence_parts = ?, match_id = ?,
                          fetched_at = ? where id = ?""",
                (json.dumps(fields), json.dumps(evidence), float(r["confidence"]), json.dumps(parts), match_id,
                 _iso(fetched), r["candidate_id"]))
            self.db.execute(
                """update verification_queue set reason_codes = ?, urgent = (urgent or ?),
                          due_by = least(due_by, ?) where id = ?""",
                (codes, urgent, _iso(due), r["vq_id"]))
            rep.queue_updated += 1

    def _warn_curator(self, candidate_id: Any, notes: list[str]) -> None:
        """Adds a note to a question that is already in the console (nothing when its candidate is gone)."""
        row = self.db.execute("select evidence from candidates where id = ?", (candidate_id,)).fetchone() if candidate_id else None
        if row is None:
            return
        evidence = json.loads(row["evidence"]) if isinstance(row["evidence"], str) else row["evidence"]
        have = evidence.get("notes") or []
        new = [n for n in notes if n not in have]
        if new:
            self.db.execute("update candidates set evidence = ? where id = ?",
                            (json.dumps({**evidence, "notes": have + new}), candidate_id))

    def _held_without_new_source(self, item: Item, now: datetime) -> str | None:
        """A curator put this on hold within 7 days and no new source has joined: keep it held."""
        row = self.db.execute(
            """select c.evidence, v.decided_at from discovery_queue q
                 join candidates c on c.id = q.candidate_id
                 join verification_queue v on v.candidate_id = c.id
                where q.item_id = ? and v.decision = 'hold' order by v.decided_at desc limit 1""",
            (item.id,)).fetchone()
        if not row:
            return None
        decided = _dt(row["decided_at"])
        if decided is None or now - decided > timedelta(days=7):
            return None
        before = set(json.loads(row["evidence"]).get("sources", []))
        if {s.source for s in item.sources} - before:
            return None  # a second source lifted it: a new queue item
        return _iso(decided + timedelta(days=7))

    def intake_posters(self, now: datetime, rep: SyncReport, source_id: str = "poster:whatsapp") -> None:
        """Posters forwarded to the WhatsApp number (B22 files each as an event_submissions row, with the
        sender's yes) go to the console as event candidates. With no model reader the curator reads the
        poster by hand (B31's staff poster link); the sender's details never reach the candidate."""
        ctl = self.controls.get(source_id)
        if ctl is None or ctl.stopped:
            return
        rows = self.db.execute(
            """select id, created_at from event_submissions
                where channel = 'whatsapp' and status = 'received' and candidate_id is null and poster_path is not null
                order by created_at limit 200""").fetchall()
        for r in rows:
            try:
                self._intake_one(r, ctl, now, rep)
            except Exception as e:  # noqa: BLE001 (one poster must not stop the others)
                rep.errors.append(f"poster {r['id']}: {_describe(e)}")

    def _intake_one(self, r: Any, ctl: SourceControl, now: datetime, rep: SyncReport) -> None:
        with self.db.savepoint("poster"):
            evidence = {"poster_submission_id": str(r["id"]),
                        "notes": ["A poster forwarded to the WhatsApp number. No model reader yet: open the poster "
                                  "and fill in title, category, start and venue before publishing."]}
            cand = self.db.execute(
                """insert into candidates (kind, fields, evidence, source_id, fetched_at, confidence, decision)
                   values ('event', '{}'::jsonb, ?, ?, ?, 0.4, 'queued') returning id""",
                (json.dumps(evidence), ctl.uuid, _iso(_dt(r["created_at"]) or now))).fetchone()[0]
            _, due = due_by(None, now, self.city.tz)
            self.db.execute(
                "insert into verification_queue (candidate_id, reason_codes, urgent, due_by) values (?, ?, false, ?)",
                (cand, ["mid_confidence"], _iso(due)))
            self.db.execute("update event_submissions set status = 'reviewing', candidate_id = ? where id = ?",
                            (cand, r["id"]))
            rep.posters += 1

    def close_pipeline_resolved(self, now: datetime, rep: SyncReport) -> None:
        """Queue rows closed on the discovery side (merged away, dropped, taken down, split, or resolved from
        the command line) leave the console too, unless a person already decided them there."""
        rows = self.db.execute(
            """select q.id as q_id, q.candidate_id, q.resolution, v.id as vq_id from discovery_queue q
                 join verification_queue v on v.candidate_id = q.candidate_id
                where q.resolved_at is not null and q.pulled_at is null and v.state <> 'decided'"""
        ).fetchall()
        for r in rows:
            # The console shows what happened: approved from the command line is a publish (the writer lists it).
            decision = {"merged": "merge", "approved": "publish", "edited": "publish"}.get(r["resolution"], "reject")
            try:
                self._close_one(r, decision, now, rep)
            except Exception as e:  # noqa: BLE001 (one row must not stop the sync)
                rep.errors.append(f"close {r['q_id']}: {_describe(e)}")

    def _close_one(self, r: Any, decision: str, now: datetime, rep: SyncReport) -> None:
        with self.db.savepoint("close"):
            cur = self.db.execute(
                """update verification_queue set state = 'decided', decision = ?, decided_at = ?
                    where id = ? and state <> 'decided'""", (decision, _iso(now), r["vq_id"]))
            if cur.rowcount:
                self.db.execute("update candidates set decision = ? where id = ?",
                                ({"merge": "merged", "publish": "auto_published"}.get(decision, "rejected"),
                                 r["candidate_id"]))
            self.db.execute("update discovery_queue set pulled_at = ? where id = ?", (_iso(now), r["q_id"]))
            rep.closed += 1

    def close_purged_candidates(self, now: datetime, rep: SyncReport) -> None:
        """A purged (opted-out) source's facts leave open candidates at once, whichever source the candidate
        is filed under; the item comes back from its other sources' facts on the next run."""
        # Opted out by staff, or purged by the kill switch (B08 pauses the source; the discovery source is opted out).
        stopped = sorted({c.uuid for c in self.controls.values() if c.opted_out} | {str(r[0]) for r in self.db.execute(
            "select source_ref from discovery_sources where opted_out and source_ref is not null").fetchall()})
        if not stopped:
            return
        rows = self.db.execute(
            """select c.id as cand_id, v.id as vq_id, q.id as q_id from candidates c
                 join verification_queue v on v.candidate_id = c.id
                 left join discovery_queue q on q.candidate_id = c.id
                where v.state <> 'decided' and jsonb_exists_any(c.evidence -> 'source_refs', ?::text[])""",
            (stopped,)).fetchall()
        for r in rows:
            self.db.execute(
                """update candidates set fields = '{}'::jsonb, evidence = '{"notes": ["a source was purged"]}'::jsonb,
                          decision = 'rejected' where id = ?""", (r["cand_id"],))
            self.db.execute("""update verification_queue set state = 'decided', decision = 'reject', decided_at = ?
                                where id = ? and state <> 'decided'""", (_iso(now), r["vq_id"]))
            if r["q_id"] is not None:
                self.db.execute(
                    """update discovery_queue set resolved_at = coalesce(resolved_at, ?), resolution = coalesce(resolution, 'rejected'),
                              reviewer = coalesce(reviewer, 'pipeline'), pulled_at = ? where id = ?""",
                    (_iso(now), _iso(now), r["q_id"]))
            rep.closed += 1

    def pull_decisions(self, now: datetime, rep: SyncReport) -> None:
        """A curator's decision in the console becomes the discovery store's resolution. Decisions are
        applied once (pulled_at), even when the pipeline closed the queue row first; a person's decision
        then goes to the item the record was merged into."""
        rows = self.db.execute(
            """select q.id as q_id, q.item_id, q.resolved_at, v.decision, v.decided_at, c.id as cand_id, c.kind,
                      c.fields, c.source_id, c.match_id, c.evidence
                 from discovery_queue q
                 join verification_queue v on v.candidate_id = q.candidate_id
                 join candidates c on c.id = q.candidate_id
                where q.pulled_at is null and v.state = 'decided' and v.decided_by is not null"""
        ).fetchall()
        for r in rows:
            try:
                with self.db.savepoint("pull"):
                    self._pull_one(r, now, rep)
                    self.db.execute("update discovery_queue set pulled_at = ? where id = ?", (_iso(now), r["q_id"]))
            except Exception as e:  # noqa: BLE001
                rep.errors.append(f"decision {r['item_id']}: {_describe(e)}")

    def _current_item(self, item_id: str) -> str | None:
        """The item a record lives in now (following merges), or None when it is gone."""
        seen = set()
        while item_id and item_id not in seen:
            seen.add(item_id)
            if self.store.get(item_id):
                return item_id
            row = self.db.execute(
                """select detail from discovery_history where item_id = ? and action = 'merged_into'
                    order by id desc limit 1""", (item_id,)).fetchone()
            if not row:
                return None
            d = json.loads(row[0]) if isinstance(row[0], str) else row[0]
            item_id = d.get("canonical_id")
        return None

    def _pull_one(self, r: Any, now: datetime, rep: SyncReport) -> None:
        decision = r["decision"]
        item_id = self._current_item(r["item_id"])
        if item_id is None:
            rep.errors.append(f"decision {r['item_id']}: the item is gone (taken down or purged); nothing to apply")
            return
        if decision == "hold":
            hold_until = (_dt(r["decided_at"]) or now) + timedelta(days=7)
            self.store.db.execute(
                """update discovery_queue set resolved_at = ?, resolution = 'rejected', reviewer = 'staff:hold'
                    where item_id = ? and resolved_at is null""", (_iso(now), item_id))
            self.store.db.execute(
                """update discovery_items set visibility = 'held', hold_until = ?, hidden_reason = 'on hold in the console',
                          updated_at = ? where id = ?""", (_iso(hold_until), _iso(now), item_id))
            self.store.history(item_id, now, "resolved", {"resolution": "hold", "reviewer": "staff"})
            rep.decisions += 1
            return
        resolution = QUEUE_DECISION.get(decision)
        if resolution is None:
            return
        self.store.resolve(item_id, resolution, "staff", now)
        cur = self.db.execute("select listing_table, listing_id, listing_role from discovery_items where id = ?",
                              (item_id,)).fetchone()
        if resolution in ("approved", "edited"):
            listing = self._published_listing(r)
            if listing:
                table, lid = listing
                old = (cur["listing_table"], str(cur["listing_id"])) if cur and cur["listing_id"] else None
                if old and old != (table, lid) and cur["listing_role"] == "created" and old[0] != "venue_changes":
                    # A second listing for the same thing: hide ours, keep the one the person published.
                    self.db.execute(f"update {old[0]} set listing_status = 'hidden' where id = ? and listing_status = 'live'",
                                    (old[1],))
                    self.db.execute("select private.pu2_decided(?, ?)", (old[0], old[1]))
                if old == (table, lid):
                    # The person approved our own listing (often hidden while it waited): bring it back now (the
                    # console's merge touched it, so the "untouched since we hid it" rule would refuse it later).
                    if table in ("events", "places") and not self._held(table, lid):
                        row = self.db.execute(
                            f"""update {table} set listing_status = 'live' where id = ? and listing_status = 'hidden'
                                  and ? returning updated_at""",
                            (lid, bool(self.store.get(item_id).get("listing_hidden_by_discovery")))).fetchone()
                        if row is not None:
                            self.db.execute("""update discovery_items set listing_hidden_by_discovery = false,
                                                      listing_hidden_at = null where id = ?""", (item_id,))
                    self.db.execute("update discovery_items set listing_sync_key = null where id = ?", (item_id,))
                else:
                    role = "attached" if decision == "merge" else "created"
                    self._link(item_id, table, lid, role)
                    self.db.execute("update discovery_items set listing_sync_key = null where id = ?", (item_id,))
                    if table == "events" and role == "created":
                        self._remember_write(item_id, table, lid)
                if table == "events":
                    # The person may have published our short text as it was: then it is still ours.
                    fields = json.loads(r["fields"]) if isinstance(r["fields"], str) else r["fields"]
                    self._remember_text(item_id, str(lid), (fields or {}).get("description"), now)
                    # What the person published (a status set in "edit and publish") stands until the source changes.
                    payload = self.store.get(item_id)["payload"]
                    st = item_from_json(json.loads(payload)).status if payload and payload not in ("{}", {}) else None
                    if st is not None:
                        self.db.execute("update discovery_items set listing_status_written = ? where id = ?",
                                        (EVENT_STATUS.get(st, "scheduled"), item_id))
            elif cur and cur["listing_id"]:
                self.db.execute("update discovery_items set listing_sync_key = null where id = ?", (item_id,))
            else:
                rep.errors.append(f"decision {item_id}: published in the console, listing not found (ask B21 to set candidates.match_id)")
        rep.decisions += 1

    def _published_listing(self, r: Any) -> tuple[str, str] | None:
        kind = r["kind"]
        table = {"event": "events", "place": "places", "venue_change": "venue_changes"}.get(kind)
        if table is None:
            return None
        evidence = json.loads(r["evidence"]) if isinstance(r["evidence"], str) else (r["evidence"] or {})
        suggested = evidence.get("suggested_match_id")
        if r["match_id"] and kind in ("event", "place") and (r["decision"] == "merge" or str(r["match_id"]) != suggested):
            # B21 records the listing a merge went into (and, on request, the one a publish made).
            return table, str(r["match_id"])
        fields = json.loads(r["fields"]) if isinstance(r["fields"], str) else r["fields"]
        cand, src = str(r["cand_id"]), str(r["source_id"])
        if kind == "event":
            url = fields.get("source_url") or fields.get("ticket_url") or f"candidate:{cand}"
            # A feed URL is shared by every event in the feed: the title and start pick the one.
            row = self.db.execute(
                """select s.event_id from event_sources s join events e on e.id = s.event_id
                    where s.source_id = ? and s.url = ? and e.created_at >= ?::timestamptz - interval '5 minutes'
                    order by (e.title = ?) desc, (e.starts_at = ?::timestamptz) desc, s.created_at desc limit 1""",
                (src, url, r["decided_at"], fields.get("title"), fields.get("starts_at"))).fetchone()
            return (table, str(row[0])) if row else None
        if kind == "place":
            row = self.db.execute(
                """select place_id from place_field_values where source_id = ? and field = 'name' and value = to_jsonb(?::text)
                    and created_at >= ?::timestamptz - interval '5 minutes' order by created_at desc limit 1""",
                (src, fields.get("name"), r["decided_at"])).fetchone()
            return (table, str(row[0])) if row else None
        row = self.db.execute(
            """select id from venue_changes where source_id = ? and place_id = ? and created_at >= ?::timestamptz - interval '5 minutes'
                order by created_at desc limit 1""", (src, fields.get("place_id"), r["decided_at"])).fetchone()
        return (table, str(row[0])) if row else None
