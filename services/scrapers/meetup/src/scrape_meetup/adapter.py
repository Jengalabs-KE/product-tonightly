"""The `meetup` adapter: schema.org Event JSON-LD on public Meetup event pages, read by discovery's own reader.

Kept: title, start, end, venue name, address, area (set when the record is cleaned), coordinates, price,
status and the event's own link. Dropped: organiser, host, attendee and speaker names, handles, photos,
the description and anything else. Online events and events not shown to be in Nairobi are not kept.
A number of people going is not kept: no existing field holds it, so the run report only counts the pages
that showed one.
"""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

from discovery import taxonomy
from discovery.adapters import REGISTRY
from discovery.adapters.base import BaseAdapter, CollectResult
from discovery.adapters.jsonld import JsonLdAdapter, extract_jsonld, types_of
from discovery.models import RawItem
from discovery.normalise import area_for

from .crawl import CrawlOutcome, crawl

ADAPTER_NAME = "meetup"
OPTED_OUT = "opted-out organiser or group (not kept)"

KEEP_FIELDS = (
    "title", "start", "end", "venue_name", "address", "lat", "lng",
    "price_min", "price_max", "currency", "is_free", "sold_out", "schema_status", "online", "schema_types",
)
ATTENDANCE_KEYS = ("attendeeCount", "maximumAttendeeCapacity", "remainingAttendeeCapacity")  # numbers only


class MeetupAdapter(BaseAdapter):
    """Options set by job.run_job: `job` (JobConfig), `getter` (PoliteFetcher or fixture reader), `start`
    (pages to begin with), `outcome` (CrawlOutcome, filled in) and `notes` (counts for the run report)."""

    name = ADAPTER_NAME
    parser_version = "1"

    def __init__(self, source, ctx):
        super().__init__(source, ctx)
        self.not_kept: list[tuple[str, str]] = []

    @property
    def notes(self) -> dict[str, int]:
        return self.opt.setdefault("notes", {})

    def fetch(self) -> list[RawItem]:
        items: list[RawItem] = []
        outcome: CrawlOutcome = self.opt.setdefault("outcome", CrawlOutcome())

        def on_event_page(url: str, html: str) -> None:
            items.extend(self.parse_page(url, html))

        crawl(self.opt["job"], self.opt["getter"], list(self.opt.get("start", [])), on_event_page, outcome)
        if outcome.stopped:
            self.errors.append(f"{self.source.id}: {outcome.stopped}")
        self.errors.extend(f"{self.source.id}: {e}" for e in outcome.errors)
        return items

    def collect(self) -> CollectResult:
        result = super().collect()
        result.dropped.extend(self.not_kept)
        return result

    def parse_page(self, url: str, html: str) -> list[RawItem]:
        reader = JsonLdAdapter(self.source, self.ctx)
        out: list[RawItem] = []
        for node in extract_jsonld(html):
            types = types_of(node)
            if not set(types) & taxonomy.EVENT_TYPES:
                continue
            if any(k in node for k in ATTENDANCE_KEYS):
                self.notes["pages_with_attendance_not_kept"] = self.notes.get("pages_with_attendance_not_kept", 0) + 1
            raw = reader._event(url, node, types)
            if raw is None:
                continue
            why = self._opted_out(url, raw.fields) or self._not_kept_because(raw.fields)
            if why:
                if why == OPTED_OUT:
                    self.blocked_pages.append(url)
                self.not_kept.append((raw.fields.get("title") or url, why))
                continue
            out.append(self._facts_only(url, raw))
        return out

    @property
    def blocked_pages(self) -> list[str]:
        """Event pages dropped for an opted-out organiser or group; the job hides any record stored for them."""
        return self.opt.setdefault("blocked_pages", [])

    def _opted_out(self, url: str, f: dict[str, Any]) -> str | None:
        """Checked on the raw organiser (an Organization only), before the field is dropped. The name is never
        stored, logged or printed: the reason says only that the organiser is opted out."""
        optout = self.ctx.optout
        if optout.organiser_blocked(f.get("organiser")):
            return OPTED_OUT
        parts = urlsplit(url)
        group = parts.path.strip("/").split("/")[0]
        if group and optout.url_blocked(f"{parts.scheme}://{parts.netloc}/{group}/"):
            return OPTED_OUT
        return None

    def _not_kept_because(self, f: dict[str, Any]) -> str | None:
        if f.get("online") or f.get("schema_status") == "online":
            return "online event (not kept)"
        city = self.ctx.city
        lat, lng = f.get("lat"), f.get("lng")
        if lat is not None and lng is not None:
            return None if city.in_bbox(lat, lng) else f"outside {city.name} (not kept)"
        text = " ".join(str(f.get(k) or "") for k in ("venue_name", "address"))
        if city.name.lower() in text.lower() or area_for(city, text):
            return None
        return f"not shown to be in {city.name} (not kept)"

    @staticmethod
    def _facts_only(url: str, raw: RawItem) -> RawItem:
        fields = {k: raw.fields.get(k) for k in KEEP_FIELDS}
        fields["ticket_url"] = url  # the event's own page
        raw.fields = fields
        raw.evidence = {k: v for k, v in raw.evidence.items() if k in fields}
        raw.evidence["ticket_url"] = "page url"
        return raw


def register() -> None:
    """Add the adapter to discovery's registry from this package (discovery's files are not changed)."""
    REGISTRY.setdefault(ADAPTER_NAME, MeetupAdapter)
