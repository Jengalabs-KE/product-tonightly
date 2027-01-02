"""pxread1: what the reader keeps from a partner's page, against what the letters to partners list
(ops/messages/partner-feeds). A fact kept that no letter lists must be named for the owner in that folder's README,
and the README may not name one that is not kept. Made-up page, no network.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

from discovery.adapters import AdapterContext
from discovery.adapters.jsonld import JsonLdAdapter
from discovery.config import SourceConfig, load_city
from discovery.fetch import PoliteFetcher
from discovery.models import SourceType, to_jsonable
from discovery.normalise import normalise
from discovery.optout import OptOutList
from discovery.pages import _raw_to_json, cache_form

from conftest import NOW

LETTERS = Path(__file__).resolve().parents[3] / "ops" / "messages" / "partner-feeds"

LD = [
    {"@type": "MusicEvent", "name": "Marula Night", "startDate": "2026-12-12T19:00:00+03:00", "endDate": "2026-12-12T23:00:00+03:00",
     "description": "Words of the partner that we never keep.", "image": "https://partner.example/poster.jpg", "typicalAgeRange": "18+",
     "eventStatus": "https://schema.org/EventScheduled", "eventAttendanceMode": "https://schema.org/MixedEventAttendanceMode",
     "isAccessibleForFree": False, "organizer": {"@type": "Organization", "name": "Marula Events Ltd"},
     "performer": [{"@type": "MusicGroup", "name": "The Marula Band"}],
     "location": {"@type": "Place", "name": "Marula Hall", "address": "Ngong Road, Kilimani, Nairobi", "geo": {"latitude": -1.29, "longitude": 36.78}},
     "offers": {"@type": "Offer", "price": "1500", "priceCurrency": "KES", "url": "https://partner.example/tickets/1", "availability": "https://schema.org/InStock"}},
    {"@type": "Restaurant", "name": "Marula Kitchen", "address": "Ngong Road, Kilimani, Nairobi", "geo": {"latitude": -1.29, "longitude": 36.78},
     "telephone": "+254 20 000 0000", "url": "https://kitchen.example/", "sameAs": ["https://www.instagram.com/marulakitchen.example"],
     "openingHours": ["Mo-Su 10:00-22:00"], "priceRange": "KES 1,000", "servesCuisine": "Swahili", "description": "Words of the partner.",
     "hasMenu": "https://kitchen.example/menu", "acceptsReservations": "https://kitchen.example/book",
     "aggregateRating": {"ratingValue": "4.5", "reviewCount": "10"}, "review": [{"reviewBody": "A guest's words."}]},
]

# Our own marks on an item, and the line we write ourselves (never the page's words: checked below).
OURS = {"id", "timezone", "series_id", "sources", "evidence", "flags", "first_seen", "last_checked", "kind", "schema_types", "organiser_is_org",
        "venue_place_id", "google_place_id", "short_description"}
WORDS = {
    "event": {"title": "title", "start": "date", "end": "time", "venue_name": "venue", "address": "address", "area": "area", "lat": "map point",
              "lng": "map point", "price_min": "price", "price_max": "price", "currency": "price", "is_free": "price", "ticket_url": "ticket link",
              "organiser": "organiser", "performers": "performers", "age_limit": "age limit", "age_range": "age limit", "category": "category",
              "subcategories": "category", "tags": "category", "status": "status", "sold_out": "status", "schema_status": "status", "online": "online or not"},
    "place": {"name": "name", "address": "address", "area": "area", "lat": "map point", "lng": "map point", "category": "category",
              "subcategories": "category", "phone": "phone", "website": "website", "instagram": "Instagram", "hours": "opening hours",
              "price_level": "price", "cuisine": "cuisine", "menu_url": "menu link", "booking_url": "booking link", "booking_method": "way to book",
              "status": "status"},
}


def kept() -> dict[str, dict]:
    """kind -> every fact with a value, in the item we list and in the memory of the page."""
    city = load_city("nairobi")
    src = SourceConfig("jsonld:seeds", "jsonld", SourceType.STRUCTURED_MARKUP, "public-page-facts", options={})
    ctx = AdapterContext(city=city, fetcher=PoliteFetcher(transport=None, optout=OptOutList()), optout=OptOutList(), now=NOW, data_dir=Path("."))
    html = "".join(f'<script type="application/ld+json">{json.dumps(n)}</script>' for n in LD)
    out: dict[str, dict] = {}
    for raw in JsonLdAdapter(src, ctx).parse_page("https://partner.example/a", html):
        item = to_jsonable(normalise(raw, city))
        memory = _raw_to_json(cache_form(raw, city))
        out[str(raw.kind)] = {k: v for part in (item, memory["fields"]) for k, v in part.items() if v not in (None, "", [], {}) and k not in OURS}
        assert "Words of the partner" not in json.dumps([item, memory]) and "poster.jpg" not in json.dumps([item, memory])
        assert "guest" not in json.dumps([item, memory])
    return out


def named(line: str) -> set[str]:
    m = re.search(rf"{re.escape(line)}: ([^.]*)\.", (LETTERS / "README.md").read_text())
    assert m, f"the README has no line '{line}'"
    return {w.strip() for w in m[1].split(",")}


def listed(letter: str) -> set[str]:
    m = re.search(r"for the ([^?]*?)(?: \([^)]*\))?\?", next(LETTERS.glob(f"{letter}-*.md")).read_text())
    assert m, f"letter {letter} lists no facts"
    return {w.strip() for w in re.split(r",| and ", m[1]) if w.strip()}


@pytest.mark.parametrize("letter", ["01", "02", "03", "06", "07"])
def test_event_facts_kept_are_in_the_letter_or_named_for_the_owner(letter):
    same = {"place": "venue", "link": "ticket link"}
    facts = {WORDS["event"][k] for k in kept()["event"]}
    assert facts - {same.get(w, w) for w in listed(letter)} == named("Event facts kept beyond the drafts")


def test_the_listing_guide_letter_too():
    says = {"title" if w == "name" else "ticket link" if w == "link" else w for w in listed("05")}
    facts = {WORDS["event"][k] for k in kept()["event"]}
    assert facts - says == (named("Event facts kept beyond the drafts") - {"address"}) | {"venue"}
    assert "Draft 5 lists the address, but not the venue's name." in (LETTERS / "README.md").read_text()
    assert {WORDS["place"][k] for k in kept()["place"]} - listed("05") == named("Place facts kept beyond draft 5")


def test_a_letter_that_asks_to_read_says_no_more_than_the_hourly_limit():
    for path in sorted(LETTERS.glob("0*.md")):
        text = path.read_text()
        if "may we read" not in text:
            assert "We do not read your site." in text
        elif path.name[:2] in ("01", "02", "03"):  # Tilly never reads these (test_reader_list.py)
            assert "nightly, and each event up to hourly, for" in text
        else:
            assert "nightly, and again up to once an hour, for" in text
        assert len(text[text.index("Hello"):].split()) < 150, path.name
