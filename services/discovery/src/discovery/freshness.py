"""Freshness: re-check jobs for cancelled, sold out, moved and closed.

Schedule (docs/product/16, "Cancelled, moved and sold out"):
- events: daily in the next 7 days, every 3 hours on the day, hourly in the
  6 hours before start; weekly further out; business events also 14 and 3 days
  before; every weekend event once more on Thursday and Friday afternoon;
- places: weekly for busy venues, monthly for the rest (docs/product/08);
  dated claims ("opens 5 Dec") 48 hours before the date.
None of these reads a page twice within an hour: the fetcher holds that for every job (page_reads.py).
Stale rule: an event in the next 3 days not re-checked for 48 hours shows
"Not re-checked yet".
A re-check reads the status only. The facts keep their date, unless the page is still
the page they were read from. What is due goes by the last look, not by that date.
"""

from __future__ import annotations

import re
from urllib.parse import urlsplit
from dataclasses import dataclass, replace
from datetime import datetime, time, timedelta

from .adapters.eventbrite import RecheckRun, is_eventbrite_source, other_source_url, recheck_event
from .adapters.jsonld import EVENT_STATUS, extract_jsonld, types_of
from .clearance import NotCleared
from .budget import BudgetSpent
from .dedupe import facts_read_at
from .fetch import Blocked, Fetcher, FetchError, ReadRecently, Response, SourceBlocked, gone_code
from .page_reads import READ_GAP
from .pages import PageStates, read_time
from .models import ChangeType, Decision, Event, EventStatus, Item, Place, PlaceStatus
from .optout import OptOutList
from .scoring import Verdict
from .sites import is_luma_url, no_parser_site
from .store import Store
from .taxonomy import EVENT_TYPES

BUSY_VENUE_REVIEWS = 200  # stands in for "top 2,000 venues" until we have our own usage data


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
        return nxt
    if item.change_date and item.change_type in (ChangeType.OPENING_SOON, ChangeType.POP_UP, ChangeType.OPENING):
        mark = item.change_date - timedelta(hours=48)
        if mark > now:
            return min(mark, now + timedelta(days=7))
    busy = (item.review_count or 0) >= BUSY_VENUE_REVIEWS
    return now + timedelta(days=7 if busy else 30)


def _last_look(item: Item, looked: datetime | None) -> datetime | None:
    """What is due goes by this. The date of the facts (`last_checked`) stays behind when a page changed: an event would
    be asked again each hour."""
    return max((t for t in (item.last_checked, looked) if t), default=None)


def weekend_prewarm_due(item: Item, now: datetime, looked: datetime | None = None) -> bool:
    """Thursday and Friday afternoon: re-check every weekend event once. `looked`: the last re-check of it."""
    if not isinstance(item, Event) or item.start is None:
        return False
    if now.weekday() not in (3, 4) or now.hour < 12:
        return False
    start = item.start.astimezone(now.tzinfo)
    if start.weekday() not in (5, 6) or start - now > timedelta(days=3) or start < now:
        return False
    noon = datetime.combine(now.date(), time(12), tzinfo=now.tzinfo)
    last = _last_look(item, looked)
    return last is None or last < noon


def is_stale(item: Item, now: datetime, looked: datetime | None = None) -> bool:
    if not isinstance(item, Event) or item.start is None:
        return False
    if not (now <= item.start <= now + timedelta(days=3)):
        return False
    last = _last_look(item, looked)
    return last is None or now - last > timedelta(hours=48)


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


def detect_event_status(http_status: int, html: str) -> EventStatus | None:
    if http_status in (404, 410):
        return EventStatus.REMOVED
    for node in extract_jsonld(html):
        if set(types_of(node)) & EVENT_TYPES:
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


def date_of_facts(store: Store, pages: PageStates, item: Item, url: str, resp: Response | None, seen_at: datetime) -> datetime | None:
    """The date of the item's facts after a re-check. A re-check reads the status only, so the date moves on only for
    facts whose page is still the page they were read from; it never goes back."""
    members = store.member_records(item.id)
    again = pages.read_again(members, url, resp)
    read = facts_read_at(members, again, seen_at) if again else None
    return max((t for t in (read, item.last_checked) if t), default=None)


@dataclass
class RecheckResult:
    item_id: str
    title: str
    url: str | None
    http_status: int | None
    before: str
    after: str
    action: str  # unchanged, sold_out, cancelled, queued, error, skipped


def recheck_url(item: Item, store: Store | None = None) -> str | None:
    """The page to look at again. A place's own website only when it was opened and found to be the place's own
    (`Store.website_is_own`): what an unchecked address says about opening or closing is not the venue's word."""
    if isinstance(item, Event):
        if item.ticket_url and item.ticket_url.startswith("http"):
            return item.ticket_url
        pages = [s.url for s in item.sources if s.url.startswith("http") and not s.url.endswith((".ics", ".rss", ".xml"))]
        return pages[0] if pages else None
    if not item.website or not item.website.startswith("http"):
        return None
    return item.website if store is None or store.website_is_own(item) else None


def _url_held(fetcher, url: str) -> bool:
    if is_luma_url(url):
        return True  # Luma pages are never read, even with the feed on (we link out)
    if no_parser_site(url, getattr(fetcher, "job", None)) is not None:
        return True  # never read: skipped quietly, not an error on every tick
    is_held = getattr(fetcher, "is_held", None)
    return bool(is_held and is_held(urlsplit(url).hostname or ""))


def run_rechecks(store: Store, fetcher: Fetcher, optout: OptOutList, now: datetime, dry_run: bool = False,
                 gate=None) -> list[RecheckResult]:
    """`gate` (clearance.VenueGate): a page only venue-page sources vouch for is read only when its site
    and path are cleared, redirect hops included. Not cleared: no request, named in the result, and the
    item is looked at again tomorrow."""
    due = {i.id: i for i in store.due_for_recheck(now)}
    looks = store.last_looks()
    pages = PageStates(store, write=False)  # to compare with what the facts were read from
    for it in store.items(["live", "pending"]):
        if it.id not in due and weekend_prewarm_due(it, now, looks.get(it.id)):
            due[it.id] = it
    results: list[RecheckResult] = []
    # Soonest first: when the night's page budget runs out, tonight's events have been checked.
    far = now + timedelta(days=3650)
    order = sorted(due.values(), key=lambda i: (getattr(i, "start", None) or far) if isinstance(i, Event) else far)
    eventbrite_run = RecheckRun()  # one stop flag and call cap for every Eventbrite re-check of this run
    for item in order:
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
                if api.skip and not dry_run:
                    store.update_item(item, now, next_check_at=now + timedelta(days=1))
                continue
            api = None
            # An Eventbrite source does not vouch for another site's page: only the other sources do, so a
            # venue page still needs its clearance.
            vouched = replace(item, sources=[s for s in item.sources if not is_eventbrite_source(s.source)])
        page = None  # the page, when it was read
        if api is not None:
            url, status_code, detected = api.url, api.http_status, api.detected
            seen_at = now
        else:
            url = fallback or recheck_url(item, store)
            if url is None:
                results.append(RecheckResult(item.id, item.display_name, None, None, before, before, "skipped"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=next_check_at(item, now), stale=bool(is_stale(item, now, looks.get(item.id))))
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
            try:
                resp = (gate.fetcher_for(vouched, fetcher) if gate is not None else fetcher).get(url)
                if not (resp.text or "").strip():
                    raise FetchError(f"{url}: a page with nothing on it", status=resp.status)  # no answer, whatever its code
                status_code, html, seen_at, page = resp.status, resp.text, read_time(resp, now), resp
            except NotCleared as e:  # a redirect hop left the cleared pages
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                             f"skipped: not cleared ({e.why})"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=now + timedelta(days=1))
                continue
            except ReadRecently as e:  # another job, or another event on the same page, read it within the hour
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before,
                                             f"not looked up again: read {e.last.minutes} min ago"))
                if not dry_run:
                    store.update_item(item, now, next_check_at=e.last.again_at)
                continue
            except SourceBlocked as e:
                results.append(RecheckResult(item.id, item.display_name, url, None, before, before, f"error: {e}"))
                continue
            except FetchError as e:
                code = gone_code(e)
                if code is None:
                    results.append(RecheckResult(item.id, item.display_name, url, None, before, before, f"error: {e}"))
                    if not dry_run and not isinstance(e, (Blocked, BudgetSpent)):
                        # It was asked and gave no answer about the event (no reply, or any error but "gone"): its
                        # status and its date stay, and it is not asked again on the next tick.
                        store.update_item(item, now, next_check_at=now + READ_GAP)
                    continue
                status_code, html, seen_at = code, "", now
            detected = detect_event_status(status_code, html) if isinstance(item, Event) else detect_place_status(status_code, html)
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
        if page is not None:
            item.last_checked = date_of_facts(store, pages, item, url, page, seen_at)
        results.append(RecheckResult(item.id, item.display_name, url, status_code, before, after, action))
        if dry_run:
            continue
        cols.update(next_check_at=next_check_at(item, now), stale=False, checked_at=seen_at)
        if isinstance(item, Event) and str(item.status) != before:
            cols.update(checked_status=str(item.status))
        if action == "queued":
            cols.update(visibility="pending", decision="queue", human_resolved=False)
        store.update_item(item, now, **cols)
        store.record_recheck(item.id, seen_at, url, status_code, after, action not in ("unchanged",))
        store.history(item.id, now, "recheck", {"url": url, "http_status": status_code, "before": before, "after": after, "action": action})
        if action == "queued":
            store.enqueue(item, Verdict(Decision.QUEUE, 0.0, {}, {}, [f"re-check: {after}"]), now)
        store._commit()
    if not dry_run:
        store.sweep(now)
        # Stale stamps for everything live, re-checked or not.
        looks = store.last_looks()
        for it in store.items(["live"]):
            store.db.execute("update discovery_items set stale=? where id=?", (bool(is_stale(it, now, looks.get(it.id))), it.id))
        store._commit()
    return results
