"""Instagram as a discovery source, through Meta's official APIs only (plan/10 sections 2 and 4).

Two adapters, both OFF by default and both reading their token by environment-variable NAME only (the
token is never in discovery's config, the repo, a log line or a RawItem):

  ig_business_discovery  Our own Instagram professional account asks the Business Discovery API for the
                         newest posts of a list of PUBLIC business or creator accounts we name.
                         One call per account returns the profile and its latest posts.
  ig_connected           A venue that connected its own Instagram (Instagram Login, after the claim):
                         the venue's own posts, read with that venue's own token. Source type
                         `claimed_venue` (reliability 1.0).

What a post becomes (facts and links only; the caption is never stored):
  * a caption that passes the keyword pre-filter (prefilter.looks_like_event) gives an EVENT lead, or the
    model-read events when an extractor is set (the same path web pages take);
  * a caption that announces an opening, move, pop-up or closure gives a VENUE_CHANGE lead.
  Leads carry no date, so the pipeline queues them for a person to read (never rejects them). The caption, scrubbed of phone numbers and
  emails and cut to 1,500 characters, rides along as `_text` for the rules only (like extract.py).

Limits we obey (plan/10 section 4):
  * Rate-limit headers (X-App-Usage, X-Business-Use-Case-Usage) are read after every call; at or above
    `stop_at_percent` (default 90), or when Meta says when access returns, the run stops with a logged
    reason. A 429 or a Meta rate-limit error code stops it too. Accounts are visited least recently
    checked first, so a stopped run does not always starve the same accounts.
  * Newest-post check: one call per account, whatever happens. The newest post and the ids already seen
    are remembered per account (`state_file`, written only on a real run, not a dry run), so an
    unchanged account yields nothing new.
  * Business and creator accounts only. An account marked personal in the list, or one Meta refuses as
    not a business account, is flagged "not reachable" and never read again (until the flag is removed).
  * HTTP goes only through the run's Fetcher; the token travels in an Authorization header, never in the
    URL, so the fetcher's log cannot hold it.

Options (ig_business_discovery): `token_env`, `user_id_env` (names of environment variables),
`accounts` (handles or {handle, venue, personal}) and/or `accounts_file` (one `handle | flag` per line),
`api_base`, `api_version`, `posts_per_call` (default 12), `max_age_days` (21), `max_calls_per_run` (400),
`stop_at_percent` (90), `state_file`, `prefilter` (true).
Options (ig_connected): `venues` (list of {handle, venue, token_env}) and/or `venues_file`
(`handle | venue name | TOKEN_ENV_NAME` per line), plus the same API, state and limit options.
"""

from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import quote

from .. import privacy
from ..fetch import Blocked, FetchError, Response, SourceBlocked
from ..models import ItemKind, RawItem, stable_id
from ..optout import norm_handle
from ..prefilter import looks_like_event
from .base import BaseAdapter

TEXT_MAX = 1500  # the same cap extract.py uses for text the rules read and nobody stores
SEEN_KEEP = 60  # post ids remembered per account
SECRET_OPTIONS = ("token", "access_token", "secret", "app_secret", "client_secret", "password")  # never kept in config
UNSURE_TO_STOP = 3  # this many code-110 refusals in a row (no subcode) stop the run, and flag nothing
ERRORS_TO_STOP = 3  # this many failed calls in a row stop the run: the API looks down

# Meta error codes: rate limiting, bad or expired token, "not a business account".
RATE_CODES = {4, 17, 32, 613, 80002, 80004}
TOKEN_CODES = {102, 190}
NOT_BUSINESS_CODES = {110}
NOT_BUSINESS_SUBCODES = {2207013}

_HANDLE = re.compile(r"^[a-z0-9._]{1,30}$")
_OPENING_SOON = re.compile(r"\b(opening soon|coming soon|grand opening|opens? (?:on |this |next )|launching soon)\b", re.I)
_OPENED = re.compile(r"\b(now open|we(?:'re| are) (?:now )?open(?:ed)?|just opened|officially open|doors are open)\b", re.I)
_MOVED = re.compile(r"\b(we(?:'ve| have) moved|new location|moving to|relocat(?:ed|ing))\b", re.I)
_TEMP_CLOSED = re.compile(r"\b(temporarily closed|closed for (?:renovation|refurb\w*|maintenance)|closed until)\b", re.I)
_PERM_CLOSED = re.compile(r"\b(permanently closed|closing down|closing (?:our doors )?for good|final day)\b", re.I)
_POP_UP = re.compile(r"\b(pop[- ]?up)\b", re.I)
CHANGE_RULES: list[tuple[re.Pattern[str], str]] = [
    (_PERM_CLOSED, "permanent_closure"),
    (_TEMP_CLOSED, "temporary_closure"),
    (_MOVED, "moved"),
    (_OPENING_SOON, "opening_soon"),
    (_OPENED, "opening"),
    (_POP_UP, "pop_up"),
]


def change_type_of(caption: str) -> str | None:
    """An opening, move, pop-up or closure the caption announces, by rules. None when it announces none."""
    for rx, change in CHANGE_RULES:
        if rx.search(caption):
            return change
    return None


# ---------------------------------------------------------------- rate-limit headers


@dataclass
class Usage:
    """The tightest rate-limit reading in one response."""

    percent: float = 0.0
    regain_seconds: int = 0
    where: str = ""


def _header(headers: dict[str, str], name: str) -> str:
    for k, v in (headers or {}).items():
        if k.lower() == name:
            return v
    return ""


def read_usage(headers: dict[str, str]) -> Usage:
    """Read X-App-Usage ({"call_count":28,"total_time":25,"total_cputime":25}) and
    X-Business-Use-Case-Usage ({"<id>":[{"type":"instagram","call_count":..,"estimated_time_to_regain_access":0}]}).
    Anything we cannot read counts as no reading (the 429 and error-code checks still apply)."""
    best = Usage()

    def take(where: str, d: Any) -> None:
        if not isinstance(d, dict):
            return
        for key in ("call_count", "total_time", "total_cputime"):
            try:
                pct = float(d.get(key) or 0)
            except (TypeError, ValueError):
                continue
            if pct > best.percent:
                best.percent, best.where = pct, f"{where} {key}"
        try:
            regain = int(d.get("estimated_time_to_regain_access") or 0)
        except (TypeError, ValueError):
            regain = 0
        if regain > best.regain_seconds:
            best.regain_seconds, best.where = regain, best.where or where

    raw = _header(headers, "x-app-usage")
    if raw:
        try:
            take("x-app-usage", json.loads(raw))
        except ValueError:
            pass
    raw = _header(headers, "x-business-use-case-usage")
    if raw:
        try:
            blob = json.loads(raw)
            for entries in (blob.values() if isinstance(blob, dict) else []):
                for entry in entries if isinstance(entries, list) else []:
                    take("x-business-use-case-usage", entry)
        except ValueError:
            pass
    return best


# ---------------------------------------------------------------- one account to read


@dataclass
class Target:
    handle: str
    venue: str | None = None
    token_env: str | None = None
    personal: bool = False  # listed as a personal account: not reachable, never called


@dataclass
class Result:
    status: str  # ok | not_reachable | unsure | token | rate | error
    posts: list[dict[str, Any]] = field(default_factory=list)
    name: str | None = None
    detail: str = ""


class _IgAdapter(BaseAdapter):
    """What both Instagram adapters share: targets, one call each, usage headers, state and leads."""

    default_base = "https://graph.facebook.com"
    default_version = "v23.0"
    media_fields = "id,caption,timestamp,permalink,media_type"

    def __init__(self, *a: Any, **kw: Any):
        super().__init__(*a, **kw)
        self.notes: list[str] = []  # plain reasons for what was skipped or stopped (also in `errors`)
        self.stats: dict[str, int] = {"accounts": 0, "calls": 0, "new_posts": 0, "filtered": 0, "unchanged": 0,
                                      "not_reachable": 0, "skipped": 0}
        self._secrets: list[str] = []

    # -- helpers

    def say(self, message: str) -> None:
        """Log a plain reason: kept in `notes` and reported with the run's errors."""
        line = f"{self.source.id}: {message}"
        for s in self._secrets:
            line = line.replace(s, "***")
        self.notes.append(line)
        self.errors.append(line)

    def _num(self, key: str, default: int) -> int:
        try:
            return int(self.opt.get(key, default))
        except (TypeError, ValueError):
            return default

    def _base(self) -> str:
        return str(self.opt.get("api_base") or self.default_base).rstrip("/") + "/" + str(self.opt.get("api_version") or self.default_version)

    def _holds_secret(self, entry: dict[str, Any]) -> bool:
        """True (with a plain reason) when an account or venue entry keeps a secret in config."""
        held = [k for k in entry if str(k).lower() in SECRET_OPTIONS]
        if held:
            self.say(f"refused an entry: option {held[0]!r} would keep a secret in config; "
                     "use token_env (the name of an environment variable) instead")
        return bool(held)

    def _env(self, name: str | None) -> str:
        return (os.environ.get(name or "", "") or "").strip() if name else ""

    # -- targets (subclasses)

    def targets(self) -> list[Target]:  # pragma: no cover (overridden)
        raise NotImplementedError

    def start(self) -> bool:
        """Checks before any call (token present, and so on). False: skipped, reason already logged."""
        return True

    def token_for(self, t: Target) -> str:  # pragma: no cover (overridden)
        raise NotImplementedError

    def url_for(self, t: Target) -> str:  # pragma: no cover (overridden)
        raise NotImplementedError

    def parse(self, t: Target, body: dict[str, Any]) -> tuple[list[dict[str, Any]], str | None]:  # pragma: no cover
        raise NotImplementedError

    # -- state (the newest-post check)

    def state_path(self) -> Path:
        name = self.opt.get("state_file") or f"var/social/{re.sub(r'[^a-z0-9]+', '-', self.source.id.lower()).strip('-')}-state.json"
        return self.path(str(name))

    def load_state(self) -> dict[str, Any]:
        p = self.state_path()
        try:
            data = json.loads(p.read_text()) if p.exists() else {}
        except (OSError, ValueError):
            self.say(f"state file {p.name} could not be read; every account is treated as new this run")
            data = {}
        return data if isinstance(data, dict) else {}

    def save_state(self, state: dict[str, Any]) -> None:
        if self.ctx.pages is None:  # a dry run remembers nothing
            return
        p = self.state_path()
        try:
            p.parent.mkdir(parents=True, exist_ok=True)
            tmp = p.with_suffix(".tmp")
            tmp.write_text(json.dumps(state, indent=1, sort_keys=True) + "\n")
            tmp.replace(p)
        except OSError as e:
            self.say(f"state file could not be written ({e})")

    # -- one call

    def call(self, t: Target) -> tuple[Result, Usage]:
        token = self.token_for(t)
        self._secrets = [token] if token else []
        url = self.url_for(t)
        self.stats["calls"] += 1
        try:
            resp = self.ctx.fetcher.get(url, headers={"Authorization": f"Bearer {token}", "Accept": "application/json"})
        except SourceBlocked as e:
            return Result("rate", detail=f"the API pushed back ({_clean(e, token)})"), Usage()
        except Blocked as e:
            return Result("error", detail=f"the fetcher refused the API host ({_clean(e, token)}); see README, Social sources"), Usage()
        except FetchError as e:
            return Result("error", detail=_clean(e, token)), Usage()
        usage = read_usage(resp.headers)
        return self.interpret(t, resp), usage

    def interpret(self, t: Target, resp: Response) -> Result:
        try:
            body = json.loads(resp.text) if resp.text else {}
        except ValueError:
            return Result("error", detail=f"HTTP {resp.status}: not JSON")
        err = body.get("error") if isinstance(body, dict) else None
        if resp.status == 429:
            return Result("rate", detail="HTTP 429")
        if err or resp.status >= 400:
            err = err if isinstance(err, dict) else {}
            code, sub = err.get("code"), err.get("error_subcode")
            what = f"HTTP {resp.status}, Meta code {code}" + (f"/{sub}" if sub else "")
            if code in RATE_CODES:
                return Result("rate", detail=what)
            if code in TOKEN_CODES or resp.status == 401:
                return Result("token", detail=what)
            if self.reads_business_only and sub in NOT_BUSINESS_SUBCODES:
                return Result("not_reachable", detail=what)
            if self.reads_business_only and code in NOT_BUSINESS_CODES:
                # code 110 alone also comes with a wrong user id of ours or a Meta fault: not proof about this account
                return Result("unsure", detail=what)
            return Result("error", detail=what)
        posts, name = self.parse(t, body)
        return Result("ok", posts=posts, name=name)

    reads_business_only = False

    # -- the run

    def fetch(self) -> list[RawItem]:
        if not self.start():
            return []
        targets = self.targets()
        if not targets:
            self.say("skipped: no accounts are listed")
            return []
        state = self.load_state()
        accounts: dict[str, Any] = state.setdefault("accounts", {})
        now = self.ctx.now
        items: list[RawItem] = []
        # Least recently checked first; accounts never checked come before all others.
        targets.sort(key=lambda t: (accounts.get(t.handle, {}).get("checked_at") or ""))
        max_calls = self._num("max_calls_per_run", 400)
        stop_at = float(self.opt.get("stop_at_percent", 90))
        in_a_row = 0
        unsure_in_a_row = 0
        for t in targets:
            self.stats["accounts"] += 1
            mine = accounts.setdefault(t.handle, {})
            if self.ctx.optout.handle_blocked(t.handle):
                self.stats["skipped"] += 1
                self.notes.append(f"{self.source.id}: @{t.handle} is on the opt-out list; not called")
                continue
            if t.personal or mine.get("not_reachable"):
                self.stats["not_reachable"] += 1
                why = "listed as a personal account" if t.personal else mine["not_reachable"]
                self.notes.append(f"{self.source.id}: @{t.handle} not reachable ({why}); never read")
                continue
            if self.stats["calls"] >= max_calls:
                self.say(f"stopped: {max_calls} calls this run (max_calls_per_run); the rest next run")
                break
            result, usage = self.call(t)
            if result.status != "unsure":
                unsure_in_a_row = 0
            if result.status == "ok":
                in_a_row = 0
                mine["checked_at"] = now.isoformat()
                items.extend(self.read_posts(t, result, mine))
            elif result.status == "not_reachable":
                in_a_row = 0
                mine.update(not_reachable=f"Meta does not return it ({result.detail}); personal, age-gated or not a business account",
                            checked_at=now.isoformat())
                self.stats["not_reachable"] += 1
                self.say(f"@{t.handle} not reachable: {mine['not_reachable']}. Flagged; never read again until the flag is removed")
            elif result.status == "unsure":
                unsure_in_a_row += 1
                self.stats["not_reachable"] += 1
                self.say(f"@{t.handle}: Meta answered code 110 without saying the account is not a business account "
                         f"({result.detail}); not flagged, tried again next run")
                if unsure_in_a_row >= UNSURE_TO_STOP:
                    self.say(f"stopped: {UNSURE_TO_STOP} accounts in a row were refused with code 110; "
                             "check our user id and token (or a Meta fault). No account was flagged")
                    break
            elif result.status == "token":
                if self.reads_business_only:  # our own token: nothing else can work either
                    self.say(f"stopped: our token was refused ({result.detail}). Make a new token and set it in the environment")
                    break
                self.say(f"@{t.handle}: the venue's token was refused ({result.detail}); the venue must connect Instagram again")
            elif result.status == "rate":
                self.say(f"stopped: rate limit ({result.detail}); {self.stats['accounts'] - 1} accounts done, the rest next run")
                break
            else:
                in_a_row += 1
                self.say(f"@{t.handle}: call failed ({result.detail})")
                if in_a_row >= ERRORS_TO_STOP:
                    self.say(f"stopped: {ERRORS_TO_STOP} failed calls in a row; the API looks down")
                    break
            if usage.percent >= stop_at or usage.regain_seconds > 0:
                why = f"{usage.where} at {usage.percent:g}% (stop at {stop_at:g}%)"
                if usage.regain_seconds:
                    why += f", Meta says access returns in {usage.regain_seconds} minutes"
                self.say(f"stopped: rate limit ({why}); {self.stats['accounts']} accounts done, the rest next run")
                break
        self.save_state(state)
        return items

    # -- posts to leads

    def read_posts(self, t: Target, result: Result, mine: dict[str, Any]) -> list[RawItem]:
        now = self.ctx.now
        horizon = now - timedelta(days=self._num("max_age_days", 21))
        seen: list[str] = list(mine.get("seen") or [])
        posts = [p for p in result.posts if p.get("id")]
        posts.sort(key=lambda p: _when(p) or datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        fresh = [p for p in posts if str(p["id"]) not in seen and (_when(p) or now) >= horizon]
        if posts:
            mine["newest_id"] = str(posts[0]["id"])
            mine["newest_at"] = (_when(posts[0]) or now).isoformat()
            mine["seen"] = ([str(p["id"]) for p in posts] + seen)[:SEEN_KEEP]
        if not fresh:
            self.stats["unchanged"] += 1
            return []
        out: list[RawItem] = []
        for p in fresh:
            self.stats["new_posts"] += 1
            out.extend(self.leads(t, result.name or t.venue or t.handle, p))
        return out

    def leads(self, t: Target, venue: str, post: dict[str, Any]) -> list[RawItem]:
        caption = (privacy.scrub(str(post.get("caption") or "")) or "")[:TEXT_MAX]
        permalink = str(post.get("permalink") or "")
        if not caption or not permalink:
            self.stats["filtered"] += 1
            return []
        posted = _when(post)
        base = {"instagram": t.handle, "venue_name": venue, "source_url": permalink, "_text": caption}
        if posted:
            base["posted_at"] = posted
        ext = stable_id("ig", self.source.id, post["id"])
        out: list[RawItem] = []

        def make(kind: ItemKind, fields: dict[str, Any], flags: set[str], what: str) -> RawItem:
            return RawItem(source=self.source.id, source_type=self.source.source_type, url=permalink, licence=self.source.licence,
                           fetched_at=self.ctx.now, kind=kind, fields=fields,
                           evidence={k: f"instagram caption ({what})" for k in fields if k in ("title", "name", "change_type")},
                           flags=flags, external_id=f"{ext}:{what}")

        change = change_type_of(caption)
        if change:
            out.append(make(ItemKind.VENUE_CHANGE, {**base, "name": venue, "change_type": change},
                            {"social_lead"}, "change"))
        if looks_like_event(caption) or self.opt.get("prefilter", True) is False:
            read: list[RawItem] = []
            if self.ctx.extractor is not None:
                read = self.ctx.extractor.read_text(self.source, permalink, caption, self.ctx.now)
                for it in read:
                    it.fields.setdefault("instagram", t.handle)
                    it.fields.setdefault("venue_name", venue)
                    it.fields.setdefault("source_url", permalink)
            if read:
                out.extend(read)
            else:
                # No model reading yet (no key, zero spend, or still waiting): a lead for a person.
                out.append(make(ItemKind.EVENT, {**base, "title": f"Possible event announced by {venue} on Instagram"},
                                {"social_lead", "date_ambiguous"}, "event"))
        if not out:
            self.stats["filtered"] += 1  # not about an event or a change: skipped, costs nothing
        return out


def _clean(e: Exception, token: str) -> str:
    text = str(e)
    return text.replace(token, "***") if token else text


def _when(post: dict[str, Any]) -> datetime | None:
    v = post.get("timestamp")
    if not v:
        return None
    try:
        d = datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _handle(value: Any) -> str:
    h = norm_handle(str(value or ""))
    return h if _HANDLE.match(h) else ""


# ---------------------------------------------------------------- Business Discovery


class IgBusinessDiscoveryAdapter(_IgAdapter):
    name = "ig_business_discovery"
    reads_business_only = True

    def start(self) -> bool:
        self._token = self._env(self.opt.get("token_env", "PLANSY_IG_DISCOVERY_TOKEN"))
        self._user = self._env(self.opt.get("user_id_env", "PLANSY_IG_DISCOVERY_USER_ID"))
        self._secrets = [self._token] if self._token else []
        if not self._token or not self._user:
            missing = [n for n, v in ((self.opt.get("token_env", "PLANSY_IG_DISCOVERY_TOKEN"), self._token),
                                      (self.opt.get("user_id_env", "PLANSY_IG_DISCOVERY_USER_ID"), self._user)) if not v]
            self.say("skipped: no Instagram token in the environment (not set: " + ", ".join(missing) + "). Nothing was called")
            return False
        return True

    def targets(self) -> list[Target]:
        out: dict[str, Target] = {}
        entries: list[Any] = list(self.opt.get("accounts") or [])
        f = self.opt.get("accounts_file")
        if f:
            p = self.path(str(f))
            if p.exists():
                for line in p.read_text().splitlines():
                    line = line.split("#", 1)[0].strip()
                    if not line:
                        continue
                    parts = [x.strip() for x in line.split("|")]
                    entries.append({"handle": parts[0], "personal": len(parts) > 1 and parts[1].lower() in ("personal", "not_reachable", "no")})
            else:
                self.say(f"account list {p} not found")
        for e in entries:
            d = e if isinstance(e, dict) else {"handle": e}
            if self._holds_secret(d):
                continue
            h = _handle(d.get("handle"))
            if not h:
                self.say(f"ignored an account entry that is not an Instagram handle: {str(d.get('handle'))[:40]!r}")
                continue
            out[h] = Target(handle=h, venue=d.get("venue"), personal=bool(d.get("personal") or d.get("reachable") is False))
        return list(out.values())

    def token_for(self, t: Target) -> str:
        return self._token

    def url_for(self, t: Target) -> str:
        n = max(1, min(50, self._num("posts_per_call", 12)))
        fields = (f"business_discovery.username({t.handle})"
                  f"{{username,name,media_count,media.limit({n}){{{self.media_fields},like_count,comments_count}}}}")
        return f"{self._base()}/{quote(self._user, safe='')}?fields={quote(fields, safe='(){},.')}"

    def parse(self, t: Target, body: dict[str, Any]) -> tuple[list[dict[str, Any]], str | None]:
        bd = body.get("business_discovery")
        if not isinstance(bd, dict):
            return [], None
        media = (bd.get("media") or {}).get("data") or []
        name = privacy.scrub(str(bd.get("name") or "")) or None
        return [m for m in media if isinstance(m, dict)], name


# ---------------------------------------------------------------- a venue's own account


class IgConnectedAdapter(_IgAdapter):
    name = "ig_connected"
    default_base = "https://graph.instagram.com"

    def start(self) -> bool:
        return True

    def targets(self) -> list[Target]:
        out: dict[str, Target] = {}
        entries: list[Any] = list(self.opt.get("venues") or [])
        f = self.opt.get("venues_file")
        if f:
            p = self.path(str(f))
            if p.exists():
                for line in p.read_text().splitlines():
                    line = line.split("#", 1)[0].strip()
                    if line:
                        parts = [x.strip() for x in line.split("|")]
                        entries.append({"handle": parts[0], "venue": parts[1] if len(parts) > 1 else None,
                                        "token_env": parts[2] if len(parts) > 2 else None})
            else:
                self.say(f"venue list {p} not found")
        for d in entries:
            d = d if isinstance(d, dict) else {"handle": d}
            if self._holds_secret(d):
                continue
            h = _handle(d.get("handle"))
            if not h:
                self.say(f"ignored a venue entry that is not an Instagram handle: {str(d.get('handle'))[:40]!r}")
                continue
            env = str(d.get("token_env") or "")
            if not env or not re.fullmatch(r"[A-Z][A-Z0-9_]{2,63}", env):
                self.say(f"@{h} skipped: no token variable NAME is set for this venue (token_env)")
                continue
            if not self._env(env):
                self.say(f"@{h} skipped: no token in the environment (variable {env} is not set)")
                self.stats["skipped"] += 1
                continue
            out[h] = Target(handle=h, venue=d.get("venue"), token_env=env)
        return list(out.values())

    def token_for(self, t: Target) -> str:
        return self._env(t.token_env)

    def url_for(self, t: Target) -> str:
        n = max(1, min(50, self._num("posts_per_call", 12)))
        return f"{self._base()}/me/media?fields={quote(self.media_fields, safe=',')}&limit={n}"

    def parse(self, t: Target, body: dict[str, Any]) -> tuple[list[dict[str, Any]], str | None]:
        return [m for m in (body.get("data") or []) if isinstance(m, dict)], t.venue
