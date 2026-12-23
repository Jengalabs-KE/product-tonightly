"""Freshness: re-check jobs for cancelled, sold out, moved and closed.

Schedule (docs/product/16, "Cancelled, moved and sold out"):
- events: daily in the next 7 days, every 3 hours on the day, hourly in the
  6 hours before start; weekly further out; business events also 14 and 3 days
  before; every weekend event once more on Thursday and Friday afternoon;
- places: weekly for busy venues, monthly for the rest (docs/product/08);
  dated claims ("opens 5 Dec") 48 hours before the date.
Ceiling: the re-check job asks for a page at most once an hour. One answer serves every item read from
that page, and `discovery_rechecks` remembers each request between ticks.
Stale rule: an event in the next 3 days not re-checked for 48 hours shows
"Not re-checked yet".
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit
from dataclasses import dataclass, replace
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from .adapters.eventbrite import (RecheckRun, eventbrite_link, is_eventbrite_source, other_source_url,
                                  recheck_event)
from .adapters.feeds import _parse_any_date
from .adapters.jsonld import EVENT_STATUS, extract_jsonld, types_of
from .budget import BudgetSpent
from .clearance import NotCleared
from .fetch import Fetcher, FetchError, HostResting, SourceBlocked
from .models import ChangeType, Decision, Event, EventStatus, Item, Place, PlaceStatus
from .optout import OptOutList, norm_name
from .scoring import Verdict
from .sites import is_luma_url, no_parser_site
from .store import Store, _iso
from .taxonomy import EVENT_TYPES

BUSY_VENUE_REVIEWS = 200  # stands in for "top 2,000 venues" until we have our own usage data
HOUR = timedelta(hours=1)  # partners are told "up to hourly": no page is asked for twice within this


def next_check_at(item: Item, now: datetime) -> datetime:
    if isinstance(item, Event):
        if item.start is None:
            return now + timedelta(days=1)
        until = item.start - now
        if until <= timedelta(hours=6):
            nxt = now + timedelta(hours=1)
        elif until <= timedelta(hours=24) or item.start.date() == now.date():
            nxt = now + timedelta(hours=3)
        elif until <= timedelta(days=7):
            nxt = now + timedelta(days=1)
        else:
            nxt = now + timedelta(days=7)
        if item.category == "business":
            for before in (timedelta(days=14), timedelta(days=3)):
                mark = item.start - before
                if now < mark < nxt:
                    nxt = mark
        return max(nxt, now + HOUR)  # a mark minutes away waits out the hour
    if item.change_date and item.change_type in (ChangeType.OPENING_SOON, ChangeType.POP_UP, ChangeType.OPENING):
        mark = item.change_date - timedelta(hours=48)
        if mark > now:
            return max(min(mark, now + timedelta(days=7)), now + HOUR)
    busy = (item.review_count or 0) >= BUSY_VENUE_REVIEWS
    return now + timedelta(days=7 if busy else 30)


def weekend_prewarm_due(item: Item, now: datetime) -> bool:
    """Thursday and Friday afternoon: re-check every weekend event once, never within an hour of the last
    look (it then happens at the first tick after that hour)."""
    if not isinstance(item, Event) or item.start is None:
        return False
    if now.weekday() not in (3, 4) or now.hour < 12:
        return False
    start = item.start.astimezone(now.tzinfo)
    if start.weekday() not in (5, 6) or start - now > timedelta(days=3) or start < now:
        return False
    noon = datetime.combine(now.date(), time(12), tzinfo=now.tzinfo)
    return item.last_checked is None or (item.last_checked < noon and now - item.last_checked >= HOUR)


def is_stale(item: Item, now: datetime) -> bool:
    if not isinstance(item, Event) or item.start is None:
        return False
    if not (now <= item.start <= now + timedelta(days=3)):
        return False
    return item.last_checked is None or now - item.last_checked > timedelta(hours=48)


# ---------------------------------------------------------------- detection

_TAGS = re.compile(r"<script.*?</script>|<style.*?</style>|<[^>]+>", re.S | re.I)
EVENT_SIGNALS = [
    (re.compile(r"\bsold[- ]out\b", re.I), EventStatus.SOLD_OUT),
    (re.compile(r"\b(?:event|show|this|has been|is|now)\s+(?:cancel+ed)\b|\bcancel+ed\b(?!\s+(?:policy|orders?|tickets? will))", re.I), EventStatus.CANCELLED),
    (re.compile(r"\bpostponed\b", re.I), EventStatus.POSTPONED),
    (re.compile(r"\b(?:moved to|new venue|rescheduled|new date)\b", re.I), EventStatus.MOVED),
]
PLACE_SIGNALS = [
    (re.compile(r"\bpermanently closed\b|\bclosed for good\b|\bwe have closed\b", re.I), PlaceStatus.CLOSED),
    (re.compile(r"\btemporarily closed\b|\bclosed for renovations?\b", re.I), PlaceStatus.TEMPORARILY_CLOSED),
]


def visible_text(html: str) -> str:
    return " ".join(_TAGS.sub(" ", html).split())


def _node_status(node: dict) -> EventStatus | None:
    """What one event's own markup says about it, or None when it says nothing."""
    st = EVENT_STATUS.get(str(node.get("eventStatus", "")).rsplit("/", 1)[-1])
    if st == "cancelled":
        return EventStatus.CANCELLED
    if st == "postponed":
        return EventStatus.POSTPONED
    if st == "moved":
        return EventStatus.MOVED
    offers = node.get("offers")
    offers = offers if isinstance(offers, list) else [offers] if offers else []
    avail = [str(o.get("availability", "")).rsplit("/", 1)[-1] for o in offers if isinstance(o, dict)]
    if avail and all(a in ("SoldOut", "OutOfStock") for a in avail):
        return EventStatus.SOLD_OUT
    if st == "scheduled":
        return EventStatus.SCHEDULED
    return None


def _same_name(a: str, b: str) -> bool:
    # norm_name drops non-Latin letters, so a name left empty is compared as written.
    return (norm_name(a) or a.strip().casefold()) == (norm_name(b) or b.strip().casefold())


def _is_about(node: dict, item: Event) -> bool:
    """The node has the event's name and start. A time with no zone is in the event's own zone."""
    if item.start is None or not _same_name(str(node.get("name", "")), item.display_name):
        return False
    start = _parse_any_date(str(node.get("startDate", "")), ZoneInfo(item.timezone))
    return start is not None and start == item.start


def detect_event_status(http_status: int, html: str, item: Event | None = None,
                        due: bool = True) -> EventStatus | None:
    """`item` is the event asked about; `due` is False when it borrows another item's read of the page.
    None: the page does not say anything about this event, so its status stays."""
    if http_status in (404, 410):
        return EventStatus.REMOVED
    nodes = [n for n in extract_jsonld(html) if set(types_of(n)) & EVENT_TYPES]
    if item is not None and nodes and (len(nodes) > 1 or not due):
        own = next((n for n in nodes if _is_about(n, item)), None)
        if own is None:
            return None
        if len(nodes) > 1:  # page-wide words cannot say which event they mean
            return _node_status(own)
    for node in nodes:
        status = _node_status(node)
        if status:
            return status
    text = visible_text(html)[:20_000]
    for rx, status in EVENT_SIGNALS:
        if rx.search(text):
            return status
    return EventStatus.SCHEDULED


def detect_place_status(http_status: int, html: str) -> PlaceStatus | None:
    text = visible_text(html)[:20_000]
    for rx, status in PLACE_SIGNALS:
        if rx.search(text):
            return status
    return None  # a 404 on a venue website is not proof the venue closed


# ---------------------------------------------------------------- the job


@dataclass
class RecheckResult:
    item_id: str
    title: str
    url: str | None
    http_status: int | None
    before: str
    after: str
    action: str  # unchanged, sold_out, cancelled, queued, error, skipped


def recheck_url(item: Item) -> str | None:
    if isinstance(item, Event):
        if item.ticket_url and item.ticket_url.startswith("http"):
            return item.ticket_url
        pages = [s.url for s in item.sources if s.url.startswith("http") and not s.url.endswith((".ics", ".rss", ".xml"))]
        return pages[0] if pages else None
    return item.website if item.website and item.website.startswith("http") else None


def _url_held(fetcher, url: str) -> bool:
    if is_luma_url(url):
        return True  # Luma pages are never read, even with the feed on (we link out)
    if no_parser_site(url, getattr(fetcher, "job", None)) is not None:
        return True  # never read: skipped quietly, not an error on every tick
    is_held = getattr(fetcher, "is_held", None)
    return bool(is_held and is_held(urlsplit(url).hostname or ""))


def _page(url: str) -> str:
    """What the site is asked for: `#part` is never sent, so two such links are one page."""
    return url.split("#", 1)[0]


def _asked_lately(store: Store, now: datetime) -> dict[str, datetime]:
    """When each page (by URL) and item (by ID) was last asked about, within the past hour."""
    rows = store.db.execute(
        "select item_id, url, checked_at from discovery_rechecks where checked_at > ?",
        (_iso(now - HOUR),)).fetchall()
    out: dict[str, datetime] = {}
    for r in rows:
        at = r["checked_at"] if isinstance(r["checked_at"], datetime) else datetime.fromisoformat(str(r["checked_at"]))
        for key in (r["item_id"], r["url"]):
            if key:
                out[key] = max(at, out.get(key, at))
    return out


def run_rechecks(store: Store, fetcher: Fetcher, optout: OptOutList, now: datetime, dry_run: bool = False,
                 gate=None) -> list[RecheckResult]:
    """`gate` (clearance.VenueGate): a page only venue-page sources vouch for is read only when its site
    and path are cleared, redirect hops included. Not cleared: no request, named in the result, and the
    item is looked at again tomorrow."""
    due = {i.id: i for i in store.due_for_recheck(now)}
    asked = _asked_lately(store, now)
    sharing: dict[str, list[Item]] = {}  # page -> every item re-checked on it
    for it in store.items(["live", "pending"]):
        # The weekend check does not look at next_check_at, so a failed request has to be remembered here.
        if it.id not in due and it.id not in asked and weekend_prewarm_due(it, now):
            due[it.id] = it
        if not (isinstance(it, Event) and eventbrite_link(it) is not None) and recheck_url(it):
            sharing.setdefault(_page(recheck_url(it)), []).append(it)
    read: dict[str, tuple[int, str, str]] = {}  # page -> (status, html, final URL): read once this run
    results: list[RecheckResult] = []

    def not_answered(item: Item, url: str, before: str) -> None:
        """Nothing came back: try again in an hour, not at the next tick."""
        asked[_page(url)] = asked[item.id] = now
        if not dry_run:
            store.record_recheck(item.id, now, _page(url), None, before, False)
            store.update_item(item, now, next_check_at=now + HOUR)

    # Soonest first: when the night's page budget runs out, tonight's events have been checked.
    far = now + timedelta(days=3650)
    order = sorted(due.values(), key=lambda i: (getattr(i, "start", None) or far) if isinstance(i, Event) else far)
    eventbrite_run = RecheckRun()  # one stop flag and call cap for every Eventbrite re-check of this run
    queued = set(due)
    for item in order:  # grows: once a page is read, every other item on it is checked from that answer
        before = str(item.status)
        api = recheck_event(item, fetcher, store, eventbrite_run)  # Eventbrite: through its API, never its web page
        fallback = None
        vouched = item  # whose sources the clearance gate looks at
        if api is not None and (api.skip or api.error):
            # A merged event: still checked on its other source's page (never an eventbrite site),
            # so a cancellation shown there is not missed while Eventbrite is off, stopped or failing.
            fallback = other_source_url(item)
            if fallback is None:
                note = api.skip or f"error: {api.error}"
                results.append(RecheckResult(item.id, item.display_name, api.url or None, api.http_status, before, before, note))
                if api.skip:
                    if not dry_run:
                        store.update_item(item, now, next_check_at=now + timedelta(days=1))
                else:
                    not_answered(item, api.url, before)
                continue
            api = None
            # An Eventbrite source does not vouch for another site's page: only the other sources do, so a
            # venue page still needs its clearance.
            vouched = replace(item, sources=[s for s in item.sources if not is_eventbrite_source(s.source)])
        if api is not None:
            url, status_code, detected = api.url, api.http_status, api.detected
        else:
            url = fallback or recheck_url(item)
            if url is None:
                results.append(RecheckResult(item.id, item.display_name, None, None, before, before, "skipped"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=next_check_at(item, now), stale=bool(is_stale(item, now)))
                continue
            if optout.url_blocked(url):
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before, "skipped"))
                continue
            if _url_held(fetcher, url):
                # A switched-off ticket site: no request and no page counted against the tick's budget.
                # Look again tomorrow so it leaves the queue and cannot starve the other events.
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before, "skipped: site switched off"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=now + timedelta(days=1))
                continue
            if gate is not None:
                why = gate.why_not(vouched, url)
                if why:
                    results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                                 f"skipped: not cleared ({why})"))
                    if not dry_run:
                        store.update_item(item, now, next_check_at=now + timedelta(days=1))
                    continue
            page = _page(url)
            if page in read:
                status_code, html, final_url = read[page]
                why = gate.why_not(vouched, final_url) if gate is not None else None
                if why:  # this item's own clearance does not cover where the page led
                    results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                                 f"skipped: not cleared ({why})"))
                    if not dry_run:
                        store.update_item(item, now, next_check_at=now + timedelta(days=1))
                    continue
            elif page in asked:  # asked less than an hour ago, and there is no answer at hand
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                             "skipped: the page was asked less than an hour ago"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=asked[page] + HOUR)
                continue
            else:
                final_url = url
                try:
                    resp = (gate.fetcher_for(vouched, fetcher) if gate is not None else fetcher).get(url)
                    status_code, html, final_url = resp.status, resp.text, resp.final_url or url
                except NotCleared as e:  # a redirect hop left the cleared pages
                    results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                                 f"skipped: not cleared ({e.why})"))
                    # The site was asked, so the hour counts: the weekend check ignores next_check_at.
                    asked[page] = asked[item.id] = now
                    if not dry_run:
                        store.record_recheck(item.id, now, page, None, before, False)
                        store.update_item(item, now, next_check_at=now + timedelta(days=1))
                    continue
                except SourceBlocked as e:
                    results.append(RecheckResult(item.id, item.display_name, url, None, before, before, f"error: {e}"))
                    if not isinstance(e, HostResting):  # a resting host was not asked: check as soon as it is back
                        not_answered(item, url, before)
                    continue
                except FetchError as e:
                    m = re.search(r"HTTP (\d{3})", str(e))
                    if not m:
                        results.append(RecheckResult(item.id, item.display_name, url, None, before, before, f"error: {e}"))
                        if not isinstance(e, BudgetSpent):  # nothing was asked: still due at the next tick
                            not_answered(item, url, before)
                        continue
                    status_code, html = int(m.group(1)), ""
                read[page] = (status_code, html, final_url)
                for other in sharing.get(page, []):
                    # Events only: a place's status never changes by itself, so the same words would queue it
                    # again at every read and undo the staff decision. A place reads this when it is due.
                    if isinstance(other, Event) and other.id not in queued and (
                            gate is None or not gate.why_not(other, recheck_url(other))):
                        queued.add(other.id)
                        order.append(other)
            if isinstance(item, Event):
                detected = detect_event_status(status_code, html, item, due=item.id in due)
            else:
                detected = detect_place_status(status_code, html)
        after = str(detected) if detected else before
        action = "unchanged"
        cols: dict = {}
        if isinstance(item, Event) and detected and detected != item.status:
            if detected == EventStatus.CANCELLED:
                action = "cancelled"  # hide from feeds, keep the page 7 days, tell people who saved it
                cols["page_until"] = now + timedelta(days=7)
            elif detected == EventStatus.SOLD_OUT:
                action = "sold_out"  # "Sold out (checked 2h ago)"
            elif detected == EventStatus.SCHEDULED:
                if item.status == EventStatus.SOLD_OUT:
                    action = "back_on_sale"
                else:
                    # It was cancelled, moved or postponed and the page now looks normal again.
                    # A person confirms before it returns to the feeds; the page timer stops.
                    action = "queued"
                    cols["page_until"] = None
            else:
                action = "queued"  # moved, postponed or removed: a person checks
            item.status = detected
        elif isinstance(item, Place) and detected and detected != item.status:
            action = "queued"  # closures always go to a person; never auto-close a venue
            after = f"{before} (reported {detected})"
        item.last_checked = now
        results.append(RecheckResult(item.id, item.display_name, url, status_code, before, after, action))
        if dry_run:
            continue
        cols.update(next_check_at=next_check_at(item, now), stale=False)
        if isinstance(item, Event) and str(item.status) != before:
            cols.update(checked_status=str(item.status), checked_at=now)
        if action == "queued":
            cols.update(visibility="pending", decision="queue", human_resolved=False)
        store.update_item(item, now, **cols)
        store.record_recheck(item.id, now, _page(url), status_code, after, action not in ("unchanged",))
        store.history(item.id, now, "recheck", {"url": url, "http_status": status_code, "before": before, "after": after, "action": action})
        if action == "queued":
            store.enqueue(item, Verdict(Decision.QUEUE, 0.0, {}, {}, [f"re-check: {after}"]), now)
        store._commit()
    if not dry_run:
        store.sweep(now)
        # Stale stamps for everything live, re-checked or not.
        for it in store.items(["live"]):
            store.db.execute("update discovery_items set stale=? where id=?", (bool(is_stale(it, now)), it.id))
        store._commit()
    return results
