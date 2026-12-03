"""Partner feed adapter: three made-up feeds (JSON, CSV, iCal) described by settings files. Offline."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest
from helpers import FIXTURES, fixture_ctx

from discovery.adapters import REGISTRY, PartnerFeedAdapter
from discovery.config import SourceConfig
from discovery.fetch import Response
from discovery.models import BASE_RELIABILITY, ItemKind, SourceType, stable_id

PARTNER = FIXTURES / "partner"
FORMATS = {
    "json": ("sample-json-settings.json", "Sample Arts Collective", 3, "sj-bad"),
    "csv": ("sample-csv-settings.json", "Sample Venue Group", 3, "sc-bad"),
    "ical": ("sample-ical-settings.json", "Sample Calendar Partner", 3, "si-bad"),
}


def source(settings, sid="partner-test") -> SourceConfig:
    return SourceConfig(id=sid, adapter="partner", source_type=SourceType.PARTNER_FEED, licence="partner-feed-agreement",
                        options={"settings": str(settings)})


def run(settings, now, ctx=None):
    ctx = ctx or fixture_ctx(now)
    adapter = PartnerFeedAdapter(source(settings), ctx)
    return adapter, adapter.fetch()


def by_title(items):
    return {i.fields["title"]: i for i in items}


# ---------------------------------------------------------------- one per format


def test_json_feed_loads_with_right_fields(now):
    adapter, items = run(PARTNER / "sample-json-settings.json", now)
    assert len(items) == 3
    jazz = by_title(items)["Rooftop Jazz Night"]
    assert jazz.kind == ItemKind.EVENT
    assert jazz.external_id == "sj-1"
    assert jazz.fields["start"] == datetime(2026, 12, 12, 19, 0, tzinfo=timezone(timedelta(hours=3)))
    assert jazz.fields["end"].hour == 23
    assert jazz.fields["venue_name"] == "Skyline Rooftop Lounge"
    assert jazz.fields["ticket_url"] == "https://tickets.example.test/jazz"
    assert jazz.fields["organiser"] == "Skyline Events Ltd"
    assert jazz.fields["source_categories"] == ["music", "jazz"]
    assert jazz.fields["price_min"] == 1500.0
    assert jazz.evidence["title"] == "partner:name"
    assert jazz.licence == "partner-feed-sample"
    # a date with no zone is read in the city zone
    assert by_title(items)["Sunday Market"].fields["start"].utcoffset() == timedelta(hours=3)


def test_csv_feed_loads_with_right_fields(now):
    adapter, items = run(PARTNER / "sample-csv-settings.json", now)
    assert len(items) == 3
    mic = by_title(items)["Open Mic Evening"]
    assert mic.external_id == "sc-1"
    assert mic.fields["start"].hour == 18 and mic.fields["end"].hour == 21
    assert mic.fields["venue_name"] == "Sample Cafe"
    assert mic.fields["address"] == "Cafe Street 3 Nairobi"
    assert mic.fields["ticket_url"] == "https://tickets.example.test/openmic"
    assert mic.fields["organiser"] == "Sample Cafe Ltd"
    assert mic.fields["source_categories"] == ["music", "open mic"]
    assert mic.fields["is_free"] is True
    assert by_title(items)["Food Truck Friday"].fields["is_free"] is False
    assert "end" not in by_title(items)["Food Truck Friday"].fields  # empty cell: field left out
    assert mic.licence == "partner-feed-agreement"  # falls back to the source licence


def test_ical_feed_loads_with_right_fields(now):
    adapter, items = run(PARTNER / "sample-ical-settings.json", now)
    assert len(items) == 3
    gallery = by_title(items)["Gallery Late Opening"]
    assert gallery.external_id.startswith("partner_")  # the UID looks like an address, so a hash is kept
    assert gallery.external_id == stable_id("partner", "partner-test", "si-1@example.test")
    assert gallery.fields["start"] == datetime(2026, 12, 11, 17, 0, tzinfo=timezone.utc)
    assert gallery.fields["end"] == datetime(2026, 12, 11, 20, 0, tzinfo=timezone.utc)
    assert gallery.fields["venue_name"] == "Sample Gallery"
    assert gallery.fields["address"] == "Sample Gallery, Gallery Road 7, Nairobi"
    assert gallery.fields["ticket_url"] == "https://tickets.example.test/gallery"
    assert gallery.fields["organiser"] == "Sample Gallery Foundation"
    assert gallery.evidence["title"] == "ics:SUMMARY"
    assert gallery.licence == "partner-feed-sample"


# ---------------------------------------------------------------- trust and credit


@pytest.mark.parametrize("fmt", FORMATS)
def test_trust_and_credit(fmt, now):
    settings, partner, count, _ = FORMATS[fmt]
    _, items = run(PARTNER / settings, now)
    assert len(items) == count
    for item in items:
        assert item.source_type == SourceType.PARTNER_FEED
        assert BASE_RELIABILITY[item.source_type] == 1.0
        assert item.fields["credit"] == f"via {partner}"
        assert item.fields["partner"] == partner
        assert item.source == "partner-test"
        assert item.fetched_at == now


def test_source_type_is_partner_feed_even_if_config_says_otherwise(now):
    src = replace(source(PARTNER / "sample-csv-settings.json"), source_type=SourceType.CALENDAR_FEED)
    items = PartnerFeedAdapter(src, fixture_ctx(now)).fetch()
    assert items and all(i.source_type == SourceType.PARTNER_FEED for i in items)


# ---------------------------------------------------------------- broken rows


@pytest.mark.parametrize("fmt", FORMATS)
def test_broken_row_reported_and_skipped(fmt, now):
    settings, _, count, bad_id = FORMATS[fmt]
    adapter, items = run(PARTNER / settings, now)
    assert len(items) == count  # the other rows still load
    assert len(adapter.errors) == 1
    assert "skipped" in adapter.errors[0]
    if fmt != "ical":
        assert "row 3" in adapter.errors[0]  # the third data row
    else:
        assert bad_id in adapter.errors[0]
    assert all(bad_id not in (i.external_id or "") for i in items)


def test_broken_rows_do_not_stop_collect(now):
    ctx = fixture_ctx(now)
    result = PartnerFeedAdapter(source(PARTNER / "sample-json-settings.json"), ctx).collect()
    assert len(result.items) == 3
    assert len(result.errors) == 1


def test_unsafe_link_skips_the_row(tmp_path, now):
    settings = json.loads((PARTNER / "sample-json-settings.json").read_text())
    feed = {"data": {"events": [
        {"id": "x1", "name": "WhatsApp Only", "starts_at": "2026-12-12T19:00:00+03:00", "tickets": "https://wa.me/254700000000"},
        {"id": "x2", "name": "Fine Event", "starts_at": "2026-12-12T19:00:00+03:00"},
    ]}}
    (tmp_path / "feed.json").write_text(json.dumps(feed))
    settings["location"] = "feed.json"
    (tmp_path / "s.json").write_text(json.dumps(settings))
    adapter, items = run(tmp_path / "s.json", now)
    assert [i.fields["title"] for i in items] == ["Fine Event"]
    assert len(adapter.errors) == 1


# ---------------------------------------------------------------- bad settings


def write_settings(tmp_path, **changes):
    data = json.loads((PARTNER / "sample-json-settings.json").read_text())
    data["location"] = str(PARTNER / "sample-events.json")
    data.update(changes)
    data = {k: v for k, v in data.items() if v is not None}
    path = tmp_path / "settings.json"
    path.write_text(json.dumps(data))
    return path


def one_clear_error(adapter, items, needle):
    assert items == []
    assert len(adapter.errors) == 1
    assert needle in adapter.errors[0]
    assert adapter.errors[0].startswith("partner-test:")


def test_missing_settings_file(tmp_path, now):
    adapter, items = run(tmp_path / "nope.json", now)
    one_clear_error(adapter, items, "settings file not found")


def test_no_settings_option(now):
    src = SourceConfig(id="partner-test", adapter="partner", source_type=SourceType.PARTNER_FEED, licence="x")
    adapter = PartnerFeedAdapter(src, fixture_ctx(now))
    one_clear_error(adapter, adapter.fetch(), "no `settings` option")


def test_settings_not_json(tmp_path, now):
    path = tmp_path / "settings.json"
    path.write_text("{ not json")
    adapter, items = run(path, now)
    one_clear_error(adapter, items, "cannot be read as JSON")


@pytest.mark.parametrize(
    "changes, needle",
    [
        ({"partner": None}, "`partner`"),
        ({"format": "xml"}, "`format`"),
        ({"format": None}, "`format`"),
        ({"location": None}, "`location`"),
        ({"kind": "sandwich"}, "`kind`"),
        ({"fields": None}, "`fields`"),
        ({"fields": {"title": "name"}}, "must map start"),
        ({"fields": {"title": "name", "start": "starts_at", "contact_phone": "contact_phone"}}, "unknown field"),
    ],
)
def test_invalid_settings(tmp_path, now, changes, needle):
    adapter, items = run(write_settings(tmp_path, **changes), now)
    one_clear_error(adapter, items, needle)


def test_feed_file_missing(tmp_path, now):
    adapter, items = run(write_settings(tmp_path, location="gone.json"), now)
    one_clear_error(adapter, items, "feed file not found")


def test_wrong_records_path(tmp_path, now):
    adapter, items = run(write_settings(tmp_path, records_path="data.nothing"), now)
    one_clear_error(adapter, items, "records_path")


def test_feed_not_ical(tmp_path, now):
    (tmp_path / "f.ics").write_text("hello")
    path = write_settings(tmp_path, format="ical", location=str(tmp_path / "f.ics"))
    adapter, items = run(path, now)
    one_clear_error(adapter, items, "not iCal")


# ---------------------------------------------------------------- registry and network


def test_registered():
    assert REGISTRY["partner"] is PartnerFeedAdapter


class StubFetcher:
    def __init__(self, body: str):
        self.body, self.asked = body, []

    def get(self, url: str) -> Response:
        self.asked.append(url)
        return Response(url=url, status=200, text=self.body)


class NoNetwork:
    def get(self, url: str):  # pragma: no cover (must never be reached)
        raise AssertionError(f"network used: {url}")


def test_url_location_goes_through_the_fetcher(tmp_path, now):
    stub = StubFetcher((PARTNER / "sample-events.csv").read_text())
    ctx = replace(fixture_ctx(now), fetcher=stub)
    settings = json.loads((PARTNER / "sample-csv-settings.json").read_text())
    settings["location"] = "https://feeds.example.test/events.csv"
    (tmp_path / "s.json").write_text(json.dumps(settings))
    adapter, items = run(tmp_path / "s.json", now, ctx)
    assert stub.asked == ["https://feeds.example.test/events.csv"]
    assert len(items) == 3
    assert items[0].url == "https://feeds.example.test/events.csv"


def test_file_feeds_never_touch_the_network(now):
    ctx = replace(fixture_ctx(now), fetcher=NoNetwork())
    for settings, *_ in FORMATS.values():
        run(PARTNER / settings, now, ctx)


# ---------------------------------------------------------------- privacy


@pytest.mark.parametrize("fmt", FORMATS)
def test_personal_details_not_carried(fmt, now):
    settings, *_ = FORMATS[fmt]
    _, items = run(PARTNER / settings, now)
    blob = repr([(i.fields, i.evidence, i.flags, i.url, i.external_id) for i in items])
    for secret in ("Jane Sample", "Mary Person", "Peter Example", "Ann Example", "Sam Example", "John Person",
                   "0700 000 000", "0711 111 111", "+254 722 222 222", "0733 333 333", "+254 744 444 444", "0755 555 555", "+254 766 666 666",
                   "@example.test", "private tour"):
        assert secret not in blob, secret
    for item in items:
        assert not any(k.startswith("contact") or k == "_text" for k in item.fields)


def test_json_address_phone_is_scrubbed(now):
    _, items = run(PARTNER / "sample-json-settings.json", now)
    assert by_title(items)["Rooftop Jazz Night"].fields["address"] == "Sample Road 1, Nairobi (call [phone removed])"


def test_person_organiser_is_dropped_business_kept(now):
    _, json_items = run(PARTNER / "sample-json-settings.json", now)
    assert "organiser" not in by_title(json_items)["Sunday Market"].fields  # "Mary Person"
    assert by_title(json_items)["Pottery Workshop"].fields["organiser"] == "Clay Studio Collective"
    _, ics_items = run(PARTNER / "sample-ical-settings.json", now)
    assert "organiser" not in by_title(ics_items)["Poetry Evening"].fields  # "John Person"
    assert by_title(ics_items)["Night Run Club"].fields["organiser"] == "Night Run Club Kenya"


def test_ical_description_is_not_kept(now):
    _, items = run(PARTNER / "sample-ical-settings.json", now)
    assert all("_text" not in i.fields for i in items)


# ---------------------------------------------------------------- review round 1


ROUND1_ROWS = [
    ("k1", "Kids Christmas Party", "2026-12-20T10:00:00+03:00", "aimed_at_children"),
    ("p1", "Private party, DM for location", "2026-12-20T20:00:00+03:00", "looks_private"),
    ("m1", "Braai night, send money to 0700 000 000 to book", "2026-12-21T19:00:00+03:00", "personal_mpesa"),
]


def feed_with_rows(tmp_path, fmt):
    settings = json.loads((PARTNER / f"sample-{fmt}-settings.json").read_text())
    if fmt == "json":
        feed = {"data": {"events": [{"id": i, "name": t, "starts_at": s} for i, t, s, _ in ROUND1_ROWS]}}
        (tmp_path / "feed.json").write_text(json.dumps(feed))
        settings["location"] = "feed.json"
    else:
        lines = ["event_id,title,start"] + [f'{i},"{t}",{s}' for i, t, s, _ in ROUND1_ROWS]
        (tmp_path / "feed.csv").write_text("\n".join(lines) + "\n")
        settings["location"] = "feed.csv"
        settings["fields"] = {"external_id": "event_id", "title": "title", "start": "start"}
    (tmp_path / "s.json").write_text(json.dumps(settings))
    return tmp_path / "s.json"


@pytest.mark.parametrize("fmt", ["json", "csv"])
def test_rows_get_the_always_human_flags(tmp_path, fmt, now):
    _, items = run(feed_with_rows(tmp_path, fmt), now)
    flags = {i.fields["title"]: i.flags for i in items}
    assert len(flags) == len(ROUND1_ROWS)
    for _, title, _, flag in ROUND1_ROWS:
        kept = next(t for t in flags if t.split(",")[0] == title.split(",")[0])
        assert flag in flags[kept], (fmt, title)
        assert "0700 000 000" not in kept


@pytest.mark.parametrize("fmt", FORMATS)
def test_credit_survives_normalise(fmt, now):
    from discovery.normalise import normalise

    settings, partner, *_ = FORMATS[fmt]
    _, items = run(PARTNER / settings, now)
    city = fixture_ctx(now).city
    for item in items:
        assert normalise(item, city).evidence["credit"] == f"via {partner}"


def test_non_finite_numbers_and_email_ids(tmp_path, now):
    settings = json.loads((PARTNER / "sample-json-settings.json").read_text())
    settings["fields"]["lat"] = "lat"
    feed = {"data": {"events": [
        {"id": "x1", "name": "Not A Number", "starts_at": "2026-12-12T19:00:00+03:00", "lat": "nan"},
        {"id": "someone@example.test", "name": "Email Id", "starts_at": "2026-12-12T19:00:00+03:00"},
    ]}}
    (tmp_path / "feed.json").write_text(json.dumps(feed))
    settings["location"] = "feed.json"
    (tmp_path / "s.json").write_text(json.dumps(settings))
    adapter, items = run(tmp_path / "s.json", now)
    assert [i.fields["title"] for i in items] == ["Email Id"]
    assert "@" not in items[0].external_id
    assert len(adapter.errors) == 1
