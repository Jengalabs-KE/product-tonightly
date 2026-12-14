"""Fakes for the trends job tests: a fake Instagram for the real Instaloader classes, a fake clock, and a
made-up config. Every person, handle, caption and venue here is invented. Nothing reaches the network:
the fake transport answers in place of it (and conftest's no_network guard refuses any socket anyway)."""

from __future__ import annotations

import json
import pickle
import random
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

from discovery.monitor import Notifier
from discovery.optout import OptOutList
from discovery.store import Store
from discovery.trends.config import load_trends
from discovery.trends.guard import FakeAnswer
from discovery.trends.job import TrendsJob
from discovery.trends.state import StateDir

NAIROBI = ZoneInfo("Africa/Nairobi")
USER = "plansy.test.account"
USER_ENV = "PLANSY_TRENDS_IG_USER"
PLACE_A = "00000000-0000-4000-8000-0000000000a1"
PLACE_B = "00000000-0000-4000-8000-0000000000b2"

# Strings that must never be stored, logged, alerted or written anywhere (made up).
SECRET_STRINGS = [
    "jane.poster.ke", "Jane Wanjiru Poster", "991100220033", "kev_the_reveller", "Kevin Otieno Mwangi",
    "881100220044", "CaptionSecretAlpha", "CommentSecretBeta", "SHORTCODEZZ1", "SHORTCODEZZ2", "SHORTCODEZZ3",
    "3333000011112222", "3333000011113333", "scontent.example", "taggedfriend.secret", "-1.26641",
    "36.80281", "fakecookievalue0001", "fakecsrf0002", "examplelounge.biz", "Example Lounge Owner Name",
]


def config_text(enabled: bool = True, hashtags=("testnightlife", "testbrunch"), venues: str = "", pace: str = "") -> str:
    tags = ", ".join(f'"{t}"' for t in hashtags)
    return (f'enabled = {"true" if enabled else "false"}\ntimezone = "Africa/Nairobi"\nuser_env = "{USER_ENV}"\n'
            f"hashtags = [{tags}]\n{venues}\n[pace]\n{pace or 'max_requests_per_day = 300'}\n")


VENUES = f"""
[[venues]]
id = "venue-a"
name = "Test Venue A"
place_id = "{PLACE_A}"
location_id = "100000000000001"
handle = "examplelounge.biz"
area = "Testarea"

[[venues]]
id = "venue-b"
name = "Test Venue B"
place_id = "{PLACE_B}"
location_id = "100000000000002"
handle = "personal.person.acct"
area = "Testarea"
"""


def write_session(home: Path, user: str = USER, data: Any = None) -> Path:
    folder = home / ".config" / "instaloader"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"session-{user}"
    if data is None:
        data = {"sessionid": "fakecookievalue0001", "csrftoken": "fakecsrf0002", "ds_user_id": "4242", "mid": "m"}
    path.write_bytes(data if isinstance(data, bytes) else pickle.dumps(data))
    path.chmod(0o600)
    return path


@dataclass
class FakeClock:
    now: datetime = field(default_factory=lambda: datetime(2026, 12, 8, 22, 0, tzinfo=timezone.utc))  # 01:00 in Nairobi
    sleeps: list[float] = field(default_factory=list)
    on_sleep: Any = None

    def __call__(self) -> datetime:
        return self.now

    def sleep(self, s: float) -> None:
        self.sleeps.append(s)
        self.now += timedelta(seconds=s)
        if self.on_sleep:
            self.on_sleep(len(self.sleeps))


class BrokenNotifier(Notifier):
    def __init__(self):
        super().__init__(log_path=None, webhook="https://alerts.invalid/hook", send=self._boom)

    @staticmethod
    def _boom(url, body):
        raise OSError("webhook down")


def make_job(tmp: Path, *, cfg_text: str | None = None, client_factory=None, clock: FakeClock | None = None,
             store: Store | None = None, env: dict | None = None, notifier=None, run_cmd=None,
             optout: OptOutList | None = None, seed: int = 7) -> TrendsJob:
    cfg_dir = tmp / "cfg"
    cfg_dir.mkdir(exist_ok=True)
    if cfg_text is not None or not (cfg_dir / "nairobi.toml").exists():
        (cfg_dir / "nairobi.toml").write_text(cfg_text if cfg_text is not None else config_text())
    cfg = load_trends("nairobi", cfg_dir)
    home = tmp / "home"
    if not (home / ".config" / "instaloader" / f"session-{USER}").exists():
        write_session(home)
    clock = clock or FakeClock()
    return TrendsJob(cfg, store or Store(), StateDir(tmp / "state"), optout or OptOutList.load(tmp / "optout.json"),
                     client_factory=client_factory, clock=clock, sleep=clock.sleep, rng=random.Random(seed),
                     env=env if env is not None else {USER_ENV: USER}, home=home,
                     notifier=notifier or Notifier(log_path=tmp / "state" / "alerts.log", webhook=""),
                     run_cmd=run_cmd)


# ---------------------------------------------------------------- a fake Instagram for the real library


def ts(local: str) -> int:
    """Epoch seconds of a Nairobi local time 'YYYY-MM-DD HH:MM'."""
    return int(datetime.fromisoformat(local).replace(tzinfo=NAIROBI).timestamp())


def media(code: str, pk: str, when: int, user_pk: str, username: str, full_name: str) -> dict:
    return {
        "code": code, "pk": pk, "id": f"{pk}_{user_pk}", "media_type": 1, "taken_at": when, "has_liked": False,
        "like_count": 12, "comment_count": 2,
        "caption": {"text": f"CaptionSecretAlpha at the bar with @{username} CommentSecretBeta"},
        "user": {"pk": user_pk, "username": username, "full_name": full_name, "is_private": False,
                 "profile_pic_url": f"https://scontent.example/{username}.jpg"},
        "image_versions2": {"candidates": [{"url": f"https://scontent.example/{code}.jpg"}]},
        "location": {"lat": -1.26641, "lng": 36.80281, "name": "Test Venue A"},
        "usertags": {"in": [{"user": {"username": "taggedfriend.secret"}}]},
    }


DEFAULT_MEDIA = [
    media("SHORTCODEZZ1", "3333000011112222", ts("2026-12-08 23:50"), "991100220033", "jane.poster.ke", "Jane Wanjiru Poster"),
    media("SHORTCODEZZ2", "3333000011113333", ts("2026-12-09 00:10"), "881100220044", "kev_the_reveller", "Kevin Otieno Mwangi"),
    media("SHORTCODEZZ3", "3333000011114444", ts("2026-12-09 00:20"), "991100220033", "jane.poster.ke", "Jane Wanjiru Poster"),
]


def sections(medias: list[dict]) -> dict:
    return {"sections": [{"layout_content": {"medias": [{"media": m} for m in medias]}}],
            "more_available": False, "next_max_id": None}


def page_html(user: dict) -> str:
    blob = {"require": [{"__bbox": {"result": {"data": {"xig_user_by_username": user}}}}]}
    return f'<html><head></head><body><script type="application/json">{json.dumps(blob)}</script></body></html>'


START_PAGE = ('<html><script>["DTSGInitialData",[],{"token":"dtsgFAKE"}] ["LSD",[],{"token":"lsdFAKE"}] '
              '"IG_USER_EIMU":"4242"</script></html>')


@dataclass
class FakeInstagram:
    """Answers the requests the real Instaloader makes, from made-up data. Records every request it saw."""

    medias: list[dict] = field(default_factory=lambda: list(DEFAULT_MEDIA))
    accounts: dict[str, dict] = field(default_factory=dict)
    override: list[FakeAnswer] = field(default_factory=list)   # answer the next requests with these first
    seen: list[str] = field(default_factory=list)              # "METHOD host/path" per request

    def __call__(self, request) -> FakeAnswer:
        u = urlsplit(request.url)
        self.seen.append(f"{request.method} {u.netloc}{u.path}")
        if self.override:
            return self.override.pop(0)
        path = u.path
        if u.netloc == "i.instagram.com" and path.startswith("/api/v1/tags/web_info"):
            tag = parse_qs(u.query).get("tag_name", ["x"])[0]
            return FakeAnswer(200, {"status": "ok", "data": {"name": tag, "id": "17840000000000001", "media_count": 999,
                                                              "recent": sections(self.medias), "top": sections([])}})
        if path.startswith("/explore/locations/"):
            return FakeAnswer(200, {"status": "ok", "native_location_data": {"recent": sections(self.medias)}})
        if path in ("/", ""):
            return FakeAnswer(200, START_PAGE, {"Content-Type": "text/html"})
        if path == "/api/graphql":
            body = parse_qs(request.body if isinstance(request.body, str) else (request.body or b"").decode())
            doc = body.get("doc_id", [""])[0]
            variables = json.loads(body.get("variables", ["{}"])[0])
            if doc == "27937681195819736":
                acct = next((a for a in self.accounts.values() if str(a["pk"]) == str(variables.get("id"))), None)
                return FakeAnswer(200, {"data": {"user": acct}})
            acct = self.accounts.get(variables.get("username", ""))
            medias = acct.get("_posts", []) if acct else []
            return FakeAnswer(200, {"data": {"xdt_api__v1__feed__user_timeline_graphql_connection": {
                "edges": [{"node": m} for m in medias], "page_info": {"has_next_page": False, "end_cursor": None}}},
                "extensions": {"is_final": True}})
        handle = path.strip("/")
        if handle in self.accounts:
            acct = {k: v for k, v in self.accounts[handle].items() if not k.startswith("_")}
            return FakeAnswer(200, page_html(acct), {"Content-Type": "text/html"})
        return FakeAnswer(404, {"status": "fail"})


def business_account(handle: str, pk: str, business: bool = True) -> dict:
    return {"pk": pk, "id": pk, "username": handle, "full_name": "Example Lounge Owner Name", "is_private": False,
            "is_business_account": business, "account_type": 2 if business else 1, "biography": "Owner Kevin Otieno Mwangi",
            "_posts": [media("SHORTCODEZZ1", "3333000011112222", ts("2026-12-08 20:00"), pk, handle, "Example Lounge Owner Name"),
                       media("SHORTCODEZZ2", "3333000011113333", ts("2026-12-09 01:00"), pk, handle, "Example Lounge Owner Name")]}


def library_factory(fake: FakeInstagram):
    from discovery.trends.client import InstaloaderClient

    return lambda guard, user, cookies: InstaloaderClient(user, cookies, guard, transport=fake)
