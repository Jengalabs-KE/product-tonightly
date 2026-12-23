"""One rule for "is this link the one that was opted out?", for every Python job.

An opt-out (`public.source_optouts`, scope url, domain or handle) is often typed a little differently
from the link we hold. Both sides are put in one spelling (`url_key`) before they are compared:

- no scheme, `www.`, `m.`, user name, port, `#...` part, or closing dot on the host;
- a host in letters, not its `xn--` code; a leading `*.` means its subdomains too;
- lower case (the staff console stores opt-outs in lower case), one form for each accented letter,
  escapes such as `%C3%A9` and `%20` read;
- `\\` as `/`, no doubled or closing slash, no closing `*`, `..` and `.` worked out;
- no tracking parameters, and the others in one order; none for the language (`?lang=en`);
- `lu.ma` as `luma.com`: Luma answers at both, and one event has one path;
- on a social site, only the parameters known to name a page there: those sites add new ones all the time.

When two spellings could be one page they are treated as one: this may block a little more, never less. So only a
parameter known to name one thing (ONE_THING, `?id=7`) makes an opt-out narrower, and only against another value of it.

The same rule in SQL is `private.optout_url_key` and its neighbours (migration optout_p1_01), and in
TypeScript services/agents/src/live/opt-out.ts (the Ask). All three are tested against
tests/fixtures/optout_links.json: change one and you must change the others.

Standard library only: the importers use this file without installing the discovery package.
"""

from __future__ import annotations

import re
import unicodedata
from functools import lru_cache
from urllib.parse import unquote_to_bytes

_SPACE = " \t\r\n"
# What may surround a pasted link: any blank, and the marks that show as nothing.
_EDGE = " \t\r\n\x0b\x0c\x85\xa0\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u200b\u2028\u2029\u202f\u205f\u3000\ufeff"
_END = "/* \t\r\n\x0b\x0c\xa0"
_SCHEME = re.compile(r"^(?:[a-z][a-z0-9+-]*:(?=[\\/]))?[\\/]+", re.IGNORECASE)
_ESCAPES = re.compile(r"(?:%[0-9a-f]{2})+", re.IGNORECASE)
_HIDDEN = re.compile("[\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]")
# A blank or such a mark in the value of an `id` never makes it another one.
_BLANK = re.compile("[\\s\u0085\u00a0\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\u00ad\u061c\u180e\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u206f\ufeff]")
# `ref` says where a visitor came from. It is on the list so that no opt-out typed with it does nothing.
# A name counts whole (`si` is not `site`), but for `utm_`, `gad_` and `_ga`, which begin many. One that is missing makes an opt-out too narrow.
_TRACKING = re.compile(r"^(?:utm_[^=]*|gad_[^=]*|igsh|igshid|fbclid|mibextid|_rdc|_rdr|gclid|gbraid|wbraid|srsltid|msclkid|ttclid"
                       r"|mc_cid|mc_eid|si|aff|ref|_gl|_ga[^=]*|_hsenc|_hsmi|gclsrc|dclid|twclid|yclid)(?:=|$)")
# The same page in another language. Not read on a social site, where NAMES_IT decides.
_LANGUAGE = re.compile(r"^(?:lang|language|locale|hl)=")
# Only these make an opt-out narrower: each names one thing, so another value is another page. An empty one names nothing.
_ONE_THING = re.compile(r"^(id|fbid|story_fbid|gid|eid|pid)=.")
# On a social site (NO_ACCOUNT below) it is the other way round: only these name a page, post, photo or search.
_NAMES_IT = re.compile(r"^(?:id|fbid|story_fbid|gid|set|v|q|u)=")
_NAMES_EVENT = re.compile(r"^(?:id|fbid|story_fbid|gid|set|v|q|u|eid)=")  # on the old event.php?eid=7 only
# `m.` is the mobile copy of the same host, but m.me and m.co.ke are hosts of their own.
_MOBILE = re.compile(r"^m\.(?=[^.]+\.[^.]+)(?!(?:co|com|org|net|gov|edu|ac|or|ne|go|sc|me|mil|ltd|plc|sch|nic|info|biz)\.[a-z]{2}$)")
_WIKI_MOBILE = re.compile(r"^([a-z-]+)\.m\.(wikipedia|wikimedia)\.org$")
# The name ends here (\x01 stands for the opt-out): /abc is not /abcdef, /abc_2, /abc-2 or /abc.ke.
_NAME_ENDS = re.compile("\x01(?!" + r"[a-z0-9_~+@-]|[^\u0001-\u007f]|\.[a-z0-9]" + ")")
# The social sites, and the first words of a path there that name no account: /profile.php?id=7, /p/...
NO_ACCOUNT: dict[str, frozenset[str]] = {
    "facebook.com": frozenset(
        "profile.php p people pages pg groups events event.php watch story.php permalink.php photo photo.php photos video.php videos "
        "share sharer sharer.php reel reels stories hashtag media marketplace search places public login login.php l.php".split()),
    "instagram.com": frozenset("p reel reels tv explore stories accounts direct s share web".split()),
    "tiktok.com": frozenset("t v tag music discover search place video embed login".split()),
    "x.com": frozenset("i search hashtag intent share home explore login".split()),
    "twitter.com": frozenset("i search hashtag intent share home explore login".split()),
    "threads.net": frozenset("t search login".split()),
    "threads.com": frozenset("t search login".split()),
}


def _read_escapes(m: re.Match[str]) -> str:
    raw = unquote_to_bytes(m.group()).replace(b"\0", b"")
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("latin-1")  # as older sites write them


def _plain(text: str) -> str:
    """Escapes read (a few rounds: an escape can itself be escaped), one form per accented letter, lower case."""
    for _ in range(5):
        text, before = _ESCAPES.sub(_read_escapes, text), text
        if text == before:
            break
    return unicodedata.normalize("NFC", text).lower()


def _letters(label: str) -> str:
    """`xn--caf-dma` as `café`. One that is not a real code is compared as it is."""
    if not label.startswith("xn--"):
        return label
    try:
        out = label[4:].encode("ascii").decode("punycode")
    except (UnicodeError, ValueError, OverflowError):
        return label
    return label if out.isascii() or re.search("[\ud800-\udfff]", out) else out


def one_luma(host: str) -> str:
    """`lu.ma` and its subdomains as `luma.com`."""
    return host[: -len("lu.ma")] + "luma.com" if host == "lu.ma" or host.endswith(".lu.ma") else host


def _host(text: str) -> str:
    text = _plain(re.sub(r":[0-9]*$", "", text.rsplit("@", 1)[-1]))
    text = _HIDDEN.sub("", unicodedata.normalize("NFKC", text).lower().replace("\u3002", "."))
    text = ".".join(_letters(label) for label in text.rstrip(".").split("."))
    star = "*." if text.startswith("*.") else ""
    text = _MOBILE.sub("", text.lstrip("*.").removeprefix("www."))
    text = one_luma(_WIKI_MOBILE.sub(r"\1.\2.org", text))
    return star + text.replace("/", "%2f").replace("?", "%3f").replace("#", "%23") if text else ""


def _path(text: str) -> str:
    parts: list[str] = []
    for part in re.split(r"[\\/]", _plain(text)):
        if part == "..":
            parts = parts[:-1]
        elif part not in ("", "."):
            parts.append(part)
    # Kept escaped, so a saved entry reads back the same.
    return "/".join(parts).rstrip(_END).replace("?", "%3f").replace("#", "%23")


def _params(query: str, page: str) -> str:
    out: set[str] = set()
    for param in query.split("&"):
        p = _plain(param.replace("+", " "))
        if re.search(r"=\*+$", p):
            continue  # `id=*` is "any id"
        p = p.rstrip(_END).replace("&", "%26").replace("#", "%23").replace("+", "%2b")
        if p and not _TRACKING.match(p):
            out.add(p)
    host, _, path = page.partition("/")
    if any(_in_domain(host, s) for s in NO_ACCOUNT):
        names = _NAMES_EVENT if path == "event.php" else _NAMES_IT
        named = {p for p in out if names.match(p)}
        # /people/abc/7 names its page by itself. /events or /profile.php does not, so there the parameters stay in the
        # spelling when none of them names a page. They do not make an opt-out narrower.
        if named or ("/" in path and not path.endswith(".php")):
            out = named
    else:
        out = {p for p in out if not _LANGUAGE.match(p)}
    return "&".join(sorted(out))


@lru_cache(maxsize=8192)
def url_key(url: str | None) -> str:
    """The link in the one spelling opt-outs and links are compared in: `host/path?params`, or '' for no link."""
    text = re.sub(r"[\t\r\n]", "", url or "").strip(_EDGE)
    page, _, query = _SCHEME.sub("", text).split("#", 1)[0].partition("?")
    host, _, path = page.replace("\\", "/").partition("/")
    host, path = _host(host), _path(path)
    if not host:
        return ""
    key = host + (f"/{path}" if path else "")
    # On a social site the path names the account, so no parameter (`?hl=en`) makes it another page.
    params = "" if not query or (path and _account(key, any_host=False)) else _params(query, key)
    return key + (f"?{params}" if params else "")


def _in_domain(host: str, domain: str) -> bool:
    return host == domain or host.endswith(f".{domain}")


def link_covered(pattern: str | None, link: str | None) -> bool:
    """A url opt-out covers its page, with any parameters, and the pages under it. One for a bare host covers
    the host. The one exception: when both name one thing on the same page (ONE_THING) and the value differs, the
    link is another page (`/page?id=8` for `/page?id=7`). A parameter the rule does not know changes nothing."""
    key, held = url_key(pattern), url_key(link)
    if not key or not held:
        return False
    page, _, params = key.partition("?")
    held_page, _, held_params = held.partition("?")
    host, _, path = page.partition("/")
    held_host, _, held_path = held_page.partition("/")
    if not (_in_domain(held_host, host[2:]) if host.startswith("*.") else held_host == host):
        return False
    if held_path == path:
        return not _another_thing(params, held_params)
    return not path or held_path.startswith(f"{path}/")


def _another_thing(params: str, held_params: str) -> bool:
    """Both sides give a value to the same ONE_THING parameter, and share none."""
    asked, has = ({p for p in _BLANK.sub("", side).split("&") if _ONE_THING.match(p)} for side in (params, held_params))
    names = {p.partition("=")[0] for p in asked} & {p.partition("=")[0] for p in has}
    return any(not any(p.startswith(f"{name}=") for p in asked & has) for name in names)


def domain_of(link: str | None) -> str:
    """The host of a link or a domain, without `www.`, `m.`, `*.` and any port."""
    return re.split(r"[/?]", url_key(link), maxsplit=1)[0].removeprefix("*.")


def domain_covers(domain: str | None, link: str | None) -> bool:
    """A domain opt-out covers the host and its subdomains. It may be typed as a link."""
    d, host = domain_of(domain), domain_of(link)
    return bool(d) and _in_domain(host, d)


def _account(key: str, *, any_host: bool) -> str:
    """The account named by a name or a profile link (as its key); '' when it names none."""
    host, slash, path = key.partition("/")
    if not slash:
        return "" if "?" in key else host.lstrip("@")
    site = next((s for s in NO_ACCOUNT if _in_domain(host, s)), None)
    if site is None and not any_host:
        return ""
    first = re.split(r"[/?]", path, maxsplit=1)[0]
    return "" if site and (first in NO_ACCOUNT[site] or first.endswith(".php")) else first.lstrip("@")


def account_of(link: str | None) -> str:
    """The account a profile link names, on any site; '' for a link that names none (`/profile.php?id=7`)."""
    key = url_key(link)
    return _account(key, any_host=True) if "/" in key else ""


def social_part(link: str | None) -> str:
    """The first part of the path of a link to a social site, account or not; '' for any other link."""
    host, _, path = url_key(link).partition("/")
    return re.split(r"[/?]", path, maxsplit=1)[0].lstrip("@") if any(_in_domain(host, s) for s in NO_ACCOUNT) else ""


def profile_covered(pattern: str | None, instagram: str | None) -> bool:
    """A url opt-out for an account, against an Instagram field that may hold only the name (`@abc`)."""
    value = (instagram or "").strip(_SPACE)
    if not value or "/" not in url_key(pattern).partition("?")[0]:
        return False  # one for a whole host never reaches an account through its name
    return link_covered(pattern, value if "/" in value else f"instagram.com/{url_key(value)}")


def link_hits(scope: str, pattern: str | None, text: str | None) -> bool:
    """The importers' test: does this url, domain or handle opt-out name what one field of a place holds?

    The rule above, or the opt-out sits somewhere inside the text (the importers' older test, kept so
    that nothing it stops gets through: a subdomain, a link inside another link, part of a host). One
    exception: a url opt-out for a page does not reach a page or account whose name only begins the same.
    A handle opt-out typed as a link that names no account is read as a url opt-out for that link.
    """
    pat, held = (pattern or "").strip(_SPACE).lower(), (text or "").lower()
    if not pat or not held.strip(_SPACE):
        return False
    key = url_key(pat)
    name = _account(key, any_host=True) if scope == "handle" else ""
    if scope == "url" or (scope == "handle" and "/" in key and not name):
        if link_covered(pat, held) or profile_covered(pat, held):
            return True
        if "/" not in key and "?" not in key:
            return pat in held
        if pat[-1] in "/?=&#":
            return pat in held
        return bool(_NAME_ENDS.search(held.replace(pat, "\x01")))
    if scope == "domain":
        return pat in held or ("/" not in key and domain_covers(pat, held)) or link_covered(pat, held)
    if scope == "handle":
        return pat in held or (bool(name) and name == _account(url_key(held), any_host=False))
    return False
