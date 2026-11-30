"""robots.txt read the way the standard says (RFC 9309), not the way Python's urllib.robotparser does.

Python's parser applies the first rule that matches. The standard applies the most specific one (the
longest matching path; on a tie, allow). The difference matters on real sites: Mookh's robots.txt
starts with `Allow: /` and then lists `Disallow: /api/`, `/ticket/`, `/checkout/`. First-match reads
that as "everything allowed"; the standard (and we) read `/api/` as disallowed.

Also per the standard: our group is the one whose user-agent line names our product token exactly
(case-insensitive); without one, `*`. Several groups for the same agent are combined. `*` in a path
matches anything and `$` ends it; matching is linear, so no rule can make a check slow. A byte-order
mark is ignored, a rule without a leading `/` gets one, and percent-encoding is compared the same way
on both sides (except `%2F`, which stays encoded). /robots.txt itself is always allowed. Crawl-delay
is read from our group.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import unquote, urlsplit


@dataclass
class _Group:
    agents: list[str] = field(default_factory=list)
    rules: list[tuple[bool, str]] = field(default_factory=list)  # (allow, normalised pattern)
    delay: float | None = None


def _norm(path: str) -> str:
    """Decode percent-encoding except an encoded slash, so a rule and a URL compare alike."""
    return unquote(re.sub(r"%2[fF]", "%252F", path))


def wildcard_match(pattern: str, path: str) -> bool:
    """Does `pattern` (with `*` and a final `$`) match the start of `path`? Linear time, no regex."""
    anchored = pattern.endswith("$")
    if anchored:
        pattern = pattern[:-1]
    pattern = re.sub(r"\*+", "*", pattern)
    p = s = 0
    star = -1
    mark = 0
    while s < len(path):
        if p < len(pattern) and pattern[p] != "*" and pattern[p] == path[s]:
            p += 1
            s += 1
        elif p < len(pattern) and pattern[p] == "*":
            star, mark = p, s
            p += 1
        elif p == len(pattern) and not anchored:
            return True  # a rule matches a path prefix
        elif star >= 0:
            p = star + 1
            mark += 1
            s = mark
        else:
            return False
    while p < len(pattern) and pattern[p] == "*":
        p += 1
    return p == len(pattern)


def _token(agent: str) -> str:
    """The product token of a user-agent string: `PlansyDiscoveryBot/0.2 (...)` -> `plansydiscoverybot`."""
    m = re.match(r"[A-Za-z_-]+", agent.strip())
    return m.group(0).lower() if m else ""


class Robots:
    def __init__(self) -> None:
        self.groups: list[_Group] = []

    def parse(self, lines: list[str]) -> None:
        self.groups = []
        cur: _Group | None = None
        in_rules = False
        for i, raw in enumerate(lines):
            if i == 0:
                raw = raw.lstrip("﻿")
            line = raw.replace("﻿", "").split("#", 1)[0].strip()
            if ":" not in line:
                continue
            key, value = (x.strip() for x in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if cur is None or in_rules:
                    cur = _Group()
                    self.groups.append(cur)
                    in_rules = False
                agent = "*" if value.strip() == "*" else _token(value)
                if agent:  # an empty user-agent names nobody
                    cur.agents.append(agent)
            elif key in ("allow", "disallow") and cur is not None:
                in_rules = True
                if value:  # an empty Disallow means "nothing disallowed"
                    pat = value if value.startswith(("/", "*")) else "/" + value
                    cur.rules.append((key == "allow", _norm(pat)))
            elif key == "crawl-delay" and cur is not None:
                in_rules = True
                try:
                    cur.delay = float(value)
                except ValueError:
                    pass

    def _ours(self, agent: str) -> list[_Group]:
        me = _token(agent)
        named = [g for g in self.groups if me and me in g.agents]
        return named or [g for g in self.groups if "*" in g.agents]

    def can_fetch(self, agent: str, url: str) -> bool:
        parts = urlsplit(url)
        path = _norm((parts.path or "/") + (f"?{parts.query}" if parts.query else ""))
        if path == "/robots.txt":
            return True
        best_len, allowed = -1, True
        for g in self._ours(agent):
            for allow, pat in g.rules:
                if wildcard_match(pat, path):
                    n = len(pat)
                    if n > best_len or (n == best_len and allow):
                        best_len, allowed = n, allow
        return allowed

    def crawl_delay(self, agent: str) -> float | None:
        delays = [g.delay for g in self._ours(agent) if g.delay is not None]
        return max(delays) if delays else None
