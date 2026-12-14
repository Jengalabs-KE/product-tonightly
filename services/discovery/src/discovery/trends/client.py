"""The small client the trends job talks to, and its Instaloader implementation.

The job asks three questions and gets facts back, never posts:

    hashtag_posts(tag)        -> [PostFact]   recent posts of a hashtag
    location_posts(location)  -> [PostFact]   recent posts of a venue's location page
    account(handle)           -> AccountFacts the account kind, and (business or creator only) its post dates

A PostFact is (when the post was made, an opaque poster key). The poster key lives in memory only:
the job turns facts into counts straight away and drops them. Nothing here writes a file.

Tests use `ScriptedClient` (recorded facts, made-up people) or drive `InstaloaderClient` with the real
library over a fake transport (`guard.guarded_requests(transport=...)`): no network either way.

The session: only the file Nilay made with `instaloader --login <user>` on the server is read, from
~/.config/instaloader/session-<user>. Nothing here logs in, asks for or accepts a password, writes the
session, or prints a cookie.
"""

from __future__ import annotations

import io
import os
import pickle
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Iterable, Protocol

from .guard import Challenge, FakeAnswer, Guard, StopRun, guarded_requests

TOOL_NAME = "instaloader"


@dataclass(frozen=True)
class PostFact:
    taken_at: datetime            # UTC
    poster: str | None = None     # in memory only; never stored, logged or returned by the job


@dataclass
class AccountFacts:
    kind: str                     # 'business', 'creator', 'personal' or 'unknown'
    posts: list[PostFact] = field(default_factory=list)


class TrendsClient(Protocol):
    tool: str

    def hashtag_posts(self, tag: str, since: datetime, limit: int) -> list[PostFact]: ...

    def location_posts(self, location_id: str, since: datetime, limit: int) -> list[PostFact]: ...

    def account(self, handle: str, since: datetime, limit: int) -> AccountFacts: ...


# ---------------------------------------------------------------- the session file


class SessionProblem(Exception):
    """No usable session: a plain message for the operator, no traceback, no request made."""


_USER = re.compile(r"^[A-Za-z0-9._]{1,30}$")


def session_dir(home: Path | None = None) -> Path:
    return (home or Path.home()) / ".config" / "instaloader"


def login_hint(user: str) -> str:
    return (f"Nilay runs `instaloader --login {user}` on the server himself (as the user that runs this job); "
            "agents never log in or see the password.")


class _CookiesOnly(pickle.Unpickler):
    """A session file is a pickled dict of cookie names to values. Anything else is refused unread."""

    def find_class(self, module, name):  # noqa: D401
        raise pickle.UnpicklingError("not a session file")


def read_session(env: dict[str, str], user_env: str, home: Path | None = None) -> tuple[str, dict[str, str]]:
    """(user, cookies) from the saved session file, or SessionProblem. Reads one file; writes nothing."""
    user = (env.get(user_env) or "").strip().lstrip("@")
    folder = session_dir(home)
    if not user:
        raise SessionProblem(
            f"No Instagram user name: set {user_env} in the job's environment (never in git). "
            f"The job reads only the session file {folder}/session-<user>. " + login_hint("<user>"))
    if not _USER.fullmatch(user):
        raise SessionProblem(f"{user_env} is not a plain Instagram user name.")
    path = folder / f"session-{user}"
    if not path.is_file():
        raise SessionProblem(f"No saved Instagram session at {path}. " + login_hint(user))
    try:
        st = path.stat()
    except OSError:
        raise SessionProblem(f"The saved Instagram session at {path} cannot be read. " + login_hint(user)) from None
    if st.st_mode & 0o077 or (hasattr(os, "getuid") and st.st_uid != os.getuid()):
        raise SessionProblem(f"The saved Instagram session at {path} must be owned by the job user and mode 600 "
                             f"(chmod 600 {path}); not started. " + login_hint(user))
    try:
        raw = path.read_bytes()
    except OSError:
        raise SessionProblem(f"The saved Instagram session at {path} cannot be read. " + login_hint(user)) from None
    if not raw:
        raise SessionProblem(f"The saved Instagram session at {path} is empty. " + login_hint(user))
    try:
        data = _CookiesOnly(io.BytesIO(raw)).load()
    except Exception:  # noqa: BLE001 (any broken file: a plain message, never a traceback)
        raise SessionProblem(f"The file {path} is not a saved Instagram session. " + login_hint(user)) from None
    if not isinstance(data, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in data.items()):
        raise SessionProblem(f"The file {path} is not a saved Instagram session. " + login_hint(user))
    if not data.get("sessionid") or not data.get("csrftoken"):
        raise SessionProblem(f"The saved Instagram session at {path} is empty or logged out. " + login_hint(user))
    return user, data


# ---------------------------------------------------------------- the Instaloader client


def _utc(ts: Any) -> datetime | None:
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc)
    except (TypeError, ValueError, OverflowError, OSError):
        return None


def _fact(post: Any) -> PostFact | None:
    """Date and poster key from a library Post, reading only what it already holds (no request)."""
    node = getattr(post, "_node", {}) or {}
    when = _utc(node.get("date", node.get("taken_at_timestamp")))
    if when is None:
        return None
    iphone = node.get("iphone_struct") or {}
    owner = (iphone.get("user") or {}).get("pk") or (iphone.get("user") or {}).get("id") \
        or (node.get("owner") or {}).get("id")
    return PostFact(taken_at=when, poster=str(owner) if owner else None)


def _take(posts: Iterable[Any], since: datetime, limit: int) -> list[PostFact]:
    """Newest first: stop at `limit` posts or after three posts in a row older than `since`."""
    out: list[PostFact] = []
    old = 0
    for p in posts:
        f = _fact(p)
        if f is None:
            continue
        if f.taken_at < since:
            old += 1
            if old >= 3:
                break
            continue
        old = 0
        out.append(f)
        if len(out) >= limit:
            break
    return out


def _library():
    import instaloader
    from instaloader.instaloadercontext import RateController

    class NeverWait(RateController):
        """Instaloader's own waits and 429 back-off are off: any wish to wait stops the run instead."""

        def sleep(self, secs):  # noqa: D401
            raise StopRun("the library wanted to wait; stopping instead")

        def handle_429(self, query_type):
            raise Challenge("http 429", 429)

    return instaloader, NeverWait


def make_loader(user: str, cookies: dict[str, str]):
    """An Instaloader that downloads nothing, never sleeps, never retries, and asks nothing of the iPhone API
    beyond what a hashtag page needs."""
    instaloader, NeverWait = _library()
    loader = instaloader.Instaloader(
        sleep=False, quiet=True, max_connection_attempts=1, request_timeout=60.0,
        rate_controller=lambda ctx: NeverWait(ctx), resume_prefix=None, check_resume_bbd=False,
        download_pictures=False, download_videos=False, download_video_thumbnails=False, download_geotags=False,
        download_comments=False, save_metadata=False, compress_json=False, post_metadata_txt_pattern="",
        storyitem_metadata_txt_pattern="", fatal_status_codes=[400, 401, 403, 429], iphone_support=False,
    )
    loader.context.raise_all_errors = True
    loader.context.error = lambda msg, repeat_at_end=True: None   # library text can carry URLs and names
    loader.context.log = lambda *a, **k: None
    loader.load_session(user, dict(cookies))
    return loader


class InstaloaderClient:
    def __init__(self, user: str, cookies: dict[str, str], guard: Guard,
                 transport: Callable[[Any], FakeAnswer] | None = None):
        import instaloader

        self.tool = f"{TOOL_NAME} {instaloader.__version__}"
        self.guard = guard
        self.transport = transport
        self.loader = make_loader(user, cookies)

    def _run(self, fn):
        with guarded_requests(self.guard, self.transport):
            return fn()

    def hashtag_posts(self, tag: str, since: datetime, limit: int) -> list[PostFact]:
        from instaloader import Hashtag

        return self._run(lambda: _take(Hashtag.from_name(self.loader.context, tag).get_posts(), since, limit))

    def location_posts(self, location_id: str, since: datetime, limit: int) -> list[PostFact]:
        return self._run(lambda: _take(self.loader.get_location_posts(location_id), since, limit))

    def account(self, handle: str, since: datetime, limit: int) -> AccountFacts:
        from instaloader import Profile

        def go() -> AccountFacts:
            profile = Profile.from_username(self.loader.context, handle)
            profile._obtain_metadata()
            node = profile._node or {}
            if node.get("is_business_account") or node.get("is_business") or node.get("account_type") == 2:
                kind = "business"
            elif node.get("account_type") == 3 or node.get("is_professional_account"):
                kind = "creator"
            elif node.get("is_business_account") is False or node.get("account_type") == 1:
                kind = "personal"
            else:
                kind = "unknown"
            if kind not in ("business", "creator") or node.get("is_private"):
                return AccountFacts(kind="personal" if node.get("is_private") else kind)
            return AccountFacts(kind=kind, posts=_take(profile.get_posts(), since, limit))

        return self._run(go)


# ---------------------------------------------------------------- recorded facts, for tests


class ScriptedClient:
    """Answers from a script of recorded steps. Each step is one request through the guard, so the pace,
    the cap, the kill switches and challenge handling behave exactly as with the real library."""

    tool = "scripted 0"

    def __init__(self, guard: Guard, script: dict[tuple[str, str], list[Any]]):
        self.guard = guard
        self.script = script   # (kind, target) -> list of steps: FakeAnswer or a list of PostFact / AccountFacts
        self.calls: list[tuple[str, str]] = []

    def _steps(self, kind: str, target: str) -> Any:
        self.calls.append((kind, target))
        result: Any = []
        for step in self.script.get((kind, target), [FakeAnswer(200, {"status": "ok"})]):
            url = {"hashtag": f"https://www.instagram.com/explore/tags/{target}/",
                   "location": f"https://www.instagram.com/explore/locations/{target}/"}.get(
                kind, f"https://www.instagram.com/{target}/")
            self.guard.before(url)
            if isinstance(step, FakeAnswer):
                self.guard.after(step.status, step.headers, step.as_bytes(), url)
            else:
                self.guard.after(200, {"content-type": "application/json"}, b'{"status": "ok"}', url)
                result = step
        return result

    def hashtag_posts(self, tag, since, limit):
        posts = self._steps("hashtag", tag) or []
        return [p for p in posts if p.taken_at >= since][:limit]

    def location_posts(self, location_id, since, limit):
        posts = self._steps("location", location_id) or []
        return [p for p in posts if p.taken_at >= since][:limit]

    def account(self, handle, since, limit):
        facts = self._steps("account", handle) or AccountFacts(kind="unknown")
        if facts.kind in ("business", "creator"):
            return AccountFacts(kind=facts.kind, posts=[p for p in facts.posts if p.taken_at >= since][:limit])
        return AccountFacts(kind=facts.kind)


def env_dict() -> dict[str, str]:
    return dict(os.environ)
