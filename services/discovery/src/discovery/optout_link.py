"""One rule for "is this link the one that was opted out?", for every Python job.

An opt-out (`public.source_optouts`, scope url, domain or handle) is often typed a little differently
from the link we hold. These all count as the same link: http or https, with or without `www.` or
`m.`, capitals, a last slash, a `#...` part, and tracking parameters (utm_*, igsh, fbclid, gclid).
A parameter that names the page (`?id=7`) is kept. The staff console stores opt-outs in lower case,
so links are compared without case.

The same rule in SQL is `private.optout_url_key` and its neighbours (migration optout_p1_01). Both are
tested against tests/fixtures/optout_links.json: change one and you must change the other.

Standard library only: the importers use this file without installing the discovery package.
"""

from __future__ import annotations

import re
from functools import lru_cache

_SPACE = " \t\r\n"
_SCHEME = re.compile(r"^(?:[a-z][a-z0-9+.-]*:)?//", re.IGNORECASE)
_TRACKING = re.compile(r"^(?:utm_[^=]*|igsh|igshid|fbclid|gclid)(?:=|$)", re.IGNORECASE)
# `m.` is the mobile copy of the same host, but m.me and m.co.ke are hosts of their own.
_MOBILE = re.compile(r"^m\.(?=[^.]+\.[^.]+)(?!(?:co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}(?::|$))")
_WIKI_MOBILE = re.compile(r"^([a-z-]+)\.m\.(wikipedia|wikimedia)\.org(?=:|$)")
# The name ends here (\x01 stands for the opt-out): /abc is not /abcdef, /abc_2, /abc-2 or /abc.ke.
_NAME_ENDS = re.compile("\x01(?!" + r"[a-z0-9_~+@-]|[^\u0001-\u007f]|\.[a-z0-9]" + ")")
_SOCIAL_HOSTS = ("instagram.com", "facebook.com", "tiktok.com", "x.com", "twitter.com", "threads.net")


@lru_cache(maxsize=8192)
def url_key(url: str | None) -> str:
    """The link without what does not matter. The path keeps its case; compare keys in lower case."""
    u = _SCHEME.sub("", (url or "").strip(_SPACE)).split("#", 1)[0]
    page, _, query = u.partition("?")
    host, _, path = page.partition("/")
    host = re.sub(r":(?:80|443)$", "", host.rsplit("@", 1)[-1].lower()).rstrip(".").removeprefix("www.")
    host = _WIKI_MOBILE.sub(r"\1.\2.org", _MOBILE.sub("", host))
    path = path.rstrip("/")
    params = sorted((p for p in query.split("&") if p and not _TRACKING.match(p)), key=str.lower)
    return host + (f"/{path}" if path else "") + (f"?{'&'.join(params)}" if params else "")


def link_covered(pattern: str | None, link: str | None) -> bool:
    """A url opt-out covers its page and the pages under it. One for a bare host covers the host."""
    key, held = url_key(pattern).lower(), url_key(link).lower()
    if not key or not held:
        return False
    if key == held:
        return True
    if "?" in key:
        return False
    page = held.split("?", 1)[0]
    return page.startswith(f"{key}/") or ("/" not in key and page == key)


def domain_of(link: str | None) -> str:
    """The host of a link or a domain, without `www.`, `m.` and any port."""
    return re.split(r"[/?:]", url_key(link).lower(), maxsplit=1)[0]


def domain_covers(domain: str | None, link: str | None) -> bool:
    """A domain opt-out covers the host and its subdomains. It may be typed as a link."""
    d, host = domain_of(domain), domain_of(link)
    return bool(d) and (host == d or host.endswith(f".{d}"))


def _handle(text: str, *, profile_of_any_host: bool) -> str:
    """The account named by `@name`, `name` or a profile link; '' when it names none."""
    key = url_key(text).lower()
    host, slash, path = key.partition("/")
    if not slash:
        return "" if "?" in key else host.lstrip("@")
    if not profile_of_any_host and not any(host == s or host.endswith(f".{s}") for s in _SOCIAL_HOSTS):
        return ""
    return re.split(r"[/?]", path, maxsplit=1)[0].lstrip("@")


def profile_covered(pattern: str | None, instagram: str | None) -> bool:
    """A url opt-out for an account, against an Instagram field that may hold only the name (`@abc`)."""
    value = (instagram or "").strip(_SPACE)
    if not value or "/" not in url_key(pattern):
        return False  # one for a whole host never reaches an account through its name
    return link_covered(pattern, value if "/" in value else f"instagram.com/{url_key(value)}")


def link_hits(scope: str, pattern: str | None, text: str | None) -> bool:
    """The importers' test: does this url, domain or handle opt-out name what one field of a place holds?

    The rule above, or the opt-out sits somewhere inside the text (the importers' older test, kept so
    that nothing it stops gets through: a subdomain, a link inside another link, part of a host). One
    exception: a url opt-out for a page does not reach a page or account whose name only begins the same.
    """
    pat, held = (pattern or "").strip(_SPACE).lower(), (text or "").lower()
    if not pat or not held.strip(_SPACE):
        return False
    if scope == "url":
        if link_covered(pat, held) or profile_covered(pat, held):
            return True
        if "/" not in url_key(pat) and "?" not in url_key(pat):
            return pat in held
        if pat[-1] in "/?=&#":
            return pat in held
        return bool(_NAME_ENDS.search(held.replace(pat, "\x01")))
    if scope == "domain":
        return pat in held or ("/" not in url_key(pat) and domain_covers(pat, held)) or link_covered(pat, held)
    if scope == "handle":
        name = _handle(pat, profile_of_any_host=True)
        return pat in held or (bool(name) and name == _handle(held, profile_of_any_host=False))
    return False
