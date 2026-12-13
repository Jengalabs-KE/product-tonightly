"""The gate every Instagram request passes, whoever makes it (our code or the library inside).

Before a request: the kill switches (kill file, `enabled`, the source paused, opted out or purged), the
halt file, the daily cap (counted in the state folder, so it holds across runs and restarts), the run's
own request and time budget, and a long random wait since the last request.

After it: the answer is classified. Only a plain 200, a 404 (the target is gone) and a redirect that
stays on the same host and is not a login or challenge page are safe. Everything else, a challenge,
checkpoint, "please wait", feedback-required, 400, 401, 403, 429, a 5xx, a login redirect, a
login-required answer, or anything else we cannot read, raises `Challenge`: the job stops at once and
for good (until a person clears the halt).

Our stop signals derive from BaseException, not Exception, so no `except Exception` and no retry loop
inside the library can swallow them and try again.
"""

from __future__ import annotations

import json
import random
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Callable
from urllib.parse import urlsplit

from .config import TrendsConfig
from .state import StateDir


class TrendsStop(BaseException):
    """Base of the job's own stop signals."""


class Challenge(TrendsStop):
    """Instagram pushed back, or answered in a way we cannot classify as safe. Halt for good."""

    def __init__(self, kind: str, status: int | None = None):
        super().__init__(kind)
        self.kind = kind
        self.status = status


class StopRun(TrendsStop):
    """A normal stop: budget, time, kill switch, switched off, source stopped. The next run carries on."""

    def __init__(self, reason: str, killed: bool = False):
        super().__init__(reason)
        self.reason = reason
        self.killed = killed


class TargetGone(TrendsStop):
    """A 404: this hashtag, location or account is not there. Skip it; make no follow-up request."""


# Words in an answer body that mean Instagram wants a person, or wants us to slow down.
CHALLENGE_WORDS = (
    "challenge_required", "checkpoint_required", "feedback_required", "login_required", "consent_required",
    "please wait a few minutes", "try again later", "rate_limit", "spam", "suspended", "/challenge/",
    "checkpoint_url", "two_factor_required", "\"require_login\":true", "\"require_login\": true",
)
# In a web page, only markers that a challenge page carries in its own data (a venue's bio could say "spam").
# The web app's own script bundles name every error type, so a bare word is not proof; these are values.
HTML_MARKERS = ('"checkpoint_url":"http', '"challenge":{"url"', '"require_login":true', '"message":"challenge_required"',
                '"message":"checkpoint_required"', '"message":"feedback_required"', '"message":"login_required"',
                "please wait a few minutes before you try again")
LOGIN_PATHS = ("/accounts/login", "/challenge", "/accounts/suspended", "/accounts/disabled", "/privacy/checks",
               "/accounts/onetap", "/auth_platform")


import re as _re

# The only requests the job may make: a hashtag's web info (the iPhone API host, which Instaloader 4.16 uses
# for hashtags), a location page's JSON, an account's page, the start page (for the web app's tokens) and the
# web app's GraphQL endpoint (profile and timeline queries). Every other host or path is refused unsent.
ALLOWED = (
    ("i.instagram.com", _re.compile(r"^/api/v1/tags/web_info/?$")),
    ("www.instagram.com", _re.compile(r"^/?$")),
    ("www.instagram.com", _re.compile(r"^/api/graphql/?$")),
    ("www.instagram.com", _re.compile(r"^/explore/locations/[0-9]{1,24}/?$")),
    ("www.instagram.com", _re.compile(r"^/explore/tags/[a-z0-9_]{2,60}/?$")),
    ("www.instagram.com", _re.compile(r"^/[a-z0-9._]{1,30}/?$")),
)


def allowed(url: str) -> bool:
    u = urlsplit(url)
    return u.scheme == "https" and any(u.netloc == h and p.match(u.path or "/") for h, p in ALLOWED)


def classify(status: int, headers: dict[str, str], body: bytes, url: str) -> tuple[str, str | None]:
    """('ok' | 'gone' | 'redirect', None) or ('challenge', kind)."""
    path = urlsplit(url).path.lower()
    if any(path.startswith(p) for p in LOGIN_PATHS):
        return "challenge", "login or challenge page"
    if status in (301, 302, 303, 307, 308):
        loc = (headers.get("location") or headers.get("Location") or "").strip()
        target = urlsplit(loc)
        if any((target.path or "").lower().startswith(p) for p in LOGIN_PATHS):
            return "challenge", "redirect to login or challenge"
        if target.netloc and target.netloc.lower() != urlsplit(url).netloc.lower():
            return "challenge", "redirect off the host"
        return "redirect", None
    if status == 404:
        return "gone", None
    if status in (400, 401, 403, 429):
        return "challenge", f"http {status}"
    if status != 200:
        return "challenge", f"http {status}"
    raw = body.decode("utf-8", "replace")
    ctype = (headers.get("content-type") or headers.get("Content-Type") or "").lower()
    if "json" in ctype or raw.lstrip()[:1] in ("{", "["):
        # Judge a JSON answer by its own top-level fields, never by post text inside it (a caption
        # that says "spam" must not halt the job, and must not keep it running either).
        try:
            data = json.loads(raw) if raw.strip() else None
        except ValueError:
            return "challenge", "unreadable answer"
        if not isinstance(data, dict):
            return ("ok", None) if isinstance(data, list) else ("challenge", "empty answer")
        flags = " ".join(str(data.get(k, "")) for k in ("message", "error_type", "error", "status", "type")).lower()
        for w in CHALLENGE_WORDS:
            if w.strip("\"/") in flags:
                return "challenge", w.strip("\"/:")
        if any(data.get(k) for k in ("checkpoint_url", "challenge", "require_login", "spam", "two_factor_required")):
            return "challenge", "challenge field"
        if data.get("status") not in (None, "ok"):
            return "challenge", "status not ok"
        if data.get("errors") and not data.get("data"):
            return "challenge", "error answer"
        return "ok", None
    if "html" in ctype or raw.lstrip()[:1] == "<":
        text = raw[:400_000].lower()
        for w in HTML_MARKERS:
            if w in text:
                return "challenge", w.strip("\"/:").replace("\"", "")
        return "ok", None
    return "challenge", "unknown answer"


@dataclass
class Guard:
    cfg: TrendsConfig
    state: StateDir
    clock: Callable[[], datetime]
    sleep: Callable[[float], None]
    rng: random.Random = field(default_factory=random.Random)
    source_stopped: Callable[[], str | None] = lambda: None   # why the source is stopped (paused, opted out, purged)
    run_started: datetime | None = None
    run_requests: int = 0
    statuses: list[int] = field(default_factory=list)          # tests read it; holds status codes only

    def start(self) -> None:
        self.run_started = self.clock()
        self.run_requests = 0

    def today(self):
        return self.clock().astimezone(self.cfg.tz).date()

    def check_switches(self) -> None:
        """Kill file, halt, enabled, source state. Raises StopRun or Challenge (a halt found)."""
        from .config import is_enabled_now

        if self.state.halted() is not None:
            raise StopRun("halted: a person must clear the halt first", killed=True)
        if self.state.killed():
            raise StopRun("kill file present", killed=True)
        if not is_enabled_now(self.cfg):
            raise StopRun("switched off in the trends config (enabled = false)", killed=True)
        why = self.source_stopped()
        if why:
            raise StopRun(f"source {why}", killed=True)

    def before(self, url: str) -> None:
        """Everything that must hold before one request; counts it, then waits."""
        if self.run_started is None:
            self.start()
        if not allowed(url):
            # Nothing outside the three reads: no media download, no other API, no other host. Not sent, not counted.
            raise StopRun("refused a request outside the trends reads")
        self.check_switches()
        pace = self.cfg.pace
        today = self.today()
        p = self.state.pace(today)
        if p["requests"] >= pace.max_requests_per_day:
            raise StopRun(f"daily cap reached ({pace.max_requests_per_day} requests)")
        if self.run_requests >= pace.max_requests_per_run:
            raise StopRun(f"run budget reached ({pace.max_requests_per_run} requests)")
        wait = self.rng.uniform(pace.min_wait_seconds, pace.max_wait_seconds)
        last = p.get("last_request_at")
        if last:
            since = (self.clock() - datetime.fromisoformat(last)).total_seconds()
            wait = max(0.0, wait - max(since, 0.0))
        deadline = self.run_started + timedelta(minutes=pace.max_run_minutes)
        if self.clock() + timedelta(seconds=wait) > deadline:
            raise StopRun("run time budget reached")
        if wait > 0:
            self.sleep(wait)
            self.check_switches()   # a kill file made during the wait stops before the request
        now = self.clock()
        self.state.count_request(now.astimezone(self.cfg.tz).date(), now)
        self.run_requests += 1

    def after(self, status: int, headers: dict[str, str], body: bytes, url: str) -> str:
        self.statuses.append(status)
        verdict, kind = classify(status, headers, body, url)
        if verdict == "challenge":
            raise Challenge(kind or "unknown answer", status)
        if verdict == "gone":
            raise TargetGone("not found")
        return verdict


# ---------------------------------------------------------------- requests integration

@dataclass
class FakeAnswer:
    """A recorded answer for tests: status, headers, body."""

    status: int = 200
    body: bytes | str | dict | list = b"{}"
    headers: dict[str, str] = field(default_factory=dict)

    def as_bytes(self) -> bytes:
        if isinstance(self.body, (dict, list)):
            return json.dumps(self.body).encode()
        if isinstance(self.body, str):
            return self.body.encode()
        return self.body


def _response(request: Any, answer: FakeAnswer) -> Any:
    import requests

    r = requests.Response()
    r.status_code = answer.status
    r._content = answer.as_bytes()
    r.headers.update(answer.headers)
    if "content-type" not in {k.lower() for k in answer.headers}:
        r.headers["Content-Type"] = "application/json" if isinstance(answer.body, (dict, list)) else "text/html"
    r.url = request.url
    r.request = request
    r.reason = "OK" if answer.status == 200 else "status"
    r.encoding = "utf-8"
    return r


class guarded_requests:
    """Context manager: while it is open, every `requests` call in this process goes through the guard.

    `transport(prepared_request) -> FakeAnswer` replaces the network in tests; None sends for real.
    """

    def __init__(self, guard: Guard, transport: Callable[[Any], FakeAnswer] | None = None):
        self.guard = guard
        self.transport = transport
        self._orig = None

    def __enter__(self):
        import requests

        self._orig = requests.Session.send
        guard, transport, orig = self.guard, self.transport, self._orig

        def send(session, request, **kwargs):
            guard.before(request.url)
            if transport is not None:
                resp = _response(request, transport(request))
            else:
                kwargs["allow_redirects"] = False   # every hop is its own guarded request
                resp = orig(session, request, **kwargs)
            body = resp.content if not kwargs.get("stream") else b""
            guard.after(resp.status_code, dict(resp.headers), body or b"", resp.url or request.url)
            return resp

        requests.Session.send = send
        return self

    def __exit__(self, *exc):
        import requests

        requests.Session.send = self._orig
        return False
