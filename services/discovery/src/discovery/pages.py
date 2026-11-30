"""Change detection before any read (plan/10 section 3, step 2): most nights most pages have not changed.

For each page we remember what it looked like and what we read from it:

  1. a sitemap `lastmod` that has not moved: no request at all;
  2. a conditional request (If-None-Match with the ETag, If-Modified-Since with Last-Modified):
     a 304 answer carries no body;
  3. a hash of the page's main text (boilerplate, menus and footers removed by a readability reader)
     plus its schema.org blocks: the same hash means nothing a person would see has changed.

When a page has not changed, the items read from it last time are replayed (with today's fetch time),
so nothing is parsed again and nothing goes to a model. When it has changed, the adapter parses it
and the reader remembers the new items.

The remembered items are the same facts the run uses (no long text: the short text kept for rules has
phone numbers and emails removed). They go when the source is purged (migration b26_01).
"""

from __future__ import annotations

import hashlib
import json
import re
import warnings
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable

from .fetch import Response
from .models import ItemKind, RawItem, SourceType
from .optout import norm_url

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


_LD = re.compile(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', re.S | re.I)
_ICS_NOISE = re.compile(r"^(DTSTAMP|X-[A-Z-]*TIMESTAMP)[;:].*$", re.M)
_RSS_NOISE = re.compile(r"<(lastBuildDate|pubDate)>[^<]*</\1>", re.I)


def content_hash(resp: Response) -> str:
    """What a change means for this kind of page: text a person sees, plus structured data."""
    body = resp.text or ""
    head = body.lstrip()[:200]
    if head.startswith("BEGIN:VCALENDAR"):
        basis = _ICS_NOISE.sub("", body)  # DTSTAMP is the time of the request, not a change
    elif re.match(r"<\?xml|<rss|<feed|<urlset|<sitemapindex", head, re.I):
        basis = _RSS_NOISE.sub("", body) if "<rss" in body[:2000] else body
    else:
        blocks = [re.sub(r"\s+", "", b) for b in _LD.findall(body)]
        basis = main_text(body) + "\n" + "\n".join(sorted(blocks))
    return hashlib.sha256(basis.encode()).hexdigest()


def url_key(url: str) -> str:
    return hashlib.sha256(norm_url(url).encode()).hexdigest()


def _raw_to_json(r: RawItem) -> dict[str, Any]:
    def plain(v):
        if isinstance(v, datetime):
            return {"$dt": v.isoformat()}
        if isinstance(v, set):
            return sorted(v)
        return v

    return {"source": r.source, "source_type": str(r.source_type), "url": r.url, "licence": r.licence,
            "kind": str(r.kind), "fields": {k: plain(v) for k, v in r.fields.items()}, "evidence": r.evidence,
            "flags": sorted(r.flags), "external_id": r.external_id}


def _raw_from_json(d: dict[str, Any], now: datetime) -> RawItem:
    def back(v):
        if isinstance(v, dict) and set(v) == {"$dt"}:
            return datetime.fromisoformat(v["$dt"])
        return v

    return RawItem(source=d["source"], source_type=SourceType(d["source_type"]), url=d["url"], licence=d["licence"],
                   fetched_at=now, kind=ItemKind(d["kind"]), fields={k: back(v) for k, v in d["fields"].items()},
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

    def replay(self, now: datetime) -> list[RawItem]:
        return [_raw_from_json(d, now) for d in self.items]


class PageStates:
    """The remembered pages, in the store's database (SQLite or Postgres)."""

    COUNTERS = ("fetched", "not_modified", "same_text", "lastmod_skip", "changed")

    def __init__(self, store, write: bool = True, extractor=None):
        self.db = store.db
        self.write = write
        self.extractor = extractor  # pages waiting for a model reading are read again next time
        self.counts: dict[str, dict[str, int]] = {}

    def count(self, source_id: str, what: str) -> None:
        c = self.counts.setdefault(source_id, {k: 0 for k in self.COUNTERS})
        c[what] += 1

    def get(self, url: str) -> PageState | None:
        r = self.db.execute(
            """select url, source_id, etag, last_modified, sitemap_lastmod, content_hash, items
                 from discovery_page_state where url_hash = ?""", (url_key(url),)).fetchone()
        if not r:
            return None
        items = r["items"]
        return PageState(r["url"], r["source_id"], r["etag"], r["last_modified"], r["sitemap_lastmod"],
                         r["content_hash"], json.loads(items) if isinstance(items, str) else (items or []))

    def save(self, st: PageState, now: datetime, changed: bool) -> None:
        if not self.write:
            return
        iso = now.isoformat()
        self.db.execute(
            """insert into discovery_page_state (url_hash, url, source_id, etag, last_modified, sitemap_lastmod,
                 content_hash, items, checked_at, changed_at, created_at, updated_at)
               values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               on conflict (url_hash) do update set url = excluded.url, source_id = excluded.source_id,
                 etag = excluded.etag, last_modified = excluded.last_modified, sitemap_lastmod = excluded.sitemap_lastmod,
                 content_hash = excluded.content_hash, items = excluded.items, checked_at = excluded.checked_at,
                 changed_at = case when ? then excluded.changed_at else discovery_page_state.changed_at end,
                 updated_at = excluded.updated_at""",
            (url_key(st.url), st.url, st.source_id, st.etag, st.last_modified, st.sitemap_lastmod, st.content_hash,
             json.dumps(st.items), iso, iso, iso, iso, changed))

    def read(self, fetcher, source_id: str, url: str, parse: Callable[[Response], list[RawItem]], now: datetime,
             lastmod: str | None = None) -> list[RawItem]:
        """Fetch only what may have changed; parse only what did. Fetch errors propagate to the adapter."""
        st = self.get(url)
        if st and st.content_hash and lastmod and st.sitemap_lastmod == lastmod:
            self.count(source_id, "lastmod_skip")
            return st.replay(now)
        headers = {}
        if st and st.content_hash:
            if st.etag:
                headers["If-None-Match"] = st.etag
            if st.last_modified:
                headers["If-Modified-Since"] = st.last_modified
        resp = fetcher.get(url, headers=headers or None) if headers else fetcher.get(url)
        self.count(source_id, "fetched")
        if st and resp.not_modified:
            self.count(source_id, "not_modified")
            st.sitemap_lastmod = lastmod or st.sitemap_lastmod
            self.save(st, now, changed=False)
            return st.replay(now)
        h = content_hash(resp)
        etag, lm = resp.headers.get("etag"), resp.headers.get("last-modified")
        if st and st.content_hash == h:
            self.count(source_id, "same_text")
            st.etag, st.last_modified, st.sitemap_lastmod = etag, lm, lastmod or st.sitemap_lastmod
            self.save(st, now, changed=False)
            return st.replay(now)
        items = parse(resp)
        self.count(source_id, "changed")
        waiting = self.extractor is not None and url in self.extractor.waiting_urls
        # A page whose reading is still with the model is not marked as read, so the reading is used next time.
        self.save(PageState(url, source_id, etag, lm, lastmod, None if waiting else h,
                            [_raw_to_json(i) for i in items]), now, changed=True)
        return items
