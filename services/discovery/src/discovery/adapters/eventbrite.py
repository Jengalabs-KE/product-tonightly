"""Eventbrite as an event source, through the official Eventbrite API only (DECISIONS #46, plan/18).

OFF by default, and off until Nilay has read the API terms (they could not be read logged out on
8 Dec 2026; see README, "Eventbrite"). There is no public "all events in Nairobi" call: Eventbrite shut
its event search on 12 Dec 2019. So this source reads only the organisations, venues and single events
that someone connected or approved, listed in the city config with who approved each and when.

Rules this follows:
  * Official endpoints on `www.eventbriteapi.com` only, never an eventbrite web page (sites.py refuses
    those). The token is Nilay's own, read from the environment variable PLANSY_EVENTBRITE_TOKEN by name;
    it travels in the Authorization header only and is cut out of every note and error.
  * Off, no token, an empty ID list, or the source paused, opted out or purged: no request at all.
  * At least `min_interval_seconds` (5, never less) between calls, at most `max_calls_per_run` calls, at
    most `max_pages_per_list` pages per list. A 401, 403 or 429, a Retry-After header or a rate header at
    zero stops the run. A list read only in part never marks the events it did not see as gone.
  * Kept: event ID, title, start, end, venue name, address, coordinates, city, price or free, currency,
    category, status, the event link, the organiser's business name (normalise.py withholds anything that
    may be a person). Never descriptions, images, attendees, orders, or anyone's name, email or phone. Only
    the expansions we need are asked for (venue, category, ticket_availability, organizer).
  * Nairobi only (the city's box, or the venue's city); online-only events are dropped.
  * Provenance on every record: source tag `eventbrite`, event ID, event link, licence class, credit
    "Eventbrite" and fetch time.

Re-checks go through the API too (`recheck_event`, used by freshness.py), never through the event page.
"""

from __future__ import annotations

import json
import os
import re
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable
from urllib.parse import urlencode, urlsplit

from .. import privacy
from ..fetch import Blocked, FetchError, Response, SourceBlocked
from ..models import Event, EventStatus, ItemKind, RawItem
from .base import BaseAdapter

API_HOST = "www.eventbriteapi.com"
API_BASE = f"https://{API_HOST}/v3"
TOKEN_ENV = "PLANSY_EVENTBRITE_TOKEN"  # the variable's NAME; its value is never in config, git or a log
SOURCE_TAG = "eventbrite"
CREDIT = "Eventbrite"
EXPAND = "venue,category,ticket_availability,organizer"  # nothing else: no logo, no description, no attendees
LIST_STATUS = "live,started,canceled"  # cancelled events must come back so we notice them
MIN_INTERVAL = 5.0
KINDS = ("organization", "venue", "event")
_ID = re.compile(r"^[0-9]{1,24}$")
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
RATE_HEADERS = ("x-ratelimit-remaining", "x-rate-limit-remaining")


@dataclass
class Connection:
    kind: str  # organization | venue | event
    id: str
    approved_by: str
    approved_on: str


def _secret_free(text: str, token: str) -> str:
    return text.replace(token, "***") if token else text


def _when(v: Any) -> datetime | None:
    """`{"utc": "2026-12-12T16:00:00Z", "local": ..., "timezone": ...}` -> an aware datetime."""
    if not isinstance(v, dict):
        return None
    raw = v.get("utc")
    if not raw:
        return None
    try:
        d = datetime.fromisoformat(str(raw).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _float(v: Any) -> float | None:
    try:
        return float(v) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def _text(v: Any) -> str:
    if isinstance(v, dict):
        v = v.get("text")
    return " ".join(str(v or "").split())


def event_link(ev: dict[str, Any]) -> str | None:
    """The event's own link on an eventbrite site, http(s) only; nothing else is kept as its link."""
    url = privacy.safe_link(ev.get("url"))
    if not url:
        return None
    host = (urlsplit(url).hostname or "").lower()
    return url if re.search(r"(^|\.)eventbrite\.[a-z]{2,}(\.[a-z]{2,})?$", host) else None


def rate_stop(headers: dict[str, str]) -> str | None:
    """A reason to stop now from the answer's headers: a Retry-After, or a rate header at zero."""
    h = {k.lower(): v for k, v in (headers or {}).items()}
    if h.get("retry-after"):
        return f"Retry-After {h['retry-after']}"
    for name in RATE_HEADERS:
        if name in h and str(h[name]).strip() in ("0", "0.0"):
            return f"{name} is 0"
    return None


class EventbriteAdapter(BaseAdapter):
    name = "eventbrite"
    parser_version = "1"

    sleep: Callable[[float], None] = staticmethod(time.sleep)
    clock: Callable[[], float] = staticmethod(time.monotonic)

    def __init__(self, *a: Any, **kw: Any):
        super().__init__(*a, **kw)
        self.notes: list[str] = []
        self.stats: dict[str, int] = {"calls": 0, "events": 0, "kept": 0, "dropped": 0, "lists_partial": 0}
        self.complete: dict[str, bool] = {}  # "<kind>:<id>" -> every page was read
        self._token = ""
        self._last: float | None = None

    # -- helpers

    def say(self, message: str) -> None:
        line = _secret_free(f"{self.source.id}: {message}", self._token)
        self.notes.append(line)
        self.errors.append(line)

    def _num(self, key: str, default: int) -> int:
        try:
            return int(self.opt.get(key, default))
        except (TypeError, ValueError):
            return default

    def connections(self) -> list[Connection]:
        out: list[Connection] = []
        seen: set[tuple[str, str]] = set()
        for e in self.opt.get("connections") or []:
            if not isinstance(e, dict):
                self.say("ignored a connection that is not a table")
                continue
            kind, cid = str(e.get("kind") or "").strip().lower(), str(e.get("id") or "").strip()
            by, on = str(e.get("approved_by") or "").strip(), str(e.get("approved_on") or "").strip()
            if kind not in KINDS or not _ID.match(cid):
                self.say(f"ignored a connection with kind {kind[:20]!r} and id {cid[:30]!r}: kind must be one of "
                         f"{', '.join(KINDS)} and id a number")
                continue
            if not by or not _DATE.match(on):
                self.say(f"{kind} {cid} skipped: who connected or approved it (approved_by) and the date "
                         f"(approved_on, YYYY-MM-DD) are both needed")
                continue
            if (kind, cid) not in seen:
                seen.add((kind, cid))
                out.append(Connection(kind, cid, by, on))
        return out

    def url_for(self, c: Connection, continuation: str | None = None) -> str:
        if c.kind == "event":
            return f"{API_BASE}/events/{c.id}/?" + urlencode({"expand": EXPAND})
        q: dict[str, str] = {"status": LIST_STATUS, "expand": EXPAND}
        if c.kind == "organization":
            q.update(time_filter="current_future", order_by="start_asc", page_size=str(self._num("page_size", 50)))
            path = f"organizations/{c.id}/events"
        else:
            q.update(only_public="true", order_by="start_asc")
            path = f"venues/{c.id}/events"
        if continuation:
            q["continuation"] = continuation
        return f"{API_BASE}/{path}/?" + urlencode(q)

    # -- one call

    def call(self, url: str) -> tuple[str, dict[str, Any] | None, str]:
        """(outcome, body, detail). outcome: ok | stop | error."""
        gap = max(MIN_INTERVAL, float(self.opt.get("min_interval_seconds", MIN_INTERVAL) or MIN_INTERVAL))
        if self._last is not None:
            wait = gap - (self.clock() - self._last)
            if wait > 0:
                self.sleep(wait)
        self.stats["calls"] += 1
        try:
            resp: Response = self.ctx.fetcher.get(url, headers={"Authorization": f"Bearer {self._token}",
                                                                "Accept": "application/json"})
        except SourceBlocked as e:  # a 429 (the fetcher rests the host, honouring Retry-After)
            return "stop", None, f"the API pushed back ({_secret_free(str(e), self._token)})"
        except Blocked as e:
            return "stop", None, f"the fetcher refused the API host ({_secret_free(str(e), self._token)})"
        except FetchError as e:
            return "error", None, _secret_free(str(e), self._token)
        finally:
            self._last = self.clock()
        if resp.status in (401, 403, 429):
            why = {401: "the token was refused (401); Nilay makes a new one",
                   403: "not allowed to read this (403)", 429: "rate limit (429)"}[resp.status]
            return "stop", None, why
        if resp.status == 404:
            return "error", None, "not found (404)"
        if resp.status >= 400:
            return "error", None, f"HTTP {resp.status}"
        try:
            body = json.loads(resp.text) if resp.text else {}
        except ValueError:
            return "error", None, f"HTTP {resp.status}: not JSON"
        if not isinstance(body, dict):
            return "error", None, "unexpected answer shape"
        stop = rate_stop(resp.headers)
        if stop:
            return "ok_then_stop", body, stop
        return "ok", body, ""

    # -- the run

    def fetch(self) -> list[RawItem]:
        if not self.source.enabled:
            self.say("skipped: switched off (enabled = false). Nothing was called")
            return []
        self._token = (os.environ.get(TOKEN_ENV, "") or "").strip()
        conns = self.connections()
        if not conns:
            self.say("skipped: no organisation, venue or event IDs are listed (connections = []). Nothing was called")
            return []
        if not self._token:
            self.say(f"skipped: no Eventbrite token in the environment ({TOKEN_ENV} is not set). Nothing was called")
            return []
        max_calls = max(1, self._num("max_calls_per_run", 60))
        max_pages = max(1, self._num("max_pages_per_list", 5))
        items: dict[str, RawItem] = {}
        stopped = False
        for c in conns:
            if stopped:
                break
            key = f"{c.kind}:{c.id}"
            self.complete[key] = False
            continuation: str | None = None
            pages = 0
            while True:
                if self.stats["calls"] >= max_calls:
                    self.say(f"stopped: {max_calls} calls this run (max_calls_per_run); the rest next run")
                    stopped = True
                    break
                outcome, body, detail = self.call(self.url_for(c, continuation))
                if outcome == "stop":
                    self.say(f"stopped at {key}: {detail}. No more calls this run")
                    stopped = True
                    break
                if outcome == "error":
                    self.say(f"{key}: call failed ({detail}); nothing from it is marked gone")
                    break
                pages += 1
                events = [body] if c.kind == "event" else [e for e in body.get("events") or [] if isinstance(e, dict)]
                for ev in events:
                    raw = self.to_raw(ev)
                    if raw is not None:
                        items[raw.external_id or raw.url] = raw
                if outcome == "ok_then_stop":
                    self.say(f"stopped after {key}: {detail}. No more calls this run")
                    stopped = True
                    if c.kind == "event":
                        self.complete[key] = True
                    break
                pag = body.get("pagination") if isinstance(body.get("pagination"), dict) else {}
                if c.kind == "event" or not pag.get("has_more_items"):
                    self.complete[key] = True
                    break
                continuation = str(pag.get("continuation") or "")
                if not continuation:
                    self.say(f"{key}: more pages said to exist but no continuation was given; read in part")
                    break
                if pages >= max_pages:
                    self.say(f"{key}: stopped at {max_pages} pages (max_pages_per_list); read in part")
                    break
            if not self.complete.get(key):
                self.stats["lists_partial"] += 1
        return list(items.values())

    # -- one event to a raw item

    def to_raw(self, ev: dict[str, Any]) -> RawItem | None:
        self.stats["events"] += 1
        eid = str(ev.get("id") or "").strip()
        title = privacy.scrub(_text(ev.get("name"))) or ""
        link = event_link(ev)
        status = str(ev.get("status") or "").lower()

        def drop(why: str) -> None:
            self.stats["dropped"] += 1
            self.notes.append(f"{self.source.id}: event {eid or '?'} dropped: {why}")

        if not _ID.match(eid) or not title or not link:
            drop("no id, title or event link")
            return None
        if status in ("draft", "ended", "completed"):
            drop(f"status {status}")
            return None
        if ev.get("online_event"):
            drop("online only")
            return None
        venue = ev.get("venue") if isinstance(ev.get("venue"), dict) else None
        if venue is None:
            drop("no venue (online or not given)")
            return None
        addr = venue.get("address") if isinstance(venue.get("address"), dict) else {}
        lat, lng = _float(venue.get("latitude") or addr.get("latitude")), _float(venue.get("longitude") or addr.get("longitude"))
        city_name = str(addr.get("city") or "").strip()
        country = str(addr.get("country") or "").strip().upper()
        city = self.ctx.city
        in_box = lat is not None and lng is not None and city.in_bbox(lat, lng)
        named_here = city.name.lower() in city_name.lower() and (not country or country == city.country)
        if lat is not None and lng is not None and not in_box:
            drop("outside the city")
            return None
        if not in_box and not named_here:
            drop("not in the city")
            return None
        start = _when(ev.get("start"))
        if start is None:
            drop("no start time")
            return None
        address = addr.get("localized_address_display") or ", ".join(
            x for x in (str(addr.get(k) or "").strip() for k in ("address_1", "address_2", "city")) if x)
        fields: dict[str, Any] = {
            "title": title,
            "start": start,
            "end": _when(ev.get("end")),
            "venue_name": privacy.scrub(_text(venue.get("name"))) or None,
            "address": privacy.scrub(address) or None,
            "city": city_name or None,
            "lat": lat,
            "lng": lng,
            "ticket_url": link,
            "source_url": link,
            # provenance, also kept in `evidence` so it stays on the clean record
            "source_tag": SOURCE_TAG,
            "event_id": eid,
            "licence": self.source.licence,
            "credit": CREDIT,
            "fetched_at": self.ctx.now.isoformat(),
        }
        tickets = ev.get("ticket_availability") if isinstance(ev.get("ticket_availability"), dict) else {}
        lo, hi = tickets.get("minimum_ticket_price"), tickets.get("maximum_ticket_price")
        if ev.get("is_free") is True:
            fields["is_free"] = True
            fields["price_min"] = fields["price_max"] = 0.0
        elif isinstance(lo, dict):
            fields["price_min"] = _float(lo.get("major_value"))
            fields["price_max"] = _float(hi.get("major_value")) if isinstance(hi, dict) else fields["price_min"]
            fields["currency"] = str(lo.get("currency") or ev.get("currency") or "").upper() or None
        elif ev.get("currency"):
            fields["currency"] = str(ev["currency"]).upper()
        if status == "canceled":
            fields["schema_status"] = "cancelled"
        elif tickets.get("is_sold_out") is True:
            fields["sold_out"] = True
        cat = ev.get("category") if isinstance(ev.get("category"), dict) else None
        if cat:
            fields["source_categories"] = [x for x in (cat.get("short_name"), cat.get("name")) if x]
        org = ev.get("organizer") if isinstance(ev.get("organizer"), dict) else None
        if org and org.get("name"):
            fields["organiser"] = privacy.scrub(_text(org.get("name")))  # normalise keeps it only if a business
        fields = {k: v for k, v in fields.items() if v not in (None, "", [])}
        evidence = {k: "eventbrite api" for k in fields if not k.startswith("_")}
        evidence.update(source_tag=SOURCE_TAG, event_id=eid, credit=CREDIT, licence=self.source.licence,
                        fetched_at=self.ctx.now.isoformat(), source_url=link)
        self.stats["kept"] += 1
        return RawItem(source=self.source.id, source_type=self.source.source_type, url=link,
                       licence=self.source.licence, fetched_at=self.ctx.now, kind=ItemKind.EVENT, fields=fields,
                       evidence=evidence, flags={"eventbrite_api"}, external_id=eid)


# ---------------------------------------------------------------- re-checks through the API


@dataclass
class ApiRecheck:
    url: str  # the API URL asked (no token in it), or "" when nothing was asked
    http_status: int | None = None
    detected: EventStatus | None = None
    skip: str = ""  # a reason nothing was asked (no token, source stopped)
    error: str = ""


def is_eventbrite_source(source_id: str) -> bool:
    return source_id == SOURCE_TAG or source_id.startswith(SOURCE_TAG + ":")


def eventbrite_link(item: Event) -> Any:
    return next((s for s in item.sources if is_eventbrite_source(s.source) and s.external_id
                 and _ID.match(str(s.external_id))), None)


def _source_stopped(store: Any, source_id: str) -> bool:
    """Purged (discovery_sources.opted_out), or paused or opted out by staff on Postgres (public.sources)."""
    if store is None:
        return False
    try:
        if source_id in store.purged_sources():
            return True
        if getattr(store.db, "is_pg", False):
            row = store.db.execute(
                """select s.paused, s.opted_out from discovery_sources d join sources s on s.id = d.source_ref
                    where d.id = ?""", (source_id,)).fetchone()
            return bool(row and (row[0] or row[1]))
    except Exception:  # noqa: BLE001 (cannot tell: be careful and do not call)
        return True
    return False


RECHECK_MAX_CALLS = 60  # Eventbrite re-check calls in one run of run_rechecks, at most


@dataclass
class RecheckRun:
    """One run of re-checks: Eventbrite calls made so far, and why later ones must not be made."""

    max_calls: int = RECHECK_MAX_CALLS
    calls: int = 0
    stopped: str = ""  # set on a 401, 403, 429, a Retry-After or a rate header at zero, or the cap


def other_source_url(item: Event) -> str | None:
    """A page of a source other than Eventbrite to re-check a merged event on (never an eventbrite site)."""

    def ok(url: str | None) -> bool:
        if not url or not url.startswith("http") or url.endswith((".ics", ".rss", ".xml")):
            return False
        return not re.search(r"(^|\.)eventbrite(api)?\.[a-z]{2,}(\.[a-z]{2,})?$", (urlsplit(url).hostname or "").lower())

    if ok(item.ticket_url):
        return item.ticket_url
    return next((s.url for s in item.sources if not is_eventbrite_source(s.source) and ok(s.url)), None)


def _api_held(fetcher: Any) -> bool:
    """The city config holds the API host while no Eventbrite source is enabled (CityConfig.held_hosts)."""
    is_held = getattr(fetcher, "is_held", None)
    return bool(is_held and is_held(API_HOST))


def recheck_event(item: Any, fetcher: Any, store: Any = None, run: RecheckRun | None = None) -> ApiRecheck | None:
    """Re-check an event that came from Eventbrite through the API. None: not an Eventbrite event.

    `run` is shared by every re-check of one run: after a refusal or a rate stop, or at the call cap,
    no later Eventbrite call is made in that run."""
    if not isinstance(item, Event):
        return None
    link = eventbrite_link(item)
    if link is None:
        return None
    eid = str(link.external_id)
    url = f"{API_BASE}/events/{eid}/?" + urlencode({"expand": "venue,ticket_availability"})
    if _source_stopped(store, link.source):
        return ApiRecheck("", skip="skipped: source paused, opted out or purged")
    if _api_held(fetcher):
        return ApiRecheck("", skip="skipped: Eventbrite is switched off (enabled = false in the city config)")
    token = (os.environ.get(TOKEN_ENV, "") or "").strip()
    if not token:
        return ApiRecheck("", skip=f"skipped: no Eventbrite token ({TOKEN_ENV} not set); the web page is never read")
    if run is not None:
        if not run.stopped and run.calls >= run.max_calls:
            run.stopped = f"{run.max_calls} re-check calls this run (the cap); the rest next run"
        if run.stopped:
            return ApiRecheck("", skip=f"skipped: Eventbrite stopped for this run ({run.stopped})")
        run.calls += 1
    try:
        resp = fetcher.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
    except FetchError as e:
        msg = _secret_free(str(e), token)
        if run is not None and (isinstance(e, SourceBlocked) or re.search(r"HTTP (401|403|429)\b", msg)):
            run.stopped = msg
        return ApiRecheck(url, error=msg)
    if run is not None and resp.status in (401, 403, 429):
        run.stopped = f"HTTP {resp.status}"
    if run is not None and not run.stopped:
        stop = rate_stop(resp.headers)
        if stop:
            run.stopped = stop  # this reply is still read; no later call this run
    if resp.status in (404, 410):
        return ApiRecheck(url, resp.status, EventStatus.REMOVED)
    if resp.status >= 400:
        return ApiRecheck(url, resp.status, error=f"HTTP {resp.status}")
    try:
        ev = json.loads(resp.text) if resp.text else {}
    except ValueError:
        return ApiRecheck(url, resp.status, error="not JSON")
    if not isinstance(ev, dict):
        return ApiRecheck(url, resp.status, error="unexpected answer shape")
    status = str(ev.get("status") or "").lower()
    tickets = ev.get("ticket_availability") if isinstance(ev.get("ticket_availability"), dict) else {}
    if status == "canceled":
        detected = EventStatus.CANCELLED
    elif status == "draft":
        detected = EventStatus.REMOVED  # unpublished: a person checks
    else:
        start = _when(ev.get("start"))
        venue = ev.get("venue") if isinstance(ev.get("venue"), dict) else {}
        vname = privacy.scrub(_text(venue.get("name"))) if venue else None
        moved_time = start is not None and item.start is not None and abs(start - item.start) > timedelta(minutes=59)
        moved_place = bool(vname and item.venue_name and vname.lower() != item.venue_name.lower())
        if moved_time or moved_place or ev.get("online_event"):
            detected = EventStatus.MOVED
        elif tickets.get("is_sold_out") is True:
            detected = EventStatus.SOLD_OUT
        else:
            detected = EventStatus.SCHEDULED
    return ApiRecheck(url, resp.status, detected)
