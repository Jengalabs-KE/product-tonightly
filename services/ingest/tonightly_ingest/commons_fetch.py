"""A small, polite Wikimedia Commons API client: one request at a time, robots.txt first.

- robots.txt of commons.wikimedia.org is read before the first API request, and every request URL is
  checked against it. A path it disallows is refused, not fetched (RobotsDisallowed). Today's file
  disallows /w/ for every agent, which covers /w/api.php: see COMMONS.md.
- A fixed pause between requests, `maxlag`, a per-run request cap.
- 429, 5xx and the API's `maxlag` and `ratelimited` errors back off (Retry-After when given,
  otherwise exponential) and retry a few times. 401, 403, a block error or any page that is not
  JSON stops the run.
- The User-Agent names a contact (INGEST_CONTACT), as Wikimedia's User-Agent policy asks. The
  contact is never logged and never written.
- The transport is injectable: tests pass a fake one and never touch the network.
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from urllib.robotparser import RobotFileParser

API_URL = "https://commons.wikimedia.org/w/api.php"
ROBOTS_URL = "https://commons.wikimedia.org/robots.txt"
CLIENT = "PlansyCommonsPhotos/0.1"  # the robots.txt token is the part before "/"
LIBRARY = "python-urllib"

PAUSE_S = 2.0  # between requests; the Robot policy allows up to 5 a second, one at a time
MAXLAG = 5  # seconds of replication lag at which the API asks us to wait
MAX_REQUESTS = 400  # per run, retries and robots.txt included
MAX_RETRIES = 4
BACKOFF_S = 10.0  # first back-off when no Retry-After is given; doubles each time
MAX_WAIT_S = 300.0
MAX_CONTINUE = 5  # continuation pages for one query
MAX_BODY = 5_000_000
TIMEOUT_S = 30.0
BATCH = 50  # page ids per refresh request (the API's limit for anonymous clients)

# The fields we ask for. Never 'user' (uploader), never Artist, Credit or ImageDescription.
IIPROP = "size|mime|extmetadata"
EXTMETADATA = "License|LicenseShortName|Restrictions|NonFree"
BLOCK_CODES = frozenset({"blocked", "autoblocked", "globalblocking-blockedtext", "readapidenied",
                         "permissiondenied", "mwoauth-invalid-authorization"})
BACKOFF_CODES = frozenset({"maxlag", "ratelimited", "readonly"})


class Stop(Exception):
    """The run must stop; nothing from it is written."""

    exit_code = 4


class RobotsDisallowed(Stop):
    """robots.txt disallows the path. The choice is the founder's; the job builds no way round it."""

    exit_code = 3


class Blocked(Stop):
    """401, 403, a block error or a block page."""


class Busy(Stop):
    """Still 429, 5xx or lagged after every retry."""


class ApiError(Stop):
    """Any other API error."""


class CapReached(Exception):
    """The per-run request cap is spent. What was fetched so far is used; the rest waits for the next run."""


class Incomplete(Exception):
    """A query needed more continuation pages than allowed: its answer is not used."""


@dataclass(frozen=True)
class Response:
    status: int
    headers: dict[str, str]  # lower-case names
    body: bytes


Transport = Callable[[str, dict[str, str], float], Response]


def urllib_transport(url: str, headers: dict[str, str], timeout: float) -> Response:
    if not url.startswith("https://"):
        raise ValueError("https only")
    req = urllib.request.Request(url, headers=headers)  # noqa: S310 (https checked above)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as res:  # noqa: S310
            return Response(res.status, {k.lower(): v for k, v in res.headers.items()}, res.read(MAX_BODY))
    except urllib.error.HTTPError as exc:
        hdrs = {k.lower(): v for k, v in (exc.headers or {}).items()}
        return Response(exc.code, hdrs, exc.read(MAX_BODY) if exc.fp else b"")


def valid_contact(contact: str | None) -> bool:
    c = (contact or "").strip()
    return 3 <= len(c) <= 200 and all(ch.isprintable() for ch in c) and "(" not in c and ")" not in c


def user_agent(contact: str) -> str:
    return f"{CLIENT} ({contact.strip()}) {LIBRARY}"


def robots_lines(text: str, path: str) -> list[str]:
    """The Allow/Disallow lines of the `User-agent: *` group that cover `path`, quoted for people."""
    out, in_star = [], False
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if not line:
            continue
        key, _, value = line.partition(":")
        key, value = key.strip().lower(), value.strip()
        if key == "user-agent":
            in_star = value == "*"
        elif in_star and key in ("allow", "disallow") and value and path.startswith(value.split("?")[0]):
            out.append(f"{key.capitalize()}: {value}")
    return out


class Client:
    def __init__(self, contact: str, transport: Transport = urllib_transport, *, pause_s: float = PAUSE_S,
                 max_requests: int = MAX_REQUESTS, max_retries: int = MAX_RETRIES,
                 sleep: Callable[[float], None] = time.sleep, timeout: float = TIMEOUT_S) -> None:
        if not valid_contact(contact):
            raise ValueError("a contact is needed for the User-Agent")
        self._ua = user_agent(contact)
        self.transport = transport
        self.pause_s = pause_s
        self.max_requests = max_requests
        self.max_retries = max_retries
        self.sleep = sleep
        self.timeout = timeout
        self.requests = 0
        self._robots: RobotFileParser | None = None

    def _send(self, url: str, accept: str) -> Response:
        if self.requests >= self.max_requests:
            raise CapReached(f"request cap of {self.max_requests} reached")
        if self.requests:
            self.sleep(self.pause_s)
        self.requests += 1
        return self.transport(url, {"User-Agent": self._ua, "Accept": accept}, self.timeout)

    def check_robots(self) -> None:
        """Read robots.txt once; refuse the API path if it is disallowed."""
        if self._robots is None:
            res = self._send(ROBOTS_URL, "text/plain")
            if res.status in (401, 403):
                raise Blocked(f"robots.txt answered HTTP {res.status}")
            rp = RobotFileParser(ROBOTS_URL)
            if res.status in (404, 410):
                rp.parse([])  # no robots.txt: no rule
            elif res.status != 200:
                raise RobotsDisallowed(f"robots.txt could not be read (HTTP {res.status}); the job does not fetch "
                                       "without it")
            else:
                if "text/plain" not in res.headers.get("content-type", ""):
                    raise Blocked("robots.txt came back as something other than text (a block page?)")
                text = res.body.decode("utf-8", "replace")
                rp.parse(text.splitlines())
                self.robots_text = text
            self._robots = rp
        probe = API_URL + "?action=query"
        if not self._robots.can_fetch(CLIENT, probe):
            lines = robots_lines(getattr(self, "robots_text", ""), urllib.parse.urlsplit(API_URL).path)
            raise RobotsDisallowed("robots.txt of commons.wikimedia.org disallows /w/api.php for this job: "
                                   + "; ".join(lines or ["(no single line; whole site disallowed)"]))

    def get_json(self, params: dict[str, str]) -> dict:
        query = {**params, "format": "json", "formatversion": "2", "maxlag": str(MAXLAG)}
        url = API_URL + "?" + urllib.parse.urlencode(sorted(query.items()))
        self.check_robots()
        if not self._robots.can_fetch(CLIENT, url):
            raise RobotsDisallowed("robots.txt disallows this request path")
        for attempt in range(self.max_retries + 1):
            res = self._send(url, "application/json")
            wait: float
            if res.status in (401, 403):
                raise Blocked(f"HTTP {res.status}")
            if res.status == 429 or res.status >= 500:
                wait = self._wait(res, attempt)
            elif res.status != 200:
                raise ApiError(f"HTTP {res.status}")
            else:
                if "json" not in res.headers.get("content-type", ""):
                    raise Blocked("the answer is not JSON (a block or challenge page?)")
                try:
                    doc = json.loads(res.body)
                except ValueError as exc:
                    raise Blocked("the answer is not valid JSON") from exc
                if not isinstance(doc, dict):
                    raise Blocked("the answer is not a JSON object")
                err = doc.get("error")
                if not err:
                    return doc
                code = str(err.get("code") or "") if isinstance(err, dict) else "unknown"
                if code in BLOCK_CODES:
                    raise Blocked(f"API error {code}")
                if code not in BACKOFF_CODES:
                    raise ApiError(f"API error {code[:60]}")
                wait = self._wait(res, attempt)
            if attempt == self.max_retries:
                raise Busy(f"still busy after {self.max_retries} retries")
            self.sleep(wait)
        raise Busy("unreachable")  # pragma: no cover

    def _wait(self, res: Response, attempt: int) -> float:
        try:
            after = float(res.headers.get("retry-after", ""))
        except ValueError:
            after = BACKOFF_S * (2 ** attempt)
        return min(max(after, self.pause_s), MAX_WAIT_S)

    def query_pages(self, params: dict[str, str]) -> list[dict]:
        """All pages of one query, following continuation, merged by page id."""
        pages: dict[str, dict] = {}
        cont: dict[str, str] = {}
        for _ in range(MAX_CONTINUE + 1):
            doc = self.get_json({**params, **cont})
            for page in (doc.get("query") or {}).get("pages") or []:
                key = str(page.get("pageid") or page.get("title"))
                into = pages.setdefault(key, {})
                for k, v in page.items():
                    if isinstance(v, list) and isinstance(into.get(k), list):
                        into[k] = into[k] + v
                    elif k not in into:
                        into[k] = v
            cont = {str(k): str(v) for k, v in (doc.get("continue") or {}).items()}
            if not cont:
                return list(pages.values())
        raise Incomplete("too many continuation pages")


FILE_PROPS = {
    "prop": "imageinfo|categories|coordinates",
    "iiprop": IIPROP,
    "iiextmetadatafilter": EXTMETADATA,
    "iiextmetadatalanguage": "en",
    "cllimit": "max",
    "colimit": "max",
    "coprimary": "primary",
}


def near_params(lat: float, lng: float, radius_m: int, limit: int = 20) -> dict[str, str]:
    """Files (namespace 6) geotagged within radius_m of a point, with the fields we judge them by."""
    return {"action": "query", "generator": "geosearch", "ggscoord": f"{lat:.6f}|{lng:.6f}",
            "ggsradius": str(radius_m), "ggsnamespace": "6", "ggslimit": str(limit), **FILE_PROPS}


def pageid_params(pageids: list[str]) -> dict[str, str]:
    return {"action": "query", "pageids": "|".join(pageids), **FILE_PROPS}
