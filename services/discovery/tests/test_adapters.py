from datetime import datetime, timezone

from discovery.adapters.feeds import expand_rrule, parse_ics, unfold
from discovery.adapters.jsonld import extract_jsonld
from discovery.adapters.poster import PosterReading, validate_reading
from discovery.models import ItemKind, SourceType

from helpers import FIXTURES as FIXTURES_DIR, collect, fixture_ctx


def by_title(items):
    return {i.fields.get("title") or i.fields.get("name"): i for i in items}


def test_every_item_records_source_url_licence_and_time(now):
    ctx = fixture_ctx(now)
    for sid in ("luma:nairobi", "ical:venues", "rss:organisers", "jsonld:seeds", "vendor:apify", "poster:inbox", "submissions:form"):
        res = collect(sid, ctx)
        assert res.items, sid
        for it in res.items:
            assert it.source == sid and it.url and it.licence and it.fetched_at.tzinfo is not None


def test_luma_facts_only_and_link_from_description(now):
    res = collect("luma:nairobi", fixture_ctx(now))
    items = by_title(res.items)
    party = items["Amapiano Rooftop Party"]
    assert party.fields["ticket_url"] == "https://luma.com/fx002"
    assert party.fields["venue_name"] == "Mtaa Social Rooftop"
    assert party.fields["lat"] == -1.2650
    assert party.fields["start"] == datetime(2026, 12, 5, 17, 0, tzinfo=timezone.utc)
    assert "adult" in party.flags
    # online event is marked online; hidden location is marked hidden; past event is dropped
    assert items["Online: Intro to Startup Finance"].fields["online"] is True
    assert items["Secret Supper Club"].fields["location_hidden"] is True
    assert "Last Week's Gallery Opening" not in items
    # recurring event expands into dated instances of one series
    jazz = [i for i in res.items if i.fields["title"] == "Jazz Thursdays"]
    assert len(jazz) == 3 and len({i.fields["series_id"] for i in jazz}) == 1
    assert len({i.external_id for i in jazz}) == 3


def test_ics_parsing_unfold_escape_and_tzid():
    text = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:A\\, B\r\n  continued\r\nDTSTART;TZID=Africa/Nairobi:20261205T200000\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n"
    assert unfold(text)[2].endswith(" continued")
    _, evs = parse_ics(text)
    assert evs[0]["SUMMARY"][0].value == "A\\, B continued"
    assert evs[0]["DTSTART"][0].params["TZID"] == "Africa/Nairobi"


def test_rrule_count_and_window(now):
    start = datetime(2026, 12, 1, 19, 0, tzinfo=now.tzinfo)
    got = expand_rrule(start, "FREQ=WEEKLY;BYDAY=TU,TH;COUNT=4", now, datetime(2027, 1, 31, tzinfo=now.tzinfo))
    # Tue 1 Dec is before `now` (3 Dec) and still counts towards COUNT
    assert [d.day for d in got] == [3, 8, 10]


def test_venue_ical_cancelled_and_rss_event_module(now):
    ctx = fixture_ctx(now)
    venue = by_title(collect("ical:venues", ctx).items)
    assert venue["Throwback Saturday"].fields["ical_status"] == "CANCELLED"
    assert venue["Amapiano Rooftop Party!"].fields["ticket_url"] == "https://tickets.example-ke.test/e/amapiano-rooftop"
    rss = by_title(collect("rss:organisers", ctx).items)
    show = rss["Stand-up Comedy Night: New Voices"]
    assert show.fields["venue_name"] == "The Laugh Room"
    assert "personal_mpesa" not in show.flags  # Paybill is a business route
    assert "date_missing" in rss["Comedy writing workshop (date to be announced)"].flags


def test_jsonld_events_places_robots_block_and_optout(now):
    ctx = fixture_ctx(now)
    res = collect("jsonld:seeds", ctx)
    items = by_title(res.items)
    party = items["Amapiano Rooftop Party"]
    assert party.fields["price_min"] == 1500 and party.fields["price_max"] == 2000
    assert party.fields["organiser"] == "Mtaa Social"
    assert "description" not in party.fields  # facts only
    summit = items["East Africa Fintech Summit 2026"]
    assert summit.fields["organiser"] is None  # a Person organiser is never kept
    assert items["Acoustic Evening at Ngoma"].fields["sold_out"] is True
    jiko = items["Jiko Collective Kitchen"]
    assert jiko.kind == ItemKind.PLACE and jiko.fields["instagram"].endswith("jiko.example")
    errors = " ".join(res.errors)
    assert "robots.txt" in errors  # /account/ disallowed
    assert "bot check" in errors or "captcha" in errors  # guarded.example stopped
    assert "opted out" in errors  # optedout.example never fetched
    log = " ".join(ctx.fetcher.log)
    assert "optedout.example" not in log and "/account/" not in log


def test_extract_jsonld_handles_graph_lists_and_bad_blocks():
    html = '<script type="application/ld+json">[{"@type":"Event","name":"A"}]</script><script type="application/ld+json">{bad</script>'
    assert [n["name"] for n in extract_jsonld(html)] == ["A"]


def test_vendor_strips_reviewer_identity_and_photos(now):
    res = collect("vendor:apify", fixture_ctx(now))
    items = by_title(res.items)
    assert "Beachfront Shack Diani" not in items  # outside the city box
    mtaa = items["Mtaa Social Rooftop"]
    dumped = repr(mtaa.fields)
    assert "Test Reviewer" not in dumped and "reviewer" not in dumped.lower() and "photo" not in dumped.lower()
    assert mtaa.fields["review_excerpts"] == []  # review text switch is off for Nairobi
    assert mtaa.fields["rating"] == 4.4 and mtaa.fields["review_count"] == 1210
    assert mtaa.fields["review_dates"] == ["2026-10-02", "2026-11-20"]
    assert items["Old Mill Grill"].fields["vendor_status"] == "closed"
    assert mtaa.source_type == SourceType.VENDOR and "bulk_base_load" in mtaa.flags


def test_vendor_review_text_switch_on_keeps_short_anonymous_excerpts(now):
    res = collect("vendor:apify", fixture_ctx(now, vendor_review_text=True))
    mtaa = by_title(res.items)["Mtaa Social Rooftop"]
    ex = mtaa.fields["review_excerpts"]
    assert 0 < len(ex) <= 5 and all(len(e["text"]) <= 300 for e in ex)
    assert all(e["author"] == "A Google Maps reviewer" for e in ex)


def test_poster_stub_validates_and_flags(now):
    res = collect("poster:inbox", fixture_ctx(now))
    items = by_title(res.items)
    reggae = items["Reggae Fridays"]
    assert "reader_output_cleaned" in reggae.flags  # the injected key was dropped
    assert "model_disagreed" not in reggae.flags
    bash = items["Mega Beach Bash"]
    assert {"model_disagreed", "personal_mpesa", "date_ambiguous"} <= bash.flags
    assert "0700" not in repr(bash.fields)
    assert reggae.fields["poster_url"] is None and reggae.fields["poster_sha256"]
    assert any("no consent" in e for e in res.errors)


def test_validate_reading_rejects_unknown_and_wrong_types():
    clean, problems = validate_reading(PosterReading(fields={"title": "X", "start": 5, "evil": "do it"}, confidence=0.9, model="t"))
    assert clean == {"title": "X"} and len(problems) == 2


def test_submissions_roles_phones_and_consent(now):
    res = collect("submissions:form", fixture_ctx(now))
    items = by_title(res.items)
    chef = items["Chef's Table: Coastal Swahili Menu"]
    assert chef.source_type == SourceType.CLAIMED_VENUE
    assert "0711" not in repr(chef.fields) and "0722" not in repr(chef.fields)
    opening = items["Kahawa Corner Westlands"]
    assert opening.kind == ItemKind.VENUE_CHANGE and "phone" not in opening.fields  # user-sent phone dropped
    assert "Should not appear" not in items
    assert "aimed_at_children" in items["Kids Art Saturday"].flags


def _ics(*vevents):
    return "BEGIN:VCALENDAR\r\n" + "".join(f"BEGIN:VEVENT\r\n{v}\r\nEND:VEVENT\r\n" for v in vevents) + "END:VCALENDAR\r\n"


def test_moved_instances_keep_their_own_ids_and_series(now):
    from discovery.adapters.feeds import FeedAdapter
    c = fixture_ctx(now)
    a = FeedAdapter(c.city.source("ical:venues"), c)
    text = _ics(
        "UID:s1\r\nSUMMARY:Quiz night\r\nDTSTART;TZID=Africa/Nairobi:20261203T190000\r\nDTEND;TZID=Africa/Nairobi:20261203T210000\r\nRRULE:FREQ=WEEKLY;COUNT=6",
        "UID:s1\r\nRECURRENCE-ID;TZID=Africa/Nairobi:20261210T190000\r\nSUMMARY:Quiz night\r\nDTSTART;TZID=Africa/Nairobi:20261211T190000",
        "UID:s1\r\nRECURRENCE-ID;TZID=Africa/Nairobi:20261217T190000\r\nSUMMARY:Quiz night\r\nDTSTART;TZID=Africa/Nairobi:20261218T190000",
    )
    items = a.from_ics("https://x.test/c.ics", text)
    ids = [i.external_id for i in items]
    assert len(ids) == len(set(ids)) == 6
    assert {i.fields["series_id"] for i in items} == {"s1"}
    dates = sorted(i.fields["start"].strftime("%m-%d") for i in items)
    assert dates == ["01-07", "12-03", "12-11", "12-18", "12-24", "12-31"]  # 10 and 17 Dec moved to 11 and 18


def test_unsupported_rule_is_flagged_not_guessed(now):
    from discovery.adapters.feeds import FeedAdapter
    c = fixture_ctx(now)
    a = FeedAdapter(c.city.source("ical:venues"), c)
    items = a.from_ics("https://x.test/c.ics", _ics(
        "UID:m1\r\nSUMMARY:First Friday\r\nDTSTART;TZID=Africa/Nairobi:20261204T190000\r\nRRULE:FREQ=MONTHLY;BYDAY=1FR"))
    assert len(items) == 1 and "recurrence_unsupported" in items[0].flags
    assert a.errors


def test_long_running_daily_series_still_expands(now):
    start = datetime(2018, 1, 1, 7, 0, tzinfo=now.tzinfo)
    got = expand_rrule(start, "FREQ=DAILY", now, now + __import__("datetime").timedelta(days=5))
    assert len(got) == 5 and got[0].date() == now.date() + __import__("datetime").timedelta(days=1)
    counted = expand_rrule(start, "FREQ=DAILY;COUNT=3000", now, now + __import__("datetime").timedelta(days=5))
    # 1 Jan 2018 + 2999 days = 17 Mar 2026, so this series has ended
    assert counted == []


def test_bad_files_do_not_stop_the_run(now, tmp_path):
    import json
    import shutil
    from discovery.adapters import REGISTRY
    root = tmp_path / "fx"
    shutil.copytree(FIXTURES_DIR, root)
    (root / "inbox/submissions/zz-bad.json").write_text("{not json")
    (root / "vendor/apify-nairobi.json").write_text(json.dumps([{"title": "X", "location": "oops"}, "junk"]))
    c = fixture_ctx(now)
    c.data_dir = root
    for sid in ("submissions:form", "vendor:apify"):
        src = c.city.source(sid)
        res = REGISTRY[src.adapter](src, c).collect()
        assert res.errors
    assert collect("submissions:form", c).items  # the good files still come through
