"""Google place IDs for our going-out places: the ID and nothing else.

Google's terms let us keep a Places API place ID with no time limit; names, addresses, ratings,
reviews and photos may not be kept, and coordinates only for 30 days (we keep none). So this step
asks for the ID alone (field mask `places.id`), stores it in `place_external_ids` (system `google`),
and never shows anything from Google on our map.

One Text Search call per place: the place's name, biased tightly to the place's own point. The ID is
taken only when exactly one result comes back; none or several, and the place is left alone.

Safety:
- The key is read from GOOGLE_PLACES_API_KEY and never printed. No key: nothing is done.
- Billing is Nilay's (decision D2): every call may cost money, so there is a per-run `--limit` and a
  daily cap (DEFAULT_DAILY_CAP unless set), counted in a small file in the data folder.
- A 429 (quota) or 403 (key or billing problem) stops the run at once.
- A paused or opted-out `google` source does nothing.
- A place tried with no single answer is not asked about again for RETRY_DAYS.
"""

from __future__ import annotations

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
RETRY_DAYS = 90
KEY_ENV = "GOOGLE_PLACES_API_KEY"
NO_KEY = f"No Google key: {KEY_ENV} is not set. Billing and the key are Nilay's to set up. Nothing was done."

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


def find_ids(targets: Iterable[Target], *, key: str, transport: Transport, limit: int, calls_left: int) -> Report:
    """Ask once per target, up to `limit` calls and `calls_left` for the day. No database."""
    report = Report()
    targets = list(targets)
    report.targets = len(targets)
    headers = {"Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELD_MASK}
    for t in targets:
        if report.calls >= limit:
            report.stopped = f"reached the run limit of {limit} calls"
            break
        if report.calls >= calls_left:
            report.stopped = "reached the daily cap"
            break
        try:
            status, payload = transport(SEARCH_URL, request_body(t), headers)
        except Exception as exc:  # network trouble: stop, do not hammer
            report.stopped = _clean(f"the call failed: {type(exc).__name__}", key)
            break
        report.calls += 1
        if status in (429, 403):
            what = "quota reached (429)" if status == 429 else "refused (403): check the key and billing"
            report.stopped = f"Google {what}; stopped"
            break
        if status != 200:
            report.failed += 1
            continue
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


class Usage:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.data = json.loads(self.path.read_text()) if self.path.exists() else {}
        self.data.setdefault("calls", {})
        self.data.setdefault("tried", {})

    def calls_on(self, day: date) -> int:
        return int(self.data["calls"].get(day.isoformat(), 0))

    def add_calls(self, day: date, n: int) -> None:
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


def run(conn, *, key: str | None, transport: Transport = urllib_transport, usage: Usage,
        limit: int = DEFAULT_LIMIT, daily_cap: int = DEFAULT_DAILY_CAP, now: datetime | None = None,
        dry_run: bool = False) -> RunResult:
    """Find and store Google IDs for up to `limit` places, within the day's cap."""
    if not key:
        return RunResult(NO_KEY)
    if source_off(conn):
        return RunResult("The 'google' source is paused or opted out (or missing). Nothing was done.")
    now = now or datetime.now(UTC)
    calls_left = max(0, daily_cap - usage.calls_on(now.date()))
    if calls_left == 0:
        return RunResult(f"The daily cap of {daily_cap} calls is used up for {now.date()}. Nothing was done.")
    todo = targets(conn, min(limit, calls_left), usage.recently_tried(now))
    if dry_run:
        return RunResult(f"Dry run: {len(todo)} places would be asked about (no calls made).",
                         Report(targets=len(todo)))
    report = find_ids(todo, key=key, transport=transport, limit=limit, calls_left=calls_left)
    stored = store_ids(conn, report.ids)
    usage.add_calls(now.date(), report.calls)
    usage.mark_tried([pid for pid in report.answered if pid not in report.ids], now)
    usage.save()
    message = f"Asked about {report.calls} places; kept {stored} Google IDs (the ID only)."
    if report.stopped:
        message += f" Stopped: {report.stopped}."
    return RunResult(message, report, stored)


def key_from_env() -> str | None:
    return os.environ.get(KEY_ENV) or None
