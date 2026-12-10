"""Polite HTTP for open-data downloads: a clear User-Agent, robots.txt read at run time, back-off.

- The User-Agent names the job and carries no personal contact.
- robots.txt is read before the first request to a host, with RFC 9309 rules (`*` and `$` patterns,
  the longest rule wins, Allow wins a tie). Python's own urllib.robotparser ignores `*` patterns, so it
  would let `Disallow: *.osm.pbf` through; that is why this has its own small matcher.
- 429 and 5xx answers, and dropped connections, are retried a few times with a growing wait
  (Retry-After is honoured). Anything else stops at once.
"""

from __future__ import annotations

import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from typing import Any

USER_AGENT = "plansy-ingest/0.2 (weekly open-data import; one download per run, cached)"
AGENT_TOKEN = "plansy-ingest"  # noqa: S105 (a robots.txt product token, not a secret)
RETRY_CODES = frozenset({429, 500, 502, 503, 504})
TRIES = 4
BASE_DELAY_S = 30.0
MAX_DELAY_S = 600.0
TIMEOUT_S = 300.0

Http = Callable[..., Any]  # urllib.request.urlopen(request, timeout=...) or a fake
Sleep = Callable[[float], None]


class RobotsRefused(PermissionError):
    """robots.txt does not allow this path for our agent. The source stops; nothing was downloaded."""


def _delay(exc: BaseException, attempt: int) -> float:
    retry_after = getattr(exc, "headers", None) and exc.headers.get("Retry-After")  # type: ignore[attr-defined]
    if retry_after and str(retry_after).strip().isdigit():
        return min(float(retry_after), MAX_DELAY_S)
    return min(BASE_DELAY_S * (2**attempt), MAX_DELAY_S)


def fetch(url: str, *, headers: dict[str, str] | None = None, http: Http = urllib.request.urlopen,
          sleep: Sleep = time.sleep, tries: int = TRIES) -> Any:
    """One GET, retried with back-off on 429, 5xx and dropped connections. Other HTTP errors (304
    included) are raised as urllib.error.HTTPError for the caller to read."""
    for attempt in range(tries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, **(headers or {})})  # noqa: S310
        try:
            return http(req, timeout=TIMEOUT_S)
        except urllib.error.HTTPError as exc:
            if exc.code not in RETRY_CODES or attempt == tries - 1:
                raise
            sleep(_delay(exc, attempt))
        except urllib.error.URLError as exc:
            if attempt == tries - 1:
                raise
            sleep(_delay(exc, attempt))
    raise AssertionError("unreachable")


# robots.txt -------------------------------------------------------------------------------------


def _groups(text: str) -> list[tuple[list[str], list[tuple[bool, str]]]]:
    groups: list[tuple[list[str], list[tuple[bool, str]]]] = []
    agents: list[str] = []
    rules: list[tuple[bool, str]] = []
    for raw in text.splitlines():
        line = raw.split("#", 1)[0].strip()
        if ":" not in line:
            continue
        key, value = (p.strip() for p in line.split(":", 1))
        key = key.lower()
        if key == "user-agent":
            if rules:  # a new group starts
                groups.append((agents, rules))
                agents, rules = [], []
            agents.append(value.lower())
        elif key in ("allow", "disallow") and agents:
            if value:  # an empty Disallow allows everything
                rules.append((key == "allow", value))
    if agents:
        groups.append((agents, rules))
    return groups


def _pattern(rule: str) -> re.Pattern[str]:
    anchored = rule.endswith("$")
    body = re.escape(rule[:-1] if anchored else rule).replace(r"\*", ".*")
    return re.compile(body + ("$" if anchored else ""))


def robots_allows(robots_txt: str, url: str, agent: str = AGENT_TOKEN) -> bool:
    """RFC 9309: our own group if one names us, else the `*` group; the longest matching rule wins,
    Allow wins a tie, and no matching rule allows."""
    parts = urllib.parse.urlsplit(url)
    target = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
    groups = _groups(robots_txt)
    mine = [r for a, r in groups if any(x != "*" and x in agent.lower() for x in a)]
    rules = [rule for g in (mine or [r for a, r in groups if "*" in a]) for rule in g]
    best: tuple[int, bool] | None = None
    for allow, rule in rules:
        if _pattern(rule).match(target):
            key = (len(rule), allow)
            if best is None or key > best:
                best = key
    return True if best is None else best[1]


def check_robots(url: str, *, http: Http = urllib.request.urlopen, sleep: Sleep = time.sleep) -> None:
    """Read the host's robots.txt now and raise RobotsRefused if it does not allow `url`. A missing
    robots.txt (4xx) allows; one we cannot read (5xx after retries, no connection) stops the run."""
    parts = urllib.parse.urlsplit(url)
    robots_url = f"{parts.scheme}://{parts.netloc}/robots.txt"
    try:
        with fetch(robots_url, http=http, sleep=sleep) as res:
            text = res.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as exc:
        if 400 <= exc.code < 500:
            return
        raise
    if not robots_allows(text, url):
        raise RobotsRefused(f"{robots_url} does not allow {parts.path} for automated downloads")
