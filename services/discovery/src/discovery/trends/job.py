"""One run of the trends job.

    checks (no request): halt file, kill file, enabled, source paused / opted out / purged, session file,
                         the run lock
    then, least recently read target first, until the run's request or time budget or the daily cap:
        hashtag  -> posts per local day                      (discovery_trend_tag_days)
        location -> posts and different posters per day     (discovery_trend_venue_days, area days rebuilt)
        account  -> business or creator only: post dates    (discovery_trend_own_posts)
    a challenge -> halt file first, then the alert (file, log, webhook, alert table, PLANSY_TRENDS_ALERT_CMD)

Exit codes: 0 ran or stopped normally (budget, cap, nothing to do, switched off, killed, another run going),
2 no usable session, 3 halted (now or before).
"""

from __future__ import annotations

import json
import os
import random
import shlex
import subprocess
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Callable
from urllib.parse import urlsplit

from ..monitor import Alert, AlertBook, Notifier
from ..optout import KINDS, OptOutList
from ..store import Store
from .client import AccountFacts, SessionProblem, TrendsClient, read_session
from .config import TrendsConfig, Venue
from .guard import Challenge, Guard, StopRun, TargetGone, TrendsStop
from .state import StateDir
from .store import Provenance, TrendStore

ALERT_CMD_ENV = "PLANSY_TRENDS_ALERT_CMD"


def hashtag_url(tag: str) -> str:
    return f"https://www.instagram.com/explore/tags/{tag}/"


def location_url(location_id: str) -> str:
    return f"https://www.instagram.com/explore/locations/{location_id}/"


def handle_url(handle: str) -> str:
    return f"https://www.instagram.com/{handle}/"


_NOT_HANDLES = frozenset({"p", "reel", "reels", "tv", "stories", "explore", "accounts", "direct", "about", "web", "legal",
                          "developer", "directory", "challenge", "emails", "session", "oauth", "static", "api", "ar", "s"})


def instagram_target(url: str | None) -> tuple[str, str] | None:
    """The trends target an Instagram URL names: ('tag', lower-case tag), ('location', id), ('handle', lower-case handle),
    ('none', '') for any other Instagram page (a post, a reel, a search), or None when it is not an Instagram URL.
    Host is instagram.com or any *.instagram.com (so m.instagram.com), never a look-alike such as notinstagram.com."""
    if not url:
        return None
    raw = url.strip()
    parts = urlsplit(raw if "://" in raw else f"https://{raw}")
    host = (parts.hostname or "").lower()
    if host != "instagram.com" and not host.endswith(".instagram.com"):
        return None
    seg = [s for s in parts.path.split("/") if s]
    if len(seg) >= 3 and seg[0].lower() == "explore" and seg[1].lower() == "tags":
        return "tag", seg[2].lstrip("#").lower()
    if len(seg) >= 3 and seg[0].lower() == "explore" and seg[1].lower() == "locations":
        return "location", seg[2]
    if seg and seg[0].lower() not in _NOT_HANDLES:
        return "handle", seg[0].lstrip("@").lower()
    return "none", ""


def _listed(optout: OptOutList, key: tuple[str, str]) -> bool:
    """True when a stored opt-out URL (any form: long, mixed case, m. host) or handle names this target."""
    if key[0] == "handle" and key[1] in optout.handles:
        return True
    return any(instagram_target(u) == key for u in optout.urls)


def _hashtag_blocked(optout: OptOutList, tag: str) -> bool:
    return optout.url_blocked(hashtag_url(tag)) or _listed(optout, ("tag", tag.lower()))


def _location_blocked(optout: OptOutList, location_id: str) -> bool:
    return optout.url_blocked(location_url(location_id)) or _listed(optout, ("location", str(location_id)))


def _handle_blocked(optout: OptOutList, handle: str) -> bool:
    h = handle.lower()
    return optout.handle_blocked(h) or optout.url_blocked(handle_url(h)) or _listed(optout, ("handle", h))


@dataclass
class RunResult:
    code: int
    message: str
    requests: int = 0
    read: list[str] = field(default_factory=list)      # our own target keys: '#tag', 'location:<venue>', 'account:<venue>'
    skipped: list[str] = field(default_factory=list)
    plan: list[str] = field(default_factory=list)      # dry run: what would be read


def target_blocked(cfg: TrendsConfig, optout: OptOutList, kind: str, target: str) -> bool:
    """True when the opt-out list (domains, URLs, handles, venues) keeps this one target out. One rule for the plan,
    for the check before each read and for the check before each save."""
    if kind == "hashtag":
        return _hashtag_blocked(optout, target)
    v = next((x for x in cfg.venues if x.id == target), None)
    if v is None or optout.venue_blocked(v.name):
        return True
    if kind == "location":
        return bool(v.location_id) and _location_blocked(optout, v.location_id)
    return bool(v.handle) and _handle_blocked(optout, v.handle)


def plan_targets(cfg: TrendsConfig, optout: OptOutList) -> tuple[list[tuple[str, str]], list[str]]:
    """(kind, target) pairs to read, and what the opt-out list keeps out."""
    items, out = [], []
    for tag in cfg.hashtags:
        if target_blocked(cfg, optout, "hashtag", tag):
            out.append(f"#{tag} (opted out)")
        else:
            items.append(("hashtag", tag))
    for v in cfg.venues:
        if optout.venue_blocked(v.name):
            out.append(f"venue {v.id} (opted out)")
            continue
        if v.location_id:
            if target_blocked(cfg, optout, "location", v.id):
                out.append(f"location:{v.id} (opted out)")
            else:
                items.append(("location", v.id))
        if v.handle:
            if target_blocked(cfg, optout, "account", v.id):
                out.append(f"account:{v.id} (opted out)")
            else:
                items.append(("account", v.id))
    return items, out


def scrub(err: BaseException) -> str:
    """What may be said about a library error: its class name only (its text can carry URLs and names)."""
    return type(err).__name__


class TrendsJob:
    def __init__(self, cfg: TrendsConfig, store: Store, state: StateDir, optout: OptOutList, *,
                 client_factory: Callable[[Guard, str, dict[str, str]], TrendsClient] | None = None,
                 clock: Callable[[], datetime] | None = None, sleep: Callable[[float], None] | None = None,
                 rng: random.Random | None = None, env: dict[str, str] | None = None, home: Path | None = None,
                 notifier: Notifier | None = None, run_cmd: Callable[..., Any] | None = None):
        self.cfg = cfg
        self.store = store
        self.trends = TrendStore(store, cfg)
        self.state = state
        self.optout = optout
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.sleep = sleep or time.sleep
        self.rng = rng or random.Random()
        self.env = env if env is not None else dict(os.environ)
        self.home = home
        self.notifier = notifier or Notifier(log_path=state.alert_log_path)
        self.run_cmd = run_cmd or subprocess.run
        self.client_factory = client_factory or self._instaloader_client
        self.guard = Guard(cfg, state, self.clock, self.sleep, self.rng, source_stopped=self.trends.stopped)

    @staticmethod
    def _instaloader_client(guard: Guard, user: str, cookies: dict[str, str]) -> TrendsClient:
        from .client import InstaloaderClient

        return InstaloaderClient(user, cookies, guard)

    def venue(self, vid: str) -> Venue:
        return next(v for v in self.cfg.venues if v.id == vid)

    # ------------------------------------------------------------ the run

    def run(self, dry_run: bool = False) -> RunResult:
        now = self.clock()
        items, out = plan_targets(self.cfg, self.optout)
        if dry_run:
            # Reads the config and says what it would read. No request, no session read, nothing written.
            plan = [f"{k} {t}" for k, t in items]
            why = self._blocked_before_start(check_db=False)
            msg = (f"Dry run: {len(items)} targets would be read" + (f"; but today it would not start: {why}" if why else "")
                   + f". Pace: at most {self.cfg.pace.max_requests_per_day} requests a day, "
                   f"{self.cfg.pace.min_wait_seconds:g} to {self.cfg.pace.max_wait_seconds:g} s between requests.")
            return RunResult(0, msg, plan=plan, skipped=out)
        halt = self.state.halted()
        if halt is not None:
            return RunResult(3, f"Halted since {halt.get('at', 'an earlier run')} ({halt.get('kind', 'challenge')}). "
                                "No request made. A person checks the account, then runs "
                                "`discovery trends resume --reviewer <id>`.")
        why = self._blocked_before_start(check_db=True)
        if why:
            self.state.log(now, f"not started: {why}")
            return RunResult(0, f"Not started: {why}. No request made.")
        try:
            user, cookies = read_session(self.env, self.cfg.user_env, self.home)
        except SessionProblem as e:
            return RunResult(2, str(e))
        with self.state.run_lock() as got:
            if not got:
                return RunResult(0, "Another trends run is going; this one does nothing.")
            return self._run_locked(items, out, user, cookies)

    def _blocked_before_start(self, check_db: bool) -> str | None:
        if self.state.halted() is not None:
            return "halted"
        if self.state.killed():
            return "the kill file is there"
        if not self.cfg.enabled:
            return "switched off in the trends config (enabled = false)"
        if check_db:
            stopped = self.trends.stopped()
            if stopped:
                return f"the source is {stopped}"
        return None

    def _run_locked(self, items, out, user: str, cookies: dict[str, str]) -> RunResult:
        start = self.clock()
        run_id = f"trends-{start:%Y%m%dT%H%M%S}-{uuid.uuid4().hex[:6]}"
        self.trends.ensure_source(start)
        self.trends.start_run(run_id, start)
        self.guard.start()
        client = self.client_factory(self.guard, user, cookies)
        del cookies
        result = RunResult(0, "", skipped=list(out))
        since = (start.astimezone(self.cfg.tz) - timedelta(days=self.cfg.pace.count_days - 1)).replace(
            hour=0, minute=0, second=0, microsecond=0).astimezone(timezone.utc)
        outcome, note = "done", ""
        try:
            for kind, target in self.trends.targets(items):
                self._read_one(client, kind, target, since, run_id, result)
            result.message = "Read every target."
        except Challenge as c:
            outcome, note = "halted", c.kind
            self.halt(c, run_id)
            result.code = 3
            result.message = (f"Halted: Instagram answered with {c.kind}. No further request. A person checks the account, "
                              "then runs `discovery trends resume --reviewer <id>`.")
        except StopRun as s:
            outcome, note = ("killed" if s.killed else "stopped"), s.reason
            result.message = f"Stopped: {s.reason}. The next run carries on with the least recently read target."
        finally:
            result.requests = self.guard.run_requests
            self.trends.finish_run(run_id, self.clock(), result.requests, outcome, note)
            self.state.log(self.clock(), f"run {run_id} {outcome} {note}; requests {result.requests}; "
                                         f"read {', '.join(result.read) or 'nothing'}")
        return result

    def _refresh_optouts(self) -> None:
        """Take in takedowns made while this run is going (the opt-out file and `discovery_optouts`). Only adds."""
        fresh = OptOutList.load(self.optout.path) if self.optout.path else OptOutList()
        self.store.load_optouts_into(fresh)
        for kind in KINDS:
            getattr(self.optout, kind).update(getattr(fresh, kind))

    def _opted_out_now(self, kind: str, target: str, result: RunResult) -> bool:
        self._refresh_optouts()
        if target_blocked(self.cfg, self.optout, kind, target):
            label = f"#{target}" if kind == "hashtag" else f"{kind}:{target}"
            result.skipped.append(f"{label} (opted out)")
            return True
        return False

    def _read_one(self, client: TrendsClient, kind: str, target: str, since: datetime, run_id: str,
                  result: RunResult) -> None:
        if self._opted_out_now(kind, target, result):      # a takedown since the run began: no request
            return
        limit = self.cfg.pace.max_posts_per_target
        v = self.venue(target) if kind != "hashtag" else None
        try:
            if kind == "hashtag":
                got: Any = client.hashtag_posts(target, since, limit)
            elif kind == "location":
                got = client.location_posts(v.location_id, since, limit)
            else:
                got = client.account(v.handle, since, limit)
        except TargetGone:
            self.trends.mark_target(kind, target, "not found", self.clock())
            result.skipped.append(f"{kind}:{target} (not found)")
            return
        except TrendsStop:
            raise
        except Exception as e:  # noqa: BLE001 (an answer the library could not read is not safe: halt)
            raise Challenge(f"an answer the library could not read ({scrub(e)})") from None
        if self._opted_out_now(kind, target, result):      # a takedown while it was read: drop the answer, save nothing
            return
        prov = self._prov(run_id, client)
        if kind == "hashtag":
            self.trends.save_tag(target, got, prov)
            result.read.append(f"#{target}")
        elif kind == "location":
            self.trends.send_buzz(self.trends.save_location(v, got, prov))
            result.read.append(f"location:{v.id}")
        else:
            acct: AccountFacts = got
            if acct.kind not in ("business", "creator"):
                # Only that it was skipped: no name, no handle, nothing from the account.
                self.trends.mark_target(kind, target, "skipped: not a business or creator account", self.clock())
                result.skipped.append(f"account:{v.id} (not a business or creator account)")
                return
            self.trends.send_buzz(self.trends.save_own_posts(v, acct.posts, prov))
            result.read.append(f"account:{v.id}")
        self.trends.mark_target(kind, target, "read", self.clock())

    def _prov(self, run_id: str, client: TrendsClient) -> Provenance:
        return Provenance(self.cfg.source_id, run_id, client.tool, self.clock())

    # ------------------------------------------------------------ the halt and the alert

    def halt(self, c: Challenge, run_id: str) -> None:
        """Halt file first, so a failing alert can never undo it. Then every alert path, each on its own."""
        now = self.clock()
        record = {"at": now.isoformat(), "kind": c.kind, "status": c.status, "run_id": run_id, "source": self.cfg.source_id}
        self.state.write_halt(record)
        text = (f"Plansy trends job halted: Instagram answered with {c.kind}"
                + (f" (HTTP {c.status})" if c.status else "") + ". No further request was made and none will be "
                "until a person checks the account, un-pauses the source in the console and runs "
                "`discovery trends resume --reviewer <id>` on the server.")
        alert = Alert(f"trends_halt:{self.cfg.source_id}", "critical", "trends_halt", text,
                      {"kind": c.kind, "status": c.status, "run_id": run_id})
        steps = [
            lambda: self.state.write_alert({"service": "Plansy trends", "severity": "critical", "key": alert.key,
                                            "message": text, "at": now.isoformat(), "run_id": run_id}),
            lambda: self.trends.pause_source(),   # the shared kill switch follows the halt (cleared by hand only)
            lambda: self.notifier.notify(alert, now),
            lambda: self._alert_book(alert, now),
            lambda: self._alert_cmd(text),
        ]
        for step in steps:
            try:
                step()
            except Exception:  # noqa: BLE001 (a broken alert path never undoes the halt)
                continue

    def _alert_book(self, alert: Alert, now: datetime) -> None:
        if self.store.db.is_pg:
            AlertBook(self.store.db, Notifier(log_path=None, webhook="", send=lambda *a: None)).raise_(alert, now)
            self.store.db.commit()

    def _alert_cmd(self, text: str) -> None:
        cmd = (self.env.get(ALERT_CMD_ENV) or "").strip()
        if not cmd:
            return
        args = shlex.split(cmd)
        if args:
            self.run_cmd(args + [text], shell=False, timeout=30, check=False,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# ---------------------------------------------------------------- takedown


@dataclass
class TakedownResult:
    target_kind: str
    target: str
    rows_deleted: int


def takedown(cfg: TrendsConfig, store: Store, optout: OptOutList, now: datetime, *, reason: str, requested_by: str,
             hashtag: str | None = None, handle: str | None = None, venue: str | None = None) -> TakedownResult:
    """Never read it again (the shared opt-out list) and delete what was stored, now. Logged in discovery_takedowns."""
    from ..store import _iso
    from .config import norm_tag

    ts = TrendStore(store, cfg)
    given = [(k, v) for k, v in (("hashtag", hashtag), ("handle", handle), ("venue", venue)) if v]
    if len(given) != 1:
        raise ValueError("give exactly one of hashtag, handle, venue")
    kind, value = given[0]
    n = 0
    if kind == "hashtag":
        tag = norm_tag(value)
        target_kind, target = "url", hashtag_url(tag)
        optout.add("urls", target)
        store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('urls', ?, ?, ?) "
                         "on conflict do nothing", (target.split("://", 1)[1].rstrip("/"), reason, _iso(now)))
        n += ts.forget(tag=tag)
    elif kind == "handle":
        h = value.strip().lstrip("@").lower()
        target_kind, target = "url", handle_url(h)
        optout.add("handles", h)
        store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('handles', ?, ?, ?) "
                         "on conflict do nothing", (h, reason, _iso(now)))
        for v in cfg.venues:
            if v.handle == h:
                n += ts.forget(venue=v, handle_only=True)
    else:
        target_kind, target = "venue", value
        matches = [v for v in cfg.venues if v.id == value.lower() or v.name.lower() == value.lower()]
        names = {value} | {v.name for v in matches}
        for name in names:
            optout.add("venues", name)
            store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('venues', ?, ?, ?) "
                             "on conflict do nothing", (name, reason, _iso(now)))
        for v in matches:
            if v.handle:
                optout.add("handles", v.handle)
            if v.location_id:
                optout.add("urls", location_url(v.location_id))
            n += ts.forget(venue=v)
    optout.save()
    store.db.execute(
        """insert into discovery_takedowns (target_kind, target, reason, requested_by, requested_at, completed_at,
             items_hidden, sources_hidden) values (?, ?, ?, ?, ?, ?, ?, 0)""",
        (target_kind, target, reason, requested_by, _iso(now), _iso(now), n))
    store.db.commit()
    return TakedownResult(target_kind, target, n)


def forget_venue_by_name(cfg: TrendsConfig, store: Store, name: str) -> int:
    """`discovery takedown --venue` also clears this job's rows for that venue."""
    ts = TrendStore(store, cfg)
    n = 0
    for v in cfg.venues:
        if v.name.lower() == name.lower() or v.id == name.lower():
            n += ts.forget(venue=v)
    return n


def forget_by_url(cfg: TrendsConfig, store: Store, *, url: str | None = None, domain: str | None = None) -> int:
    """`discovery takedown --url/--domain` also deletes this job's counts, post dates and buzz rows for every target the
    URL or domain covers (a hashtag page, a venue's location page, a venue's account). `--domain instagram.com` is all."""
    if not url and not domain:
        return 0
    cover = OptOutList()
    if url:
        cover.add("urls", url)
    if domain:
        cover.add("domains", domain)
    ts = TrendStore(store, cfg)
    tags = set(cfg.hashtags) | {r[0] for r in store.db.execute(
        "select distinct tag from discovery_trend_tag_days where source_id = ?", (cfg.source_id,)).fetchall()}
    n = 0
    for tag in sorted(tags):
        if _hashtag_blocked(cover, tag):
            n += ts.forget(tag=tag)
    for v in cfg.venues:
        if v.location_id and _location_blocked(cover, v.location_id):
            n += ts.forget(venue=v, location_only=True)
        if v.handle and _handle_blocked(cover, v.handle):
            n += ts.forget(venue=v, handle_only=True)
    return n


def record_instagram_takedown(store: Store, optout: OptOutList, url: str, now: datetime, reason: str) -> str | None:
    """`discovery takedown --url <Instagram URL>`: also write the canonical entry (a profile -> `handles`, a location ->
    its bare location URL, a tag -> its lower-case tag URL) to the opt-out list and `discovery_optouts`, so the next plan
    agrees whatever form the URL had. Returns the kind ('tag', 'location', 'handle'), 'none' for an Instagram page that
    is no trends target (a post or reel), or None when the URL is not Instagram."""
    from ..store import _iso

    t = instagram_target(url)
    if t is None:
        return None
    kind, key = t
    if kind == "none":
        return "none"
    if kind == "handle":
        optout.add("handles", key)
        db_kind, db_value = "handles", key
    else:
        canon = hashtag_url(key) if kind == "tag" else location_url(key)
        optout.add("urls", canon)
        db_kind, db_value = "urls", canon.split("://", 1)[1].rstrip("/")
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values (?, ?, ?, ?) "
                     "on conflict do nothing", (db_kind, db_value, reason, _iso(now)))
    store.db.commit()
    optout.save()
    return kind


def status(cfg: TrendsConfig, store: Store, state: StateDir, now: datetime) -> dict[str, Any]:
    from .store import row_counts

    today = now.astimezone(cfg.tz).date()
    pace = state.pace(today)
    last = store.db.execute(
        "select run_id, started_at, finished_at, requests, outcome, note from discovery_trend_runs where source_id = ? "
        "order by started_at desc limit 1", (cfg.source_id,)).fetchone()
    return {
        "enabled": cfg.enabled, "halted": state.halted(), "killed": state.killed(),
        "source_stopped": TrendStore(store, cfg).stopped(),
        "requests_today": pace["requests"], "daily_cap": cfg.pace.max_requests_per_day,
        "hashtags": len(cfg.hashtags), "venues": len(cfg.venues), "config_notes": cfg.notes,
        "rows": row_counts(store.db, cfg.source_id),
        "last_run": dict(zip(["run_id", "started_at", "finished_at", "requests", "outcome", "note"], list(last))) if last else None,
    }


def resolve_alert(store: Store, cfg: TrendsConfig, now: datetime) -> None:
    if store.db.is_pg:
        AlertBook(store.db, Notifier(log_path=None, webhook="", send=lambda *a: None)).resolve(
            f"trends_halt:{cfg.source_id}", set(), now)
        store.db.commit()


__all__ = ["TrendsJob", "RunResult", "takedown", "status", "plan_targets", "json"]
