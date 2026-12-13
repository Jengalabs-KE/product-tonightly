"""Instagram Hashtag Search (Meta's official API): how many posts a day carry a venue's or an event's own hashtag.

OFF as shipped, twice over: the source needs `enabled = true` AND `app_verified = true` in the city file. Nilay sets
the second only after Meta has verified the business and approved the app for "Instagram Public Content Access" and
`instagram_basic` in App Review (README, "Instagram hashtag counts"). With either off, with the token variables
unset, or with the source paused, opted out or purged, nothing is called and the run prints one "skipped" line.

What it keeps: COUNTS ONLY. One `hashtag` buzz observation per place or event and local day: how many posts
carried one of its listed hashtags that day, with the source and the newest post time. Never a caption, username,
owner, media link or picture; the request asks for `id,timestamp` only, and nothing else in an answer is read.
Post ids stay in the state file for three days, only so a post read twice is counted once.

Limits we obey:
  * Meta: at most 30 different hashtags per account in a rolling 7 days, and fetching media counts as a query.
    We keep the last time each hashtag was called in the state file and never call a 31st different hashtag
    inside 7 days, across restarts. The slot is written to the state file before the call is made.
  * The same rate-limit stops as the other Instagram sources: usage headers at `stop_at_percent` (90), HTTP 429,
    Meta's rate-limit codes, an expired or refused token (the run stops; the token is never logged or put in a
    URL: it travels in the Authorization header only), and three failed calls in a row.
  * `max_calls_per_run` and `max_pages_per_tag` cap a run. recent_media only covers the last 24 hours, so a
    daily run is enough.

The hashtag list (`hashtags_file`): one line per hashtag, `hashtag | place|event | item id | public name`. A hashtag
counts only for the place or event on its line. A line whose item is not known (not in the store, taken down, or
opted out of buzz), or whose name is on the opt-out list, is never searched and writes nothing.
"""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Protocol
from urllib.parse import quote

from ..fetch import Blocked, FetchError, SourceBlocked
from ..models import RawItem
from .base import BaseAdapter
from .social_ig import RATE_CODES, TOKEN_CODES, Usage, read_usage

WEEK_LIMIT = 30          # Meta: 30 different hashtags per account in a rolling 7 days
WINDOW = timedelta(days=7)
SEEN_DAYS = 3            # post ids are kept this many days, then dropped
KEEP_DAYS = 10           # day totals kept in state (the buzz window is 7 days)
# ranking.refresh_buzz reads rows back 7 * baseline_weeks + window_days = 7 * 4 + 7 = 35 days (config ranking.buzz).
# Hashtag rows older than that, plus one day, are never read again and are deleted (migration pdmeta).
BUZZ_READ_DAYS = 36
ERRORS_TO_STOP = 3
PAGE_SIZE = 50           # Meta's largest page
FIELDS = "id,timestamp"  # the smallest field set; never caption, username, owner, permalink or media_url

_TAG = re.compile(r"^[a-z0-9_]{1,100}$")
_UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
_ITEM = re.compile(r"^[A-Za-z0-9_:.\-]{1,80}$")
_ENV = re.compile(r"^[A-Z][A-Z0-9_]{2,63}$")


@dataclass
class HashtagEntry:
    tag: str
    kind: str      # place | event
    item_id: str   # places.id / events.id (a UUID) in the database; the item id in the local store
    name: str = ""

    @property
    def key(self) -> str:
        return f"{self.kind}:{self.item_id}"


def norm_tag(value: str) -> str:
    return (value or "").strip().lstrip("#").strip().lower()


def load_hashtags(path: Path) -> tuple[list[HashtagEntry], list[str]]:
    """Read the list. Returns (entries, problems). Bad lines are reported and left out, never guessed."""
    entries: list[HashtagEntry] = []
    problems: list[str] = []
    if not path.exists():
        return [], [f"hashtag list {path} not found"]
    seen: set[str] = set()
    for n, line in enumerate(path.read_text().splitlines(), 1):
        # A comment is a line starting "# " (hash, space) or a trailing " # ...". "#tag" itself is a hashtag.
        line = line.strip()
        if line == "#" or line.startswith("# "):
            continue
        line = line.split(" #", 1)[0].strip()
        if not line:
            continue
        parts = [p.strip() for p in line.split("|")]
        if len(parts) < 3:
            problems.append(f"line {n}: needs `hashtag | place|event | item id | name`")
            continue
        tag, kind, item = norm_tag(parts[0]), parts[1].lower(), parts[2]
        if not _TAG.match(tag):
            problems.append(f"line {n}: {parts[0][:40]!r} is not a plain hashtag (letters, digits, underscore; no emoji)")
            continue
        if kind not in ("place", "event"):
            problems.append(f"line {n}: kind must be place or event")
            continue
        if not _ITEM.match(item):
            problems.append(f"line {n}: item id {item[:40]!r} is not an id")
            continue
        if tag in seen:
            problems.append(f"line {n}: #{tag} is listed twice; the first line wins")
            continue
        seen.add(tag)
        entries.append(HashtagEntry(tag, kind, item, parts[3] if len(parts) > 3 else ""))
    return entries, problems


# ---------------------------------------------------------------- where counts go


class BuzzSink(Protocol):
    def stopped(self, source_id: str) -> str | None: ...          # a reason when paused, opted out or purged
    def source_ref(self, source_id: str) -> str | None: ...       # the id rows carry (sources.id on Postgres)
    def blocked_items(self, entries: list[HashtagEntry]) -> dict[str, str]: ...  # key -> why it is skipped
    def write(self, rows: list[dict[str, Any]]) -> dict[str, int]: ...
    def delete_items(self, items: list[tuple[str, str]]) -> int: ...  # (kind, item id): this source's hashtag rows go
    def prune(self, now: datetime, tz: Any) -> int: ...               # hashtag rows older than the buzz reads go


@dataclass
class HashtagReport:
    source: str
    status: str = "ok"     # ok | skipped | stopped | dry_run
    lines: list[str] = field(default_factory=list)
    calls: int = 0
    tags_searched: int = 0
    new_posts: int = 0
    rows: list[dict[str, Any]] = field(default_factory=list)
    written: dict[str, int] = field(default_factory=dict)
    failed: bool = False   # True when a person must act (token refused, API down)

    def as_dict(self) -> dict[str, Any]:
        return {"source": self.source, "status": self.status, "lines": self.lines, "calls": self.calls,
                "tags_searched": self.tags_searched, "new_posts": self.new_posts, "rows": len(self.rows),
                "written": self.written}


class _Stop(Exception):
    def __init__(self, why: str, failed: bool = False):
        super().__init__(why)
        self.failed = failed


# ---------------------------------------------------------------- the adapter


class IgHashtagAdapter(BaseAdapter):
    """Counts only. The event pipeline (`discovery run`, the tick) gets nothing from it; its own command,
    `discovery ig-hashtags`, runs it once a day and writes buzz observations through a BuzzSink."""

    name = "ig_hashtag"
    default_base = "https://graph.facebook.com"
    default_version = "v23.0"

    def __init__(self, *a: Any, **kw: Any):
        super().__init__(*a, **kw)
        self._secrets: list[str] = []
        self.report = HashtagReport(self.source.id)

    # The pipeline never reads this source: it holds no events or places, only counts.
    def fetch(self) -> list[RawItem]:
        return []

    # -- helpers

    def say(self, message: str) -> None:
        line = f"{self.source.id}: {message}"
        for s in self._secrets:
            if s:
                line = line.replace(s, "***")
        self.report.lines.append(line)

    def _num(self, key: str, default: int) -> int:
        try:
            return int(self.opt.get(key, default))
        except (TypeError, ValueError):
            return default

    def _env_name(self, key: str, default: str) -> str:
        name = str(self.opt.get(key) or default)
        return name if _ENV.match(name) else default

    def _base(self) -> str:
        return (str(self.opt.get("api_base") or self.default_base).rstrip("/") + "/"
                + str(self.opt.get("api_version") or self.default_version))

    def state_path(self) -> Path:
        return self.path(str(self.opt.get("state_file") or "var/social/ig-hashtag-state.json"))

    def load_state(self) -> dict[str, Any]:
        p = self.state_path()
        try:
            data = json.loads(p.read_text()) if p.exists() else {}
        except (OSError, ValueError):
            # Unreadable state could hide hashtags already used this week: do not call at all.
            raise _Stop(f"state file {p.name} could not be read; nothing called (the 30-hashtag limit cannot be checked)", True)
        data = data if isinstance(data, dict) else {}
        for k in ("ids", "used", "items"):
            if not isinstance(data.get(k), dict):
                data[k] = {}
        return data

    def save_state(self, state: dict[str, Any]) -> None:
        p = self.state_path()
        p.parent.mkdir(parents=True, exist_ok=True)
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, indent=1, sort_keys=True) + "\n")
        tmp.replace(p)

    # -- the switches

    def gate(self, sink: BuzzSink, dry_run: bool) -> tuple[str, str] | None:
        """(token, user id) when a call may be made; None with one "skipped" line otherwise."""
        if not self.source.enabled:
            self.say("skipped: switched off (enabled = false). Nothing was called")
            return None
        if self.opt.get("app_verified") is not True:
            self.say("skipped: Meta app not verified and reviewed yet (app_verified = false). Nothing was called")
            return None
        why = sink.stopped(self.source.id)
        if why:
            self.say(f"skipped: source {why}. Nothing was called")
            if "opted out" in why or "purged" in why:
                self._forget_state()   # a purge also takes our day totals and post ids
            return None
        tok_env = self._env_name("token_env", "PLANSY_IG_DISCOVERY_TOKEN")
        user_env = self._env_name("user_id_env", "PLANSY_IG_DISCOVERY_USER_ID")
        token = (os.environ.get(tok_env) or "").strip()
        user = (os.environ.get(user_env) or "").strip()
        self._secrets = [token] if token else []
        missing = [n for n, v in ((tok_env, token), (user_env, user)) if not v]
        if missing:
            self.say("skipped: no Instagram token in the environment (not set: " + ", ".join(missing) + "). Nothing was called")
            return None
        if not re.fullmatch(r"[0-9]{1,30}", user):
            self.say(f"skipped: {user_env} is not an Instagram user id (digits). Nothing was called")
            return None
        return token, user

    # -- the run

    def count(self, sink: BuzzSink, dry_run: bool = False) -> HashtagReport:
        rep = self.report
        creds = self.gate(sink, dry_run)
        if creds is None:
            rep.status = "skipped"
            if not dry_run:
                self._forget_when_skipped(sink)
            return rep
        entries, problems = load_hashtags(self.path(str(self.opt.get("hashtags_file") or "config/seeds/nairobi-ig-hashtags.txt")))
        for p in problems:
            self.say(p)
        # A missing list, or one with no readable line, is a fault, not "every item was removed".
        listed = None if problems and not entries else {e.key for e in entries}
        dropped: set[str] = set()
        entries = self._allowed(entries, sink, dropped)
        ref = sink.source_ref(self.source.id)
        if not dry_run:
            self._forget_items(sink, listed, dropped, bool(ref))
        if not entries:
            self.say("skipped: no hashtag tied to a known place or event is listed. Nothing was called")
            rep.status = "skipped"
            return rep
        if not ref:
            self.say("skipped: the source has no row in the store yet (run `discovery run` once). Nothing was called")
            rep.status = "skipped"
            return rep
        if dry_run:
            rep.status = "dry_run"
            self.say("dry run: would search " + ", ".join(f"#{e.tag}" for e in entries) + ". Nothing was called")
            return rep
        try:
            state = self.load_state()
        except _Stop as s:
            self.say(str(s))
            rep.status, rep.failed = "stopped", True
            return rep
        touched: dict[str, set[str]] = {}
        try:
            self._run(entries, state, creds, touched)
        except _Stop as s:
            self.say(f"stopped: {s}")
            rep.status, rep.failed = "stopped", s.failed
        finally:
            self._prune(state)
            self.save_state(state)
        by_key = {e.key: e for e in entries}
        rows = self._rows(state, touched, by_key, ref)
        rep.rows = rows
        if rows:
            rep.written = sink.write(rows)
        self.say(f"{rep.tags_searched} hashtags searched, {rep.calls} calls, {rep.new_posts} new posts, {len(rows)} day rows")
        return rep

    def _forget_when_skipped(self, sink: BuzzSink) -> None:
        """A switched-off, unverified, paused or token-less run calls nothing, but a takedown, an opt-out and the
        retention delete still have to happen (no other delete path on Postgres). Needs no token and makes no Meta
        call. A purged or opted-out source is left to `gate()` and the database: its rows are already gone."""
        why = sink.stopped(self.source.id)
        if why and ("opted out" in why or "purged" in why):
            return
        ref = sink.source_ref(self.source.id)
        if not ref:
            return
        entries, problems = load_hashtags(self.path(str(self.opt.get("hashtags_file") or "config/seeds/nairobi-ig-hashtags.txt")))
        listed = None if problems and not entries else {e.key for e in entries}
        dropped: set[str] = set()
        self._allowed(entries, sink, dropped)
        self._forget_items(sink, listed, dropped, True)

    def _forget_state(self) -> None:
        """Drop every item's day totals and post ids from the state file. The slot history (`used`) and the hashtag
        ids stay: Meta's 30-hashtag limit still counts the slots we used."""
        try:
            state = self.load_state()
        except _Stop:
            return
        if state["items"]:
            state["items"] = {}
            self.save_state(state)

    def _forget_items(self, sink: BuzzSink, listed: set[str] | None, dropped: set[str], have_ref: bool) -> None:
        """An item that is opted out, taken down, not live or no longer on the list loses its rows and its state
        entry. Other items keep theirs. The slot history (`used`) is never touched, so a delete frees no slot."""
        try:
            state = self.load_state()
        except _Stop:
            return   # the run itself says why; unreadable state also hides nothing we could delete safely
        gone = set(dropped) | ({k for k in state["items"] if k not in listed} if listed is not None else set())
        if gone and have_ref:
            n = sink.delete_items(sorted(tuple(k.split(":", 1)) for k in gone))
            self.say(f"{len(gone)} item(s) opted out, taken down or off the list: {n} day rows deleted")
        if have_ref:
            n = sink.prune(self.ctx.now, self.ctx.city.tz)
            if n:
                self.say(f"{n} day rows older than the buzz reads deleted")
        changed = False
        for k in (gone if have_ref else ()):   # no rows were deleted without a source row: keep the state entries
            if k in state["items"]:
                del state["items"][k]
                changed = True
        if changed:
            self.save_state(state)

    def _allowed(self, entries: list[HashtagEntry], sink: BuzzSink, dropped: set[str] | None = None) -> list[HashtagEntry]:
        opt = self.ctx.optout
        blocked = sink.blocked_items(entries)
        out = []
        for e in entries:
            why = None
            if e.name and (opt.venue_blocked(e.name) or opt.organiser_blocked(e.name)):
                why = "on the opt-out list"
            elif e.item_id in opt.place_ids:
                why = "on the opt-out list"
            elif e.key in blocked:
                why = blocked[e.key]
            if why:
                self.say(f"#{e.tag} not searched: its {e.kind} is {why}")
                if dropped is not None:
                    dropped.add(e.key)
                continue
            out.append(e)
        return out

    def _run(self, entries: list[HashtagEntry], state: dict[str, Any], creds: tuple[str, str],
             touched: dict[str, set[str]]) -> None:
        now = self.ctx.now
        limit = max(0, min(self._num("unique_hashtags_per_7_days", WEEK_LIMIT), WEEK_LIMIT))
        max_calls = self._num("max_calls_per_run", 120)
        max_pages = max(1, self._num("max_pages_per_tag", 5))
        stop_at = float(self.opt.get("stop_at_percent", 90))
        used: dict[str, str] = state["used"]

        # `used` holds when each hashtag's 7-day slot began (Meta: a repeat query "will not reset its initial
        # query 7 day timer"). One hour of margin for clock drift between us and Meta.
        def active() -> set[str]:
            return {t for t, at in used.items() if _parse(at) and _parse(at) > now - WINDOW - timedelta(hours=1)}

        # Hashtags already called this week first: they cost no new slot.
        live = active()
        entries = sorted(entries, key=lambda e: (e.tag not in live,))
        errors_in_a_row = 0
        for e in entries:
            live = active()
            if self.report.calls >= max_calls:
                raise _Stop(f"{max_calls} calls this run (max_calls_per_run); the rest next run")
            if e.tag not in live and len(live) >= limit:
                self.say(f"#{e.tag} not called: {len(live)} different hashtags already used in 7 days (limit {limit})")
                continue
            # A new slot is taken and written down before the call, so a crash cannot forget it.
            if e.tag not in live:
                used[e.tag] = now.isoformat()
                self.save_state(state)
            self.report.tags_searched += 1
            try:
                hid = state["ids"].get(e.tag)
                if not hid:
                    hid = self._lookup(e, creds, stop_at, max_calls)
                    if not hid:
                        self._after_call()
                        continue
                    state["ids"][e.tag] = hid  # hashtag ids are static: cached for good
                    self._after_call()
                self._media(e, hid, creds, state, touched, stop_at, max_calls, max_pages)
                errors_in_a_row = 0
            except _TagFailed as f:
                errors_in_a_row += 1
                self.say(f"#{e.tag}: call failed ({f})")
                if errors_in_a_row >= ERRORS_TO_STOP:
                    raise _Stop(f"{ERRORS_TO_STOP} failed calls in a row; the API looks down", True)

    def _get(self, url: str, creds: tuple[str, str], stop_at: float, max_calls: int) -> dict[str, Any]:
        if self.report.calls >= max_calls:
            raise _Stop(f"{max_calls} calls this run (max_calls_per_run); the rest next run")
        token = creds[0]
        self.report.calls += 1
        try:
            resp = self.ctx.fetcher.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        except SourceBlocked as e:
            raise _Stop(f"rate limit (the API pushed back: {_clean(e, token)})")
        except Blocked as e:
            raise _Stop(f"the fetcher refused the API host ({_clean(e, token)})", True)
        except FetchError as e:
            raise _TagFailed(_clean(e, token))
        usage = read_usage(resp.headers)
        try:
            body = json.loads(resp.text) if resp.text else {}
        except ValueError:
            body = None
        if resp.status == 429:
            raise _Stop("rate limit (HTTP 429)")
        err = body.get("error") if isinstance(body, dict) else None
        if err or resp.status >= 400 or not isinstance(body, dict):
            err = err if isinstance(err, dict) else {}
            code, sub = err.get("code"), err.get("error_subcode")
            what = f"HTTP {resp.status}, Meta code {code}" + (f"/{sub}" if sub else "")
            if code in RATE_CODES:
                raise _Stop(f"rate limit ({what})")
            if code in TOKEN_CODES or resp.status == 401:
                raise _Stop(f"our token was refused or has expired ({what}). Make a new token and set it in the environment", True)
            raise _TagFailed(what if isinstance(body, dict) else f"HTTP {resp.status}: not JSON")
        self._check_usage(usage, stop_at)
        return body

    def _check_usage(self, usage: Usage, stop_at: float) -> None:
        if usage.percent >= stop_at or usage.regain_seconds > 0:
            why = f"{usage.where} at {usage.percent:g}% (stop at {stop_at:g}%)"
            if usage.regain_seconds:
                why += f", Meta says access returns in {usage.regain_seconds} minutes"
            self._pending_stop = f"rate limit ({why}); the rest next run"

    _pending_stop: str | None = None

    def _after_call(self) -> None:
        if self._pending_stop:
            why, self._pending_stop = self._pending_stop, None
            raise _Stop(why)

    def _lookup(self, e: HashtagEntry, creds: tuple[str, str], stop_at: float, max_calls: int) -> str | None:
        url = f"{self._base()}/ig_hashtag_search?q={quote(e.tag, safe='')}&user_id={quote(creds[1], safe='')}"
        body = self._get(url, creds, stop_at, max_calls)
        data = body.get("data")
        hid = str(data[0].get("id") or "") if isinstance(data, list) and data and isinstance(data[0], dict) else ""
        if not re.fullmatch(r"[0-9]{1,30}", hid):
            self.say(f"#{e.tag}: Meta returned no hashtag id")
            hid = ""
        return hid or None

    def _media(self, e: HashtagEntry, hid: str, creds: tuple[str, str], state: dict[str, Any],
               touched: dict[str, set[str]], stop_at: float, max_calls: int, max_pages: int) -> None:
        tz = self.ctx.city.tz
        now = self.ctx.now
        item = state["items"].setdefault(e.key, {})
        seen: dict[str, str] = item.setdefault("seen", {})
        days: dict[str, int] = item.setdefault("days", {})
        newest: dict[str, str] = item.setdefault("newest", {})
        base = (f"{self._base()}/{quote(hid, safe='')}/recent_media?user_id={quote(creds[1], safe='')}"
                f"&fields={FIELDS}&limit={PAGE_SIZE}")
        after = None
        for _ in range(max_pages):
            url = base + (f"&after={quote(after, safe='')}" if after else "")
            body = self._get(url, creds, stop_at, max_calls)
            for post in body.get("data") or []:
                if not isinstance(post, dict):
                    continue
                pid, when = str(post.get("id") or ""), _when(post.get("timestamp"))
                if not re.fullmatch(r"[0-9_]{1,40}", pid) or when is None:
                    continue
                if when > now + timedelta(hours=1) or when < now - timedelta(days=2):
                    continue
                if pid in seen:
                    continue
                day = when.astimezone(tz).date().isoformat()
                seen[pid] = day
                days[day] = int(days.get(day, 0)) + 1
                utc = when.astimezone(timezone.utc).isoformat()
                if utc > newest.get(day, ""):
                    newest[day] = utc
                touched.setdefault(e.key, set()).add(day)
                self.report.new_posts += 1
            self._after_call()
            # Follow Meta's own `after` cursor; never its `next` URL (it may carry a token). Meta says the
            # cursor can look the same on every page, so the page cap, not the cursor, ends the loop.
            paging = body.get("paging") if isinstance(body.get("paging"), dict) else {}
            cursors = paging.get("cursors") if isinstance(paging.get("cursors"), dict) else {}
            cur = cursors.get("after")
            if not paging.get("next") or not cur or not body.get("data"):
                break
            after = str(cur)

    def _prune(self, state: dict[str, Any]) -> None:
        today = self.ctx.now.astimezone(self.ctx.city.tz).date()
        seen_from = (today - timedelta(days=SEEN_DAYS)).isoformat()
        keep_from = (today - timedelta(days=KEEP_DAYS)).isoformat()
        for item in state["items"].values():
            item["seen"] = {k: v for k, v in (item.get("seen") or {}).items() if v >= seen_from}
            item["days"] = {k: v for k, v in (item.get("days") or {}).items() if k >= keep_from}
            item["newest"] = {k: v for k, v in (item.get("newest") or {}).items() if k >= keep_from}
        old = self.ctx.now - WINDOW - timedelta(days=1)
        state["used"] = {t: at for t, at in state["used"].items() if (_parse(at) or old) > old}

    def _rows(self, state: dict[str, Any], touched: dict[str, set[str]], by_key: dict[str, HashtagEntry],
              ref: str) -> list[dict[str, Any]]:
        rows = []
        fetched = self.ctx.now.astimezone(timezone.utc).isoformat()
        for key, days in sorted(touched.items()):
            e = by_key[key]
            item = state["items"][key]
            for day in sorted(days):
                rows.append({"kind": e.kind, "item_id": e.item_id, "source_id": ref, "family": "instagram",
                             "channel": "hashtag", "voice_key": "*", "voices": 0,
                             "mentions": min(int(item["days"].get(day, 0)), 100000), "day": day,
                             "observed_at": item["newest"].get(day) or fetched, "fetched_at": fetched})
        return rows


class _TagFailed(Exception):
    pass


def _clean(e: Exception, token: str) -> str:
    text = str(e)
    return text.replace(token, "***") if token else text


def _parse(v: Any) -> datetime | None:
    try:
        d = datetime.fromisoformat(str(v))
    except (TypeError, ValueError):
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _when(v: Any) -> datetime | None:
    """Meta sends ISO 8601 ("2026-12-03T06:10:00+0000"); the reference page says Unix time. Both are read."""
    if v is None or v == "":
        return None
    if isinstance(v, (int, float)) or (isinstance(v, str) and v.isdigit()):
        try:
            return datetime.fromtimestamp(int(v), tz=timezone.utc)
        except (OverflowError, OSError, ValueError):
            return None
    s = re.sub(r"([+-]\d{2})(\d{2})$", r"\1:\2", str(v).replace("Z", "+00:00"))
    return _parse(s)


# ---------------------------------------------------------------- sinks


class LocalBuzzSink:
    """The SQLite store (offline runs and tests): table discovery_buzz_observations."""

    def __init__(self, store: Any):
        self.store = store

    def stopped(self, source_id: str) -> str | None:
        r = self.store.db.execute("select opted_out from discovery_sources where id = ?", (source_id,)).fetchone()
        return "purged or opted out" if r and r[0] else None

    def source_ref(self, source_id: str) -> str | None:
        r = self.store.db.execute("select id from discovery_sources where id = ?", (source_id,)).fetchone()
        return str(r[0]) if r else None

    def blocked_items(self, entries: list[HashtagEntry]) -> dict[str, str]:
        out = {}
        for e in entries:
            r = self.store.db.execute("select kind, visibility from discovery_items where id = ?", (e.item_id,)).fetchone()
            if r is None or r["kind"] != e.kind:
                out[e.key] = "not a known place or event"
            elif r["visibility"] == "taken_down":
                out[e.key] = "taken down"
        return out

    def write(self, rows: list[dict[str, Any]]) -> dict[str, int]:
        n = 0
        for r in rows:
            self.store.db.execute(
                """insert into discovery_buzz_observations (kind, item_id, source_id, family, channel, day, voice_key,
                     voices, mentions, observed_at, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                   on conflict (kind, item_id, source_id, channel, day, voice_key) do update set
                     mentions = max(discovery_buzz_observations.mentions, excluded.mentions),
                     observed_at = max(discovery_buzz_observations.observed_at, excluded.observed_at),
                     fetched_at = excluded.fetched_at""",
                (r["kind"], r["item_id"], r["source_id"], r["family"], r["channel"], r["day"], r["voice_key"],
                 r["voices"], r["mentions"], r["observed_at"], r["fetched_at"]))
            n += 1
        self.store.db.commit()
        return {"written": n, "skipped": 0}

    def delete_items(self, items: list[tuple[str, str]]) -> int:
        n = 0
        for kind, item_id in items:
            n += self.store.db.execute("delete from discovery_buzz_observations where kind = ? and item_id = ? and channel = 'hashtag'",
                                       (kind, item_id)).rowcount
        self.store.db.commit()
        return n

    def prune(self, now: datetime, tz: Any) -> int:
        cutoff = (now.astimezone(tz).date() - timedelta(days=BUZZ_READ_DAYS)).isoformat()
        n = self.store.db.execute("delete from discovery_buzz_observations where channel = 'hashtag' and day < ?", (cutoff,)).rowcount
        self.store.db.commit()
        return n


class PgBuzzSink:
    """The real database: rows go through ranking.record_hashtag_buzz() (hashtag counts only; the database refuses a
    source discovery has opted out); checks through ranking.hashtag_buzz_targets(); deletes through
    ranking.delete_hashtag_buzz() and ranking.prune_hashtag_buzz() (migration 20261212290000_pdmeta_hashtag_buzz.sql).
    Source controls come from the live writer, and a discovery purge (discovery_sources.opted_out) also stops it."""

    def __init__(self, writer: Any):
        self.writer = writer
        self.db = writer.db

    def stopped(self, source_id: str) -> str | None:
        # `discovery purge-source` sets only discovery_sources.opted_out, not public.sources: read both.
        r = self.db.execute("select opted_out from discovery_sources where id = ?", (source_id,)).fetchone()
        if r and r[0]:
            return "purged or opted out by discovery"
        c = self.writer.controls.get(source_id)
        if c is None:
            return None
        if c.opted_out:
            return "opted out or purged by staff"
        if c.paused:
            return "paused by staff"
        return None

    def source_ref(self, source_id: str) -> str | None:
        c = self.writer.controls.get(source_id)
        return c.uuid if c else None

    def blocked_items(self, entries: list[HashtagEntry]) -> dict[str, str]:
        out = {e.key: "not a known place or event (needs a database id)" for e in entries if not _UUID.match(e.item_id)}
        ask = [{"kind": e.kind, "id": e.item_id} for e in entries if e.key not in out]
        if ask:
            for r in self.db.execute("select kind, id, why from ranking.hashtag_buzz_targets(?::jsonb)",
                                     (json.dumps(ask),)).fetchall():
                if r["why"]:
                    out[f"{r['kind']}:{r['id']}"] = str(r["why"])
        return out

    def write(self, rows: list[dict[str, Any]]) -> dict[str, int]:
        batch = [{k: v for k, v in r.items() if k != "fetched_at"} for r in rows]
        res = self.db.execute("select ranking.record_hashtag_buzz(?::jsonb) as r", (json.dumps(batch),)).fetchone()
        self.db.commit()
        val = res["r"] if res else {}
        val = json.loads(val) if isinstance(val, str) else (val or {})
        return {"written": int(val.get("written", 0)), "skipped": int(val.get("skipped", 0))}

    def delete_items(self, items: list[tuple[str, str]]) -> int:
        ask = [{"kind": k, "id": i} for k, i in items if _UUID.match(i)]
        if not ask:
            return 0
        res = self.db.execute("select ranking.delete_hashtag_buzz(?::jsonb) as n", (json.dumps(ask),)).fetchone()
        self.db.commit()
        return int(res["n"]) if res else 0

    def prune(self, now: datetime, tz: Any) -> int:
        res = self.db.execute("select ranking.prune_hashtag_buzz() as n").fetchone()
        self.db.commit()
        return int(res["n"]) if res else 0
