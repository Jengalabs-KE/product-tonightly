"""Wikimedia Commons photos for going-out places: the rules, as pure functions (no network, no database).

A Commons file is linked to a place only with real evidence: it is geotagged within NEAR_M of the
place AND its title or one of its categories names the place (match.py's name rules). Nearness
alone is never enough. Files that show people, files that are not photos (maps, logos, diagrams)
and small images are skipped. At most MAX_PER_PLACE files a place.

Credit without storing a person: a Commons author is a poster, so their name is never requested
or stored. CC 4.0 licences let the credit be given by a link to a page that carries it (the file
page), so only CC0, public domain, CC BY 4.0 and CC BY-SA 4.0 files are taken. Every other licence
is skipped and counted. See COMMONS.md.
"""

from __future__ import annotations

import hashlib
import re
import urllib.parse
from collections import Counter
from dataclasses import dataclass, field

from .areas import BBox
from .categories import CATEGORIES
from .match import GENERIC, NAME_STRONG, Venue, distance_m, name_similarity, normalise

SOURCE_KEY = "wikimedia_commons"
SOURCE_NAME = "Wikimedia Commons (photo links)"
SOURCE_URL = "https://commons.wikimedia.org#wikimedia_commons"
COMMONS_HOST = "commons.wikimedia.org"
UPLOAD_HOST = "upload.wikimedia.org"
HOSTS = (COMMONS_HOST, UPLOAD_HOST, "commons.m.wikimedia.org")
FILE_PAGE_BASE = "https://commons.wikimedia.org/wiki/"
UPLOAD_BASE = "https://upload.wikimedia.org/wikipedia/commons/"

NEAR_M = 150  # a file's geotag must be this close to the place
MAX_PER_PLACE = 3
THUMB_WIDTH = 960  # one of Wikimedia's common thumbnail widths
MIN_WIDTH = 960  # smaller images are skipped ("very small"), and a 960 px thumbnail always exists
MIN_HEIGHT = 480
MIN_SINGLE_WORD = 6  # a place named by one short word ("Sky Bar") needs its whole name in the text
PHOTO_MIMES = frozenset({"image/jpeg", "image/png", "image/webp"})
CLOSED = "closed_permanently"
# Commons: hotlinking "is also possible, but is not recommended" (COMMONS.md). We show the thumbnail
# link; set False to store the file page instead, and the screens show a link only.
SHOW_THUMBNAIL = True

# The four licence kinds we take: code -> (label for the credit line, licence URL).
LICENCES: dict[str, tuple[str, str]] = {
    "CC0-1.0": ("CC0 1.0", "https://creativecommons.org/publicdomain/zero/1.0/"),
    "PD": ("Public domain", "https://creativecommons.org/publicdomain/mark/1.0/"),
    "CC-BY-4.0": ("CC BY 4.0", "https://creativecommons.org/licenses/by/4.0/"),
    "CC-BY-SA-4.0": ("CC BY-SA 4.0", "https://creativecommons.org/licenses/by-sa/4.0/"),
}
# CommonsMetadata's machine `License` value and human `LicenseShortName`, normalised.
_LICENCE_NAMES = {
    "cc0": "CC0-1.0", "cc-zero": "CC0-1.0", "cc0 1.0": "CC0-1.0", "cc0-1.0": "CC0-1.0",
    "pd": "PD", "public domain": "PD",
    "cc-by-4.0": "CC-BY-4.0", "cc by 4.0": "CC-BY-4.0",
    "cc-by-sa-4.0": "CC-BY-SA-4.0", "cc by-sa 4.0": "CC-BY-SA-4.0",
}

# Words in a title or category that show people. Read as words only: this filter can miss.
PEOPLE_WORDS = frozenset(
    """portrait portraits people person persons man men woman women boy boys girl girls child children kid kids
    baby babies family families couple couples crowd crowds audience audiences spectators fans performer
    performers performance performances performing concert concerts singer singers musician musicians dancer
    dancers dancing band bands dj djs mc wedding weddings bride brides groom grooms selfie selfies headshot
    headshots face faces actor actors actress actresses model models staff waiter waiters waitress waitresses
    bartender bartenders chef chefs player players team teams students pupils protest protests protesters rally
    rallies parade parades demonstration demonstrations meetup meetups wikimania editathon festival festivals
    party parties birthday graduation ceremony ceremonies births deaths
    guest guests diner diners patron patrons customer customers visitor visitors tourist tourists
    reveller revellers reveler revelers""".split()
)
PEOPLE_PHRASES = ("living people", "group photo", "people of", "people in", "edit a thon")
# Titles and honorifics: a title with one of these most likely names a person.
HONORIFICS = frozenset("mr mrs ms miss dr prof hon sir dame lady lord president senator governor mp mca "
                       "minister pastor bishop rev".split())
NON_PHOTO_WORDS = frozenset(
    """map maps logo logos diagram diagrams chart charts graph graphs plan plans floorplan floorplans icon icons
    flag flags emblem emblems seal drawing drawings illustration illustrations painting paintings sketch
    sketches screenshot screenshots document documents scan scans scanned poster posters flyer flyers leaflet
    leaflets ticket tickets svg rendering renderings render renders cgi artwork artworks""".split()
)
NON_PHOTO_PHRASES = ("coat of arms", "location map", "floor plan")


# URLs ---------------------------------------------------------------------------------------------

_URL_SAFE = ":/(),!*;@$~-._"


def file_name(title: str) -> str:
    """'File:Foo bar.jpg' -> 'Foo_bar.jpg' (the stored file name, as MediaWiki writes it)."""
    name = re.sub(r"^file:", "", title.strip(), flags=re.I).strip().replace(" ", "_")
    return name[:1].upper() + name[1:]


def canonical_title(title: str) -> str:
    return "File:" + file_name(title).replace("_", " ")


def file_page_url(title: str) -> str:
    return FILE_PAGE_BASE + urllib.parse.quote("File:" + file_name(title), safe=_URL_SAFE)


def _hash_path(name: str) -> str:
    h = hashlib.md5(name.encode("utf-8"), usedforsecurity=False).hexdigest()
    return f"{h[0]}/{h[:2]}/"


def original_url(title: str) -> str:
    name = file_name(title)
    return UPLOAD_BASE + _hash_path(name) + urllib.parse.quote(name, safe=_URL_SAFE)


def thumb_url(title: str, width: int = THUMB_WIDTH) -> str:
    name = file_name(title)
    q = urllib.parse.quote(name, safe=_URL_SAFE)
    return f"{UPLOAD_BASE}thumb/{_hash_path(name)}{q}/{width}px-{q}"


def shown_url(title: str) -> str:
    """The URL stored as place_photos.outside_url."""
    return thumb_url(title) if SHOW_THUMBNAIL else file_page_url(title)


def title_from_url(url: str) -> str | None:
    """The file title in a Commons file page URL or an upload.wikimedia.org image URL; None if neither."""
    try:
        parts = urllib.parse.urlsplit((url or "").strip())
    except ValueError:
        return None
    host = (parts.hostname or "").lower()
    path = urllib.parse.unquote(parts.path)
    name = None
    if host in (COMMONS_HOST, "commons.m.wikimedia.org"):
        if path.startswith("/wiki/"):
            name = path[len("/wiki/"):]
        elif path.startswith("/w/index.php"):
            name = (urllib.parse.parse_qs(parts.query).get("title") or [None])[0]
        if not name or not re.match(r"^file:", name, flags=re.I):
            return None
    elif host == UPLOAD_HOST:
        m = re.match(r"^/wikipedia/commons/(?:thumb/)?[0-9a-f]/[0-9a-f]{2}/([^/]+)", path)
        if not m:
            return None
        name = m.group(1)
    else:
        return None
    name = re.sub(r"^file:", "", name, flags=re.I).strip()
    if not name or "/" in name:
        return None
    return canonical_title(name)


# Commons files ------------------------------------------------------------------------------------


@dataclass(frozen=True)
class CommonsFile:
    """The only fields we read from the API. No author, uploader, artist or description field."""

    pageid: str
    title: str
    lat: float | None = None
    lng: float | None = None
    width: int = 0
    height: int = 0
    mime: str = ""
    licence: str | None = None  # one of LICENCES, else None
    licence_seen: str = "unknown"  # the licence name we read, for counting skips
    restrictions: str = ""  # CommonsMetadata Restrictions, e.g. "personality|trademarked"
    non_free: bool = False
    categories: tuple[str, ...] = ()
    missing: bool = False  # deleted from Commons


def _meta(ext: dict, key: str) -> str:
    v = ext.get(key)
    if isinstance(v, dict):
        v = v.get("value")
    text = re.sub(r"<[^>]*>", " ", str(v or ""))
    return " ".join(text.split())


def licence_of(ext: dict) -> tuple[str | None, str]:
    """(our licence code or None, the licence name read) from CommonsMetadata fields."""
    machine = _meta(ext, "License").lower()
    short = _meta(ext, "LicenseShortName").lower()
    for name in (machine, short):
        if name in _LICENCE_NAMES:
            return _LICENCE_NAMES[name], name
    seen = re.sub(r"[^a-z0-9.+ -]", "", machine or short)[:40].strip() or "unknown"
    return None, seen


def parse_page(page: dict) -> CommonsFile:
    """Shape one API page (formatversion=2). Reads named keys only, so author fields never travel on."""
    pageid = str(page.get("pageid") or "")
    title = canonical_title(str(page.get("title") or "")) if page.get("title") else ""
    if page.get("missing") or page.get("invalid"):
        return CommonsFile(pageid=pageid, title=title, missing=True)
    info = (page.get("imageinfo") or [{}])[0] or {}
    ext = info.get("extmetadata") or {}
    code, seen = licence_of(ext)
    coords = [c for c in page.get("coordinates") or [] if "lat" in c and "lon" in c]
    primary = next((c for c in coords if c.get("primary", True) is not False), coords[0] if coords else None)
    non_free = _meta(ext, "NonFree").lower() in ("true", "1", "yes")
    return CommonsFile(
        pageid=pageid,
        title=title,
        lat=float(primary["lat"]) if primary else None,
        lng=float(primary["lon"]) if primary else None,
        width=int(info.get("width") or 0),
        height=int(info.get("height") or 0),
        mime=str(info.get("mime") or ""),
        licence=code,
        licence_seen=seen,
        restrictions=_meta(ext, "Restrictions").lower(),
        non_free=non_free,
        categories=tuple(re.sub(r"^category:", "", str(c.get("title") or ""), flags=re.I)
                         for c in page.get("categories") or []),
    )


def _text_of(title: str) -> str:
    return re.sub(r"\.[a-z0-9]{2,5}$", "", re.sub(r"^file:", "", title, flags=re.I), flags=re.I)


def _words(text: str) -> list[str]:
    return normalise(text.replace("_", " ")).split()


def _has_words(texts: list[str], words: frozenset[str], phrases: tuple[str, ...]) -> bool:
    for t in texts:
        ws = _words(t)
        if words.intersection(ws):
            return True
        joined = f" {' '.join(ws)} "
        if any(f" {p} " in joined for p in phrases):
            return True
    return False


def shows_people(f: CommonsFile) -> bool:
    """Words only: a title or category that says people, or Commons' personality-rights warning."""
    if "personality" in f.restrictions:
        return True
    texts = [_text_of(f.title), *f.categories]
    return _has_words(texts, PEOPLE_WORDS | HONORIFICS, PEOPLE_PHRASES)


_CAP = r"[A-Z][\w'’-]+"
_NAME = rf"{_CAP}\s+{_CAP}"  # two capitalised words: "Jane Wanjiru"
_SEP = r"[,\-–—]"
_PERSON_PHRASES = re.compile(r"photo\s*by|photograph(?:er|ed)?\b|photo\s*credit|©|\(c\)", re.I)
_BY_NAME = re.compile(rf"\b(?i:by)\s+{_CAP}")  # "by" in any case, then a capitalised word
_NAME_BEFORE_AT = re.compile(rf"(?<!\w){_NAME}\s+(?:at|in)\b")
_NAME_FORMS = (
    re.compile(rf"\(\s*{_NAME}\s*\)"),  # (Jane Wanjiru)
    re.compile(rf"\b(?i:photo)\s*:?\s+{_NAME}"),  # photo Jane Wanjiru
    re.compile(rf"^\s*{_NAME}\s*{_SEP}"),  # Jane Wanjiru, ... (title start)
    re.compile(rf"{_SEP}\s*{_NAME}\s*$"),  # ... - John Kamau (title end)
    re.compile(rf"(?<!\w){_NAME}\s+(?:19|20)\d\d\s*$"),  # ... Jane Wanjiru 2019
    re.compile(rf"(?<!\w){_NAME}\s+\w+ing\s+(?:at|in)\b"),  # John Kamau dining at
)


def names_a_person(f: CommonsFile, place_name: str) -> bool:
    """Words only: the title (the one text we store) credits a photographer ("by <Name>" in any case,
    "photo by", "photographer", "(c)", "©"), or has two capitalised words, outside the place's own name,
    in a form that reads as a person: in parentheses, after "photo", at the start or end set off by a
    comma or dash, before a year at the end, before "<word>ing at/in", or before "at"/"in".
    It can still miss a name in another form, and it errs on the side of skipping (a title like
    "Carnivore by Night" is skipped too)."""
    text = _text_of(f.title).replace("_", " ")
    if place_name.strip():  # the place's own name is not a person; it is kept as a marker so a
        text = re.sub(re.escape(place_name.strip()), " § ", text, flags=re.I)  # start/end rule can't fire on it
    if _PERSON_PHRASES.search(text) or _BY_NAME.search(text):
        return True
    return _NAME_BEFORE_AT.search(text) is not None or any(r.search(text) for r in _NAME_FORMS)


def not_a_photo(f: CommonsFile) -> bool:
    return _has_words([_text_of(f.title), *f.categories], NON_PHOTO_WORDS, NON_PHOTO_PHRASES)


def _has_run(words: list[str], run: list[str]) -> bool:
    n = len(run)
    return n > 0 and any(words[i:i + n] == run for i in range(len(words) - n + 1))


def names_place(place_name: str, text: str) -> bool:
    """True when `text` (a file title or category) names the place.

    Every distinctive word of the place's name (match.py's GENERIC words removed) must be in the text,
    in order; or a run of words with the same number of words must score NAME_STRONG by match.py's
    name rules (spelling variants). The text naming only part of the place ("Westlands" for "Java
    House Westlands") is not enough. A place named by one short word ("Sky Bar") needs its whole name.
    """
    full = _words(place_name)
    core = [w for w in full if w not in GENERIC]
    words = _words(text)
    if not core or not words or max(len(w) for w in core) < 3:
        return False
    if len(core) == 1 and len(core[0]) < MIN_SINGLE_WORD:
        return len(full) > 1 and _has_run(words, full)
    if _has_run(words, core) or _has_run(words, full):
        return True
    joined = "".join(core)  # "K1 Klubhouse" / "K1Klubhouse"
    for n in range(1, 5):
        if any("".join(words[i:i + n]) == joined for i in range(len(words) - n + 1)):
            return True
    n = len(full)
    return any(name_similarity(place_name, " ".join(words[i:i + n])) >= NAME_STRONG
               for i in range(len(words) - n + 1))


# Places and opt-outs ------------------------------------------------------------------------------


@dataclass(frozen=True)
class Place:
    id: str
    name: str
    lng: float
    lat: float
    category: str
    status: str = "unverified"
    listing_status: str = "live"
    held: bool = False  # under an open takedown


Optout = tuple[str, str]  # (pattern, scope), as in public.source_optouts


def _host_matches(pattern: str) -> bool:
    p = pattern.strip().lower().removeprefix("https://").removeprefix("http://").strip("/")
    return any(h == p or h.endswith("." + p) for h in HOSTS)


def source_opted_out(optouts: list[Optout]) -> bool:
    """A domain opt-out naming a Commons host stops the whole job."""
    return any(scope == "domain" and _host_matches(p) for p, scope in optouts)


def url_opted_out(title: str, optouts: list[Optout]) -> bool:
    """A taken-down file (url opt-out) is never added again. Patterns are stored lower-case."""
    forms = {file_page_url(title).lower(), thumb_url(title).lower(), original_url(title).lower()}
    forms |= {urllib.parse.unquote(u) for u in forms}
    return any(scope == "url" and p.strip().lower() and any(p.strip().lower() in u for u in forms)
               for p, scope in optouts)


def commons_venue_pattern(place_id: str) -> str:
    """The opt-out a venue's Commons photo takedown records. It is for Commons only: no other job
    reads this form (the vendor import matches a plain place id or a name, never this)."""
    return f"{SOURCE_KEY}:{place_id.strip().lower()}"


def venue_opted_out(place: Place, optouts: list[Optout]) -> bool:
    """A venue opt-out stops Commons photos for the place. Counted: the Commons-only form
    `wikimedia_commons:<place id>` and a plain place id or name (set in the admin console)."""
    keys = {place.id.lower(), place.name.strip().lower(), commons_venue_pattern(place.id)}
    return any(scope == "venue" and p.strip().lower() in keys for p, scope in optouts)


def place_skip(place: Place, bbox: BBox, optouts: list[Optout]) -> str | None:
    """Why a place gets no Commons search, or None when it may get one."""
    if not bbox.contains(place.lng, place.lat):
        return "outside_area"
    if place.listing_status == "removed" or place.held:
        return "removed_or_held"
    if place.listing_status != "live":
        return "not_live"
    if place.category not in CATEGORIES:
        return "not_going_out"
    if place.status == CLOSED:
        return "closed"
    if venue_opted_out(place, optouts):
        return "venue_opted_out"
    return None


# Judging one file for one place -------------------------------------------------------------------


def distance_to(place: Place, f: CommonsFile) -> float:
    return distance_m(Venue(place.id, place.name, place.lng, place.lat, place.category),
                      Venue(f.pageid, f.title, f.lng or 0.0, f.lat or 0.0, place.category))


def file_skip(f: CommonsFile, place: Place, optouts: list[Optout]) -> str | None:
    """Why `f` is not a photo of `place` we may show, or None when it is."""
    if f.missing or not f.title:
        return "deleted"
    if url_opted_out(f.title, optouts):
        return "taken_down"
    if f.licence is None:
        return "licence"
    if f.non_free:
        return "licence"
    if f.mime not in PHOTO_MIMES:
        return "not_a_photo"
    if f.width < MIN_WIDTH or f.height < MIN_HEIGHT:
        return "too_small"
    if shows_people(f):
        return "people"
    if names_a_person(f, place.name):
        return "person_name"
    if not_a_photo(f):
        return "not_a_photo"
    if f.lat is None or f.lng is None:
        return "no_geotag"
    if distance_to(place, f) > NEAR_M:
        return "too_far"
    if not any(names_place(place.name, t) for t in (_text_of(f.title), *f.categories)):
        return "does_not_name_place"
    return None


# Rows we write ------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Photo:
    """One Commons file linked to one place: a place_photos row and a place_sources row."""

    place_id: str
    pageid: str
    title: str
    licence: str
    distance_m: float

    @property
    def file_page(self) -> str:
        return file_page_url(self.title)

    @property
    def licence_url(self) -> str:
        return LICENCES[self.licence][1]

    @property
    def credit(self) -> str:
        return f"Wikimedia Commons, {LICENCES[self.licence][0]}"

    @property
    def attribution(self) -> str:
        # Ends with the file page: the takedown finds the row by it even after raw_facts is swept.
        return f"{self.credit}, {self.file_page}"

    def photo_row(self, source_id: str) -> dict:
        return {"place_id": self.place_id, "outside_url": shown_url(self.title), "origin": "link_only",
                "source_id": source_id, "credit": self.credit, "licence": self.licence}

    def source_row(self) -> dict:
        return {"place_id": self.place_id, "source": SOURCE_KEY, "source_id": self.pageid, "licence": self.licence,
                "attribution": self.attribution, "raw_facts": self.raw_facts()}

    def raw_facts(self) -> dict:
        return {"file_page": self.file_page, "licence_url": self.licence_url, "title": self.title,
                "distance_m": round(self.distance_m, 1)}


def photo_of(f: CommonsFile, place: Place) -> Photo:
    if f.licence is None:
        raise ValueError("a file without an accepted licence is never shown")
    return Photo(place.id, f.pageid, f.title, f.licence, distance_to(place, f))


@dataclass(frozen=True)
class Held:
    """A Commons file we already show: its place_sources row and the place_photos rows linked to it."""

    pageid: str
    place_id: str
    licence: str
    title: str | None  # read back from the attribution's file page link
    photo_ids: tuple[str, ...] = ()


def title_from_attribution(attribution: str | None) -> str | None:
    url = (attribution or "").rsplit(", ", 1)[-1]
    return title_from_url(url)


def link_held(sources: list[tuple], photos: list[tuple]) -> tuple[list[Held], list[str]]:
    """Pair place_sources rows (pageid, place_id, licence, attribution) with place_photos rows
    (id, place_id, outside_url). Returns the files we hold and the ids of photos with no source row."""
    by_url: dict[tuple[str, str], list[str]] = {}
    for pid, place_id, url in photos:
        by_url.setdefault((place_id, (url or "").lower()), []).append(pid)
    held, linked = [], set()
    for pageid, place_id, licence, attribution in sources:
        title = title_from_attribution(attribution)
        ids: list[str] = []
        if title:
            for url in {thumb_url(title), file_page_url(title)}:
                ids += by_url.get((place_id, url.lower()), [])
        linked.update(ids)
        held.append(Held(str(pageid), place_id, licence, title, tuple(sorted(ids))))
    orphans = sorted(pid for pid, _, _ in photos if pid not in linked)
    return held, orphans


# The plan: what one run adds, updates and removes --------------------------------------------------


@dataclass
class Diff:
    adds: list[Photo] = field(default_factory=list)
    updates: list[tuple[Held, Photo]] = field(default_factory=list)
    removes: list[tuple[Held, str]] = field(default_factory=list)  # (file, reason)
    orphan_photo_ids: list[str] = field(default_factory=list)
    counts: Counter = field(default_factory=Counter)

    def summary(self) -> dict[str, int]:
        out = {"added": len(self.adds), "updated": len(self.updates), "removed": len(self.removes),
               "orphan_photos_removed": len(self.orphan_photo_ids)}
        out.update(sorted(self.counts.items()))
        return out


def plan_refresh(diff: Diff, held: list[Held], fetched: dict[str, CommonsFile], places: dict[str, Place],
                 bbox: BBox, optouts: list[Optout]) -> None:
    """Re-judge files we already show. A file deleted, relicensed to one we do not take, now showing
    people, or taken down is removed; a kept file gets its licence and fetched time refreshed.
    Files not fetched this run (request cap) and files on places outside the box, removed or held
    are left as they are."""
    for h in held:
        place = places.get(h.place_id)
        if place is None:
            diff.counts["held_place_not_in_area"] += 1
            continue
        why = place_skip(place, bbox, optouts)
        if why == "venue_opted_out":
            diff.removes.append((h, "venue_opted_out"))
            continue
        if why in ("outside_area", "removed_or_held"):
            continue
        f = fetched.get(h.pageid)
        if f is None:
            diff.counts["held_not_checked"] += 1
            continue
        skip = file_skip(f, place, optouts)
        if skip is None:
            diff.updates.append((h, photo_of(f, place)))
        else:
            diff.removes.append((h, "relicensed" if skip == "licence" else skip))
            if skip == "licence":
                diff.counts[f"skipped_licence:{f.licence_seen}"] += 1


def plan_place(diff: Diff, place: Place, files: list[CommonsFile], have: int, taken: set[str],
               optouts: list[Optout]) -> None:
    """New files for one place: up to MAX_PER_PLACE in all, nearest first, never a file held elsewhere."""
    ok: list[Photo] = []
    for f in files:
        if f.pageid in taken:
            continue
        diff.counts["files_seen"] += 1
        skip = file_skip(f, place, optouts)
        if skip is None:
            ok.append(photo_of(f, place))
        else:
            diff.counts[f"skipped:{skip}"] += 1
            if skip == "licence":
                diff.counts[f"skipped_licence:{f.licence_seen}"] += 1
    ok.sort(key=lambda p: (p.distance_m, p.pageid))
    room = max(MAX_PER_PLACE - have, 0)
    for p in ok[:room]:
        diff.adds.append(p)
        taken.add(p.pageid)
    diff.counts["skipped:over_three"] += max(len(ok) - room, 0)
