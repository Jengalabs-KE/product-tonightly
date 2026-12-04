"""Partner feed adapter (pex18): three made-up feeds (JSON, CSV, iCal), the credit, trust and broken rows.

Everything reads local sample files under tests/fixtures/partner/. The suite's network guard is on.
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from helpers import fixture_ctx

from discovery.adapters import REGISTRY
from discovery.adapters.partner import PartnerAdapter, PartnerSettingsError, load_settings
from discovery.config import SourceConfig
from discovery.models import BASE_RELIABILITY, ItemKind, SourceType
from discovery.normalise import normalise_event

FX = Path(__file__).parent / "fixtures" / "partner"


def source(settings: str, sid: str, source_type: SourceType = SourceType.PARTNER_FEED, **opts) -> SourceConfig:
    return SourceConfig(
        id=sid, adapter="partner", source_type=source_type, licence="partner-written-yes",
        options={"settings": settings, **opts},
    )


def run(src: SourceConfig, ctx):
    return PartnerAdapter(src, ctx).collect()


@pytest.fixture
def ctx(now):
    c = fixture_ctx(now)
    c.data_dir = FX  # settings paths are read from the sample folder
    return c


def by_title(items):
    return {i.fields["title"]: i for i in items}


# ---------------------------------------------------------------- the three feeds


def test_json_feed_loads_with_the_right_fields(ctx, now):
    res = run(source("rooftop.settings.json", "partner:rooftop"), ctx)
    items = by_title(res.items)
    assert set(items) == {"Sunset Sessions", "Quiz Wednesday", "Midnight Rooftop Party"}
    sunset = items["Sunset Sessions"]
    assert sunset.kind == ItemKind.EVENT
    assert sunset.source == "partner:rooftop"
    assert sunset.external_id == "sky-001"
    assert sunset.licence == "partner-written-yes"
    assert sunset.fetched_at == now
    assert sunset.url == "partner:skyline-rooftop-example"
    assert sunset.fields["start"].isoformat() == "2026-12-05T17:00:00+03:00"
    assert sunset.fields["end"].isoformat() == "2026-12-05T22:00:00+03:00"
    assert sunset.fields["venue_name"] == "Skyline Rooftop Example"
    assert sunset.fields["address"] == "Example Tower, Westlands, Nairobi"
    assert sunset.fields["ticket_url"] == "https://tickets.skyline.example/sunset-sessions"
    assert sunset.fields["price_text"] == "KES 1,500"
    assert sunset.fields["location_hidden"] is False
    # a time with no zone uses the city's zone
    quiz = items["Quiz Wednesday"]
    assert quiz.fields["start"].isoformat() == "2026-12-09T19:30:00+03:00"
    assert quiz.fields["end"] is None
    # the description is read once for flags and never stored
    party = items["Midnight Rooftop Party"]
    assert "adult" in party.flags
    # (the text sits in `_text` for the cleaner, as in the other feeds; it is not kept on the Event)
    assert "Doors at ten" not in repr({k: v for k, v in party.fields.items() if k != "_text"})
    assert "Doors at ten" not in repr(normalise_event(party, ctx.city))


def test_csv_feed_loads_with_the_right_fields(ctx, now):
    res = run(source("brewhouse.settings.json", "partner:brewhouse"), ctx)
    items = by_title(res.items)
    assert set(items) == {"Craft Beer Tasting", "Open Mic Night", "Oktoberfest Weekend"}
    tasting = items["Craft Beer Tasting"]
    assert tasting.external_id == "bh-1"
    assert tasting.fields["start"].isoformat() == "2026-12-06T16:00:00+03:00"
    assert tasting.fields["end"].isoformat() == "2026-12-06T19:00:00+03:00"
    assert tasting.fields["venue_name"] == "Brewhouse Example"
    assert tasting.fields["address"] == "Sample Road, Kilimani, Nairobi"  # a quoted comma stays in one column
    assert tasting.fields["ticket_url"] == "https://brewhouse.example/tasting"
    assert tasting.fetched_at == now
    assert tasting.url == "partner:brewhouse-example"
    assert "Flights of six beers" not in repr(tasting.fields)  # unmapped columns are never read


def test_ical_feed_loads_with_the_right_fields(ctx, now):
    res = run(source("gallery.settings.json", "partner:gallery"), ctx)
    items = by_title(res.items)
    assert set(items) == {"Opening Night: Colours of the Rift", "Sculpture Workshop", "Gallery Late: Open Studios"}
    opening = items["Opening Night: Colours of the Rift"]
    assert opening.external_id == "gal-001@gallery.example"
    assert opening.licence == "partner-written-yes"
    assert opening.fetched_at == now
    assert opening.fields["start"].isoformat() == "2026-12-04T18:00:00+03:00"
    assert opening.fields["end"].isoformat() == "2026-12-04T21:00:00+03:00"
    assert opening.fields["venue_name"] == "Riverside Gallery Example"
    assert opening.fields["ticket_url"] == "https://gallery.example/events/opening-night"
    assert items["Sculpture Workshop"].fields["start"].isoformat() == "2026-12-07T09:00:00+00:00"
    late = items["Gallery Late: Open Studios"]
    assert late.fields["all_day"] is True and late.fields["start"].isoformat() == "2026-12-13T00:00:00+03:00"
    assert "Wine and canapes" not in repr(normalise_event(opening, ctx.city))


def test_ical_uses_the_shared_parser_not_a_second_one():
    import discovery.adapters.partner as partner
    from discovery.adapters import feeds
    assert partner.parse_ics is feeds.parse_ics and partner.FeedAdapter is feeds.FeedAdapter


# ---------------------------------------------------------------- credit and trust


@pytest.mark.parametrize("settings, sid, partner_name", [
    ("rooftop.settings.json", "partner:rooftop", "Skyline Rooftop Example"),
    ("brewhouse.settings.json", "partner:brewhouse", "Brewhouse Example"),
    ("gallery.settings.json", "partner:gallery", "Riverside Gallery Example"),
])
def test_every_item_carries_the_credit_and_partner_trust(ctx, settings, sid, partner_name):
    res = run(source(settings, sid), ctx)
    assert len(res.items) == 3
    for item in res.items:
        assert item.fields["credit"] == f"via {partner_name}"
        assert item.evidence["credit"] == f"via {partner_name}"
        assert item.source_type == SourceType.PARTNER_FEED
        assert BASE_RELIABILITY[item.source_type] == 1.0
        assert item.licence == "partner-written-yes"


def test_the_credit_reaches_the_cleaned_event_through_evidence(ctx):
    res = run(source("rooftop.settings.json", "partner:rooftop"), ctx)
    ev = normalise_event(res.items[0], ctx.city)
    assert ev.evidence["credit"] == "via Skyline Rooftop Example"
    assert ev.sources[0].source_type == SourceType.PARTNER_FEED and ev.sources[0].reliability == 1.0


@pytest.mark.parametrize("wrong", [SourceType.CALENDAR_FEED, SourceType.CLAIMED_VENUE, SourceType.VENDOR, SourceType.USER_SUBMISSION])
def test_a_partner_source_with_another_type_is_refused(ctx, wrong):
    res = run(source("rooftop.settings.json", "partner:rooftop", source_type=wrong), ctx)
    assert res.items == []
    assert len(res.errors) == 1 and "partner_feed" in res.errors[0] and str(wrong) in res.errors[0]


# ---------------------------------------------------------------- broken rows


def test_json_broken_rows_are_reported_with_their_number_and_skipped(ctx):
    res = run(source("rooftop.settings.json", "partner:rooftop"), ctx)
    assert len(res.items) == 3  # the good rows still load
    text = "\n".join(res.errors)
    assert "row 3: no title" in text
    assert "row 4" in text and "cannot read the time" in text
    assert "row 5: not a record" in text
    assert len(res.errors) == 3  # the past event (row 6) is left out quietly, not reported
    assert all(e.startswith("partner:rooftop: ") for e in res.errors)


def test_csv_broken_rows_are_reported_with_their_number_and_skipped(ctx):
    res = run(source("brewhouse.settings.json", "partner:brewhouse"), ctx)
    assert len(res.items) == 3
    text = "\n".join(res.errors)
    assert "row 3: has 3 columns, the header has 8" in text
    assert "row 4 (No Start Time): no start time" in text
    assert len(res.errors) == 2


def test_ical_broken_vevents_are_reported_with_their_number_and_skipped(ctx):
    res = run(source("gallery.settings.json", "partner:gallery"), ctx)
    assert len(res.items) == 3
    text = "\n".join(res.errors)
    assert "row 3: no title" in text
    assert "row 5: cannot read the start time 'soon'" in text
    assert len(res.errors) == 2  # the past VEVENT (row 4) is left out quietly


def test_an_unclosed_vevent_is_reported_and_the_rest_load(ctx, tmp_path):
    feed = (
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Never closed\nDTSTART:20261210T100000Z\n"
        "BEGIN:VEVENT\nUID:b\nSUMMARY:Closed\nDTSTART:20261211T100000Z\nEND:VEVENT\nEND:VCALENDAR\n"
    )
    ctx.data_dir = tmp_path
    (tmp_path / "f.ics").write_text(feed)
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "ical", "feed": "f.ics"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert [i.fields["title"] for i in res.items] == ["Closed"]
    assert any("row 1: VEVENT is not closed" in e for e in res.errors)


def test_a_duplicate_id_and_a_bad_end_are_reported(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps([
        {"id": "x", "title": "One", "start": "2026-12-10T10:00:00", "end": "late"},
        {"id": "x", "title": "Two", "start": "2026-12-11T10:00:00"},
    ]))
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "json", "feed": "f.json"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert [i.fields["title"] for i in res.items] == ["One"]
    assert res.items[0].fields["end"] is None
    text = "\n".join(res.errors)
    assert "row 1 (One): cannot read the time 'late'; loaded without an end time" in text
    assert "row 2 (Two): id 'x' was already used" in text


def test_ids_are_stable_between_runs_even_with_no_id_column(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps([{"title": "Jazz", "start": "2026-12-10T20:00:00"}]))
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "json", "feed": "f.json"}))
    a = run(source("s.json", "partner:tiny"), ctx).items[0]
    b = run(source("s.json", "partner:tiny"), ctx).items[0]
    assert a.external_id == b.external_id and a.external_id.startswith("partner_")


def test_a_feed_with_a_missing_column_reads_nothing_and_says_which(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.csv").write_text("name,when\nJazz,2026-12-10T20:00:00\n")
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "csv", "feed": "f.csv"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert res.items == [] and "no column 'title'" in res.errors[0]


# ---------------------------------------------------------------- bad or missing settings


def write_settings(tmp_path, data) -> str:
    (tmp_path / "s.json").write_text(data if isinstance(data, str) else json.dumps(data))
    return "s.json"


GOOD = {"partner": "Tiny", "format": "json", "feed": "f.json"}


@pytest.mark.parametrize("settings, why", [
    ("{not json", "not valid JSON"),
    ("[1, 2]", "must be one JSON object"),
    ({**GOOD, "partner": ""}, "no 'partner'"),
    ({k: v for k, v in GOOD.items() if k != "feed"}, "no 'feed'"),
    ({**GOOD, "format": "xml"}, "'format' must be one of"),
    ({**GOOD, "feed": "ftp://x.example/f.json"}, "file or an http(s) address"),
    ({**GOOD, "timezone": "Mars/Base"}, "unknown timezone"),
    ({**GOOD, "feeed": "typo"}, "unknown keys"),
    ({**GOOD, "fields": {"nmae": "x"}}, "unknown field"),
    ({**GOOD, "format": "ical", "fields": {"title": "x"}}, "fixed fields"),
    ({**GOOD, "horizon_days": 0}, "horizon_days"),
])
def test_a_bad_settings_file_gives_an_error_and_no_items(ctx, tmp_path, settings, why):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps([{"title": "Jazz", "start": "2026-12-10T20:00:00"}]))
    res = run(source(write_settings(tmp_path, settings), "partner:tiny"), ctx)
    assert res.items == []
    assert len(res.errors) == 1 and why in res.errors[0] and "nothing read" in res.errors[0]


def test_a_missing_settings_file_gives_an_error_and_no_items(ctx):
    res = run(source("no-such.settings.json", "partner:ghost"), ctx)
    assert res.items == [] and "not found" in res.errors[0]


def test_a_source_with_no_settings_option_gives_an_error_and_no_items(ctx):
    src = SourceConfig(id="partner:none", adapter="partner", source_type=SourceType.PARTNER_FEED, licence="x")
    res = run(src, ctx)
    assert res.items == [] and "no 'settings' file" in res.errors[0]


def test_a_missing_feed_file_gives_an_error_and_no_items(ctx, tmp_path):
    ctx.data_dir = tmp_path
    res = run(source(write_settings(tmp_path, GOOD), "partner:tiny"), ctx)
    assert res.items == [] and "feed file f.json not found" in res.errors[0]


def test_a_feed_that_is_not_the_stated_format_reads_nothing(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text("BEGIN:VCALENDAR\nEND:VCALENDAR\n")
    res = run(source(write_settings(tmp_path, GOOD), "partner:tiny"), ctx)
    assert res.items == [] and "not valid JSON" in res.errors[0]
    (tmp_path / "f.json").write_text("<html></html>")
    res = run(source(write_settings(tmp_path, {**GOOD, "format": "ical"}), "partner:tiny"), ctx)
    assert res.items == [] and "not an iCal file" in res.errors[0]


def test_the_settings_loader_returns_the_credit(ctx):
    s = load_settings(FX / "rooftop.settings.json", ctx.city.tz, "x")
    assert s.credit == "via Skyline Rooftop Example" and s.format == "json" and s.licence == "partner-written-yes"
    with pytest.raises(PartnerSettingsError):
        load_settings(FX / "nope.json", ctx.city.tz, "x")


# ---------------------------------------------------------------- wiring and rules


def test_partner_is_in_the_registry():
    assert REGISTRY["partner"] is PartnerAdapter


def test_a_feed_address_goes_through_the_polite_fetcher_and_a_refused_site_is_not_read(ctx, tmp_path):
    ctx.data_dir = tmp_path
    res = run(source(write_settings(tmp_path, {**GOOD, "feed": "https://www.instagram.com/x/feed.json"}), "partner:tiny"), ctx)
    assert res.items == [] and "never read" in res.errors[0]


def test_a_feed_address_not_in_the_saved_web_is_an_error_not_a_network_call(ctx, tmp_path):
    ctx.data_dir = tmp_path
    res = run(source(write_settings(tmp_path, {**GOOD, "feed": "https://feeds.partner.example/events.json"}), "partner:tiny"), ctx)
    assert res.items == [] and res.errors and "could not be read" in res.errors[0]


def test_a_takedown_still_applies_to_partner_items(ctx, tmp_path):
    ctx.optout.add("venues", "Skyline Rooftop Example")
    res = run(source("rooftop.settings.json", "partner:rooftop"), ctx)
    assert res.items == [] and res.dropped


def test_the_horizon_and_past_rule_are_applied(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps([
        {"title": "Soon", "start": "2026-12-10T20:00:00"},
        {"title": "Far away", "start": "2028-01-10T20:00:00"},
        {"title": "Ended earlier today", "start": "2026-12-03T05:00:00", "end": "2026-12-03T07:00:00"},
        {"title": "Still on", "start": "2026-12-03T05:00:00", "end": "2026-12-03T23:00:00"},
    ]))
    res = run(source(write_settings(tmp_path, GOOD), "partner:tiny"), ctx)
    assert sorted(by_title(res.items)) == ["Soon", "Still on"]
    assert not res.errors


def test_the_partner_timezone_is_used_for_times_with_no_zone(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps([{"title": "Late show", "start": "2026-12-10T20:00:00"}]))
    res = run(source(write_settings(tmp_path, {**GOOD, "timezone": "Europe/London"}), "partner:tiny"), ctx)
    assert res.items[0].fields["start"].isoformat() == "2026-12-10T20:00:00+00:00"


def test_no_test_here_reaches_the_network():
    import socket
    with pytest.raises(Exception):
        socket.create_connection(("feeds.partner.example", 443), timeout=1)
