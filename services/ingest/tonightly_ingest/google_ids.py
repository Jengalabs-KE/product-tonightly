"""Google place IDs for our going-out places: the ID and nothing else.

Google's terms let us keep a Places API place ID with no time limit; names, addresses, ratings,
reviews and photos may not be kept, and coordinates only for 30 days (we keep none). So this step
asks for the ID alone (field mask `places.id`), stores it in `place_external_ids` (system `google`),
and never shows anything from Google on our map.

One Text Search call per place: the place's name, biased tightly to the place's own point. The ID is
taken only when exactly one result comes back; none or several, and the place is left alone.

Never a charge (task pdgpl, plan/19 row 2.1). Google bills Text Search at the dearest SKU among the
fields asked for. Asked for `places.id` alone, a call falls under "Text Search Essentials (IDs Only)",
which Google lists at no charge with no monthly cap (Places SKU details, checked 9 Dec 2026). Any other
field moves the call to a paid SKU. So:
- Every call is checked before it is sent: the fixed Text Search URL and the field mask exactly
  `places.id`. Anything else is refused and nothing is sent (`check_free_request`).
- A reply that carries any field beyond `id` means the mask was not honoured: the run stops and
  nothing from that reply is kept.
- A monthly cap (DEFAULT_MONTHLY_CAP) stops the run as a second guard, in case Google's prices change.

Safety:
- The key is read from GOOGLE_PLACES_API_KEY and never printed. No key: no call is made. Takedown
  removals (a place under a hold, an opted-out source) still run first, with or without a key.
- One run at a time: the usage file is locked for the whole run. Each call is counted and saved to disk
  before it is sent, so a crash or a failed save can never lose a call. A corrupt usage file stops the run.
- The key and its billing account are Nilay's (decision D2). There is a per-run `--limit`, a daily cap
  and the monthly cap, counted in a small file in the data folder.
- A 429 (quota) or 403 (key or billing problem) stops the run at once.
- Off by default: the command uses the key only when INGEST_GOOGLE_IDS is `on` as well. A paused or
  opted-out `google` source makes no call. An opted-out source has every stored Google ID removed.
  (The source row itself is not paused by default: the API's "reviews on Google Maps" link needs it.)
- Takedown: a place under a takedown hold loses its Google ID at the start of every run, and
  `forget` removes one place's ID or all of them.
- A place tried with no single answer is not asked about again for RETRY_DAYS.
"""

from __future__ import annotations

import fcntl
import json
import os
import urllib.error
import urllib.request
from collections.abc import Callable, Iterable
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

from .categories import CATEGORIES

SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
FIELD_MASK = "places.id"  # the ID only: nothing else comes back, so nothing else can be kept
BIAS_RADIUS_M = 100.0  # tight: the same venue, not one down the road
DEFAULT_LIMIT = 50
DEFAULT_DAILY_CAP = 200
DEFAULT_MONTHLY_CAP = 5000  # IDs-only calls are free with no cap today; this stops us if that changes
RETRY_DAYS = 90
KEY_ENV = "GOOGLE_PLACES_API_KEY"
SWITCH_ENV = "INGEST_GOOGLE_IDS"  # the job is off unless this is "on"
NO_KEY = (f"No Google key in use: the job is off unless {KEY_ENV} and {SWITCH_ENV}=on are both set. "
          "Billing and the key are Nilay's to set up. No call was made.")
NO_KEY_NO_DB = NO_KEY + " Takedown removals could not run: DATABASE_URL is not set."
BUSY = "Another google-ids run is in progress (the usage file is locked). No call was made."


class PaidCallRefused(Exception):
    """A call that could be billed: refused before anything is sent."""


def check_free_request(url: str, headers: dict) -> None:
    """Only the IDs-only Text Search call may leave this module. Raises before any other call."""
    if url != SEARCH_URL:
        raise PaidCallRefused("refused: only the Text Search URL may be called")
    if headers.get("X-Goog-FieldMask") != FIELD_MASK:
        raise PaidCallRefused(f"refused: the field mask must be exactly {FIELD_MASK!r} (any other field is billed)")


def extra_fields(payload: dict) -> list[str]:
    """Fields in a reply beyond the place ID. Any at all means the call may have been billed."""
    extra = {k for k in payload if k not in ("places", "nextPageToken")}
    for p in payload.get("places") or []:
        extra |= set(p) - {"id"} if isinstance(p, dict) else {"<not an object>"}
    return sorted(extra)


# (status, parsed JSON body). Tests pass a fake; the real one posts with urllib.
Transport = Callable[[str, dict, dict], tuple[int, dict]]


@dataclass(frozen=True)
class Target:
    place_id: str
    name: str
    lat: float
    lng: float


@dataclass
class Report:
    targets: int = 0  # places that could be asked about this run
    calls: int = 0  # Text Search calls made
    found: int = 0  # exactly one result: ID kept
    none: int = 0  # no result: left alone
    several: int = 0  # more than one result: left alone
    failed: int = 0  # a call that failed for another reason
    stopped: str = ""  # why the run stopped early, if it did
    alert: bool = False  # stopped for a reason a person must look at (key, billing, a reply with extra fields)
    ids: dict[str, str] = field(default_factory=dict)  # place id -> Google place ID
    answered: list[str] = field(default_factory=list)  # place ids Google gave an answer for (200)

    def counts(self) -> dict[str, int]:
        return {k: v for k, v in self.__dict__.items() if isinstance(v, int) and not isinstance(v, bool)}


def request_body(t: Target) -> dict:
    return {
        "textQuery": t.name,
        "pageSize": 2,  # two are enough to tell "exactly one" from "several"
        "locationBias": {"circle": {"center": {"latitude": t.lat, "longitude": t.lng}, "radius": BIAS_RADIUS_M}},
    }


def urllib_transport(url: str, body: dict, headers: dict) -> tuple[int, dict]:
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers=headers, method="POST")  # noqa: S310
    try:
        with urllib.request.urlopen(req, timeout=30) as res:  # noqa: S310 (fixed Google URL)
            return res.status, json.loads(res.read() or b"{}")
    except urllib.error.HTTPError as exc:
        try:
            payload = json.loads(exc.read() or b"{}")
        except ValueError:
            payload = {}
        return exc.code, payload


def _clean(text: str, key: str) -> str:
    """Error text with the key taken out, in case a server ever echoes it."""
    return text.replace(key, "[key]") if key else text


def find_ids(targets: Iterable[Target], *, key: str, transport: Transport, limit: int, calls_left: int,
             cap_name: str = "daily cap", url: str = SEARCH_URL, field_mask: str = FIELD_MASK,
             before_call: Callable[[], None] | None = None) -> Report:
    """Ask once per target, up to `limit` calls and `calls_left` under the cap. No database.
    `url` and `field_mask` exist only so tests can prove a billable call is refused.
    `before_call` runs just before each call is sent (the caller counts and saves it there)."""
    report = Report()
    targets = list(targets)
    report.targets = len(targets)
    headers = {"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": field_mask}
    for t in targets:
        if report.calls >= limit:
            report.stopped = f"reached the run limit of {limit} calls"
            break
        if report.calls >= calls_left:
            report.stopped = f"reached the {cap_name}"
            break
        try:
            check_free_request(url, headers)
        except PaidCallRefused as exc:
            report.stopped, report.alert = str(exc), True
            break
        report.calls += 1  # counted before it is sent: a call that fails still counts against the caps
        if before_call:
            before_call()
        try:
            status, payload = transport(url, request_body(t), headers)
        except Exception as exc:  # network trouble: stop, do not hammer
            report.stopped, report.alert = _clean(f"the call failed: {type(exc).__name__}", key), True
            break
        if status in (429, 403):
            what = "quota reached (429)" if status == 429 else "refused (403): check the key and billing"
            report.stopped, report.alert = f"Google {what}; stopped", status == 403
            break
        if status != 200:
            report.failed += 1
            continue
        extra = extra_fields(payload if isinstance(payload, dict) else {})
        if extra:
            report.stopped = (f"the reply carried more than the place ID ({', '.join(extra[:5])}), so the call may "
                              "have been billed; stopped and kept nothing from it")
            report.alert = True
            break
        report.answered.append(t.place_id)
        places = [p for p in (payload.get("places") or []) if isinstance(p, dict) and p.get("id")]
        if len(places) == 1:
            report.ids[t.place_id] = str(places[0]["id"])
            report.found += 1
        elif places:
            report.several += 1
        else:
            report.none += 1
    return report


# The per-day count and the "tried" list live in the data folder: no schema change needed. -------


class UsageFileError(Exception):
    """The usage file cannot be read: the run stops, the file is left as it is."""


class UsageBusy(Exception):
    """Another run holds the usage file."""


class Usage:
    def __init__(self, path: Path):
        self.path = Path(path)
        self._lock = None
        self.corrupt = False
        self.data: dict = {}
        self._load()

    def _load(self) -> None:
        """Read the file. A file that cannot be read is never reset: `corrupt` is set and `acquire` refuses."""
        self.corrupt = False
        try:
            data = json.loads(self.path.read_text()) if self.path.exists() else {}
            if not isinstance(data, dict) or not all(isinstance(data.get(k, {}), dict)
                                                     for k in ("calls", "months", "tried")):
                raise ValueError("not a usage file")
            if not (all(isinstance(n, int) for k in ("calls", "months") for n in data.get(k, {}).values())
                    and all(isinstance(d, str) for d in data.get("tried", {}).values())):
                raise ValueError("a count or a date in the usage file is not one")
        except (ValueError, OSError):
            self.corrupt, data = True, {}
        self.data = data
        self.data.setdefault("calls", {})
        self.data.setdefault("months", {})
        self.data.setdefault("tried", {})

    def acquire(self) -> None:
        """Take the exclusive lock for the whole run, then read the counts. Raises UsageBusy when another
        run holds it, UsageFileError when the file is corrupt or its folder cannot be used (nothing is changed)."""
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            handle = open(self.path.with_suffix(".lock"), "a")  # noqa: SIM115 (held until release)
        except OSError as exc:
            raise UsageFileError(f"The usage file {self.path} cannot be locked ({type(exc).__name__}). "
                                 "No call was made.") from None
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError:
            handle.close()
            raise UsageBusy from None
        self._lock = handle
        self._load()  # read after the lock is taken: the counts are current
        if self.corrupt:
            self.release()
            raise UsageFileError(f"The usage file {self.path} cannot be read (it is damaged). No call was made "
                                 "and the file was left as it is. A person must fix or remove it.")

    def release(self) -> None:
        if self._lock is not None:
            self._lock.close()  # closing drops the lock
            self._lock = None

    def calls_on(self, day: date) -> int:
        return int(self.data["calls"].get(day.isoformat(), 0))

    def calls_in_month(self, day: date) -> int:
        return int(self.data["months"].get(day.strftime("%Y-%m"), 0))

    def add_calls(self, day: date, n: int) -> None:
        month = day.strftime("%Y-%m")
        self.data["months"] = {month: self.calls_in_month(day) + n}  # only this month's count is kept
        self.data["calls"] = {day.isoformat(): self.calls_on(day) + n}  # only today's count is kept

    def recently_tried(self, now: datetime) -> set[str]:
        cutoff = (now - timedelta(days=RETRY_DAYS)).date().isoformat()
        return {pid for pid, day in self.data["tried"].items() if day >= cutoff}

    def mark_tried(self, place_ids: Iterable[str], now: datetime) -> None:
        cutoff = (now - timedelta(days=RETRY_DAYS)).date().isoformat()
        tried = {pid: day for pid, day in self.data["tried"].items() if day >= cutoff}
        tried.update({pid: now.date().isoformat() for pid in place_ids})
        self.data["tried"] = tried

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".part")
        tmp.write_text(json.dumps(self.data, sort_keys=True))
        tmp.replace(self.path)


# Database ----------------------------------------------------------------------------------------

TARGETS_SQL = """
SELECT p.id::text, p.name, extensions.st_y(p.location::extensions.geometry),
       extensions.st_x(p.location::extensions.geometry)
FROM public.places p
WHERE p.listing_status = 'live' AND p.status <> 'closed_permanently'
  AND p.category = ANY(%(categories)s)
  AND private.admin_takedown_hold('places', p.id) IS NULL
  AND NOT EXISTS (SELECT 1 FROM public.place_external_ids e WHERE e.place_id = p.id AND e.system = 'google')
  AND NOT (p.id::text = ANY(%(skip)s))
ORDER BY p.id
LIMIT %(limit)s
"""

# The ID only. If another place already holds it, it stays there: two places with one Google ID is a
# possible duplicate for the dedupe step, not something to move here.
STORE_ID = """
INSERT INTO public.place_external_ids (place_id, system, external_id) VALUES (%(place_id)s, 'google', %(gid)s)
ON CONFLICT (system, external_id) DO NOTHING
"""


def source_off(conn) -> bool:
    with conn.cursor() as cur:
        cur.execute("SELECT paused OR opted_out FROM public.sources WHERE key = 'google'")
        row = cur.fetchone()
    return row is None or bool(row[0])


def source_opted_out(conn) -> bool:
    with conn.cursor() as cur:
        cur.execute("SELECT opted_out FROM public.sources WHERE key = 'google'")
        row = cur.fetchone()
    return bool(row and row[0])


FORGET_ALL = "DELETE FROM public.place_external_ids WHERE system = 'google'"
FORGET_ONE = "DELETE FROM public.place_external_ids WHERE system = 'google' AND place_id = %(place_id)s::uuid"
PURGE_HELD = """
DELETE FROM public.place_external_ids e
WHERE e.system = 'google' AND private.admin_takedown_hold('places', e.place_id) IS NOT NULL
"""


def forget(conn, place_id: str | None = None) -> int:
    """Takedown: remove one place's Google ID, or every Google ID. Returns how many were removed."""
    with conn.cursor() as cur:
        if place_id:
            cur.execute(FORGET_ONE, {"place_id": place_id})
        else:
            cur.execute(FORGET_ALL)
        return cur.rowcount


def purge_held(conn) -> int:
    """Places under a takedown hold keep no Google ID."""
    with conn.cursor() as cur:
        cur.execute(PURGE_HELD)
        return cur.rowcount


def targets(conn, limit: int, skip: Iterable[str] = ()) -> list[Target]:
    with conn.cursor() as cur:
        cur.execute(TARGETS_SQL, {"categories": list(CATEGORIES), "skip": list(skip), "limit": limit})
        return [Target(*row) for row in cur.fetchall()]


def store_ids(conn, ids: dict[str, str]) -> int:
    stored = 0
    with conn.cursor() as cur:
        for place_id, gid in ids.items():
            cur.execute(STORE_ID, {"place_id": place_id, "gid": gid})
            stored += cur.rowcount
    return stored


@dataclass
class RunResult:
    message: str
    report: Report | None = None
    stored: int = 0
    removed: int = 0  # Google IDs removed (opted-out source, or places under a takedown hold)
    alert: bool = False  # a person must look: the job exits non-zero


OFF = ("The 'google' source is paused or missing (it is off by default; an admin turns it on). "
       "Nothing was done.")


def _removed_note(removed: int) -> str:
    return f" Removed {removed} Google IDs (takedown or opt-out)." if removed else ""


def run(conn, *, key: str | None, transport: Transport = urllib_transport, usage: Usage,
        limit: int = DEFAULT_LIMIT, daily_cap: int = DEFAULT_DAILY_CAP, monthly_cap: int = DEFAULT_MONTHLY_CAP,
        now: datetime | None = None, dry_run: bool = False,
        commit: Callable[[], None] | None = None) -> RunResult:
    """Find and store Google IDs for up to `limit` places, within the day's and the month's caps.
    Takedown removals come first and need no key and no running source; `commit` saves them at once, so a
    later failure does not bring the IDs back. A dry run removes nothing."""
    opted_out = source_opted_out(conn)
    removed = 0
    if not dry_run:
        removed = forget(conn) if opted_out else purge_held(conn)  # forget covers the held places too
        if removed and commit:
            commit()
    if opted_out:
        return RunResult(f"The 'google' source is opted out: removed {removed} stored Google IDs. No calls made.",
                         removed=removed)
    if not key:
        return RunResult(NO_KEY + _removed_note(removed), removed=removed)
    if source_off(conn):
        return RunResult(OFF + _removed_note(removed), removed=removed)
    try:
        usage.acquire()
    except UsageBusy:
        return RunResult(BUSY + _removed_note(removed), removed=removed)
    except UsageFileError as exc:
        return RunResult(str(exc) + _removed_note(removed), removed=removed, alert=True)
    try:
        return _run_locked(conn, key, transport, usage, limit, daily_cap, monthly_cap,
                           now or datetime.now(UTC), dry_run, removed)
    finally:
        usage.release()


def _run_locked(conn, key, transport, usage, limit, daily_cap, monthly_cap, now, dry_run, removed) -> RunResult:
    day_left = max(0, daily_cap - usage.calls_on(now.date()))
    month_left = max(0, monthly_cap - usage.calls_in_month(now.date()))
    if month_left == 0:
        return RunResult(f"The monthly cap of {monthly_cap} calls is used up for {now:%Y-%m}. Nothing was done."
                         + _removed_note(removed), removed=removed)
    if day_left == 0:
        return RunResult(f"The daily cap of {daily_cap} calls is used up for {now.date()}. Nothing was done."
                         + _removed_note(removed), removed=removed)
    calls_left, cap_name = (month_left, "monthly cap") if month_left < day_left else (day_left, "daily cap")
    todo = targets(conn, min(limit, calls_left), usage.recently_tried(now))
    if dry_run:
        return RunResult(f"Dry run: {len(todo)} places would be asked about (no calls made).",
                         Report(targets=len(todo)))

    def count_call() -> None:  # on disk before the call is sent
        usage.add_calls(now.date(), 1)
        usage.save()

    report = find_ids(todo, key=key, transport=transport, limit=limit, calls_left=calls_left, cap_name=cap_name,
                      before_call=count_call)
    if not report.stopped and calls_left < limit and report.calls >= calls_left:
        report.stopped = f"reached the {cap_name}"  # the targets were cut to the cap, so say which cap
    try:
        stored = store_ids(conn, report.ids)
    finally:  # the calls are already counted; what was answered with no ID is not asked again for a while
        usage.mark_tried([pid for pid in report.answered if pid not in report.ids], now)
        usage.save()
    message = f"Asked about {report.calls} places; kept {stored} Google IDs (the ID only)."
    if removed:
        message += f" Removed {removed} Google IDs of places under a takedown hold."
    if report.stopped:
        message += f" Stopped: {report.stopped}."
    return RunResult(message, report, stored, removed, report.alert)


def key_from_env() -> str | None:
    if os.environ.get(SWITCH_ENV) != "on":
        return None
    return os.environ.get(KEY_ENV) or None
