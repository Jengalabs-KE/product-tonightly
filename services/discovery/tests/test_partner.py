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


def no_id_feed(ctx, tmp_path, rows):
    ctx.data_dir = tmp_path
    (tmp_path / "f.json").write_text(json.dumps(rows))
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "json", "feed": "f.json"}))
    return run(source("s.json", "partner:tiny"), ctx)


@pytest.mark.parametrize("first, second", [
    ({"venue": "Branch One Example"}, {"venue": "Branch Two Example"}),
    ({"venue": "Brew Example", "address": "Sample Road"}, {"venue": "Brew Example", "address": "Other Street"}),
    ({"address": "Sample Road"}, {"address": "Other Street"}),
])
def test_same_title_and_time_at_two_venues_stay_two_events_with_no_id_column(ctx, tmp_path, first, second):
    base = {"title": "Quiz Night", "start": "2026-12-10T20:00:00"}
    res = no_id_feed(ctx, tmp_path, [{**base, **first}, {**base, **second}])
    assert len(res.items) == 2 and res.items[0].external_id != res.items[1].external_id
    assert res.errors == []


def test_the_made_id_ignores_case_and_spacing_of_the_venue(ctx, tmp_path):
    base = {"title": "Quiz Night", "start": "2026-12-10T20:00:00"}
    a = no_id_feed(ctx, tmp_path, [{**base, "venue": "Brew Example", "address": "Sample Road"}]).items[0]
    b = no_id_feed(ctx, tmp_path, [{**base, "venue": " brew  EXAMPLE", "address": "sample road "}]).items[0]
    assert a.external_id == b.external_id


def test_same_title_and_time_at_two_venues_stay_two_events_in_an_ical_feed_with_no_uid(ctx, tmp_path):
    ctx.data_dir = tmp_path

    def ev(location):
        return f"BEGIN:VEVENT\r\nSUMMARY:Quiz Night\r\nDTSTART:20261210T170000Z\r\nLOCATION:{location}\r\nEND:VEVENT\r\n"

    text = "BEGIN:VCALENDAR\r\n" + ev("Branch One Example") + ev("Branch Two Example") + ev("Branch Two Example")
    (tmp_path / "f.ics").write_text(text + "END:VCALENDAR\r\n")
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "ical", "feed": "f.ics"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert [i.fields["venue_name"] for i in res.items] == ["Branch One Example", "Branch Two Example"]
    assert res.items[0].external_id != res.items[1].external_id
    assert any("row 3:" in e and "already used by an earlier row" in e for e in res.errors)


def test_a_line_break_in_a_one_line_field_is_refused_and_reported(ctx, tmp_path):
    ctx.data_dir = tmp_path
    (tmp_path / "f.csv").write_text(
        'title,start,venue,description\n'
        '"Opened here,2026-12-10T20:00:00,A,x\n'
        'Lost,2026-12-11T20:00:00,B,y\n'
        'closed here",2026-12-12T20:00:00,C,z\n'
        'Fine,2026-12-13T20:00:00,D,"two\nlines are fine here"\n'
    )
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "csv", "feed": "f.csv"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert [i.fields["title"] for i in res.items] == ["Fine"]
    assert any("row 1: the title holds a line break" in e for e in res.errors)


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


# ---------------------------------------------------------------- review round 1 fixes


def _tiny(ctx, tmp_path, fmt, feed_name, body, **extra):
    ctx.data_dir = tmp_path
    (tmp_path / feed_name).write_text(body, encoding="utf-8")
    write_settings(tmp_path, {"partner": "Tiny", "format": fmt, "feed": feed_name, **extra})
    return run(source("s.json", "partner:tiny"), ctx)


ONE_EVENT = json.dumps([{"title": "Read from outside", "start": "2026-12-10T20:00:00"}])


def test_a_feed_that_is_an_absolute_path_is_refused(ctx, tmp_path):
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "x.json").write_text(ONE_EVENT)
    inside = tmp_path / "inside"
    inside.mkdir()
    ctx.data_dir = inside
    write_settings(inside, {**GOOD, "feed": str(outside / "x.json")})
    res = run(source("s.json", "partner:tiny"), ctx)
    assert res.items == [] and "must sit next to the settings file" in res.errors[0]


def test_a_feed_that_climbs_out_with_dots_is_refused(ctx, tmp_path):
    (tmp_path / "x.json").write_text(ONE_EVENT)
    inside = tmp_path / "inside"
    inside.mkdir()
    ctx.data_dir = inside
    write_settings(inside, {**GOOD, "feed": "../x.json"})
    res = run(source("s.json", "partner:tiny"), ctx)
    assert res.items == [] and "must sit next to the settings file" in res.errors[0]


def test_a_feed_that_is_a_symlink_out_is_refused(ctx, tmp_path):
    (tmp_path / "x.json").write_text(ONE_EVENT)
    inside = tmp_path / "inside"
    inside.mkdir()
    (inside / "f.json").symlink_to(tmp_path / "x.json")
    ctx.data_dir = inside
    write_settings(inside, GOOD)
    res = run(source("s.json", "partner:tiny"), ctx)
    assert res.items == [] and "must sit next to the settings file" in res.errors[0]


def test_a_plain_file_beside_the_settings_file_still_loads(ctx, tmp_path):
    res = _tiny(ctx, tmp_path, "json", "f.json", ONE_EVENT)
    assert [i.fields["title"] for i in res.items] == ["Read from outside"] and not res.errors


CSV_HEAD = "title,start,description\n"


def test_an_unclosed_quote_loses_only_its_own_row_and_is_reported(ctx, tmp_path):
    body = CSV_HEAD + 'One,2026-12-10T10:00:00,a\n"Two,2026-12-10T11:00:00,b\nThree,2026-12-10T12:00:00,c\nFour,2026-12-10T13:00:00,d\n'
    res = _tiny(ctx, tmp_path, "csv", "f.csv", body)
    assert sorted(by_title(res.items)) == ["Four", "One", "Three"]
    assert len(res.errors) == 1 and "row 2: malformed record (unclosed quote); skipped" in res.errors[0]


def _row(t, h):
    return f"{t},2026-12-10T{h}:00:00,x\n"


def test_two_unclosed_quotes_apart_lose_only_their_own_rows_and_say_so(ctx, tmp_path):
    body = CSV_HEAD + _row("A", 10) + '"Bad1,2026-12-10T11:00:00,x\n' + _row("B", 12) + '"Bad2,2026-12-10T13:00:00,x\n' + _row("C", 14) + _row("D", 15) + ",,\n" + "NoStart,,x\n"
    res = _tiny(ctx, tmp_path, "csv", "f.csv", body)
    assert sorted(by_title(res.items)) == ["A", "B", "C", "D"]
    assert len(res.errors) == 3
    assert "row 2: malformed record" in res.errors[0]
    assert "row 4: malformed record" in res.errors[1]
    assert "row 7 (NoStart)" in res.errors[2]  # a later bad row keeps its true number


def test_two_unclosed_quotes_next_to_each_other_are_both_reported(ctx, tmp_path):
    body = CSV_HEAD + _row("A", 10) + '"Bad1,2026-12-10T11:00:00,x\n"Bad2,2026-12-10T12:00:00,x\n' + _row("C", 14) + "NoStart,,x\n"
    res = _tiny(ctx, tmp_path, "csv", "f.csv", body)
    assert sorted(by_title(res.items)) == ["A", "C"]
    assert len(res.errors) == 3
    assert "row 2: malformed record" in res.errors[0]
    assert "row 3: malformed record" in res.errors[1]
    assert "row 5 (NoStart)" in res.errors[2]


def test_a_valid_quoted_field_over_two_lines_still_loads(ctx, tmp_path):
    body = CSV_HEAD + 'One,2026-12-10T10:00:00,"line one\nline two, with a comma"\nTwo,2026-12-10T11:00:00,"say ""hi"""\n'
    res = _tiny(ctx, tmp_path, "csv", "f.csv", body)
    assert sorted(by_title(res.items)) == ["One", "Two"] and not res.errors


def test_a_duplicate_ical_uid_is_reported_and_skipped(ctx, tmp_path):
    ev = "BEGIN:VEVENT\nUID:same@x\nSUMMARY:{}\nDTSTART:20261210T100000Z\nEND:VEVENT\n"
    body = "BEGIN:VCALENDAR\n" + ev.format("First") + ev.format("Second") + "END:VCALENDAR\n"
    res = _tiny(ctx, tmp_path, "ical", "f.ics", body)
    assert [i.fields["title"] for i in res.items] == ["First"]
    assert any("row 2: id 'same@x' was already used" in e for e in res.errors)


def test_an_all_day_row_with_no_end_is_still_on_today(ctx, tmp_path):
    body = json.dumps([
        {"title": "Market today", "start": "2026-12-03"},
        {"title": "Market yesterday", "start": "2026-12-02"},
    ])
    res = _tiny(ctx, tmp_path, "json", "f.json", body)
    assert [i.fields["title"] for i in res.items] == ["Market today"]


def test_a_folded_begin_vevent_line_does_not_start_a_vevent(ctx, tmp_path):
    body = (
        "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:a\nSUMMARY:Real\nDTSTART:20261210T100000Z\n"
        "DESCRIPTION:x\n BEGIN:VEVENT\nEND:VEVENT\nEND:VCALENDAR\n"
    )
    res = _tiny(ctx, tmp_path, "ical", "f.ics", body)
    assert [i.fields["title"] for i in res.items] == ["Real"]
    assert not res.errors


def test_a_feed_fetched_with_a_byte_order_mark_is_read(ctx, tmp_path):
    ctx.data_dir = tmp_path
    adapter = PartnerAdapter(source(write_settings(tmp_path, GOOD), "partner:tiny"), ctx)
    s = load_settings(tmp_path / "s.json", ctx.city.tz, "x")
    items = adapter._parse(s, "https://feeds.partner.example/e.json", "﻿" + ONE_EVENT)
    assert [i.fields["title"] for i in items] == ["Read from outside"]


@pytest.mark.parametrize("lat, lng", [("nan", "36.8"), ("-1.2", "inf"), ("91", "36.8"), ("-1.2", "181")])
def test_bad_coordinates_are_left_out_and_reported(ctx, tmp_path, lat, lng):
    body = CSV_HEAD.strip() + ",lat,lng\nJazz,2026-12-10T10:00:00,x," + lat + "," + lng + "\n"
    res = _tiny(ctx, tmp_path, "csv", "f.csv", body)
    assert res.items[0].fields["lat"] is None and res.items[0].fields["lng"] is None
    assert any("lat/lng" in e for e in res.errors)


def test_good_coordinates_are_kept(ctx, tmp_path):
    body = json.dumps([{"title": "Jazz", "start": "2026-12-10T10:00:00", "lat": -1.29, "lng": 36.82}])
    res = _tiny(ctx, tmp_path, "json", "f.json", body)
    assert (res.items[0].fields["lat"], res.items[0].fields["lng"]) == (-1.29, 36.82)


def test_ids_are_not_booleans_and_whole_floats_match_ints(ctx, tmp_path):
    body = json.dumps([
        {"id": True, "title": "Bool", "start": "2026-12-10T10:00:00"},
        {"id": 7.0, "title": "Float", "start": "2026-12-10T11:00:00"},
        {"id": 7, "title": "Int", "start": "2026-12-10T12:00:00"},
    ])
    res = _tiny(ctx, tmp_path, "json", "f.json", body)
    assert [i.fields["title"] for i in res.items] == ["Float"] and res.items[0].external_id == "7"
    text = "\n".join(res.errors)
    assert "row 1 (Bool): id must be text or a number" in text
    assert "row 3 (Int): id '7' was already used" in text


def test_no_test_here_reaches_the_network():
    import socket
    with pytest.raises(Exception):
        socket.create_connection(("feeds.partner.example", 443), timeout=1)


def test_the_same_moment_written_two_ways_makes_the_same_id(ctx, tmp_path):
    rows = [{"title": "Quiz", "start": s} for s in ("2026-12-09T16:00:00Z", "2026-12-09T19:00:00+03:00")]
    res = no_id_feed(ctx, tmp_path, rows)
    assert len(res.items) == 1 and "already used" in res.errors[0]


def test_an_ical_field_with_a_line_break_is_skipped_and_reported(ctx, tmp_path):
    events = "".join(f"BEGIN:VEVENT\r\nUID:{u}\r\nSUMMARY:{t}\r\nLOCATION:{v}\r\nDTSTART:20261209T190000\r\nEND:VEVENT\r\n"
                     for u, t, v in (("a", "Quiz", "The\\nBranch"), ("b", "Jazz\\nNight", "Hall"), ("c", "Fine", "Hall")))
    ctx.data_dir = tmp_path
    (tmp_path / "f.ics").write_text(f"BEGIN:VCALENDAR\r\n{events}END:VCALENDAR\r\n", newline="")
    (tmp_path / "s.json").write_text(json.dumps({"partner": "Tiny", "format": "ical", "feed": "f.ics"}))
    res = run(source("s.json", "partner:tiny"), ctx)
    assert [i.fields["title"] for i in res.items] == ["Fine"]
    assert len(res.errors) == 2 and all("line break" in e for e in res.errors)
