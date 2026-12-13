"""Reddit mention counts (task pdrdt): how often known places and live events are named in chosen subreddits.

    discovery reddit-counts --city nairobi [--dry-run]

What it does, once an hour (deploy/reddit-counts.sh):

1. Checks every gate first and makes no call while one is closed, saying why: the source is missing or
   `enabled = false` in the city file; `terms_approved = false` (Reddit's terms are not cleared for our use);
   the source was purged, opted out or paused; `PLANSY_REDDIT_CLIENT_ID` or `PLANSY_REDDIT_CLIENT_SECRET`
   is not set.
2. Asks Reddit's official token address for an application-only token (client credentials, one form POST,
   the keys in a Basic Authorization header). No user's login is ever used.
3. Reads the newest posts (and, if `count_comments = true`, the newest comments) of each subreddit from
   `oauth.reddit.com` with that token, newest first, page by page, until it is past the start of the window.
   Every call goes through PoliteFetcher. Reddit's rate-limit headers are read after every call: at or below
   `ratelimit_reserve` requests left, or on a 429, the run stops and does not retry; the next hourly run goes on.
4. Matches each title and body against the names of known places and live events, in memory. The text is
   dropped at once. Nothing new is ever created from a mention: an unknown name is simply not counted.
   A generic title, a name that looks like a person's name (any letter case), a one-word name (unless listed in
   `one_word_names`, then an exact case-sensitive match) and a name shared by several items are skipped, as is
   an event title with fewer than three telling words.
5. Stores only: item kind and id, subreddit, day, mention count, source, endpoint, licence class, fetched_at.
   No username, author id, post or comment id, link, title or text is stored, logged or put in an error.

Why a re-run never doubles a count (the "recomputed window"). Each run counts every post in the window
(`window_days`, today and yesterday by default, in the city's time zone) from scratch and *replaces* the
stored counts of each day it saw completely. Running twice over the same posts gives the same numbers, and
no post id is kept anywhere, not even hashed. A day is complete when the run read past its start (or the
listing ended); a day the run only partly read (a stop on the rate limit, the page cap) is left as it was
and recomputed by the next run. Counts of days older than the window are final.
"""

from __future__ import annotations

import base64
import json
import os
import re
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any, Callable

from .config import CityConfig, SourceConfig
from .fetch import FetchError, PoliteFetcher, TOKEN_URLS
from .optout import OptOutList, norm_name
from .store import Store, _iso

ADAPTER = "reddit_counts"
TOKEN_URL = TOKEN_URLS[0]
API_BASE = "https://oauth.reddit.com"
ENV_ID = "PLANSY_REDDIT_CLIENT_ID"
ENV_SECRET = "PLANSY_REDDIT_CLIENT_SECRET"
ENV_USERNAME = "PLANSY_REDDIT_USERNAME"  # optional: the app owner's Reddit name, for Reddit's user-agent rule
LICENCE_CLASS = "public_page"  # public.sources.licence_class; "partner" is only for a signed agreement
ENDPOINTS = {"posts": "/r/{sub}/new", "comments": "/r/{sub}/comments"}
SUBREDDIT_RE = re.compile(r"^[A-Za-z0-9_]{2,21}$")

# Words that do not make a name on their own. A name made only of these is never counted.
COMMON_WORDS = frozenset("""
the a an at of and on in by for to la le el bar club lounge cafe restaurant hotel house home kitchen grill pub inn
garden gardens market place spot social office village hub base garage junction square corner terrace rooftop
night nights live party show music festival fest event events friday saturday sunday weekend nairobi kenya city
west east north south central new old best good great big little one two three
""".split())
# Words that make a two- or three-word name a place or an event rather than a person.
VENUE_WORDS = frozenset("""
bar club lounge cafe coffee restaurant hotel house kitchen grill pub inn garden gardens market terrace rooftop
bistro eatery diner bakery brewery tavern grille steakhouse pizzeria sushi tea deli canteen joint spot base
festival fest night nights live concert show party sessions tour expo fair mall centre center theatre theater
cinema arena stadium gallery museum park lodge resort beach studio hall picnic brunch jazz comedy karaoke quiz gig
dinner lunch tasting rave carnival screening workshop social mixer
""".split())


class GateClosed(Exception):
    """A gate is closed: no call is made. The message says which and why."""


@dataclass
class Settings:
    subreddits: list[str]
    terms_approved: bool = False
    count_comments: bool = False
    window_days: int = 2
    max_calls_per_run: int = 30
    page_limit: int = 100
    max_pages_per_listing: int = 10
    ratelimit_reserve: float = 5.0
    alert_after_failures: int = 3
    one_word_names: frozenset[str] = frozenset()  # explicit allow list of real one-word venues (empty by default)

    @classmethod
    def from_source(cls, src: SourceConfig) -> "Settings":
        o = src.options

        def num(key: str, default: float, lo: float, hi: float) -> float:
            v = o.get(key, default)
            if isinstance(v, bool) or not isinstance(v, (int, float)):
                return default
            return min(max(v, lo), hi)

        subs = [str(s) for s in (o.get("subreddits") or []) if SUBREDDIT_RE.match(str(s))]
        return cls(
            subreddits=subs,
            terms_approved=o.get("terms_approved") is True,  # only a real true opens it, never "yes" or 1
            count_comments=o.get("count_comments") is True,
            window_days=int(num("window_days", 2, 1, 7)),
            max_calls_per_run=int(num("max_calls_per_run", 30, 1, 200)),
            page_limit=int(num("page_limit", 100, 1, 100)),
            max_pages_per_listing=int(num("max_pages_per_listing", 10, 1, 10)),
            ratelimit_reserve=float(num("ratelimit_reserve", 5, 0, 100)),
            alert_after_failures=int(num("alert_after_failures", 3, 1, 50)),
            one_word_names=frozenset(norm_name(str(n)) for n in (o.get("one_word_names") or [])
                                     if isinstance(n, str) and n.strip()),
        )


# ------------------------------------------------------------------ matching


@dataclass(frozen=True)
class Known:
    kind: str     # 'place' or 'event'
    id: str       # the discovery item id
    name: str


@dataclass
class Matcher:
    known: Known
    norm: str = ""                       # case-insensitive whole-word match on normalised text
    exact: re.Pattern[str] | None = None  # case-sensitive exact match on the raw text


ARTICLES = ("the", "a", "an", "at", "of", "and")
# Words that make a title generic when they are the only words in it ("Coffee Shop", "Wine Tasting").
GENERIC_EXTRA = frozenset({"shop", "shops", "store", "stores", "wine", "wines", "beer", "beers", "food", "drink",
                           "drinks", "cocktail", "cocktails"})
GENERIC_WORDS = COMMON_WORDS | VENUE_WORDS | GENERIC_EXTRA


# An event title counts only with at least this many words that tell it apart. A shorter one ("Gospel Concert",
# "Christmas Market", "Jazz Jam") reads as a kind of outing, and no list of such endings is ever complete.
MIN_EVENT_WORDS = 3
# What does not count towards them, besides numbers: the phrases "open mic" and "stand up", linking words and days.
GENERIC_PHRASES = (("open", "mic"), ("stand", "up"))
NOT_TELLING_WORDS = frozenset("""
in on by for to with every monday mondays tuesday tuesdays wednesday wednesdays thursday thursdays friday fridays
saturday saturdays sunday sundays
""".split())


def _short_event(content: list[str]) -> bool:
    text = f" {' '.join(content)} "
    for phrase in GENERIC_PHRASES:
        text = text.replace(f" {' '.join(phrase)} ", " ")
    return sum(w.isalpha() and w not in NOT_TELLING_WORDS for w in text.split()) < MIN_EVENT_WORDS


def _content_words(name: str) -> list[str]:
    """The words of a name after punctuation is turned into spaces (norm_name). Articles and one-letter letters
    (a possessive "s", an initial) are dropped, so "Wanjiru's" is one word and "J. Kamau" is one word."""
    return [w for w in norm_name(name).split() if w not in ARTICLES and not (len(w) == 1 and w.isalpha())]


def _person_like(words: list[str]) -> bool:
    """Two or three alphabetic words and no venue or event word, in any letter case ("JOHN-KAMAU", "Kamau, John")."""
    return 2 <= len(words) <= 3 and all(w.isalpha() for w in words) and not any(w in VENUE_WORDS for w in words)


def make_matcher(k: Known, allow_one_word: frozenset[str] = frozenset()) -> tuple[Matcher | None, str]:
    """A matcher for one name, or None and the reason it is skipped.

    `allow_one_word` is the explicit list (lower case, empty by default) of one-word names that are real venues.
    Any other one-word name is skipped: it cannot be told from a first name or a common word.
    """
    name = " ".join((k.name or "").split())
    norm = norm_name(name)
    content = _content_words(name)
    if len(norm) < 4 or not content:
        return None, "name too short"
    if all(w in GENERIC_WORDS for w in content):
        return None, "a generic title"
    if _person_like(content):
        return None, "looks like a person's name"
    if k.kind == "event" and _short_event(content):
        return None, "a generic title"
    if len(content) == 1:
        if norm not in allow_one_word or len(norm) < 6:
            return None, "a one-word name"
        # Allow-listed: the exact spelling and case, as a whole word.
        return Matcher(k, exact=re.compile(r"(?<![A-Za-z0-9])" + re.escape(name) + r"(?![A-Za-z0-9])")), ""
    return Matcher(k, norm=f" {norm} "), ""


def build_matchers(items: list[Known], allow_one_word: frozenset[str] = frozenset()
                   ) -> tuple[list[Matcher], list[tuple[Known, str]]]:
    out, skipped = [], []
    ids_by_name: dict[str, set[tuple[str, str]]] = {}
    for k in items:
        ids_by_name.setdefault(norm_name(k.name or ""), set()).add((k.kind, k.id))
    for k in items:
        m, why = make_matcher(k, allow_one_word)
        if m is not None and len(ids_by_name[norm_name(k.name or "")]) > 1:
            m, why = None, "a name shared by more than one item"
        if m is None:
            skipped.append((k, why))
        else:
            out.append(m)
    return out, skipped


def matches(matchers: list[Matcher], text: str) -> set[tuple[str, str]]:
    """The (kind, id) of every known item the text names. One text counts at most once per item."""
    if not text:
        return set()
    padded = f" {norm_name(text)} "
    hit = set()
    for m in matchers:
        if (m.exact is not None and m.exact.search(text)) or (m.norm and m.norm in padded):
            hit.add((m.known.kind, m.known.id))
    return hit


def known_items(store: Store, now: datetime, optout: OptOutList, window_start: datetime) -> list[Known]:
    """Live places, and live events that run on or after the window's first day. Opted-out venues are left out."""
    since = _iso(window_start - timedelta(days=1))
    rows = store.db.execute(
        """select id, kind, title, venue_name, start_at, end_at from discovery_items
            where visibility = 'live' and kind in ('place', 'event')
              and (kind = 'place' or coalesce(end_at, start_at) >= ?)""",
        (since,),
    ).fetchall()
    out = []
    for r in rows:
        if optout.venue_blocked(r["title"]) or (r["kind"] == "event" and optout.venue_blocked(r["venue_name"])):
            continue
        out.append(Known(r["kind"], r["id"], r["title"]))
    return out


# ------------------------------------------------------------------ the run


@dataclass
class ListingResult:
    subreddit: str
    endpoint: str
    calls: int = 0
    scanned: int = 0
    complete_days: list[str] = field(default_factory=list)
    mentions: int = 0
    stopped: str = ""


@dataclass
class Report:
    source_id: str
    city: str
    dry_run: bool
    made_calls: bool = False
    gate: str = ""                 # why no call was made, when a gate is closed
    stopped: str = ""              # why the run stopped early (rate limit, error)
    failed: bool = False
    known: int = 0
    skipped_names: int = 0
    rows_written: int = 0
    listings: list[ListingResult] = field(default_factory=list)
    alert: str = ""

    def as_dict(self) -> dict[str, Any]:
        d = {k: v for k, v in self.__dict__.items() if k != "listings"}
        d["listings"] = [x.__dict__ for x in self.listings]
        return d

    def render(self) -> str:
        mode = "DRY RUN, nothing saved" if self.dry_run else "saved"
        if self.gate:
            return f"Reddit counts {self.source_id} ({self.city}): no call made. {self.gate}\n"
        lines = [f"Reddit counts {self.source_id} ({self.city}), {mode}: {self.known} known names "
                 f"({self.skipped_names} skipped as too common or person-like), {self.rows_written} count rows written."]
        for x in self.listings:
            lines.append(f"  r/{x.subreddit} {x.endpoint}: {x.calls} calls, {x.scanned} read, {x.mentions} mentions, "
                         f"complete days {', '.join(x.complete_days) or 'none'}{'; stopped: ' + x.stopped if x.stopped else ''}")
        if self.stopped:
            lines.append(f"Stopped: {self.stopped}")
        if self.alert:
            lines.append(f"Alert raised: {self.alert}")
        return "\n".join(lines) + "\n"


class Cleaner:
    """Cuts secrets, tokens and query strings (which may carry a paging cursor) out of any text we keep."""

    def __init__(self) -> None:
        self.secrets: list[str] = []

    def add(self, *values: str) -> None:
        self.secrets.extend(v for v in values if v and len(v) >= 4)

    def __call__(self, text: str) -> str:
        s = str(text)
        for v in sorted(self.secrets, key=len, reverse=True):
            s = s.replace(v, "***")
        s = re.sub(r"\?[^\s'\"]*", "", s)  # no query strings at all
        s = re.sub(r"(?i)(bearer|basic)\s+[A-Za-z0-9._~+/=-]+", r"\1 ***", s)
        return s[:300]


def source_gate(city: CityConfig, source_id: str, store: Store, env: dict[str, str], now: datetime,
                stopped: set[str] | None = None) -> tuple[SourceConfig, Settings]:
    """Raise GateClosed with the reason when no call may be made."""
    src = city.source(source_id)
    if src is None or src.adapter != ADAPTER:
        raise GateClosed(f"{source_id} is not a Reddit counts source in the {city.id} city file.")
    s = Settings.from_source(src)
    if not src.enabled:
        raise GateClosed(f"{source_id} is switched off (enabled = false in the city file).")
    if not s.terms_approved:
        raise GateClosed(f"{source_id}: Reddit's Data API terms are not cleared for our use (terms_approved = false). "
                         "Every call is blocked, even with keys set.")
    if source_id in store.purged_sources():
        raise GateClosed(f"{source_id} was purged by the kill switch; no call is made.")
    if stopped and source_id in stopped:
        raise GateClosed(f"{source_id} is paused or opted out by staff; no call is made.")
    if not s.subreddits:
        raise GateClosed(f"{source_id} names no subreddit.")
    missing = [n for n in (ENV_ID, ENV_SECRET) if not (env.get(n) or "").strip()]
    if missing:
        raise GateClosed(f"{source_id}: key missing ({', '.join(missing)} not set); no call is made.")
    return src, s


def _day_bounds(now: datetime, tz, days: int) -> tuple[date, datetime]:
    today = now.astimezone(tz).date()
    first = today - timedelta(days=days - 1)
    return today, datetime.combine(first, time(0), tz)


class RedditCounts:
    def __init__(self, city: CityConfig, store: Store, fetcher: PoliteFetcher, optout: OptOutList, *,
                 source_id: str | None = None, env: dict[str, str] | None = None, var_dir: Path | None = None,
                 stopped: set[str] | None = None, source_ref: Callable[[], str] | None = None,
                 alert: Callable[[str, str, str], None] | None = None,
                 resolve_alert: Callable[[str], None] | None = None):
        self.city = city
        self.store = store
        self.fetcher = fetcher
        self.optout = optout
        self.source_id = source_id or f"reddit:{city.id}"
        self.env = dict(os.environ) if env is None else env
        self.var_dir = var_dir
        self.stopped = stopped or set()
        self.source_ref = source_ref           # Postgres: the public.sources uuid of this source
        self.alert = alert                     # alert(key, severity, message)
        self.resolve_alert = resolve_alert     # resolve_alert(key): closes the open alert after a good run
        self.clean = Cleaner()

    # -------------------------------------------------------------- state (failures only; no post ids)

    def _state_path(self) -> Path | None:
        if self.var_dir is None:
            return None
        return self.var_dir / "reddit" / f"{self.source_id.replace(':', '-')}-state.json"

    def _load_state(self) -> dict[str, Any]:
        p = self._state_path()
        try:
            return json.loads(p.read_text()) if p and p.exists() else {}
        except (OSError, ValueError):
            return {}

    def _save_state(self, state: dict[str, Any]) -> None:
        p = self._state_path()
        if p is None:
            return
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(state, indent=2, sort_keys=True))

    # -------------------------------------------------------------- calls

    def _user_agent(self) -> str:
        who = (self.env.get(ENV_USERNAME) or "").strip()
        tail = f" (by /u/{who})" if re.fullmatch(r"[A-Za-z0-9_-]{3,20}", who) else " (Plansy mention counts)"
        return f"server:plansy-mention-counts:v0.1{tail}"

    def _token(self) -> str:
        cid, secret = self.env[ENV_ID].strip(), self.env[ENV_SECRET].strip()
        basic = base64.b64encode(f"{cid}:{secret}".encode()).decode()
        self.clean.add(cid, secret, basic)
        resp = self.fetcher.post(TOKEN_URL, headers={"Authorization": f"Basic {basic}", "User-Agent": self._user_agent()},
                                 form_body={"grant_type": "client_credentials"})
        if resp.status != 200:
            raise FetchError(f"token request refused: HTTP {resp.status} (check the keys and the app type)")
        try:
            token = str(json.loads(resp.text).get("access_token") or "")
        except ValueError:
            token = ""
        if not token:
            raise FetchError("token request gave no token")
        self.clean.add(token)
        return token

    def _rate_stop(self, headers: dict[str, str], reserve: float) -> str:
        """A reason to stop now, from Reddit's rate-limit headers, or ''."""
        try:
            left = float(headers.get("x-ratelimit-remaining", ""))
        except ValueError:
            return ""
        if left <= reserve:
            reset = headers.get("x-ratelimit-reset", "?")
            return f"rate limit: {left:g} requests left (reserve {reserve:g}), resets in {reset} s"
        return ""

    # -------------------------------------------------------------- one run

    def run(self, now: datetime, dry_run: bool = False) -> Report:
        rep = Report(self.source_id, self.city.id, dry_run)
        try:
            src, s = source_gate(self.city, self.source_id, self.store, self.env, now, self.stopped)
        except GateClosed as e:
            rep.gate = str(e)
            return rep
        if self.store.db.is_pg and self.source_ref is None and not dry_run:
            rep.gate = f"{self.source_id} has no row in public.sources yet; no call is made."
            return rep
        tz = self.city.tz
        today, window_start = _day_bounds(now, tz, s.window_days)
        matchers, skipped = build_matchers(known_items(self.store, now, self.optout, window_start), s.one_word_names)
        rep.known, rep.skipped_names = len(matchers), len(skipped)
        state = self._load_state()
        calls = 0
        tallies: list[tuple[ListingResult, dict[tuple[str, str, str], int]]] = []
        try:
            rep.made_calls = True
            token = self._token()
            calls += 1
            headers = {"Authorization": f"bearer {token}", "User-Agent": self._user_agent()}
            kinds = ["posts"] + (["comments"] if s.count_comments else [])
            for sub in s.subreddits:
                for kind in kinds:
                    lr = ListingResult(sub, ENDPOINTS[kind].format(sub=sub))
                    tally: dict[tuple[str, str, str], int] = {}
                    tallies.append((lr, tally))
                    rep.listings.append(lr)
                    calls = self._read_listing(lr, tally, kind, headers, matchers, s, calls, window_start, today, tz)
                    if lr.stopped and not lr.stopped.startswith("page cap"):
                        # A 429, a rate-limit header, an error or the call cap stops the whole run; no retry now.
                        rep.stopped = f"r/{sub} {kind}: {lr.stopped}"
                        rep.failed = lr.stopped.startswith(("HTTP", "error"))
                        raise _Stop()
        except _Stop:
            pass
        except (FetchError, ValueError) as e:
            rep.stopped = self.clean(f"error: {e}")
            rep.failed = True
        # Write every day each listing read completely, even when a later listing stopped.
        if not dry_run:
            rep.rows_written = self._write(tallies, now)
            self._after(rep, state, s, now)
        return rep

    def _read_listing(self, lr: ListingResult, tally: dict, kind: str, headers: dict[str, str],
                      matchers: list[Matcher], s: Settings, calls: int, window_start: datetime, today: date, tz) -> int:
        start_ts = window_start.timestamp()
        after = ""
        oldest: date | None = None
        covered = False
        for _ in range(s.max_pages_per_listing):
            if calls >= s.max_calls_per_run:
                lr.stopped = f"call cap {s.max_calls_per_run} reached"
                break
            url = f"{API_BASE}{lr.endpoint}?limit={s.page_limit}&raw_json=1" + (f"&after={after}" if after else "")
            try:
                resp = self.fetcher.get(url, headers=headers)
            except FetchError as e:  # a 429 (SourceBlocked) lands here too: stop, never retry
                calls += 1
                lr.calls += 1
                msg = self.clean(str(e))
                lr.stopped = "HTTP 429, rate limited; not retrying" if "429" in msg else f"error: {msg}"
                break
            calls += 1
            lr.calls += 1
            if resp.status != 200:
                lr.stopped = f"HTTP {resp.status}; not retrying"
                break
            try:
                data = json.loads(resp.text).get("data") or {}
            except (ValueError, AttributeError):
                lr.stopped = "error: the answer was not a Reddit listing"
                break
            children = data.get("children") or []
            for child in children:
                d = child.get("data") if isinstance(child, dict) else None
                if not isinstance(d, dict):
                    continue
                try:
                    created = float(d.get("created_utc"))
                except (TypeError, ValueError):
                    continue
                if created < start_ts:
                    covered = True
                    break
                day = datetime.fromtimestamp(created, timezone.utc).astimezone(tz).date()
                if day > today:
                    continue
                oldest = day if oldest is None or day < oldest else oldest
                text = f"{d.get('title') or ''}\n{d.get('selftext') or ''}" if kind == "posts" else str(d.get("body") or "")
                lr.scanned += 1
                for kind_id in matches(matchers, text):
                    key = (kind_id[0], kind_id[1], day.isoformat())
                    tally[key] = tally.get(key, 0) + 1
                del text  # nothing of the post outlives this loop
            nxt = data.get("after")
            rate = self._rate_stop(resp.headers, s.ratelimit_reserve)
            if covered or not children or not nxt:
                covered = True
                if rate:
                    lr.stopped = rate
                break
            if rate:
                lr.stopped = rate
                break
            after = str(nxt) if re.fullmatch(r"t[13]_[a-z0-9]{1,16}", str(nxt)) else ""
            if not after:
                covered = True
                break
        else:
            lr.stopped = lr.stopped or f"page cap {s.max_pages_per_listing} reached"
        # Which days were read completely: all of them when the window start was passed (or the listing ended);
        # otherwise only the days after the oldest (partly read) day.
        first = window_start.date()
        days = [first + timedelta(days=i) for i in range((today - first).days + 1)]
        if covered:
            done = days
        elif oldest is not None:
            done = [d for d in days if d > oldest]
        else:
            done = []
        lr.complete_days = [d.isoformat() for d in done]
        for key in [k for k in tally if k[2] not in lr.complete_days]:
            del tally[key]
        lr.mentions = sum(tally.values())
        return calls

    def _write(self, tallies, now: datetime) -> int:
        db = self.store.db
        ref = self.source_ref() if self.source_ref else self.source_id
        n = 0
        for lr, tally in tallies:
            for day in lr.complete_days:
                db.execute("delete from reddit_mention_counts where source_key = ? and subreddit = ? and endpoint = ? and day = ?",
                           (self.source_id, lr.subreddit, lr.endpoint, day))
            for (kind, item_id, day), count in sorted(tally.items()):
                db.execute(
                    """insert into reddit_mention_counts (source_key, source_id, item_kind, item_id, subreddit, day, mentions,
                         endpoint, licence_class, fetched_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (self.source_id, ref, kind, item_id, lr.subreddit, day, count, lr.endpoint, LICENCE_CLASS, _iso(now)))
                n += 1
        db.commit()
        return n

    def _after(self, rep: Report, state: dict[str, Any], s: Settings, now: datetime) -> None:
        """Failures in a row; one alert when they reach `alert_after_failures`, resolved on the next good run.
    The next hourly run is the retry."""
        if rep.failed:
            state["failures"] = int(state.get("failures", 0)) + 1
            state["last_error"] = self.clean(rep.stopped)
            state["last_error_at"] = _iso(now)
            # Notify once per outage: only on the run that first reaches the threshold. Later failed runs are silent.
            if state["failures"] == s.alert_after_failures and self.alert is not None:
                msg = f"Reddit counts {self.source_id} failed {state['failures']} runs in a row; last: {state['last_error']}"
                self.alert(f"reddit_counts_failing:{self.source_id}", "warn", msg)
                rep.alert = msg
        else:
            if self.resolve_alert is not None:
                self.resolve_alert(f"reddit_counts_failing:{self.source_id}")  # so a second outage alerts again
            state["failures"] = 0
            state["last_ok_at"] = _iso(now)
            state.pop("last_error", None)
        self._save_state(state)


class _Stop(Exception):
    pass
