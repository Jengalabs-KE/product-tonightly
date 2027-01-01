"""Change detection before any read (plan/10 section 3, step 2): most nights most pages have not changed.

For each page we remember what it looked like and what we read from it:

  1. a sitemap `lastmod` that has not moved: no request at all;
  2. a conditional request (If-None-Match with the ETag, If-Modified-Since with Last-Modified):
     a 304 answer carries no body;
  3. a hash of the page's main text (boilerplate, menus and footers removed by a readability reader)
     plus its schema.org blocks: the same hash means nothing a person would see has changed.

When the body was fetched (a 200), the page is always parsed again: rules cost nothing, and a model
reading of the same text is reused from the model queue, never asked for twice. When nothing was
fetched (a 304, or a sitemap date that did not move), the items read last time are replayed, as long
as the parser has not changed since.

A feed (iCal, RSS, Atom) is read in full every night. Its dates and repeat rules depend on today, and
the safety rules read its descriptions, which we do not keep. So nothing of it is kept but its facts and
links, and it is never asked "has this changed?" (no ETag, no Last-Modified).

Every remembered item carries the time when it was read from the page (`fetched_at`), and is replayed with
that time. A 304 is an answer of the page itself, so it moves the time on. Nothing else does: not another
job's read, not a read that failed, not a sitemap date. A re-check moves it only when the page is
the very page the facts came from (`read_again`). An address that forwards is always read in full.

What is remembered is facts after the privacy rules: no page text, no description, no picture, no
organiser that may be a person.
A source that names private people in its text (Luma) is remembered by its hash and dates only: no text,
no items, and no conditional request, so each run reads the real feed and checks today's opt-outs.
It goes when the source is purged and when a takedown reaches the page (migration b26_01, store.py).
"""

from __future__ import annotations

import hashlib
import json
import re
import warnings
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from typing import Any, Callable

from .datablocks import data_blocks
from .fetch import FetchError, ReadRecently, Response, _address
from .models import Item, ItemKind, RawItem, SourceType
from urllib.parse import urlsplit, urlunsplit

with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    import trafilatura

MAIN_TEXT_MAX = 12_000  # characters (about 3,000 tokens): the most a model is ever shown of one page


def main_text(html: str) -> str:
    """The page's main block as plain text (our own readability reader; no paid page reader)."""
    try:
        text = trafilatura.extract(html, include_comments=False, include_links=False, include_images=False,
                                   include_tables=True, favor_precision=True, deduplicate=True) or ""
    except Exception:  # noqa: BLE001 (a page the reader chokes on falls back to plain text)
        text = ""
    if not text:
        text = re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", html, flags=re.S | re.I)
    return re.sub(r"\s+", " ", text).strip()[:MAIN_TEXT_MAX]


_ICS_NOISE = re.compile(r"^(DTSTAMP|X-[A-Z-]*TIMESTAMP)[;:].*$", re.M)
_RSS_NOISE = re.compile(r"<(lastBuildDate|pubDate)>[^<]*</\1>", re.I)


def _blocks(body: str) -> list[str]:
    """The data blocks that our reader takes. A page it cannot take apart counts as one block, so any change is seen."""
    try:
        return data_blocks(body)
    except Exception:  # noqa: BLE001 (whatever the parser chokes on: the mark must still be made)
        return [body]


def content_hash(resp: Response) -> str:
    """What a change means for this kind of page: text a person sees, plus structured data."""
    body = resp.text or ""
    head = body.lstrip()[:200]
    if head.startswith("BEGIN:VCALENDAR"):
        basis = _ICS_NOISE.sub("", body)  # DTSTAMP is the time of the request, not a change
    elif re.match(r"<\?xml|<rss|<feed|<urlset|<sitemapindex", head, re.I):
        basis = _RSS_NOISE.sub("", body) if "<rss" in body[:2000] else body
    else:
        blocks = [re.sub(r"\s+", "", b) for b in _blocks(body)]
        basis = main_text(body) + "\n" + "\n".join(sorted(blocks))
    return hashlib.sha256(basis.encode()).hexdigest()


_NOT_SEEN = re.compile(r"<!--.*?-->|<script\b.*?</script\b[^>]*>|<style\b.*?</style\b[^>]*>|<[^>]+>", re.S | re.I)


def page_mark(resp: Response) -> str:
    """The mark of all a person can read on a page, plus its structured data. `content_hash` leaves out side columns
    and everything after the first 12,000 characters; a price may stand there, so it cannot confirm facts."""
    body = resp.text or ""
    blocks = [re.sub(r"\s+", " ", b) for b in _blocks(body)]
    return hashlib.sha256("\n".join([" ".join(_NOT_SEEN.sub(" ", body).split()), *blocks]).encode()).hexdigest()


def _validators(resp: Response, url: str) -> tuple[str | None, str | None]:
    """(ETag, Last-Modified) to keep. Those of a page behind a forward belong to another address: none."""
    if resp.final_url and _address(resp.final_url) != _address(url):
        return None, None
    return resp.headers.get("etag"), resp.headers.get("last-modified")


def read_time(resp: Response | None, now: datetime) -> datetime:
    """When this answer really came from the site. A run keeps its answers (fetch.py), so one may be older than
    `now`; it is never newer than the run says it is."""
    at = resp.read_at if resp is not None else None
    return now if at is None or at >= now else at.astimezone(now.tzinfo)


def dated(items: list[RawItem], at: datetime) -> list[RawItem]:
    """Items just read from a page, dated by the page's answer."""
    for i in items:
        i.fetched_at = at
    return items


def _as_dt(v) -> datetime:
    return v if isinstance(v, datetime) else datetime.fromisoformat(str(v))


RECHECK_PREFIX = "recheck:"
RECHECK_PARSER = "recheck"


def recheck_key(url: str) -> str:
    """The key a re-check's page state is kept under (apart from the adapters' state for the same URL)."""
    return RECHECK_PREFIX + url.strip()


LINKS_PREFIX = "links:"
LINKS_PARSER = "links"


def links_key(url: str) -> str:
    """The key a listing page's event links are kept under, so an unchanged listing still leads to its events."""
    return LINKS_PREFIX + url.strip()


def url_key(url: str) -> str:
    """The full URL (query included, fragment dropped, host in lower case): two pages, two states."""
    p = urlsplit(url.strip())
    return hashlib.sha256(urlunsplit((p.scheme.lower(), p.netloc.lower(), p.path or "/", p.query, "")).encode()).hexdigest()


def _is_feed(body: str) -> bool:
    head = body.lstrip()[:2000]
    return head.startswith("BEGIN:VCALENDAR") or bool(re.match(r"<\?xml[^>]*>\s*<(rss|feed|rdf:RDF)\b|<(rss|feed|rdf:RDF)\b", head))


def _scrub_value(key: str, v):
    """Phone numbers and emails out of every remembered string (a venue-sent place keeps its business phone)."""
    from . import privacy

    if key == "phone":
        return v
    if isinstance(v, str):
        return privacy.scrub(v)
    if isinstance(v, list):
        return [privacy.scrub(x) if isinstance(x, str) else x for x in v]
    return v


_ICS_FREE_TEXT = {"SUMMARY", "DESCRIPTION", "LOCATION", "COMMENT", "X-ALT-DESC"}
_ICS_DROP = {"ATTENDEE", "CONTACT"}
_RSS_PERSONAL = re.compile(r"<(author|dc:creator|managingEditor|webMaster)\b[^>]*>.*?</\1>", re.S | re.I)
_RSS_TEXT = re.compile(r"(<(title|description|content:encoded|summary|content)\b[^>]*>)(.*?)(</\2>)", re.S | re.I)


def clean_feed_body(body: str) -> str:
    """A feed's text after the privacy rules, read the same way as the fresh one. The service no longer keeps any
    feed's text; the tests use this to show that the rules hold on the text and on the facts alike.

    iCal: lines are unfolded first (RFC 5545); attendees and contacts go; an organiser is kept only when
    its name looks like a business (its email never); phone numbers and emails are removed from free text
    only (summary, description, location, comment). Event IDs (UID, RECURRENCE-ID), dates and repeat
    rules are never touched. RSS: authors go; phone numbers and emails leave titles and descriptions."""
    from . import privacy

    if body.lstrip().startswith("BEGIN:VCALENDAR"):
        unfolded = re.sub(r"\r?\n[ \t]", "", body)
        out = []
        for line in unfolded.splitlines():
            name = re.split(r"[;:]", line, 1)[0].upper()
            if name in _ICS_DROP:
                continue
            if name == "ORGANIZER":
                cn = re.search(r"CN=(\"[^\"]*\"|[^;:]*)", line, re.I)
                org = cn.group(1).strip('"') if cn else ""
                if privacy.looks_like_organisation(org):
                    out.append(f"ORGANIZER;CN={org}:invalid:nomail")
                continue
            if name in _ICS_FREE_TEXT and ":" in line:
                head, value = line.split(":", 1)
                line = f"{head}:{privacy.scrub(value) or ''}"
            out.append(line)
        return "\n".join(out) + "\n"
    out = _RSS_PERSONAL.sub("", body)
    return _RSS_TEXT.sub(lambda m: m.group(1) + (privacy.scrub(m.group(3)) or "") + m.group(4), out)


#: never remembered of a page or a feed: its words and its pictures (facts and links only)
NEVER_KEPT = frozenset({"_text", "_title", "description", "summary", "image", "images", "image_url", "photo", "photos",
                        "poster", "poster_url", "thumbnail", "logo"})


def cache_form(raw: RawItem, city) -> RawItem:
    """The item as remembered: what the rules derived from the page text is written into the fields, the
    text itself is dropped, and an organiser that may be a person is withheld (the same rule the run uses)."""
    from .normalise import normalise

    f = dict(raw.fields)
    flags = set(raw.flags)
    if raw.kind == ItemKind.EVENT and city is not None:
        try:
            ev = normalise(raw, city)
        except Exception:  # noqa: BLE001 (an item the normaliser cannot read is not remembered)
            return RawItem(raw.source, raw.source_type, raw.url, raw.licence, raw.fetched_at, raw.kind, {}, {}, set(),
                           raw.external_id)
        f.update({"organiser": ev.organiser, "price_min": ev.price_min, "price_max": ev.price_max,
                  "currency": ev.currency, "is_free": ev.is_free, "age_limit": ev.age_limit, "category": ev.category,
                  "title": ev.title, "venue_name": ev.venue_name, "address": ev.address, "ticket_url": ev.ticket_url,
                  "performers": list(ev.performers)})
        flags |= ev.flags
    f = {k: _scrub_value(k, v) for k, v in f.items() if k not in NEVER_KEPT}
    return RawItem(raw.source, raw.source_type, raw.url, raw.licence, raw.fetched_at, raw.kind, f, dict(raw.evidence),
                   flags, raw.external_id)


def _raw_to_json(r: RawItem) -> dict[str, Any]:
    def plain(v):
        if isinstance(v, datetime):
            return {"$dt": v.isoformat()}
        if isinstance(v, set):
            return sorted(v)
        return v

    return {"source": r.source, "source_type": str(r.source_type), "url": r.url, "licence": r.licence,
            "kind": str(r.kind), "fields": {k: plain(v) for k, v in r.fields.items()}, "evidence": r.evidence,
            "flags": sorted(r.flags), "external_id": r.external_id, "fetched_at": r.fetched_at.isoformat()}


def _raw_from_json(d: dict[str, Any], now: datetime, unknown: datetime | None = None) -> RawItem:
    """`unknown`: the time for an item remembered before each one carried its own."""
    def back(v):
        if isinstance(v, dict) and set(v) == {"$dt"}:
            return datetime.fromisoformat(v["$dt"])
        return v

    at = _as_dt(d["fetched_at"]) if d.get("fetched_at") else (unknown or now)
    return RawItem(source=d["source"], source_type=SourceType(d["source_type"]), url=d["url"], licence=d["licence"],
                   fetched_at=at if at < now else now, kind=ItemKind(d["kind"]), fields={k: back(v) for k, v in d["fields"].items()},
                   evidence=dict(d.get("evidence") or {}), flags=set(d.get("flags") or []), external_id=d.get("external_id"))


@dataclass
class PageState:
    url: str
    source_id: str
    etag: str | None = None
    last_modified: str | None = None
    sitemap_lastmod: str | None = None
    content_hash: str | None = None
    items: list[dict[str, Any]] = field(default_factory=list)
    parser_version: str | None = None
    body: str | None = None
    state_key: str | None = None  # the key its row is stored under, when it is not the URL itself
    changed_at: datetime | None = None  # when the row was first read, or last seen to differ

    def replay(self, now: datetime) -> list[RawItem]:
        """The items, each with the time when it was read (never later than `now`). One remembered before items
        carried their own time gets `changed_at`: a read that surely happened, so it is never called newer."""
        return [_raw_from_json(d, now, self.changed_at) for d in self.items]

    def confirm(self, at: datetime) -> None:
        """The page itself said that nothing has changed (a 304)."""
        for d in self.items:
            d["fetched_at"] = at.isoformat()

    def oldest(self, now: datetime) -> datetime:
        return min((i.fetched_at for i in self.replay(now)), default=now)


#: How long a sitemap date that has not moved may stand in for a look at the page. Longer, and we ask the page
#: itself again (a 304 costs little): facts keep their own time, and an event counts as old after 48 hours.
SITEMAP_TRUST = timedelta(hours=36)


class PageStates:
    """The remembered pages, in the store's database (SQLite or Postgres)."""

    COUNTERS = ("fetched", "not_modified", "same_text", "lastmod_skip", "changed", "read_recently")

    def __init__(self, store, write: bool = True, extractor=None):
        self.db = store.db
        self.write = write
        self.extractor = extractor  # pages waiting for a model reading are read again next time
        self.counts: dict[str, dict[str, int]] = {}
        if write:  # the text of feeds, kept by an earlier version (links read from a listing stay: see `links`)
            self.db.execute("""update discovery_page_state set body = null, etag = null, last_modified = null,
                                 sitemap_lastmod = null
                                where body is not null and coalesce(parser_version, '') <> ?""", (LINKS_PARSER,))

    def count(self, source_id: str, what: str) -> None:
        c = self.counts.setdefault(source_id, {k: 0 for k in self.COUNTERS})
        c[what] += 1

    def get(self, url: str, state_key: str | None = None) -> PageState | None:
        r = self.db.execute(
            """select url, source_id, etag, last_modified, sitemap_lastmod, content_hash, items, parser_version, body, changed_at
                 from discovery_page_state where url_hash = ?""", (url_key(state_key or url),)).fetchone()
        if not r:
            return None
        items = r["items"]
        return PageState(r["url"], r["source_id"], r["etag"], r["last_modified"], r["sitemap_lastmod"],
                         r["content_hash"], json.loads(items) if isinstance(items, str) else (items or []),
                         r["parser_version"], r["body"], state_key, _as_dt(r["changed_at"]) if r["changed_at"] else None)

    def save(self, st: PageState, now: datetime, changed: bool, asked: bool = True) -> None:
        """`asked=False`: the page itself was not asked, so its place in the queue (`checked_at`) stays."""
        if not self.write:
            return
        iso = now.isoformat()
        self.db.execute(
            """insert into discovery_page_state (url_hash, url, source_id, etag, last_modified, sitemap_lastmod,
                 content_hash, items, parser_version, body, checked_at, changed_at, created_at, updated_at)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               on conflict (url_hash) do update set url = excluded.url, source_id = excluded.source_id,
                 etag = excluded.etag, last_modified = excluded.last_modified, sitemap_lastmod = excluded.sitemap_lastmod,
                 content_hash = excluded.content_hash, items = excluded.items, parser_version = excluded.parser_version,
                 body = excluded.body,
                 checked_at = case when ? then excluded.checked_at else discovery_page_state.checked_at end,
                 changed_at = case when ? then excluded.changed_at else discovery_page_state.changed_at end,
                 updated_at = excluded.updated_at""",
            (url_key(st.state_key or st.url), st.url, st.source_id, st.etag, st.last_modified, st.sitemap_lastmod, st.content_hash,
             json.dumps(st.items), st.parser_version, st.body, iso, iso, iso, iso, asked, changed))

    def check(self, fetcher, source_id: str, url: str, now: datetime) -> tuple[str, Response | None]:
        """A re-check's change check (top-300 places): has the page changed since this job last saw it?

        Kept apart from the adapters' memory of the same URL (its own key, `recheck_key`), so a re-check
        never makes an adapter replay old items for a page that changed. Returns "not_modified" (a 304, no
        body), "same_text" (the main-text hash did not move) or "changed" (first look, or new text), with the
        answer when there was a body. Fetch errors propagate."""
        key = recheck_key(url)
        st = self.get(url, state_key=key)
        headers = {}
        if st is not None and st.content_hash:
            if st.etag:
                headers["If-None-Match"] = st.etag
            if st.last_modified:
                headers["If-Modified-Since"] = st.last_modified
        resp = fetcher.get(url, headers=headers) if headers else fetcher.get(url)
        self.count(source_id, "fetched")
        if st is not None and st.content_hash and resp.not_modified:
            self.count(source_id, "not_modified")
            self.save(st, now, changed=False)
            return "not_modified", None
        if not (resp.text or "").strip():
            raise FetchError(f"{url}: a page with nothing on it", status=resp.status)  # no answer: nothing was checked
        h = content_hash(resp)
        same = st is not None and st.content_hash == h
        self.count(source_id, "same_text" if same else "changed")
        self.save(PageState(url, source_id, *_validators(resp, url), None, h, [],
                            RECHECK_PARSER, None, key), read_time(resp, now), changed=not same)
        return ("same_text" if same else "changed"), resp

    def read_again(self, members: list[Item], url: str, resp: Response | None) -> set[str]:
        """Whose facts a re-check has just seen again: the records that were read from this page, when the page is
        still the one they were read from. `resp` None: a 304 to our own question (`check`), so the page is the one
        we asked about. Nothing kept to compare with: nobody's."""
        st = self.get(url)
        if st is None:
            return set()
        if resp is not None:
            mark = page_mark(resp)
            seen = [d for d in st.items if d.get("page") == mark]
        else:
            asked = self.get(url, state_key=recheck_key(url))
            tag = "etag" if asked is not None and (asked.etag or st.etag) else "last_modified"
            same = asked is not None and getattr(asked, tag) and getattr(asked, tag) == getattr(st, tag)
            seen = st.items if same else []
        read = {(d["source"], d["url"], d.get("external_id"), _as_dt(d["fetched_at"])) for d in seen if d.get("fetched_at")}
        return {m.id for m in members if m.sources
                and (m.sources[0].source, m.sources[0].url, m.sources[0].external_id, m.sources[0].fetched_at) in read}

    def remember_links(self, source_id: str, listing: str, links: list[str], now: datetime) -> None:
        """The event links last read from a listing page (URLs on that site only, no page text)."""
        old = self.links(listing)
        self.save(PageState(listing, source_id, items=[], parser_version=LINKS_PARSER, body=json.dumps(links),
                            state_key=links_key(listing)), now, changed=old != links)

    def links(self, listing: str) -> list[str]:
        """The event links kept for a listing page ([] when it was never read)."""
        st = self.get(listing, state_key=links_key(listing))
        if st is None or st.parser_version != LINKS_PARSER or not st.body:
            return []
        try:
            links = json.loads(st.body)
        except ValueError:
            return []
        return [u for u in links if isinstance(u, str)]

    def note_failure(self, source_id: str, url: str, now: datetime, refused: bool) -> None:
        """A page that failed goes to the back of the line; one that sent us to a login page or refused us is
        not asked again for 30 days (so one such page cannot stop the whole site every night)."""
        st = self.get(url) or PageState(url, source_id)
        st.etag = st.last_modified = None
        if refused:
            st.parser_version = "refused"
        if self.write:
            self.save(st, now, changed=False)

    def refused(self, url: str, now: datetime) -> bool:
        r = self.db.execute("select parser_version, checked_at from discovery_page_state where url_hash = ?",
                            (url_key(url),)).fetchone()
        if not r or r[0] != "refused":
            return False
        return now - _as_dt(r[1]) < timedelta(days=30)

    def read(self, fetcher, source_id: str, url: str, parse: Callable[[Response], list[RawItem]], now: datetime,
             lastmod: str | None = None, city=None, parser_version: str = "1", keep: bool = True) -> list[RawItem]:
        """Fetch only what may have changed. Fetch errors propagate to the adapter (and are noted here).

        `keep=False`: remember nothing that was read, only that it was (its hash and dates)."""
        from .budget import BudgetSpent
        from .fetch import Blocked, HostResting, PageRefused, SourceBlocked

        if not keep and self.write:  # text kept by an earlier version goes first, even when tonight's read fails
            self.db.execute("""update discovery_page_state set body = null, items = '[]', etag = null, last_modified = null,
                                 sitemap_lastmod = null where url_hash = ?""", (url_key(url),))
        if self.refused(url, now):
            raise Blocked(f"{url}: refused us or asked for a login before; not asked again for 30 days")
        try:
            return self._read(fetcher, source_id, url, parse, now, lastmod, city, parser_version, keep)
        except (HostResting, Blocked, BudgetSpent):
            raise  # nothing was asked of this page: nothing to note
        except PageRefused:
            self.note_failure(source_id, url, now, refused=True)  # its own answer: a login page, 401 or 403
            raise
        except SourceBlocked:
            self.note_failure(source_id, url, now, refused=False)  # 429 or a challenge: the host rests instead
            raise
        except FetchError:
            self.note_failure(source_id, url, now, refused=False)
            raise

    def _read(self, fetcher, source_id: str, url: str, parse: Callable[[Response], list[RawItem]], now: datetime,
              lastmod: str | None, city, parser_version: str, keep: bool = True) -> list[RawItem]:
        st = self.get(url)
        usable = keep and st is not None and st.content_hash and st.parser_version == parser_version

        def from_memory() -> list[RawItem]:
            """The kept answer, each item dated when we read it, whoever has looked at the page since."""
            items = st.replay(now)
            if self.leave_out(st, city, now):
                self.save(st, now, changed=False, asked=False)
            return items

        if usable and lastmod and st.sitemap_lastmod == lastmod and now - st.oldest(now) < SITEMAP_TRUST:
            self.count(source_id, "lastmod_skip")
            return from_memory()
        headers = {}
        if usable:
            if st.etag:
                headers["If-None-Match"] = st.etag
            if st.last_modified:
                headers["If-Modified-Since"] = st.last_modified
        try:
            resp = fetcher.get(url, headers=headers) if headers else fetcher.get(url)
        except ReadRecently as e:
            if not (usable and e.last.answered):
                raise  # nothing kept to answer with, or the last read failed
            self.count(source_id, "read_recently")
            return from_memory()
        self.count(source_id, "fetched")
        if usable and resp.not_modified:
            self.count(source_id, "not_modified")
            st.sitemap_lastmod = lastmod or st.sitemap_lastmod
            st.confirm(now)
            items = st.replay(now)
            self.leave_out(st, city, now)
            self.save(st, now, changed=False)
            return items
        h, at = content_hash(resp), read_time(resp, now)
        items = parse(resp)  # rules are free; a model reading of the same text comes from the model queue
        dated(items, at)
        self.count(source_id, "same_text" if st is not None and st.content_hash == h else "changed")
        if not keep:
            self.save(PageState(url, source_id, content_hash=h, parser_version=parser_version), at,
                      changed=st is None or st.content_hash != h)
            return items
        waiting = self.extractor is not None and url in self.extractor.waiting_urls
        # A page whose reading is still with the model is not marked as read, so the reading is used next time.
        feed = _is_feed(resp.text or "")  # read in full every night, so nothing to ask "has this changed?" with
        etag, modified = (None, None) if feed else _validators(resp, url)
        mark = {} if feed else {"page": page_mark(resp)}  # which page gave these facts, for the re-check
        new = PageState(url, source_id, etag, modified, None if feed else lastmod, None if waiting else h,
                        [{**_raw_to_json(cache_form(i, city)), **mark} for i in items], parser_version)
        self.leave_out(new, city, now)
        self.save(new, at, changed=st is None or st.content_hash != h)
        return items

    def leave_out(self, st: PageState, city, now: datetime) -> bool:
        """Takes what is taken down out of a page before it is remembered. True when something was left out."""
        if city is None or not st.items:
            return False
        from .normalise import normalise

        ids: list[str | None] = []
        for raw in st.replay(now):
            try:
                ids.append(normalise(raw, city).id)
            except Exception:  # noqa: BLE001 (an item the normaliser cannot read is never listed)
                ids.append(None)
        known = sorted({i for i in ids if i})
        gone: set[str] = set()
        for n in range(0, len(known), 500):
            part = known[n:n + 500]
            marks = ",".join("?" * len(part))
            gone |= {r[0] for r in self.db.execute(
                f"""select id from discovery_items where visibility = 'taken_down' and id in ({marks})
                    union select s.member_id from discovery_item_sources s join discovery_items i on i.id = s.item_id
                     where i.visibility = 'taken_down' and s.member_id in ({marks})""", (*part, *part)).fetchall()}
        if not gone:
            return False
        st.items = [d for d, i in zip(st.items, ids, strict=True) if i not in gone]
        return True
