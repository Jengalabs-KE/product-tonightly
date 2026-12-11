"""The door: only allow-listed keys are read (plan/20 section 2.2, tests 1 to 5 and 7)."""

from __future__ import annotations

import dataclasses
import json

import pytest
from conftest import FETCHED, deliver, place_rec

from tonightly_own import delivery as dlv
from tonightly_own import formats


def _all_text(obj: object) -> str:
    return json.dumps(dataclasses.asdict(obj), default=str)


def test_places_plugin_ignores_unknown_keys():
    rec = place_rec(
        phone="+254 700 000 001",
        owner_name="Made-up Owner",
        photos=["https://img.example/owner.jpg"],
        reviewer="Made-up Reviewer",
    )
    p = formats.get("own-places-v1").read(rec)
    text = _all_text(p) + json.dumps(p.facts()) + json.dumps(p.columns(), default=str)
    for leaked in ("700 000 001", "Made-up Owner", "img.example", "Made-up Reviewer"):
        assert leaked not in text
    assert not {"phone", "owner_name", "photos", "reviewer"} & {f.name for f in dataclasses.fields(p)}


def test_places_plugin_never_reads_phone():
    plugin = formats.get("own-places-v1")
    assert not {"phone", "whatsapp", "phone_number", "tel"} & set(plugin.ALLOWED)
    p = plugin.read(place_rec(phone="+254 711 111 111", whatsapp="+254 722 222 222"))
    assert "phone" not in p.columns()
    assert "whatsapp" not in p.columns()
    assert "711 111 111" not in _all_text(p)
    assert "722 222 222" not in _all_text(p)


def test_places_plugin_never_reads_instagram():
    plugin = formats.get("own-places-v1")
    assert "instagram" not in plugin.ALLOWED
    p = plugin.read(
        place_rec(
            instagram="https://www.instagram.com/made_up_venue", page_url="https://www.instagram.com/made_up_venue"
        )
    )
    assert "instagram" not in {f.name for f in dataclasses.fields(p)}
    text = _all_text(p) + json.dumps(p.facts()) + json.dumps(p.columns(), default=str)
    assert "made_up_venue" not in text
    assert "instagram" not in text.lower()


def test_reviews_plugin_drops_author_and_links():
    rec = {
        "external_id": "plc-0001-example",
        "text": "Lovely food and the staff were kind to our group of six.",
        "rating": 5,
        "review_date": "2026-11-30",
        "fetched_at": FETCHED,
        "author": "Made-up Reviewer",
        "author_photo": "https://img.example/face.jpg",
        "review_url": "https://maps.example/review/1",
        "profile_url": "https://maps.example/user/1",
    }
    r = formats.get("own-reviews-v1").read(rec)
    text = _all_text(r)
    for leaked in ("Made-up Reviewer", "img.example", "maps.example"):
        assert leaked not in text
    assert r.excerpt.text.startswith("Lovely food")


def test_review_text_scrubbed_and_300_chars():
    body = "Call me on +254 733 333 333 or mail someone@mail.example, see www.site.example and @madeup_handle. "
    rec = {
        "external_id": "plc-0001-example",
        "text": body + "The grill was slow but worth it. " * 20,
        "rating": 4,
        "review_date": "2026-11-29",
        "fetched_at": FETCHED,
    }
    r = formats.get("own-reviews-v1").read(rec)
    assert len(r.excerpt.text) <= 300
    for leaked in ("733 333 333", "someone@mail.example", "www.site.example", "@madeup_handle"):
        assert leaked not in r.excerpt.text
    assert "[removed]" in r.excerpt.text


def test_events_plugin_drops_poster_and_people():
    rec = {
        "external_id": "evt-0001-example",
        "title": "Made-up Jazz Night",
        "starts_at": "2026-12-12T20:00:00+03:00",
        "venue_external_id": "plc-0001-example",
        "category_raw": "Live music",
        "ticket_url": "https://tickets.example/e/1",
        "page_url": "https://events.example/e/1",
        "fetched_at": FETCHED,
        "performers": ["Made-up Performer"],
        "poster_image": "https://img.example/poster.jpg",
        "organiser_name": "Made-up Organiser",
        "organiser_phone": "+254 744 444 444",
    }
    e = formats.get("own-events-v1").read(rec)
    text = _all_text(e)
    for leaked in ("Made-up Performer", "img.example/poster", "Made-up Organiser", "744 444 444"):
        assert leaked not in text


def test_trend_file_with_handle_refused_whole(tmp_path):
    good = {
        "item_kind": "place",
        "item_external_id": "plc-0001-example",
        "family": "instagram",
        "channel": "mention",
        "day": "2026-12-06",
        "voices": 3,
        "mentions": 4,
    }
    bad = {**good, "item_external_id": "plc-0002-example", "handle": "made_up_handle"}
    folder = deliver(tmp_path, [good] * 1 + [bad], kind="trends", key="own.instagram.example", platform="instagram")
    with pytest.raises(dlv.Refused) as e:
        dlv.read(folder)
    assert e.value.code == "personal_data"
    assert "made_up_handle" not in str(e.value)


def _event_rec(**kw):
    rec = {
        "external_id": "evt-0001-example",
        "title": "Made-up Jazz Night",
        "starts_at": "2026-12-12T20:00:00+03:00",
        "venue_external_id": "plc-0001-example",
        "fetched_at": FETCHED,
    }
    rec.update(kw)
    return rec


def test_event_title_scrubbed():
    e = formats.get("own-events-v1").read(
        _event_rec(
            title="Jazz with @made_up_person call +254 733 333 333 or a@b.example", venue_name="Bar @made_up_bar"
        )
    )
    assert "made_up_person" not in e.title
    assert "733 333 333" not in e.title
    assert "a@b.example" not in e.title
    assert "made_up_bar" not in (e.venue_name or "")


def test_free_text_fields_scrubbed():
    p = formats.get("own-places-v1").read(
        place_rec(
            address="Made-up Road, ask on +254 755 555 555",
            locality="Made-up Estate @made_up_handle",
            category_raw="Cafe a@b.example",
        )
    )
    text = _all_text(p)
    for leaked in ("755 555 555", "made_up_handle", "a@b.example"):
        assert leaked not in text
    only_contact = formats.get("own-places-v1").read(place_rec(address="+254 755 555 555"))
    assert only_contact.address is None
    ev = formats.get("own-events-v1").read(_event_rec(category_raw="Music +254 755 555 555"))
    assert "755 555 555" not in (ev.category_raw or "")


def test_urls_lose_query_strings():
    p = formats.get("own-places-v1").read(
        place_rec(
            website="https://place-1.example/menu?utm_source=x&fbclid=abc#top",
            page_url="https://maps.example/p/1?igshid=zz#c",
        )
    )
    assert p.website == "https://place-1.example/menu"
    assert p.page_url == "https://maps.example/p/1"
    e = formats.get("own-events-v1").read(
        _event_rec(
            ticket_url="https://tickets.example/e/1?utm_campaign=a#x", page_url="https://events.example/e/1?fbclid=1"
        )
    )
    assert e.ticket_url == "https://tickets.example/e/1"
    assert e.page_url == "https://events.example/e/1"


def test_website_drops_social_profiles():
    p = formats.get("own-places-v1").read(
        place_rec(
            website="https://www.instagram.com/made_up_venue/?igshid=1",
            page_url="https://www.facebook.com/madeup/posts/1",
        )
    )
    assert p.website is None
    assert p.page_url is None
