"""HTTP side of the Wikipedia pageviews job: one polite client, robots.txt read at run time.

Rules (WIKIVIEWS.md has the sources):
- One request at a time, a fixed pause between requests, a cap on requests per run.
- 429 and 5xx: wait (Retry-After when given, else exponential back-off from 5 s) and retry a few times.
- 401, 403, a block page, or a robots.txt that disallows the path: the whole run stops.
- 404 from the pageviews API means "no views in that window": an empty answer, not an error.
- The User-Agent names the job and a contact read from INGEST_CONTACT. No contact, no requests.

The transport is injectable so tests never touch the network.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass, field
from urllib.parse import quote, urlsplit
from urllib.robotparser import RobotFileParser

JOB_NAME = "PlansyWikiViewsBot"
JOB_VERSION = "0.1"

PAUSE_S = 1.0  # fixed pause between two requests: at most 60 a minute (Wikimedia allows 200 for a named client)
MAX_REQUESTS = 400  # per run, robots.txt fetches included
MAX_RETRIES = 4  # per request, on 429 and 5xx
BACKOFF_START_S = 5.0  # the rate-limits page: "wait at least five seconds, or implement exponential back-off"
BACKOFF_MAX_S = 300.0
TIMEOUT_S = 30.0

PAGEVIEWS_HOST = "wikimedia.org"
LANGUAGES = ("en", "sw")  # English and Swahili Wikipedia
ACCESS = "all-access"
AGENT = "user"  # people only: never "spider", "automated" or "all-agents"


@dataclass(frozen=True)
class Response:
    status: int
    headers: dict[str, str]
    body: bytes


Transport = Callable[[str, dict[str, str]], Response]


def urllib_transport(url: str, headers: dict[str, str]) -> Response:
    """The real transport: standard library only. Redirects are followed by urllib."""
    req = urllib.request.Request(url, headers=headers, method="GET")  # noqa: S310 (https only, checked below)
    if not url.startswith("https://"):
        raise ValueError(f"refusing a non-https url: {url}")
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:  # noqa: S310
            return Response(r.status, {k.lower(): v for k, v in r.headers.items()}, r.read())
    except urllib.error.HTTPError as e:
        return Response(e.code, {k.lower(): v for k, v in (e.headers or {}).items()}, e.read() or b"")


class Stop(Exception):
    """The run must stop now: robots.txt says no, the server refused us, a block page, or the cap."""


class RobotsDisallowed(Stop):
    pass


class Refused(Stop):
    """401, 403 or a block page."""


class CapReached(Stop):
    pass


class GaveUp(Stop):
    """Still 429 or 5xx after every retry."""


class ItemError(Exception):
    """This one request failed in a way that says nothing about the others (a 400 for a bad title)."""


EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
URL = re.compile(r"^https://\S+$")
WIKI_USER = re.compile(r"^User:\S.*$")


def contact_ok(contact: str | None) -> bool:
    """INGEST_CONTACT: an email address, an https page, or a wiki user (User:Name). Nothing else."""
    c = (contact or "").strip()
    if not c or len(c) > 200 or any(ch in c for ch in "()\r\n;"):
        return False
    return bool(EMAIL.match(c) or URL.match(c) or WIKI_USER.match(c))


def user_agent(contact: str) -> str:
    """The User-Agent policy format: client/version (contact) library/version, with "bot" in it."""
    if not contact_ok(contact):
        raise ValueError("INGEST_CONTACT is not an email address, an https page or User:Name")
    import sys

    py = f"{sys.version_info.major}.{sys.version_info.minor}"
    return f"{JOB_NAME}/{JOB_VERSION} ({contact.strip()}) Python-urllib/{py}"


def article_path(title: str) -> str:
    """A title as the REST API wants it: spaces as underscores, then fully percent-encoded."""
    return quote(title.strip().replace(" ", "_"), safe="")


def pageviews_url(lang: str, title: str, start: str, end: str) -> str:
    """Daily views by people (agent=user) of one article, start and end as YYYYMMDD."""
    if lang not in LANGUAGES:
        raise ValueError(f"language {lang!r} not in {LANGUAGES}")
    if not (re.fullmatch(r"\d{8}", start) and re.fullmatch(r"\d{8}", end)):
        raise ValueError("start and end are YYYYMMDD")
    return (
        f"https://{PAGEVIEWS_HOST}/api/rest_v1/metrics/pageviews/per-article/"
        f"{lang}.wikipedia.org/{ACCESS}/{AGENT}/{article_path(title)}/daily/{start}/{end}"
    )


def geosearch_url(lang: str, lat: float, lng: float, radius_m: int, limit: int = 500) -> str:
    """MediaWiki Action API geosearch: geotagged articles around a point, with the coordinate type.

    On the Wikipedia hosts this path (/w/api.php) is under `Disallow: /w/` in robots.txt today, so the
    client refuses it (see WIKIVIEWS.md). It stays here so the job works the day the rules allow it."""
    if lang not in LANGUAGES:
        raise ValueError(f"language {lang!r} not in {LANGUAGES}")
    radius = max(10, min(int(radius_m), 10_000))
    return (
        f"https://{lang}.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&list=geosearch"
        f"&gscoord={lat:.6f}%7C{lng:.6f}&gsradius={radius}&gslimit={max(1, min(limit, 500))}"
        f"&gsprimary=primary&gsprop=type&gsnamespace=0&maxlag=5"
    )


def _looks_blocked(resp: Response) -> bool:
    """A page that is not the JSON we asked for: a block or challenge page, a login wall."""
    ctype = resp.headers.get("content-type", "").lower()
    head = resp.body[:2048].lower()
    if b"<html" in head or b"<!doctype html" in head:
        return True
    return bool(resp.body) and "json" not in ctype


def _retry_after(resp: Response) -> float | None:
    raw = resp.headers.get("retry-after", "").strip()
    if raw.isdigit():
        return min(float(raw), BACKOFF_MAX_S)
    return None


@dataclass
class Client:
    transport: Transport
    contact: str
    pause_s: float = PAUSE_S
    max_requests: int = MAX_REQUESTS
    max_retries: int = MAX_RETRIES
    sleep: Callable[[float], None] = time.sleep
    requests_made: int = 0
    urls: list[str] = field(default_factory=list)
    _robots: dict[str, RobotFileParser | bool] = field(default_factory=dict)
    _sent_any: bool = False

    def __post_init__(self) -> None:
        self.ua = user_agent(self.contact)  # raises without a valid contact: no request is ever made

    def _send(self, url: str) -> Response:
        if self.requests_made >= self.max_requests:
            raise CapReached(f"request cap reached ({self.max_requests}); the rest waits for the next run")
        if self._sent_any:
            self.sleep(self.pause_s)
        self._sent_any = True
        self.requests_made += 1
        self.urls.append(url)
        return self.transport(url, {"User-Agent": self.ua, "Accept": "application/json", "Accept-Encoding": "identity"})

    def _robots_for(self, host: str) -> RobotFileParser | bool:
        """RFC 9309 reading: 200 parse it; 404 and other 4xx (but 401/403/429) allow all; 401, 403, 429,
        5xx or a block page: assume everything is disallowed."""
        if host in self._robots:
            return self._robots[host]
        resp = self._send(f"https://{host}/robots.txt")
        result: RobotFileParser | bool
        if resp.status == 200 and b"<html" not in resp.body[:2048].lower():
            rp = RobotFileParser()
            rp.parse(resp.body.decode("utf-8", "replace").lstrip("﻿").splitlines())
            rp.modified()  # can_fetch answers "no" to everything until the file counts as read
            result = rp
        elif resp.status in (401, 403, 429) or resp.status >= 500 or resp.status == 200:
            result = False
        else:
            result = True
        self._robots[host] = result
        return result

    def allowed(self, url: str) -> bool:
        rules = self._robots_for(urlsplit(url).hostname or "")
        if isinstance(rules, bool):
            return rules
        return rules.can_fetch(self.ua, url)

    def get_json(self, url: str) -> dict | None:
        """The parsed JSON, or None for a 404 (no data). Raises Stop for anything that ends the run."""
        if not self.allowed(url):
            raise RobotsDisallowed(f"robots.txt of {urlsplit(url).hostname} disallows {urlsplit(url).path}")
        wait = BACKOFF_START_S
        for attempt in range(self.max_retries + 1):
            resp = self._send(url)
            if resp.status in (401, 403):
                raise Refused(f"HTTP {resp.status} from {urlsplit(url).hostname}: stopping the run")
            if resp.status == 429 or resp.status >= 500:
                if attempt == self.max_retries:
                    raise GaveUp(f"HTTP {resp.status} after {self.max_retries} retries: stopping the run")
                self.sleep(_retry_after(resp) or wait)
                wait = min(wait * 2, BACKOFF_MAX_S)
                continue
            if resp.status == 404:
                if b"<html" in resp.body[:2048].lower():
                    raise Refused("an HTML page where the API answers JSON: stopping the run")
                return None
            if resp.status != 200:
                raise ItemError(f"HTTP {resp.status} for {url}")
            if _looks_blocked(resp):
                raise Refused("an HTML page where the API answers JSON (block page?): stopping the run")
            try:
                data = json.loads(resp.body)
            except ValueError as exc:
                raise Refused("an answer that is not JSON: stopping the run") from exc
            if isinstance(data, dict) and isinstance(data.get("error"), dict):
                code = str(data["error"].get("code", ""))
                if code in ("maxlag", "ratelimited") and attempt < self.max_retries:
                    self.sleep(_retry_after(resp) or wait)
                    wait = min(wait * 2, BACKOFF_MAX_S)
                    continue
                raise ItemError(f"API error {code} for {url}")
            return data
        raise GaveUp("no answer")  # pragma: no cover
