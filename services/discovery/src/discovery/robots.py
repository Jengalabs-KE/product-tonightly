"""robots.txt read the way the standard says (RFC 9309), not the way Python's urllib.robotparser does.

Python's parser applies the first rule that matches. The standard applies the most specific one (the
longest matching path; on a tie, allow). The difference matters on real sites: Mookh's robots.txt
starts with `Allow: /` and then lists `Disallow: /api/`, `/ticket/`, `/checkout/`. First-match reads
that as "everything allowed"; the standard (and we) read `/api/` as disallowed.

Also per the standard: our group is the one naming our product token; without one, `*`. Several groups
for the same agent are combined. `*` in a path matches anything and `$` ends it. /robots.txt itself is
always allowed. Crawl-delay is read from our group.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import unquote, urlsplit


@dataclass
class _Group:
    agents: list[str] = field(default_factory=list)
    rules: list[tuple[bool, str]] = field(default_factory=list)  # (allow, pattern)
    delay: float | None = None


def _pattern(p: str) -> re.Pattern:
    anchored = p.endswith("$")
    body = p[:-1] if anchored else p
    rx = "".join(".*" if ch == "*" else re.escape(ch) for ch in body)
    return re.compile(rx + ("$" if anchored else ""))


class Robots:
    def __init__(self) -> None:
        self.groups: list[_Group] = []

    def parse(self, lines: list[str]) -> None:
        self.groups = []
        cur: _Group | None = None
        in_rules = False
        for raw in lines:
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            key, value = (x.strip() for x in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if cur is None or in_rules:
                    cur = _Group()
                    self.groups.append(cur)
                    in_rules = False
                cur.agents.append(value.lower())
            elif key in ("allow", "disallow") and cur is not None:
                in_rules = True
                if value:  # an empty Disallow means "nothing disallowed"
                    cur.rules.append((key == "allow", value))
            elif key == "crawl-delay" and cur is not None:
                in_rules = True
                try:
                    cur.delay = float(value)
                except ValueError:
                    pass

    def _ours(self, agent: str) -> list[_Group]:
        a = agent.lower()
        named = [g for g in self.groups if any(x != "*" and (x == a or a.startswith(x)) for x in g.agents)]
        return named or [g for g in self.groups if "*" in g.agents]

    def can_fetch(self, agent: str, url: str) -> bool:
        parts = urlsplit(url)
        path = unquote(parts.path or "/") + (f"?{parts.query}" if parts.query else "")
        if path == "/robots.txt":
            return True
        best_len, allowed = -1, True
        for g in self._ours(agent):
            for allow, pat in g.rules:
                if _pattern(unquote(pat)).match(path):
                    n = len(pat)
                    if n > best_len or (n == best_len and allow):
                        best_len, allowed = n, allow
        return allowed

    def crawl_delay(self, agent: str) -> float | None:
        delays = [g.delay for g in self._ours(agent) if g.delay is not None]
        return max(delays) if delays else None
