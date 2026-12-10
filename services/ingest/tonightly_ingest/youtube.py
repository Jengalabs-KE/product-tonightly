"""YouTube trend counts for places and events, from the official YouTube Data API v3 (pdytb).

Read services/ingest/YOUTUBE.md first. YouTube's developer policies bar this use today (derived
metrics, mixing with other data), so VERDICT is "forbidden" and `run` makes no request. Only a
reviewed code change may set it to "allowed"; no flag or environment variable can.

    python -m tonightly_ingest.youtube run --area nairobi [--limit N] [--dry-run]
    python -m tonightly_ingest.youtube takedown --place <id> | --event <id> [--request <id>]
    python -m tonightly_ingest.youtube status

Rules this module keeps (DECISIONS #46, repo rule 1):
- Official API only (youtube.googleapis.com/youtube/v3), API key in a header, never in a URL.
- Counting fields only: the video id and title come back; the title is matched in memory and
  dropped. No channel, author, comment, description or thumbnail field is asked for or kept.
- One request at a time, a fixed pause, a unit budget below the free quota counted before each
  call, back-off on 429 and 5xx, a full stop on quota-exceeded, 401 and 403.
- The source starts paused; paused, opted out or no key: no request, exit 0 with one plain line.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from typing import Protocol
from zoneinfo import ZoneInfo

from .areas import AREAS, BBox
from .match import GENERIC, normalise, type_words

# The terms verdict (services/ingest/YOUTUBE.md, read 8 Dec 2026). Tests may patch it; nothing else may.
VERDICT = "forbidden"
VERDICT_CHECKED = "2026-12-08"
VERDICT_WHY = (
    "YouTube's developer policies (III.E.4.h) bar using API data 'to create new or derived data or metrics', "
    "and the policy guide bars 'Merge or combine YouTube API data with any other data'"
)

SOURCE_KEY = "youtube_data_api"
SOURCE_NAME = "YouTube Data API v3 (trend counts)"
API_BASE = "https://youtube.googleapis.com/youtube/v3"
KEY_VAR = "YOUTUBE_API_KEY"

# Quota (determine_quota_cost, 8 Dec 2026): search.list has its own bucket of 100 calls a day;
# videos.list costs 1 unit from the 10,000-unit pool. Days reset at midnight Pacific time.
SEARCH_PER_DAY = 80
SEARCH_PER_RUN = 20
UNITS_PER_DAY = 200
UNITS_PER_RUN = 40
QUOTA_TZ = ZoneInfo("America/Los_Angeles")

PAUSE_S = 2.0  # between any two requests
RETRIES = 3  # after the first try, on 429, 5xx or a network error
BACKOFF_S = 2.0  # 2, 4, 8 seconds
TIMEOUT_S = 30.0
WINDOW_DAYS = 7  # videos published in the last week
KEEP_DAYS = 29  # policy III.E.4: no API statistics kept past 30 days
EVENT_DAYS = 14  # upcoming events this far ahead
MAX_RESULTS = 50
REGION = "KE"
CITY_TZ = ZoneInfo("Africa/Nairobi")
GOING_OUT = frozenset({"food", "drinks", "nightlife", "culture", "events"})

SEARCH_FIELDS = "items(id/videoId,snippet/title)"
VIDEO_FIELDS = "items(id,statistics/viewCount)"
# Never asked for, never read. Checked by the tests against every request this module builds.
BARRED_FIELDS = ("channel", "author", "comment", "description", "thumbnail", "tags", "localized")

EXIT_OK = 0
EXIT_STOPPED = 3

CITY_WORDS = {"nairobi": frozenset({"nairobi", "nbi", "nai", "kenya"})}

# Words that say a name is a venue or an event, not a person.
VENUE_WORDS = frozenset(GENERIC | {
    "bistro", "brewery", "brewing", "tavern", "diner", "eatery", "steakhouse", "pizzeria", "pizza", "rooftop",
    "terrace", "garden", "gardens", "inn", "hall", "theatre", "theater", "cinema", "gallery", "museum", "arena",
    "stadium", "festival", "fest", "party", "night", "nights", "concert", "market", "show", "tour", "live",
    "house", "joint", "spot", "place", "centre", "center", "mall", "resort", "spa", "deli", "bakery", "butchery",
    "choma", "nyama", "sushi", "tacos", "burger", "burgers", "wine", "beer", "cocktail", "cocktails", "jazz",
    "karaoke", "comedy", "edition", "experience", "brunch", "picnic", "carnival", "expo", "fair",
})
# Words about an occasion, not a place: "DJ Kalonje Live" and "Bensoul Album Launch Party" say what
# is on, never where. They are not evidence that a name is a venue (looks_like_person), and for an
# event they do not make a title searchable (event_is_only_its_venue).
EVENT_WORDS = frozenset({
    "live", "concert", "show", "tour", "party", "night", "nights", "fest", "festival", "experience", "edition",
})
# Activities that can also stand in a person's billing ("Nviiri Jazz Brunch"): not place evidence for an event.
ACTIVITY_WORDS = frozenset({"jazz", "karaoke", "comedy", "brunch", "picnic", "carnival", "expo", "fair"})
FILLER_WORDS = frozenset({"the", "a", "an", "and", "nairobi", "kenya", "ke", "ltd", "limited", "co", "company"})
# Real place words: a title holding one names a kind of place.
EVENT_PLACE_WORDS = frozenset(w for w in VENUE_WORDS if w not in EVENT_WORDS | ACTIVITY_WORDS | FILLER_WORDS)
# Words that put a person's name in front of a venue ("Mama Oliech", "DJ ...") and common given
# names in Kenya. A name with one of these and no venue word could be a person: never searched.
PERSON_WORDS = frozenset("""
mama baba mzee dj mc mr mrs ms dr uncle auntie aunty chef sir madam bro sis
john james peter paul david joseph samuel daniel michael stephen george francis charles patrick kevin brian
dennis collins victor eric moses simon martin anthony robert richard thomas mark andrew timothy isaac
jacob benjamin joshua elijah caleb felix ian allan alex alexander edwin evans geoffrey harrison kennedy
lawrence nelson oscar philip ronald titus vincent wilson
mary grace faith joy mercy esther ruth sarah elizabeth jane ann anne anna lucy margaret catherine
susan nancy alice agnes beatrice caroline christine diana dorcas eunice florence gladys irene janet joan
josephine judith julia lilian linda maureen naomi pauline rose sharon stella sylvia winnie wanjiru wambui
njeri nyambura wanjiku akinyi atieno achieng adhiambo awino chebet jepkosgei wairimu muthoni nduta
kamau otieno ochieng odhiambo onyango kipchoge kiprono kibet mutua musyoka mwangi njoroge kariuki maina
omondi wafula wekesa barasa juma hassan ali omar fatuma amina halima zawadi baraka imani
""".split())


# Errors ------------------------------------------------------------------------------------------


class Stop(Exception):
    """The API said stop (quota, 401, 403) or retries ran out. The run ends; exit 3."""


class BudgetSpent(Exception):
    """This run's or today's unit budget is used up. The run ends normally."""


class SourceStopped(Exception):
    """The source was paused or opted out while the run was going: nothing was stored."""


# Transport ---------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Response:
    status: int  # 0 for a network error
    body: bytes = b""


Transport = Callable[[str, dict[str, str], float], Response]


def urllib_transport(url: str, headers: dict[str, str], timeout: float) -> Response:
    """The real transport: one GET to the YouTube Data API. Refuses any other host or path."""
    if not url.startswith(API_BASE + "/"):
        raise ValueError("refusing a URL outside the YouTube Data API")
    req = urllib.request.Request(url, headers=headers, method="GET")  # noqa: S310 - fixed https host, checked above
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:  # noqa: S310
            return Response(r.status, r.read())
    except urllib.error.HTTPError as e:
        return Response(e.code, e.read() or b"")
    except (urllib.error.URLError, TimeoutError, OSError):
        return Response(0)


def _reason(body: bytes) -> str:
    """The API's error reason word (quotaExceeded, ...), or ''. Nothing else from the body is used."""
    try:
        errors = json.loads(body.decode("utf-8", "replace")).get("error", {}).get("errors") or [{}]
        reason = str(errors[0].get("reason", ""))
    except (ValueError, AttributeError, IndexError, TypeError):
        return ""
    return reason if re.fullmatch(r"[A-Za-z]{1,40}", reason) else ""


# Budget ------------------------------------------------------------------------------------------


def quota_day(now: datetime) -> date:
    return now.astimezone(QUOTA_TZ).date()


@dataclass
class Budget:
    """search.list calls and videos.list units, per run and per Pacific day. Charged before a call."""

    search_today: int = 0
    units_today: int = 0
    search_per_run: int = SEARCH_PER_RUN
    units_per_run: int = UNITS_PER_RUN
    search_per_day: int = SEARCH_PER_DAY
    units_per_day: int = UNITS_PER_DAY
    record: Callable[[str, int], None] | None = None  # writes the call to the ledger first
    search_run: int = 0
    units_run: int = 0

    def can(self, method: str) -> bool:
        if method == "search.list":
            return self.search_run < self.search_per_run and self.search_today < self.search_per_day
        return self.units_run < self.units_per_run and self.units_today < self.units_per_day

    def charge(self, method: str) -> None:
        if not self.can(method):
            raise BudgetSpent(f"budget for {method} used up")
        if self.record is not None:
            self.record(method, 1)
        if method == "search.list":
            self.search_run += 1
            self.search_today += 1
        else:
            self.units_run += 1
            self.units_today += 1


# Client ------------------------------------------------------------------------------------------


@dataclass
class Client:
    key: str
    transport: Transport
    budget: Budget
    sleep: Callable[[float], None] = time.sleep
    pause_s: float = PAUSE_S
    calls: int = 0

    def _get(self, method: str, path: str, params: dict[str, str]) -> dict:
        if "key" in params:
            raise ValueError("the API key goes in a header, never in the URL")
        url = f"{API_BASE}/{path}?{urllib.parse.urlencode(params)}"
        for attempt in range(RETRIES + 1):
            if self.calls:
                self.sleep(self.pause_s)
            self.budget.charge(method)
            self.calls += 1
            resp = self.transport(url, {"X-goog-api-key": self.key, "Accept": "application/json"}, TIMEOUT_S)
            if resp.status == 200:
                try:
                    return json.loads(resp.body.decode("utf-8"))
                except ValueError as exc:
                    raise Stop(f"{method}: the API sent something that is not JSON; stopping.") from exc
            reason = _reason(resp.body)
            if resp.status in (401, 403) or reason in ("quotaExceeded", "dailyLimitExceeded"):
                raise Stop(f"{method}: YouTube answered {resp.status} {reason or ''}".rstrip() + "; stopping the run.")
            if resp.status in (0, 429) or resp.status >= 500:
                if attempt == RETRIES:
                    raise Stop(f"{method}: YouTube answered {resp.status} {RETRIES + 1} times; stopping the run.")
                self.sleep(BACKOFF_S * 2**attempt)
                continue
            raise Stop(f"{method}: YouTube answered {resp.status} {reason or ''}".rstrip() + "; stopping the run.")
        raise AssertionError("unreachable")

    def search(self, query: str, published_after: datetime) -> list[tuple[str, str]]:
        """(video id, title) pairs for one query. The titles must not leave the caller."""
        data = self._get("search.list", "search", {
            "part": "snippet", "q": query, "type": "video", "maxResults": str(MAX_RESULTS), "regionCode": REGION,
            "publishedAfter": published_after.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "fields": SEARCH_FIELDS,
        })
        out = []
        for it in data.get("items") or []:
            vid = ((it or {}).get("id") or {}).get("videoId")
            title = ((it or {}).get("snippet") or {}).get("title")
            if isinstance(vid, str) and re.fullmatch(r"[A-Za-z0-9_-]{6,20}", vid) and isinstance(title, str):
                out.append((vid, title))
        return out

    def view_counts(self, ids: list[str]) -> dict[str, int]:
        if not ids:
            return {}
        data = self._get("videos.list", "videos", {
            "part": "statistics", "id": ",".join(ids[:50]), "maxResults": str(MAX_RESULTS), "fields": VIDEO_FIELDS,
        })
        out = {}
        for it in data.get("items") or []:
            vid = (it or {}).get("id")
            raw = ((it or {}).get("statistics") or {}).get("viewCount")
            if isinstance(vid, str) and vid in ids and isinstance(raw, str | int) and str(raw).isdigit():
                out[vid] = int(raw)
        return out


# Items and picking -------------------------------------------------------------------------------


@dataclass(frozen=True)
class Item:
    kind: str  # place | event
    id: str
    name: str
    category: str
    lat: float | None
    lng: float | None
    listing_status: str = "live"
    status: str = "open"
    starts_at: datetime | None = None  # events
    last_read: datetime | None = None  # newest count row of this source
    removed: bool = False
    held: bool = False  # under an open or closed takedown
    opted_out: bool = False  # blocked in any list: this source's, buzz, venue, place id, organiser
    performers: tuple[str, ...] = field(default=())
    venue: str = ""  # events: the name of the place the event is held at, when known


def looks_like_person(name: str, performers: Iterable[str] = ()) -> bool:
    """True when the name is, or cannot be told apart from, a person's name. Such items are not searched."""
    words = normalise(name).split()
    if not words:
        return True
    for p in performers:
        pw = normalise(p).split()
        if pw and _find(words, pw) is not None:
            return True
    # Event words (live, concert, party ...) never count as venue evidence.
    has_venue_word = any(w in VENUE_WORDS and w not in EVENT_WORDS for w in words) or any(w.isdigit() for w in words)
    if not has_venue_word and any(w in PERSON_WORDS for w in words):
        return True
    # "Wanjiku's", "Otieno s": a possessive with no venue word reads as a person's name.
    return not has_venue_word and bool(re.search(r"[a-z]'s\b", name.lower()))


# Joining words of a title ("Jazz Night at Kifaru Lounge"): never part of a name.
CONNECTOR_WORDS = frozenset({"at", "in", "on", "by", "with", "presents", "feat", "ft", "x", "from"})


def event_is_only_its_venue(title: str, venue: str = "") -> bool:
    """True when an event may be searched: it has a known venue, the venue's name is not a person's,
    and the title, once the venue name, event words, activity words, filler words and joining words
    are taken out, has nothing left. Anything left could be a person's name ("Nviiri Live at
    Carnivore", "DJ Kalonje Live at Kiza Lounge"), so the event is skipped. A place word alone
    is not enough, and a venue word never clears a person word."""
    v = normalise(venue).split()
    if not v or set(v) <= FILLER_WORDS | EVENT_WORDS or looks_like_person(venue):
        return False
    words = normalise(title).split()
    span = _find_name(words, v)
    if span is None:
        return False
    rest = words[:span[0]] + words[span[1]:]
    ignore = EVENT_WORDS | ACTIVITY_WORDS | FILLER_WORDS | CONNECTOR_WORDS
    return all(w in ignore for w in rest)


def why_not(item: Item, bbox: BBox, now: datetime) -> str | None:
    """Why an item is not searched, or None when it may be."""
    if item.removed or item.listing_status != "live":
        return "not live"
    if item.held:
        return "takedown"
    if item.opted_out:
        return "opted out"
    if item.lat is None or item.lng is None or not bbox.contains(item.lng, item.lat):
        return "outside the area"
    if item.kind == "place":
        if item.status == "closed_permanently":
            return "closed"
        if item.category not in GOING_OUT:
            return "not a going-out place"
    elif item.kind == "event":
        if item.status in ("cancelled", "postponed"):
            return "cancelled"
        if item.starts_at is None or not now <= item.starts_at < now + timedelta(days=EVENT_DAYS):
            return "not upcoming"
        # The title is searched, so it must be the venue and nothing else. The venue name itself
        # has passed the person check; the title has nothing left that could be a name.
        if not event_is_only_its_venue(item.name, item.venue):
            return "event title names no place"
        if any(_find(normalise(item.name).split(), normalise(p).split()) for p in item.performers):
            return "could be a person's name"
        return None
    else:
        return "unknown kind"
    if looks_like_person(item.name, item.performers):
        return "could be a person's name"
    return None


def skip_reasons(items: Iterable[Item], bbox: BBox, now: datetime) -> dict[str, int]:
    """How many candidates were skipped, by reason. Counts only: no name reaches a log."""
    out: dict[str, int] = {}
    for i in items:
        r = why_not(i, bbox, now)
        if r is not None:
            out[r] = out.get(r, 0) + 1
    return out


_NEVER = datetime(1970, 1, 1, tzinfo=UTC)


def pick(items: Iterable[Item], bbox: BBox, limit: int, now: datetime) -> list[Item]:
    """The items one run reads. Upcoming events first, soonest first; then places not read for
    longest, never read first. Ties by id, so a rerun picks the same items."""
    ok = [i for i in items if why_not(i, bbox, now) is None]
    events = sorted((i for i in ok if i.kind == "event"), key=lambda i: (i.starts_at, i.id))
    places = sorted((i for i in ok if i.kind == "place"),
                    key=lambda i: (i.last_read is not None, i.last_read or _NEVER, i.id))
    return (events + places)[: max(limit, 0)]


# Matching ----------------------------------------------------------------------------------------


def _find(hay: list[str], needle: list[str]) -> tuple[int, int] | None:
    """(start, end) in `hay` of the words of `needle`, in order, side by side; spaces may differ
    ("k1 klubhouse" finds "k1klubhouse" and "k 1 klubhouse")."""
    target = "".join(needle)
    if not target:
        return None
    for i in range(len(hay)):
        joined = ""
        for j in range(i, len(hay)):
            joined += hay[j]
            if joined == target:
                return i, j + 1
            if len(joined) >= len(target) or not target.startswith(joined):
                break
    return None


def _core(words: list[str]) -> list[str]:
    core = [w for w in words if w not in GENERIC]
    return core or words


def _find_name(t: list[str], n: list[str]) -> tuple[int, int] | None:
    """The whole name in the title; else its distinctive words in order with only generic words
    between them ("Kifaru Jazz Night" finds "Kifaru Lounge Jazz Night")."""
    span = _find(t, n)
    core = _core(n)
    if span is not None or core == n:
        return span
    keep = [i for i, w in enumerate(t) if w not in GENERIC]
    found = _find([t[i] for i in keep], core)
    if found is None:
        return None
    return keep[found[0]], keep[found[1] - 1] + 1


def title_names_item(title: str, name: str, place_words: Iterable[str]) -> bool:
    """True only on real evidence that the title names this place or event (match.py's rules):
    every distinctive word of the name, in order, with nothing but generic words between them; a
    different type word straight after it fails ("Sky Restaurant" is not "Sky Bar"); a one-word or
    all-generic name also needs an area or city word elsewhere in the title."""
    t = normalise(title).split()
    n = normalise(name).split()
    if not t or not n:
        return False
    core = _core(n)
    span = _find_name(t, n)
    if span is None:
        return False
    start, end = span
    own = type_words(name)
    if own and end < len(t):
        after = type_words(t[end])
        if after and not after & own:
            return False
    all_generic = all(w in GENERIC for w in n)
    if len(core) == 1 or all_generic:
        rest = t[:start] + t[end:]
        wanted = [w for w in (normalise(p).split() for p in place_words) if w and not set(w) <= set(core)]
        if not any(_find(rest, w) is not None for w in wanted):
            return False
    return True


def build_query(item: Item, city: str) -> str:
    words = normalise(item.name)
    q = item.name.strip() if city in words.split() else f"{item.name.strip()} {city}"
    return q[:200]


# Counting ----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class CountRow:
    kind: str
    item_id: str
    day: date
    source_id: str
    video_count: int
    view_total: int
    query: str
    api_method: str
    fetched_at: datetime
    expires_at: datetime


def shape_row(item: Item, source_id: str, query: str, views: dict[str, int], searched_only: bool,
              fetched_at: datetime) -> CountRow:
    """One row from the matched videos' view counts. Ids and titles are not kept."""
    return CountRow(
        kind=item.kind, item_id=item.id, day=fetched_at.astimezone(CITY_TZ).date(), source_id=source_id,
        video_count=len(views), view_total=sum(views.values()), query=query,
        api_method="search.list" if searched_only else "search.list+videos.list",
        fetched_at=fetched_at, expires_at=fetched_at + timedelta(days=KEEP_DAYS),
    )


def count_item(client: Client, item: Item, source_id: str, city: str, place_words: Iterable[str],
               now: datetime) -> CountRow:
    query = build_query(item, city)
    found = client.search(query, now - timedelta(days=WINDOW_DAYS))
    ids = [vid for vid, title in found if title_names_item(title, item.name, place_words)]
    del found  # titles stay in memory only for the match above
    ids = list(dict.fromkeys(ids))
    views: dict[str, int] = {}
    if ids:
        got = client.view_counts(ids)
        views = {vid: got[vid] for vid in ids if vid in got}  # a video gone since the search is not counted
    return shape_row(item, source_id, query, views, not ids, now)


# Database (see youtube_db.py) --------------------------------------------------------------------


@dataclass(frozen=True)
class SourceState:
    id: str
    paused: bool
    opted_out: bool


class Db(Protocol):
    def ensure_source(self) -> SourceState: ...
    def delete_expired(self, now: datetime) -> int: ...
    def delete_blocked(self) -> int: ...
    def place_words(self, area: str) -> list[str]: ...
    def candidates(self, bbox: BBox, now: datetime, cap: int) -> list[Item]: ...
    def calls_today(self, day: date) -> tuple[int, int]: ...
    def record_call(self, day: date, method: str, units: int) -> None: ...
    def save(self, rows: list[CountRow]) -> int: ...
    def commit(self) -> None: ...
    def takedown(self, kind: str, item_id: str, request_id: str | None) -> int: ...
    def status(self, day: date) -> dict: ...


# Commands ----------------------------------------------------------------------------------------


def waiting_on(src: SourceState, env: dict[str, str]) -> str | None:
    """What the job waits on before it may make any request, or None."""
    if VERDICT != "allowed":
        return (f"Waiting on YouTube's terms: verdict '{VERDICT}' (read {VERDICT_CHECKED}): {VERDICT_WHY}. "
                "See services/ingest/YOUTUBE.md; the choice is Nilay's.")
    if src.opted_out:
        return f"Waiting: source {SOURCE_KEY} is opted out."
    if src.paused:
        return f"Waiting on the switch: source {SOURCE_KEY} is paused (Nilay unpauses it)."
    if not (env.get(KEY_VAR) or "").strip():
        return f"Waiting on a key: {KEY_VAR} is not set (Nilay makes it; see YOUTUBE.md)."
    return None


def cmd_run(db: Db, *, area: str, limit: int, dry_run: bool, env: dict[str, str], transport: Transport,
            sleep: Callable[[float], None], now: datetime, log: Callable[[str], None]) -> int:
    bbox = AREAS[area]
    src = db.ensure_source()
    gone = db.delete_expired(now)
    # Counts of items removed, held or opted out in any list go on every run, whatever the verdict.
    blocked = db.delete_blocked()
    db.commit()
    log(f"Expired rows deleted: {gone}. Rows of removed, held or opted-out items deleted: {blocked}.")
    limit = max(0, min(limit, SEARCH_PER_RUN))
    wait = waiting_on(src, env)
    if dry_run:
        cands = db.candidates(bbox, now, limit * 5)
        items = pick(cands, bbox, limit, now)
        _log_skips(cands, bbox, now, log)
        log(f"Dry run: no request, no count written. Would read {len(items)} items.")
        for it in items:
            log(f"  {it.kind} {it.id}: {build_query(it, area)}")
        if wait:
            log(wait)
        return EXIT_OK
    if wait:
        log(wait)
        return EXIT_OK

    key = env[KEY_VAR].strip()
    day = quota_day(now)
    s_today, u_today = db.calls_today(day)
    budget = Budget(search_today=s_today, units_today=u_today,
                    record=lambda method, units: db.record_call(day, method, units))
    client = Client(key=key, transport=transport, budget=budget, sleep=sleep)
    cands = db.candidates(bbox, now, limit * 5)
    items = pick(cands, bbox, limit, now)
    _log_skips(cands, bbox, now, log)
    place_words = db.place_words(area)
    rows: list[CountRow] = []
    stopped: Stop | None = None
    for it in items:
        try:
            rows.append(count_item(client, it, src.id, area, place_words, now))
        except BudgetSpent:
            log("Budget used up for this run or today; the rest waits for the next run.")
            break
        except Stop as e:
            stopped = e
            break
    db.commit()  # the call ledger
    try:
        written = db.save(rows)
    except SourceStopped as e:
        log(f"{e} Nothing was stored.")
        return EXIT_OK
    db.commit()
    log(f"Read {len(rows)} of {len(items)} items with {client.calls} requests; {written} rows written or updated.")
    if stopped is not None:
        log(_scrub(str(stopped), key))
        return EXIT_STOPPED
    return EXIT_OK


def _log_skips(cands: list[Item], bbox: BBox, now: datetime, log: Callable[[str], None]) -> None:
    for reason, n in sorted(skip_reasons(cands, bbox, now).items()):
        log(f"Skipped {n} candidates: {reason}.")


def _scrub(text: str, key: str) -> str:
    return text.replace(key, "[key]") if key else text


def _uuid(v: str) -> str:
    if not re.fullmatch(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}", v):
        raise argparse.ArgumentTypeError("not a uuid")
    return v.lower()


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m tonightly_ingest.youtube")
    sub = p.add_subparsers(dest="command", required=True)
    r = sub.add_parser("run", help="Read trend counts for an area (no request unless allowed, on and keyed)")
    r.add_argument("--area", choices=sorted(AREAS), default="nairobi")
    r.add_argument("--limit", type=int, default=SEARCH_PER_RUN, help=f"items this run (at most {SEARCH_PER_RUN})")
    r.add_argument("--dry-run", action="store_true", help="show the items and queries; no request, no count")
    t = sub.add_parser("takedown", help="Delete an item's counts and never read it again")
    g = t.add_mutually_exclusive_group(required=True)
    g.add_argument("--place", type=_uuid)
    g.add_argument("--event", type=_uuid)
    t.add_argument("--request", type=_uuid, help="the takedown request id")
    sub.add_parser("status", help="Verdict, switch, key (set or not), budget and rows")
    return p


def main(argv: list[str] | None = None, *, env: dict[str, str] | None = None, transport: Transport | None = None,
         sleep: Callable[[float], None] = time.sleep, now: datetime | None = None,
         connect: Callable[[], Db] | None = None, log: Callable[[str], None] = print) -> int:
    args = parser().parse_args(argv)
    env = dict(os.environ) if env is None else env
    now = now or datetime.now(UTC)
    if connect is None:
        from . import youtube_db

        def connect() -> Db:
            return youtube_db.connect(env.get("DATABASE_URL", ""))
    db = connect()
    if args.command == "run":
        return cmd_run(db, area=args.area, limit=args.limit, dry_run=args.dry_run, env=env,
                       transport=transport or urllib_transport, sleep=sleep, now=now, log=log)
    if args.command == "takedown":
        kind, item = ("place", args.place) if args.place else ("event", args.event)
        n = db.takedown(kind, item, args.request)
        db.commit()
        log(f"Taken down: {kind} {item}. {n} rows deleted; no later run reads it.")
        return EXIT_OK
    st = db.status(quota_day(now))
    log(f"Verdict: {VERDICT} (read {VERDICT_CHECKED}). Source {SOURCE_KEY}: {st.get('source', 'not created yet')}.")
    log(f"Key {KEY_VAR}: {'set' if (env.get(KEY_VAR) or '').strip() else 'not set'}.")
    log(f"Today (Pacific): {st.get('search', 0)}/{SEARCH_PER_DAY} searches, "
        f"{st.get('units', 0)}/{UNITS_PER_DAY} units.")
    log(f"Rows: {st.get('rows', 0)}; next expiry: {st.get('next_expiry') or 'none'}; opt-outs: {st.get('optouts', 0)}.")
    return EXIT_OK


if __name__ == "__main__":
    # Run the imported module, not this __main__ copy, so youtube_db and this code share one set of
    # classes (SourceStopped) and one VERDICT.
    from tonightly_ingest.youtube import main as _main

    sys.exit(_main())
