"""Reading a rendered Google Maps page: which wall it is, the search results, one place's facts.

Plain text in, plain values out, with the standard library only, so every rule here is tested on
made-up pages without a browser. Two rules keep people out:
  * review cards, posts and questions are cut from the page before anything is read;
  * only the named venue fields are ever picked up (name, category, price, rating, count, hours,
    closed status, address, business phone, website).
Google changes its pages without notice. A value this module cannot find is left out, never guessed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit

from ._reuse import hours
from .record import HOST, page_url

DAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
_VOID = frozenset("area base br col embed hr img input link meta source track wbr".split())
_SKIP = frozenset(("script", "style", "noscript", "template", "svg"))
_REVIEW_CLASS = "jftiEf"  # one review card


# A very small document tree ----------------------------------------------------------------------


class Node:
    __slots__ = ("tag", "attrs", "children", "parent")

    def __init__(self, tag: str, attrs: dict[str, str], parent: Node | None) -> None:
        self.tag, self.attrs, self.parent = tag, attrs, parent
        self.children: list[Node | str] = []

    def walk(self):
        """This node and every node under it, in document order (no recursion: pages nest deeply)."""
        stack: list[Node] = [self]
        while stack:
            node = stack.pop()
            yield node
            stack.extend(c for c in reversed(node.children) if isinstance(c, Node))

    def text(self) -> str:
        out: list[str] = []
        stack: list[Node | str] = [self]
        while stack:
            item = stack.pop()
            if isinstance(item, str):
                out.append(item)
            else:
                stack.extend(reversed(item.children))
        return " ".join(" ".join(out).split())

    def classes(self) -> list[str]:
        return self.attrs.get("class", "").split()

    def label(self) -> str:
        return " ".join(self.attrs.get("aria-label", "").split())


class _Tree(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("#document", {}, None)
        self.cur = self.root
        self.skip: list[str] = []  # open tags inside a part we throw away

    def handle_starttag(self, tag, attrs):
        a = {k: (v or "") for k, v in attrs}
        if self.skip:
            if tag not in _VOID:
                self.skip.append(tag)
            return
        if tag in _SKIP or "data-review-id" in a or _REVIEW_CLASS in a.get("class", "").split():
            if tag not in _VOID:
                self.skip.append(tag)
            return
        node = Node(tag, a, self.cur)
        self.cur.children.append(node)
        if tag not in _VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        if not self.skip and tag not in _SKIP:
            self.cur.children.append(Node(tag, {k: (v or "") for k, v in attrs}, self.cur))

    def handle_endtag(self, tag):
        if self.skip:
            if tag in self.skip:
                del self.skip[len(self.skip) - 1 - self.skip[::-1].index(tag):]
            return
        node = self.cur
        while node is not self.root and node.tag != tag:
            node = node.parent
        if node is not self.root:
            self.cur = node.parent

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.cur.children.append(data)


def tree(html: str) -> Node:
    t = _Tree()
    t.feed(html or "")
    t.close()
    return t.root


# Walls ---------------------------------------------------------------------------------------------


def wall_in_url(url: str) -> str | None:
    """A consent, login or CAPTCHA page, told by its address."""
    try:
        parts = urlsplit(url)
    except ValueError:
        return None
    host, path = (parts.hostname or "").lower(), parts.path
    if host.startswith("consent."):
        return f"consent wall (sent to {host})"
    if host.startswith("accounts.google.") or path.startswith("/ServiceLogin"):
        return f"login wall (sent to {host}{path[:40]})"
    if path.startswith("/sorry"):
        return f"CAPTCHA (sent to {host}/sorry)"
    return None


# Sentences a wall shows. Matched on the page's own text, after review cards are cut out.
_WALL_TEXT = (
    (re.compile(r"before you continue to google", re.I), "consent wall"),
    (re.compile(r"unusual traffic from your computer network", re.I), "CAPTCHA or block"),
    (re.compile(r"limited view of google maps", re.I), "login wall (Google's limited view for signed-out visitors)"),
    (re.compile(r"sign in to (?:continue|see|view|get the full)", re.I), "login wall"),
)


def wall_in_page(root: Node) -> str | None:
    for node in root.walk():
        if node.tag == "form" and "consent.google." in node.attrs.get("action", ""):
            return "consent wall (a consent form on the page)"
        src = node.attrs.get("src", "")
        if (node.tag == "iframe" and re.search(r"recaptcha/(?:api2|enterprise)/", src)) or "g-recaptcha" in node.classes():
            return "CAPTCHA"
    text = root.text()
    for pattern, why in _WALL_TEXT:
        hit = pattern.search(text)
        if hit:
            return f'{why}: the page says "{hit.group(0)}"'
    return None


# Position and IDs from a place link -----------------------------------------------------------------

_POSITION = re.compile(r"!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)")
_CHIJ = re.compile(r"!19s(ChIJ[A-Za-z0-9_-]{6,})")
_FEATURE = re.compile(r"!1s(0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16})")


@dataclass(frozen=True)
class Link:
    google_place_id: str | None
    lat: float | None
    lng: float | None


def read_link(url: str) -> Link:
    """The pin and the ID a place link carries. The "@lat,lng" part is the map's view, not the pin,
    so it is never used."""
    text = unquote(url or "")
    found = list(_POSITION.finditer(text))
    pos = found[-1] if found else None  # the last one is the place itself
    gid = _CHIJ.search(text) or _FEATURE.search(text)
    lat, lng = (float(pos[1]), float(pos[2])) if pos else (None, None)
    return Link(gid[1] if gid else None, lat, lng)


def link_ids(url: str | None) -> list[str]:
    """Every Google ID a place link carries, of either kind: an opt-out may name any of them."""
    text = unquote(url or "")
    return _CHIJ.findall(text) + _FEATURE.findall(text)


# Search results ------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Found:
    name: str
    url: str
    google_place_id: str | None
    lat: float | None
    lng: float | None


_NO_RESULT = re.compile(r"google maps can['’]t find|no results found", re.I)


def search_results(root: Node) -> list[Found]:
    out: list[Found] = []
    seen: set[str] = set()
    for node in root.walk():
        if node.tag != "a":
            continue
        url = page_url(urljoin(f"https://{HOST}/", node.attrs.get("href", "")))
        name = re.sub(r"\s*·\s*visited link\s*$", "", node.label(), flags=re.I)
        if not url or not name or url in seen:
            continue
        seen.add(url)
        link = read_link(url)
        out.append(Found(name, url, link.google_place_id, link.lat, link.lng))
    return out


def says_no_result(root: Node) -> bool:
    return bool(_NO_RESULT.search(root.text()))


# One place page ------------------------------------------------------------------------------------

_STARS = re.compile(r"^([0-5](?:[.,]\d)?)\s*stars?$", re.I)
_REVIEWS = re.compile(r"^(\d[\d,.\s]*)\s*reviews?$", re.I)
_NUMBER = re.compile(r"^[0-5](?:[.,]\d)?$")
# "$" to "$$$$" counts only when it stands alone. Beside a number it is an amount ("$20–30", "$100+",
# "20–30 €"), and cutting that to "$" would store the cheapest band.
_PRICE = re.compile(r"(?<![\w$€])(?<!\d\s)(?:\${1,4}|€{1,4})(?!\s*\d|[$€])"
                    r"|(?:KES|KSh|Ksh)\s?\d[\d,]*(?:\s?[–-]\s?\d[\d,]*|\+)?")
_CLOSED = {"permanently closed": "closed_permanently", "temporarily closed": "closed_temporarily"}
_HOLIDAY = re.compile(r"holiday|hours might differ|christmas|boxing|new year|easter|\(", re.I)


def _find(root: Node, test) -> Node | None:
    return next((n for n in root.walk() if test(n)), None)


def _name_node(root: Node) -> Node | None:
    named = _find(root, lambda n: n.tag == "h1" and "DUwDvf" in n.classes() and n.text())
    if named:
        return named
    main = _find(root, lambda n: n.attrs.get("role") == "main" and n.label())
    return _find(main, lambda n: n.tag == "h1" and n.text() == main.label()) if main else None


def _header(root: Node, h1: Node) -> list[Node]:
    """The nodes from the place's name down to the first section heading: where its own rating,
    category, price, closed notice and contacts are. Lists of other places come under a heading."""
    nodes = list(root.walk())
    start = next(i for i, n in enumerate(nodes) if n is h1)
    end = next((i for i in range(start + 1, len(nodes)) if nodes[i].tag == "h2"), len(nodes))
    return nodes[start:end]


def _count(text: str) -> int | None:
    digits = re.sub(r"\D", "", text)
    return int(digits) if digits else None


def _rating(header: list[Node]) -> tuple[float | None, int | None]:
    block = next((n for n in header if "F7nice" in n.classes()), None)
    nodes = list(block.walk()) if block else header
    rating = count = None
    for n in nodes:
        label = n.label()
        if rating is None:
            stars = _STARS.match(label)
            if stars:
                rating = float(stars[1].replace(",", "."))
            elif block and n.attrs.get("aria-hidden") == "true" and _NUMBER.match(n.text()):
                rating = float(n.text().replace(",", "."))
        if count is None:
            reviews = _REVIEWS.match(label)
            if reviews:
                count = _count(reviews[1])
    return (rating, count) if rating is not None else (None, None)


def _price(header: list[Node]) -> str | None:
    for n in header:
        label = n.label()
        if label.lower().startswith("price"):
            hit = _PRICE.search(n.text()) or _PRICE.search(label)
            if hit:
                return hit.group(0)
    return None


def _category(header: list[Node]) -> str | None:
    for n in header:
        if n.tag == "button" and (".category" in n.attrs.get("jsaction", "") or "DkEaL" in n.classes()):
            text = n.text()
            if text and len(text) <= 80:
                return text
    return None


def _status(header: list[Node]) -> str | None:
    for n in header:
        if n.tag in ("span", "div"):
            status = _CLOSED.get(n.text().lower())
            if status:
                return status
    return None


def _item(root: Node, prefix: str) -> Node | None:
    return _find(root, lambda n: n.attrs.get("data-item-id", "").startswith(prefix))


def _day(text: str) -> str | None:
    """The weekday a cell names, only when it names nothing else. A holiday's row is not a normal
    day, so it is left out and that day stays "not known"."""
    word = text.strip().lower()
    return word if word in DAYS else None


def _week_from_table(root: Node) -> dict[str, str]:
    week: dict[str, str] = {}
    for row in (n for n in root.walk() if n.tag == "tr"):
        cells = [c for c in row.children if isinstance(c, Node) and c.tag in ("td", "th")]
        if len(cells) < 2 or _HOLIDAY.search(row.text()):
            continue
        day = _day(cells[0].text())
        if not day:
            continue
        items = [li.text() for li in cells[1].walk() if li.tag == "li" and li.text()]
        value = ", ".join(items) or cells[1].text()
        if value:
            week.setdefault(day, value)
    return week


_LABEL_TAIL = re.compile(r"[.,]?\s*(?:hide|show) open hours for the week\s*$", re.I)
_COPY_TAIL = re.compile(r",\s*copy open hours\s*$", re.I)


def _week_from_buttons(root: Node) -> dict[str, str]:
    """One label a day, on its copy button: "Wednesday, 12 to 10 pm, Copy open hours" (the form seen
    on 23 Dec 2026). A holiday's label names more than the day, so it is left out."""
    week: dict[str, str] = {}
    for n in root.walk():
        label = n.label()
        if not _COPY_TAIL.search(label):
            continue
        head, _, value = _COPY_TAIL.sub("", label).partition(",")
        day = _day(head)
        if day and value.strip() and not _HOLIDAY.search(value):
            week.setdefault(day, value.strip())
    return week


def _week_from_label(root: Node) -> dict[str, str]:
    """The same hours as one sentence: "Monday, 9 AM to 5 PM; Tuesday, Closed; ..."."""
    week: dict[str, str] = {}
    for n in root.walk():
        label = _LABEL_TAIL.sub("", n.label())
        if ";" not in label:
            continue
        for part in label.split(";"):
            head, _, value = part.strip().partition(",")
            day = _day(head)
            if day and value.strip() and not _HOLIDAY.search(value):
                week.setdefault(day, value.strip())
        if week:
            break
    return week


def opening_hours(root: Node) -> list[dict[str, str]]:
    """[{"day", "hours"}] for the days the page gives and we can read. A day that is not here is "not
    known". Only a day whose text says "Closed" is closed."""
    week = _week_from_buttons(root) or _week_from_table(root) or _week_from_label(root)
    return [{"day": day.title(), "hours": week[day]} for day in DAYS
            if day in week and hours.parse_day(week[day]) is not None]


def place(html_or_root: str | Node, url: str) -> dict | None:
    """One place page as the dict record.shape() takes. None when the page is not a place page."""
    root = tree(html_or_root) if isinstance(html_or_root, str) else html_or_root
    h1 = _name_node(root)
    if h1 is None:
        return None
    header = _header(root, h1)
    link = read_link(url)
    rating, count = _rating(header)
    address = _item(root, "address")
    phone = _item(root, "phone:tel:")
    website = _item(root, "authority")
    address_text = None
    if address is not None:
        address_text = re.sub(r"^address:\s*", "", address.label(), flags=re.I) or address.text()
    return {
        "place_id": link.google_place_id,
        "url": page_url(url),
        "name": h1.text(),
        "lat": link.lat,
        "lng": link.lng,
        "category": _category(header),
        "price": _price(header),
        "rating": rating,
        "rating_count": count,
        "status": _status(header),
        "opening_hours": opening_hours(root),
        "address": address_text,
        "phone": phone.attrs["data-item-id"].removeprefix("phone:tel:") if phone is not None else None,
        "website": website.attrs.get("href") if website is not None else None,
    }
