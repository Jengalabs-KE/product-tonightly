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
import uuid as uuidlib
from dataclasses import dataclass, field
from datetime import datetime, time, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from .config import CityConfig, SourceConfig
from .dedupe import KnownVenue, VenueRegistry
from .models import (
    BASE_RELIABILITY,
    ChangeType,
    Event,
    EventStatus,
    Item,
    ItemKind,
    Place,
    PlaceStatus,
    SourceType,
    item_from_json,
)
from .optout import OptOutList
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
}
RISK = {"low": 1, "low-medium": 2, "medium": 2, "medium-high": 3, "high": 3}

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
    refused: list[tuple[str, str]] = field(default_factory=list)   # (item id, why)
    errors: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return {k: (v if not isinstance(v, list) else [list(x) if isinstance(x, tuple) else x for x in v])
                for k, v in self.__dict__.items()}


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
        self._registry: VenueRegistry | None = None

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
        stype, licence = SOURCE_KIND.get(s.adapter, ("site", "public_page"))
        risk = RISK.get(s.risk_tier.split(" ")[0].lower(), 2)
        reliability = BASE_RELIABILITY.get(s.source_type, 0.5)
        schedule = s.options.get("cadence")
        row = self.db.execute("select id, schedule, reliability from sources where key = ?", (s.id,)).fetchone()
        if row is None:
            row = self.db.execute(
                """insert into sources (key, type, name, url_or_handle, risk_tier, reliability, licence_class, schedule)
                   values (?, ?, ?, ?, ?, ?, ?, ?) returning id, schedule, reliability""",
                (s.id, stype, s.options.get("name") or f"Discovery: {s.id}", f"discovery:{s.id}", risk, reliability,
                 licence, schedule),
            ).fetchone()
        elif row["schedule"] != schedule:
            self.db.execute("update sources set schedule = ? where id = ?", (schedule, row["id"]))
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
        return {k for k, c in self.controls.items() if c.stopped}

    def human_only(self) -> set[str]:
        return {k for k, c in self.controls.items() if c.human_only}

    # -------------------------------------------------------------- opt-outs and known places

    def load_optouts(self, optout: OptOutList) -> None:
        """Staff opt-outs (source_optouts, B21) join the discovery list before anything is fetched."""
        kinds = {"domain": "domains", "url": "urls", "venue": "venues", "handle": "handles"}
        for r in self.db.execute("select pattern, scope from source_optouts").fetchall():
            if r["scope"] in kinds:
                optout.add(kinds[r["scope"]], r["pattern"])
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

    # -------------------------------------------------------------- the whole reconcile

    def sync(self, now: datetime, optout: OptOutList | None = None) -> SyncReport:
        rep = SyncReport()
        if not self.controls:
            self.load_controls()
        self.pull_decisions(now, rep)
        self.close_pipeline_resolved(now, rep)
        self.intake_posters(now, rep)
        self.sync_listings(now, rep, optout or OptOutList())
        self.sync_queue(now, rep)
        self.db.commit()
        return rep

    # -------------------------------------------------------------- listings

    def _items_to_sync(self) -> list[Any]:
        return self.db.execute(
            """select id, kind, visibility, human_resolved, decision, spot_check, payload, confidence, updated_at,
                      listing_table, listing_id, listing_role, listing_hidden_by_discovery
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
        for link in item.sources:
            ctl = self.controls.get(link.source)
            if ctl and ctl.stopped:
                raise SourceStopped(f"source {link.source} is paused or opted out")
        if r["listing_id"]:
            self._update(r, item, now, rep)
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
        return self.db.execute(
            "select 1 from discovery_queue where item_id = ? and candidate_id is not null and reviewer = 'staff' limit 1",
            (item_id,)).fetchone() is not None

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
        venue = self.registry().match(item.venue_name, item.lat, item.lng) if (item.venue_name or item.lat) else None
        if human or independent >= 2 or (venue is not None and venue.verified):
            return "verified"  # plan/03 10.3: a second source, a verified venue, or a person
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

    def _event_cols(self, item: Event, human: bool) -> dict[str, Any]:
        category = item.category if item.category and item.category != "other" else "events"
        return {
            "title": item.title,
            "category": category,
            "subcategories": list(item.subcategories),
            "description": item.short_description,
            "starts_at": _iso(item.start),
            "ends_at": _iso(item.end),
            "place_id": self._place_uuid(item),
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

    def _existing_event_by_ticket(self, url: str | None) -> Any:
        if not url:
            return None
        return self.db.execute(
            """select id, listing_status from events
                where ticket_url_normalised = nullif(lower(regexp_replace(regexp_replace(?, '[?#].*$', ''),
                                                   '^https?://(www\\.)?|/+$', '', 'g')), '')""",
            (url,)).fetchone()

    def _publish_event(self, r: Any, item: Event, now: datetime, rep: SyncReport) -> None:
        if item.start is None:
            return
        cols = self._event_cols(item, bool(r["human_resolved"]))
        if not (cols["place_id"] or cols["venue_text"] or cols["venue_location"]):
            rep.refused.append((item.id, "no venue to show"))
            return
        same = self._existing_event_by_ticket(item.ticket_url)
        if same is not None:
            if same["listing_status"] == "removed":
                rep.refused.append((item.id, "the listing with this ticket link was removed by staff"))
                return
            self._link(item.id, "events", str(same["id"]), "attached")
            self._event_sources(str(same["id"]), item, float(r["confidence"]), now)
            self.db.execute("update events set last_seen = greatest(last_seen, ?), last_checked = greatest(last_checked, ?) where id = ?",
                            (_iso(now), _iso(item.last_checked or now), same["id"]))
            rep.attached += 1
            return
        cols["confidence"] = float(r["confidence"])
        new = self.db.execute(
            """insert into events (title, category, subcategories, description, starts_at, ends_at, place_id, venue_text,
                 venue_location, ticket_url, price_from_minor, currency, organiser_name, performers, age_limit, time_zone,
                 status, label, confidence, city_id, listing_status, first_seen, last_seen, last_checked)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'live', ?, ?, ?) returning id""",
            (cols["title"], cols["category"], cols["subcategories"], cols["description"], cols["starts_at"], cols["ends_at"],
             cols["place_id"], cols["venue_text"], cols["venue_location"], cols["ticket_url"], cols["price_from_minor"],
             cols["currency"], cols["organiser_name"], cols["performers"], cols["age_limit"], cols["time_zone"],
             cols["status"], cols["label"], cols["confidence"], self.city_uuid, _iso(item.first_seen or now), _iso(now),
             _iso(item.last_checked or now)),
        ).fetchone()
        eid = str(new[0])
        self._link(item.id, "events", eid, "created")
        self._event_sources(eid, item, cols["confidence"], now)
        self._spot_check("events", eid, item, bool(r["spot_check"]), rep)
        self.store.history(item.id, now, "listed", {"table": "events", "listing_id": eid, "label": cols["label"]})
        rep.published += 1

    def _event_sources(self, event_id: str, item: Item, confidence: float, now: datetime) -> None:
        for m in self._members(item.id):
            link = m.sources[0]
            ctl = self.controls.get(link.source)
            if ctl is None:
                continue
            if ctl.stopped:
                raise SourceStopped(f"source {link.source} is paused or opted out")
            self.db.execute(
                """insert into event_sources (event_id, source_id, url, first_seen, last_checked, evidence, confidence)
                   values (?, ?, ?, ?, ?, ?, ?)
                   on conflict (event_id, url) do update set last_checked = excluded.last_checked,
                     evidence = excluded.evidence, confidence = excluded.confidence""",
                (event_id, ctl.uuid, link.url, _iso(m.first_seen or now), _iso(m.last_checked or link.fetched_at),
                 json.dumps(m.evidence), confidence))

    def _update(self, r: Any, item: Item, now: datetime, rep: SyncReport) -> None:
        table, lid, role = r["listing_table"], str(r["listing_id"]), r["listing_role"]
        if table == "events" and isinstance(item, Event):
            row = self.db.execute("select listing_status, label from events where id = ?", (lid,)).fetchone()
            if row is None:
                return
            st = row["listing_status"]
            if st in ("removed",) or (st == "hidden" and not r["listing_hidden_by_discovery"]):
                return  # staff hid or removed it; the writer never brings it back
            self._event_sources(lid, item, float(r["confidence"]), now)
            if item.status == EventStatus.REMOVED:
                self._hide(r, item, now, rep, taken_down=False)
                return
            if role == "created":
                human = bool(r["human_resolved"])
                cols = self._event_cols(item, human)
                label = "verified" if row["label"] == "verified" else cols["label"]
                if human:
                    # A person checked (and may have edited) it: only the facts a re-check finds change.
                    self.db.execute(
                        """update events set status = ?, last_checked = ?, last_seen = ?, label = ?,
                                  listing_status = 'live' where id = ?""",
                        (cols["status"], _iso(item.last_checked or now), _iso(now), label, lid))
                else:
                    same = self._existing_event_by_ticket(item.ticket_url)
                    ticket = item.ticket_url if same is None or str(same["id"]) == lid else None
                    self.db.execute(
                        """update events set title = ?, category = ?, subcategories = ?, description = ?, starts_at = ?,
                                  ends_at = ?, place_id = ?, venue_text = ?, venue_location = ?,
                                  ticket_url = coalesce(?, ticket_url), price_from_minor = ?, currency = ?,
                                  organiser_name = ?, performers = ?, age_limit = ?, status = ?, label = ?, confidence = ?,
                                  last_checked = ?, last_seen = ?, listing_status = 'live'
                            where id = ?""",
                        (cols["title"], cols["category"], cols["subcategories"], cols["description"], cols["starts_at"],
                         cols["ends_at"], cols["place_id"], cols["venue_text"], cols["venue_location"], ticket,
                         cols["price_from_minor"], cols["currency"], cols["organiser_name"], cols["performers"],
                         cols["age_limit"], cols["status"], label, float(r["confidence"]),
                         _iso(item.last_checked or now), _iso(now), lid))
                self.db.execute("update discovery_items set listing_hidden_by_discovery = false where id = ?", (item.id,))
            else:
                self.db.execute("update events set last_seen = greatest(last_seen, ?) where id = ?", (_iso(now), lid))
            rep.updated += 1
        elif table == "places" and isinstance(item, Place):
            row = self.db.execute("select listing_status from places where id = ?", (lid,)).fetchone()
            if row is None or row["listing_status"] == "removed":
                return
            if row["listing_status"] == "hidden" and not r["listing_hidden_by_discovery"]:
                return
            self._place_values(lid, item, float(r["confidence"]), now)
            if role == "created" and row["listing_status"] == "hidden":
                self.db.execute("update places set listing_status = 'live' where id = ?", (lid,))
                self.db.execute("update discovery_items set listing_hidden_by_discovery = false where id = ?", (item.id,))
            rep.updated += 1
        # venue_changes rows are append-only: written once.

    def _hide(self, r: Any, item: Item, now: datetime, rep: SyncReport, taken_down: bool) -> None:
        table, lid, role = r["listing_table"], str(r["listing_id"]), r["listing_role"]
        if table == "venue_changes":
            return  # append-only; staff handle a wrong change through the takedown flow
        if role == "created":
            cur = self.db.execute(f"update {table} set listing_status = 'hidden' where id = ? and listing_status = 'live'", (lid,))
            if cur.rowcount:
                self.db.execute("update discovery_items set listing_hidden_by_discovery = true where id = ?", (item.id,))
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
            if ctl is None or not isinstance(m, Place):
                continue
            if ctl.stopped:
                raise SourceStopped(f"source {link.source} is paused or opted out")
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
        self.db.execute("update places set last_seen = greatest(last_seen, ?) where id = ?", (_iso(now), place_id))

    def _publish_place(self, r: Any, item: Place, now: datetime, rep: SyncReport) -> None:
        match = self.registry().match(item.name, item.lat, item.lng)
        if match and _uuid(match.id):
            row = self.db.execute("select listing_status from places where id = ?", (match.id,)).fetchone()
            if row and row["listing_status"] == "removed":
                rep.refused.append((item.id, "that place was removed by staff"))
                return
            self._link(item.id, "places", match.id, "attached")
            self._place_values(match.id, item, float(r["confidence"]), now)
            rep.attached += 1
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
             float(r["confidence"]), _iso(item.first_seen or now), _iso(now)),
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

    def _candidate_fields(self, item: Item) -> tuple[str, dict[str, Any], str | None]:
        """(kind, fields, match id) in the console's shape (FIELD_ORDER in apps/admin/src/lib/queue.ts)."""
        if isinstance(item, Event):
            f = {
                "title": item.title, "category": item.category if item.category != "other" else "events",
                "subcategories": item.subcategories, "starts_at": _iso(item.start), "ends_at": _iso(item.end),
                "venue_text": item.venue_name, "place_id": self._place_uuid(item), "lat": item.lat, "lng": item.lng,
                "organiser_name": item.organiser, "price_from_minor": 0 if item.is_free else _minor(item.price_min),
                "currency": item.currency, "ticket_url": item.ticket_url, "age_limit": AGE.get(item.age_limit or ""),
                "performers": item.performers, "description": item.short_description,
                "status": EVENT_STATUS.get(item.status, "scheduled"),
                "source_url": item.sources[0].url if item.sources else None,
            }
            # The venue goes in fields.place_id; match_id is for a listing this may duplicate (none for events).
            return "event", {k: v for k, v in f.items() if v not in (None, "", [])}, None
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
                      v.id as vq_id, v.state as vq_state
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
        item = item_from_json(json.loads(r["payload"]))
        reasons = json.loads(r["reasons"]) if isinstance(r["reasons"], str) else r["reasons"]
        src = self._primary_source(item)
        if src is None:
            rep.errors.append(f"queue {item.id}: no known source")
            return
        if src.human_only and "source breaker: human only" not in reasons:
            reasons = reasons + ["source breaker: human only"]
        kind, fields, match_id = self._candidate_fields(item)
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
        }
        parts = json.loads(r["score_parts"]) if isinstance(r["score_parts"], str) else (r["score_parts"] or {})
        codes = reason_codes(reasons)
        fetched = max((s.fetched_at for s in item.sources), default=now)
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
        """Queue rows the pipeline closed (merged away, dropped, taken down) leave the console too."""
        rows = self.db.execute(
            """select q.candidate_id, q.resolution, v.id as vq_id from discovery_queue q
                 join verification_queue v on v.candidate_id = q.candidate_id
                where q.resolved_at is not null and q.reviewer in ('pipeline', 'takedown') and v.state <> 'decided'"""
        ).fetchall()
        for r in rows:
            decision = "merge" if r["resolution"] == "merged" else "reject"
            self.db.execute(
                """update verification_queue set state = 'decided', decision = ?, decided_at = ? where id = ?""",
                (decision, _iso(now), r["vq_id"]))
            self.db.execute("update candidates set decision = ? where id = ?",
                            ("merged" if decision == "merge" else "rejected", r["candidate_id"]))
            rep.closed += 1

    def pull_decisions(self, now: datetime, rep: SyncReport) -> None:
        """A curator's decision in the console becomes the discovery store's resolution."""
        rows = self.db.execute(
            """select q.id as q_id, q.item_id, v.decision, v.decided_at, c.id as cand_id, c.kind, c.fields, c.source_id,
                      c.match_id, c.evidence, i.listing_table, i.listing_id, i.listing_role
                 from discovery_queue q
                 join verification_queue v on v.candidate_id = q.candidate_id
                 join candidates c on c.id = q.candidate_id
                 join discovery_items i on i.id = q.item_id
                where q.resolved_at is null and v.state = 'decided'"""
        ).fetchall()
        for r in rows:
            try:
                with self.db.savepoint("pull"):
                    self._pull_one(r, now, rep)
            except Exception as e:  # noqa: BLE001
                rep.errors.append(f"decision {r['item_id']}: {_describe(e)}")

    def _pull_one(self, r: Any, now: datetime, rep: SyncReport) -> None:
        item_id, decision = r["item_id"], r["decision"]
        if decision == "hold":
            hold_until = (_dt(r["decided_at"]) or now) + timedelta(days=7)
            self.store.db.execute(
                "update discovery_queue set resolved_at = ?, resolution = 'rejected', reviewer = 'staff:hold' where id = ?",
                (_iso(now), r["q_id"]))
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
        if resolution in ("approved", "edited"):
            listing = self._published_listing(r)
            if listing:
                table, lid = listing
                old = (r["listing_table"], str(r["listing_id"])) if r["listing_id"] else None
                if old and old != (table, lid) and r["listing_role"] == "created" and old[0] != "venue_changes":
                    # A second listing for the same thing: hide ours, keep the one the person published.
                    self.db.execute(f"update {old[0]} set listing_status = 'hidden' where id = ? and listing_status = 'live'",
                                    (old[1],))
                role = "attached" if decision == "merge" else "created"
                self._link(item_id, table, lid, role)
                self.db.execute("update discovery_items set listing_sync_key = null where id = ?", (item_id,))
            elif r["listing_id"]:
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
