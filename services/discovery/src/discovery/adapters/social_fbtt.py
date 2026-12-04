"""Venue-connected Facebook Page and TikTok accounts (plan/10 sections 2 row 6 and 4; workstream B40).

A venue that has claimed its place on Plansy may connect its own Facebook Page or TikTok account. This
file reads only what such an account publishes about itself:

- `FbPageConnectedAdapter` (`fb_page_connected`): the Page's upcoming events become event items with a
  start time and place; its posts that look like a dated thing to go to become leads.
- `TikTokConnectedAdapter` (`tiktok_connected`, Display API shape): video captions that look like a dated
  thing to go to become leads.

Rules this file keeps (plan/10 section 4 and the part brief):
- Off by default. A source reads nothing unless it is switched on, and a venue is read only when its token
  is in the environment. Config holds the *name* of the environment variable (`token_env`), never a token;
  an option that looks like a token itself is refused.
- Business accounts only. A venue must say `account_type = "business"` (a Facebook Page counts); anything
  else is flagged "not reachable" and is never read.
- Polite to the platform. Rate-limit headers are read after every reply and obeyed: at 80% of a limit (or
  when the platform says when access returns) every further call stops for the run. A check
  costs one call (newest post, plus the upcoming events' ids and updated times); when nothing changed, the last reading is replayed from the page memory, so an
  unchanged account costs one call. A full re-read happens every `full_read_days` (default 7) anyway.
- An expired token, a refused permission or a rate limit stops that venue (or the whole source, for a
  rate limit) with a logged, plain reason. It never crashes the run.
- HTTP only through the fetcher in the context. The token goes in the Authorization header, so it is never
  in a URL, a log line or the page memory.
- Facts only. Captions are used to decide and are not stored; a lead keeps a short title, the time posted
  and a link. Phone numbers and emails are removed from any text kept.

No real Meta or TikTok call is made by any test: tests hand in a fetcher that returns saved, made-up replies.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import re
from datetime import datetime, timezone
from typing import Any, Mapping

from .. import privacy
from ..fetch import Blocked, FetchError, PageRefused, Response, SourceBlocked
from ..models import ItemKind, RawItem, stable_id
from ..pages import PageState, _raw_to_json, cache_form
from ..prefilter import looks_like_event
from .base import AdapterContext, BaseAdapter
from .feeds import _parse_any_date, short_text, text_flags

log = logging.getLogger("discovery.social_fbtt")

ENV_NAME = re.compile(r"^[A-Z][A-Z0-9_]{2,79}$")
#: option names that would put a secret in config; refused whatever their value
SECRET_OPTIONS = ("token", "access_token", "secret", "app_secret", "client_secret", "password")
TITLE_CHARS = 90


class _Stop(Exception):
    """Reading must stop: for one venue (`scope="venue"`) or for the whole source this run (`scope="all"`)."""

    def __init__(self, scope: str, reason: str, not_reachable: bool = False):
        super().__init__(reason)
        self.scope = scope
        self.reason = reason
        self.not_reachable = not_reachable


def _title_of(text: str) -> str:
    first = next((ln.strip() for ln in text.splitlines() if ln.strip()), "")
    first = privacy.scrub(re.sub(r"\s+", " ", first)) or ""
    return first if len(first) <= TITLE_CHARS else first[: TITLE_CHARS - 1].rstrip() + "…"


def _percent(v: Any) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


class _SocialBase(BaseAdapter):
    """What both connectors share: venue list, token lookup, rate-limit care, memory and stop reasons."""

    #: label in messages and flags
    platform = ""
    #: starting licence if config leaves it empty
    default_licence = ""

    def __init__(self, source, ctx: AdapterContext, env: Mapping[str, str] | None = None):
        super().__init__(source, ctx)
        self.env: Mapping[str, str] = os.environ if env is None else env
        #: venue id -> why it was not read (or was stopped); read by tests and the night report
        self.skipped: dict[str, str] = {}
        #: venues flagged "not reachable" (a personal or unreadable account)
        self.not_reachable: list[str] = []
        self.calls = 0
        self.stats: dict[str, int] = {}  # "filtered": captions the pre-filter dropped
        self._paused: str | None = None

    # ------------------------------------------------------------ the run

    def fetch(self) -> list[RawItem]:
        if not self.source.enabled:
            self._say("source", "switched off (off by default until a venue connects and Nilay says yes)")
            return []
        refused = [k for k in self.opt if k.lower() in SECRET_OPTIONS]
        if refused:
            self._say("source", f"refused: option {refused[0]!r} would keep a secret in config; "
                                "use token_env (the name of an environment variable) instead")
            return []
        venues = self.opt.get("venues") or []
        if not isinstance(venues, list) or not venues:
            self._say("source", "no venue has connected this account type yet; nothing to read")
            return []
        items: list[RawItem] = []
        for n, venue in enumerate(venues):
            vid = self._venue_id(venue, n)
            if self._paused:
                self._say(vid, f"not read this run: {self._paused}")
                continue
            ready = self._ready(venue, vid)
            if ready is None:
                continue
            if self._flagged(vid):
                self.not_reachable.append(vid)
                self._say(vid, "not reachable: Meta did not return this account on an earlier run; flagged, never read")
                continue
            try:
                items.extend(self._read_venue(venue, vid, ready))
            except _Stop as stop:
                if stop.not_reachable:
                    self.not_reachable.append(vid)
                    self._flag(vid)
                self._say(vid, stop.reason)
                if stop.scope == "all":
                    self._paused = stop.reason
        return items

    def _venue_id(self, venue: Any, n: int) -> str:
        return str(venue.get("id") or venue.get("name") or f"venue{n}") if isinstance(venue, dict) else f"venue{n}"

    def _say(self, who: str, reason: str) -> None:
        """Record a stop or skip: in the run's errors (plain words) and in the log."""
        self.skipped[who] = reason
        msg = f"{self.source.id}: {who}: {reason}"
        self.errors.append(msg)
        log.warning(msg)

    def _ready(self, venue: Any, vid: str) -> str | None:
        """The venue's token, or None (with a plain reason) when the venue must not be read."""
        if not isinstance(venue, dict):
            self._say(vid, "venue entry is not a table; skipped")
            return None
        if str(venue.get("account_type", "")).lower() not in ("business", "page"):
            self.not_reachable.append(vid)
            self._say(vid, "not reachable: only business accounts are read, and this one is not marked as "
                           "a business account (never read)")
            return None
        held = [k for k in venue if str(k).lower() in SECRET_OPTIONS]
        if held:
            self._say(vid, f"refused: venue option {held[0]!r} would keep a secret in config; "
                           "use token_env (the name of an environment variable) instead")
            return None
        env_name = str(venue.get("token_env") or "")
        if not ENV_NAME.match(env_name):
            self._say(vid, "skipped: token_env must be the NAME of an environment variable "
                           "(capital letters, digits, underscore); the token itself is never kept in config")
            return None
        token = self.env.get(env_name)
        if not token:
            self._say(vid, f"skipped: no token (environment variable {env_name} is not set)")
            return None
        if not venue.get(self._account_key):
            self._say(vid, f"skipped: no {self._account_key} for this venue")
            return None
        return token

    _account_key = "account_id"

    def _read_venue(self, venue: dict[str, Any], vid: str, token: str) -> list[RawItem]:
        raise NotImplementedError

    # ------------------------------------------------------------ calling the platform

    def _call(self, token: str, url: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        """One call through the fetcher. Rate limits are read and obeyed; a bad reply raises `_Stop`."""
        if self._paused:
            raise _Stop("all", self._paused)
        headers = {"Authorization": f"Bearer {token}", "Accept": "application/json"}
        fetcher = self.ctx.fetcher
        try:
            if body is None:
                resp = fetcher.get(url, headers=headers)  # type: ignore[call-arg]
            else:
                post = getattr(fetcher, "post", None)
                if post is None:
                    raise _Stop("venue", "this fetcher cannot send POST yet (TikTok video.list needs it); "
                                         "nothing was sent")
                resp = post(url, headers=headers, json_body=body)
            self.calls += 1
        except _Stop:
            raise
        except PageRefused as e:
            raise _Stop("venue", f"the platform refused the token or permission ({_short(e)}); "
                                 "venue stopped, it must reconnect") from None
        except SourceBlocked as e:  # 429, a challenge, or a host that is resting
            raise _Stop("all", f"the platform pushed back ({_short(e)}); no more calls this run") from None
        except Blocked as e:
            raise _Stop("venue", f"the fetcher would not make this call ({_short(e)})") from None
        except FetchError as e:
            raise _Stop("venue", f"the call failed ({_short(e)}); venue stopped") from None
        self._read_limits(resp)
        data = self._json(resp)
        problem = self._problem(resp, data)
        if problem:
            raise _Stop(*problem)
        return data

    @staticmethod
    def _json(resp: Response) -> dict[str, Any]:
        try:
            data = json.loads(resp.text or "{}")
        except ValueError:
            data = None
        if not isinstance(data, dict):
            if resp.status >= 400:
                return {}
            raise _Stop("venue", f"the reply was not readable JSON (HTTP {resp.status}); venue stopped")
        return data

    def _read_limits(self, resp: Response) -> None:
        """Hook: a platform that reports its usage in headers pauses the run here."""

    def _problem(self, resp: Response, data: dict[str, Any]) -> tuple | None:
        raise NotImplementedError

    @staticmethod
    def _retry_note(resp: Response) -> str:
        ra = {k.lower(): v for k, v in (resp.headers or {}).items()}.get("retry-after", "")
        return f" Retry after {ra} seconds." if str(ra).isdigit() else ""

    # ------------------------------------------------------------ memory: an unchanged account costs one call

    @property
    def _pv(self) -> str:
        return f"{self.name}:{self.parser_version}"

    def _bucket(self) -> int:
        days = max(1, int(self.opt.get("full_read_days", 7) or 7))
        return self.ctx.now.toordinal() // days

    def _tag(self, newest_id: str | None) -> str:
        return f"{newest_id or 'none'}@{self._bucket()}"

    def _recall(self, key: str, url: str, tag: str) -> list[RawItem] | None:
        pages = self.ctx.pages
        if pages is None:
            return None
        st = pages.get(url, state_key=key)
        if st is None or not st.content_hash or st.parser_version != self._pv or st.sitemap_lastmod != tag:
            return None
        pages.count(self.source.id, "lastmod_skip")
        return st.replay(self.ctx.now)

    def _remember(self, key: str, url: str, tag: str, items: list[RawItem], raw_text: str) -> None:
        pages = self.ctx.pages
        if pages is None:
            return
        pages.count(self.source.id, "fetched")
        pages.count(self.source.id, "changed")
        kept = [_raw_to_json(cache_form(i, self.ctx.city)) for i in items]
        pages.save(PageState(url, self.source.id, None, None, tag, hashlib.sha1(raw_text.encode()).hexdigest(), kept,
                             self._pv, None, key), self.ctx.now, changed=True)

    def _flag_url(self, vid: str) -> str:
        return f"flag://{self.source.id}/{vid}/not-reachable"

    def _flagged(self, vid: str) -> bool:
        """True when an earlier run learnt that Meta does not return this account (kept in the page memory)."""
        pages = self.ctx.pages
        if pages is None:
            return False
        st = pages.get(self._flag_url(vid), state_key=self._key(vid, "not-reachable"))
        return st is not None and st.sitemap_lastmod == "not-reachable"

    def _flag(self, vid: str) -> None:
        pages = self.ctx.pages
        if pages is None:
            return
        pages.save(PageState(self._flag_url(vid), self.source.id, None, None, "not-reachable", "not-reachable", [],
                             self._pv, None, self._key(vid, "not-reachable")), self.ctx.now, changed=True)

    def _key(self, vid: str, kind: str) -> str:
        return f"social:{self.source.id}:{vid}:{kind}"

    # ------------------------------------------------------------ shared item building

    def _licence(self) -> str:
        return self.source.licence or self.default_licence

    def _lead(self, *, venue: dict[str, Any], vid: str, text: str, url: str, ext: str, posted: datetime | None,
              prefix: str) -> RawItem | None:
        """A caption or post that looks like a dated thing to go to becomes a lead; anything else costs nothing."""
        clean = privacy.scrub(text) or ""
        if not looks_like_event(clean):
            self.stats["filtered"] = self.stats.get("filtered", 0) + 1
            return None
        title = _title_of(clean)
        flags = text_flags(title, clean) | {"social_lead", "date_missing"}
        return RawItem(
            source=self.source.id, source_type=self.source.source_type, url=url, licence=self._licence(),
            fetched_at=self.ctx.now, kind=ItemKind.EVENT,
            fields={"title": title, "start": None, "venue_name": venue.get("name"), "organiser": venue.get("name"),
                    "area": venue.get("area"), "published": posted, "_text": short_text(clean),
                    "online": False, "location_hidden": False},
            evidence={"title": f"{prefix}:first line of caption", "venue_name": "connected venue"},
            flags=flags, external_id=stable_id(prefix, ext))


def _short(e: Exception) -> str:
    """An error message with any URL query removed (a query could carry a token on some fetchers)."""
    return re.sub(r"\?\S*", "", str(e))[:200]


# ============================================================================ Facebook Page


class FbPageConnectedAdapter(_SocialBase):
    """Options: `venues` (list of {id, name, page_id, token_env, account_type, area?}), `api_base`,
    `usage_stop_pct` (default 80), `full_read_days` (default 7), `limit` (default 25)."""

    name = "fb_page_connected"
    platform = "Facebook"
    default_licence = "venue-connected-facebook"
    _account_key = "page_id"

    API = "https://graph.facebook.com/v21.0"
    EVENT_FIELDS = "id,name,description,start_time,end_time,timezone,is_online,is_canceled,ticket_uri,place,event_times"
    POST_FIELDS = "id,message,created_time,permalink_url"
    CHECK_FIELDS = "posts.limit(1){{id}},events.time_filter(upcoming).limit({limit}){{id,updated_time,is_canceled}}"

    # Meta error codes (Graph API error reference)
    TOKEN_CODES = {102, 190, 458, 459, 460, 463, 467}
    RATE_CODES = {4, 17, 32, 341, 613} | set(range(80000, 80015))
    PERMISSION_CODES = {3, 10} | set(range(200, 300))
    MISSING_CODES = {803}

    def _base(self) -> str:
        return str(self.opt.get("api_base") or self.API).rstrip("/")

    def _read_limits(self, resp: Response) -> None:
        """X-App-Usage, X-Page-Usage and X-Business-Use-Case-Usage: stop at the limit we set (80% default)."""
        h = {k.lower(): v for k, v in (resp.headers or {}).items()}
        stop_at = _percent(self.opt.get("usage_stop_pct", 80))
        worst = 0.0
        regain = 0
        for name in ("x-app-usage", "x-page-usage"):
            try:
                u = json.loads(h.get(name) or "{}")
            except ValueError:
                u = {}
            if isinstance(u, dict):
                worst = max([worst] + [_percent(u.get(k)) for k in ("call_count", "total_time", "total_cputime")])
        try:
            bu = json.loads(h.get("x-business-use-case-usage") or "{}")
        except ValueError:
            bu = {}
        if isinstance(bu, dict):
            for rows in bu.values():
                for row in rows if isinstance(rows, list) else []:
                    if isinstance(row, dict):
                        worst = max([worst] + [_percent(row.get(k)) for k in ("call_count", "total_time", "total_cputime")])
                        regain = max(regain, int(_percent(row.get("estimated_time_to_regain_access"))))
        if regain > 0:
            self._paused = f"Meta says access returns in {regain} minutes; no more calls this run"
        elif worst >= stop_at:
            self._paused = f"Meta usage is at {worst:.0f}% of the limit (we stop at {stop_at:.0f}%); no more calls this run"

    def _problem(self, resp: Response, data: dict[str, Any]) -> tuple | None:
        err = data.get("error") if isinstance(data.get("error"), dict) else None
        if err is None and resp.status < 400:
            return None
        code = int(_percent(err.get("code"))) if err else 0
        sub = int(_percent(err.get("error_subcode"))) if err else 0
        msg = str((err or {}).get("message") or "")
        if resp.status == 429 or code in self.RATE_CODES:
            return "all", f"Meta rate limit (code {code or 429}); no more calls this run." + self._retry_note(resp)
        if resp.status == 401 or code in self.TOKEN_CODES or sub in self.TOKEN_CODES:
            return "venue", "token expired or revoked (Meta code %s); venue stopped, it must reconnect" % (code or 401)
        if resp.status == 403 or code in self.PERMISSION_CODES:
            return "venue", f"Meta refused a permission (code {code or 403}); venue stopped, it must reconnect"
        if code in self.MISSING_CODES or (code == 100 and re.search(r"does not exist|cannot be loaded|unsupported get", msg, re.I)):
            return "venue", "not reachable: Meta does not return this account (a personal or missing Page); never read", True
        if resp.status >= 500:
            return "venue", f"Meta server error (HTTP {resp.status}); venue stopped for this run"
        return "venue", f"Meta rejected the request (HTTP {resp.status}, code {code}); venue stopped"

    # ------------------------------------------------------------ one venue

    def _read_venue(self, venue: dict[str, Any], vid: str, token: str) -> list[RawItem]:
        base, page = self._base(), str(venue["page_id"])
        limit = int(self.opt.get("limit", 25) or 25)
        # 1. the check: ONE call that returns the newest post and the upcoming events' ids and updated times
        # (field expansion). Nothing changed, and both readings remembered: that is all. A cancelled or retimed
        # event changes its updated time, so it is noticed without a new post.
        check = self._call(token, f"{base}/{page}?fields={self.CHECK_FIELDS.format(limit=limit)}")
        posts = check.get("posts") if isinstance(check.get("posts"), dict) else {}
        rows = posts.get("data") if isinstance(posts.get("data"), list) else []
        newest = str(rows[0].get("id")) if rows and isinstance(rows[0], dict) else None
        evs = check.get("events") if isinstance(check.get("events"), dict) else {}
        marks = sorted(f"{e.get('id')}:{e.get('updated_time')}:{int(bool(e.get('is_canceled')))}"
                       for e in (evs.get("data") if isinstance(evs.get("data"), list) else []) if isinstance(e, dict))
        digest = hashlib.sha1("|".join(marks).encode()).hexdigest()[:12]
        tag = self._tag(f"{newest or 'none'}+{digest}")
        out: list[RawItem] = []
        for kind, fields, edge, parse in (
            ("events", self.EVENT_FIELDS, f"events?time_filter=upcoming&limit={limit}", self._events),
            ("posts", self.POST_FIELDS, f"posts?limit={limit}", self._posts),
        ):
            sep = "&" if "?" in edge else "?"
            url = f"{base}/{page}/{edge}{sep}fields={fields}"
            key = self._key(vid, kind)
            got = self._recall(key, url, tag)
            if got is None:
                data = self._call(token, url)
                got = parse(venue, vid, data)
                self._remember(key, url, tag, got, json.dumps(data, sort_keys=True))
            out.extend(got)
        return out

    def _events(self, venue: dict[str, Any], vid: str, data: dict[str, Any]) -> list[RawItem]:
        tz = self.ctx.city.tz
        items: list[RawItem] = []
        for ev in data.get("data") or []:
            if not isinstance(ev, dict) or not ev.get("id") or not ev.get("name"):
                continue
            slots = [s for s in (ev.get("event_times") or []) if isinstance(s, dict) and s.get("start_time")]
            slots = slots or [{"id": "", "start_time": ev.get("start_time"), "end_time": ev.get("end_time")}]
            place = ev.get("place") if isinstance(ev.get("place"), dict) else {}
            loc = place.get("location") if isinstance(place.get("location"), dict) else {}
            street = ", ".join(str(x) for x in (loc.get("street"), loc.get("city")) if x) or None
            title = privacy.scrub(str(ev["name"])) or ""
            desc = str(ev.get("description") or "")
            for slot in slots:
                start = _parse_any_date(str(slot.get("start_time") or ""), tz)
                end = _parse_any_date(str(slot.get("end_time") or ""), tz)
                if start is None or (end or start) < self.ctx.now:
                    continue
                flags = text_flags(title, desc)
                fields: dict[str, Any] = {
                    "title": title, "start": start, "end": end,
                    "venue_name": place.get("name") or venue.get("name"),
                    "address": privacy.scrub(street), "area": venue.get("area"),
                    "lat": loc.get("latitude"), "lng": loc.get("longitude"),
                    "online": bool(ev.get("is_online")), "location_hidden": False,
                    "ticket_url": privacy.safe_link(ev.get("ticket_uri")),
                    "organiser": venue.get("name"), "_text": short_text(desc),
                }
                if ev.get("is_canceled"):
                    fields["schema_status"] = "cancelled"
                if fields["online"]:
                    fields["venue_name"] = None
                items.append(RawItem(
                    source=self.source.id, source_type=self.source.source_type,
                    url=f"https://www.facebook.com/events/{ev['id']}", licence=self._licence(),
                    fetched_at=self.ctx.now, kind=ItemKind.EVENT, fields=fields,
                    evidence={"title": "fb:event.name", "start": "fb:event.start_time", "venue_name": "fb:event.place.name",
                              "ticket_url": "fb:event.ticket_uri"},
                    flags=flags, external_id=stable_id("fbev", ev["id"], slot.get("id"))))
        return items

    def _posts(self, venue: dict[str, Any], vid: str, data: dict[str, Any]) -> list[RawItem]:
        tz = self.ctx.city.tz
        items: list[RawItem] = []
        for post in data.get("data") or []:
            if not isinstance(post, dict) or not post.get("id") or not post.get("message"):
                continue
            url = str(post.get("permalink_url") or f"https://www.facebook.com/{post['id']}")
            lead = self._lead(venue=venue, vid=vid, text=str(post["message"]), url=url, ext=str(post["id"]),
                              posted=_parse_any_date(str(post.get("created_time") or ""), tz), prefix="fbpost")
            if lead:
                items.append(lead)
        return items


# ============================================================================ TikTok


class TikTokConnectedAdapter(_SocialBase):
    """Options: `venues` (list of {id, name, open_id, token_env, account_type, area?}), `api_base`,
    `full_read_days` (default 7), `max_videos` (default 20, TikTok's page size)."""

    name = "tiktok_connected"
    platform = "TikTok"
    default_licence = "venue-connected-tiktok"
    _account_key = "open_id"

    API = "https://open.tiktokapis.com/v2"
    TOKEN_CODES = {"access_token_invalid", "access_token_expired", "token_expired"}
    PERMISSION_CODES = {"scope_not_authorized", "scope_permission_missed"}

    def _problem(self, resp: Response, data: dict[str, Any]) -> tuple | None:
        err = data.get("error") if isinstance(data.get("error"), dict) else {}
        code = str(err.get("code") or "ok")
        if resp.status == 429 or code == "rate_limit_exceeded":
            return "all", "TikTok rate limit; no more calls this run." + self._retry_note(resp)
        if resp.status == 401 or code in self.TOKEN_CODES:
            return "venue", "token expired or revoked (TikTok %s); venue stopped, it must reconnect" % (code if code != "ok" else "401")
        if resp.status == 403 or code in self.PERMISSION_CODES:
            return "venue", f"TikTok refused a permission ({code}); venue stopped, it must reconnect"
        if resp.status >= 500:
            return "venue", f"TikTok server error (HTTP {resp.status}); venue stopped for this run"
        if resp.status >= 400 or code != "ok":
            return "venue", f"TikTok rejected the request (HTTP {resp.status}, {code}); venue stopped"
        return None

    def _read_venue(self, venue: dict[str, Any], vid: str, token: str) -> list[RawItem]:
        base = str(self.opt.get("api_base") or self.API).rstrip("/")
        count = max(1, min(20, int(self.opt.get("max_videos", 20) or 20)))
        # 1. newest-video check: one call.
        check = self._call(token, f"{base}/video/list/?fields=id,create_time", {"max_count": 1})
        vids = (check.get("data") or {}).get("videos") if isinstance(check.get("data"), dict) else None
        vids = vids if isinstance(vids, list) else []
        tag = self._tag(str(vids[0].get("id")) if vids and isinstance(vids[0], dict) else None)
        url = f"{base}/video/list/?fields=id,create_time,title,video_description,share_url"
        key = self._key(vid, "videos")
        got = self._recall(key, url, tag)
        if got is None:
            data = self._call(token, url, {"max_count": count})
            got = self._videos(venue, vid, data)
            self._remember(key, url, tag, got, json.dumps(data, sort_keys=True))
        return got

    def _videos(self, venue: dict[str, Any], vid: str, data: dict[str, Any]) -> list[RawItem]:
        rows = (data.get("data") or {}).get("videos") if isinstance(data.get("data"), dict) else None
        items: list[RawItem] = []
        for v in rows if isinstance(rows, list) else []:
            if not isinstance(v, dict) or not v.get("id"):
                continue
            text = "\n".join(str(v.get(k)) for k in ("title", "video_description") if v.get(k))
            if not text:
                continue
            ts = v.get("create_time")
            posted = datetime.fromtimestamp(int(ts), tz=timezone.utc) if isinstance(ts, (int, float)) else None
            link = str(v.get("share_url") or "").split("?")[0]
            lead = self._lead(venue=venue, vid=vid, text=text, url=link or f"https://www.tiktok.com/video/{v['id']}",
                              ext=str(v["id"]), posted=posted, prefix="tiktok")
            if lead:
                items.append(lead)
        return items
