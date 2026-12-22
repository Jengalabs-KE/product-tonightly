"""ps206 (plan/19 item 2.6, T51): event sources as plan/18 section 2c allows them today.

Every phone number here is made up.
"""

from __future__ import annotations

import json
import re
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from discovery.adapters import REGISTRY, AdapterContext
from discovery.adapters.poster import PosterAdapter, PosterReading
from discovery.adapters.submissions import SubmissionsAdapter
from discovery.config import load_city
from discovery.dedupe import dedupe
from discovery.event_coverage import NO_AREA, count_events, window
from discovery.fetch import Blocked, PoliteFetcher, fixture_transport
from discovery.models import Decision, Event, EventStatus, SourceLink, SourceType, to_jsonable
from discovery.normalise import normalise
from discovery.optout import OptOutList
from discovery.privacy import asks_personal_mpesa, has_phone, scrub, ticket_link
from discovery.scoring import ScoringContext, decide
from discovery.sites import SiteNotAllowed, check_permissions, check_source, no_parser_site

from helpers import FIXTURES, collect, fixture_ctx

NAIROBI = ZoneInfo("Africa/Nairobi")
ROOT = Path(__file__).resolve().parents[1]
REAL = ROOT / "config" / "cities" / "nairobi.toml"
PERMIT = 'permission = { by = "test fixture", date = "2026-12-01", kept_at = "tests", kind = "site_consent" }'


def _real_with(tmp_path: Path, source_id: str, extra: str) -> Path:
    """The committed config with lines added to one source block (after its id line)."""
    text = REAL.read_text()
    marker = f'id = "{source_id}"\n'
    assert marker in text
    (tmp_path / "cities").mkdir(exist_ok=True)
    (tmp_path / "cities" / "nairobi.toml").write_text(text.replace(marker, marker + extra + "\n", 1))
    return tmp_path


# ------------------------------------------------------------------ 1. the committed config reads no ticket site


def test_the_committed_config_reads_no_ticket_or_listing_site_and_only_luma_s_feed():
    city = load_city("nairobi")
    check_permissions(city)  # everything on that needs a permission has one
    on = city.select("all")
    assert [s.id for s in on if s.adapter in ("ticketing", "luma")] == ["luma:nairobi"]  # DECISIONS #53
    for sid in ("ticketing:ticketsasa", "ticketing:mookh", "ticketing:quicket"):
        src = city.source(sid)
        assert src.enabled is False and "permission" not in src.options
    for sid in ("ical:venues", "rss:organisers"):  # venue feeds: off, and none cleared yet
        src = city.source(sid)
        assert src.enabled is False and src.options.get("cleared") == []
    # Nothing enabled points at a ticket or listing host.
    hosts = ("ticketsasa", "mookh", "quicket", "lu.ma", "luma.com", "madfun", "allevents", "kenyabuzz")
    for s in (x for x in on if x.adapter != "luma"):
        assert not any(h in json.dumps(s.options) for h in hosts), s.id


# ------------------------------------------------------------------ 2. a ticket source needs a recorded permission


@pytest.mark.parametrize("sid", ["ticketing:mookh", "ticketing:ticketsasa", "ticketing:quicket", "luma:nairobi"])
def test_a_ticket_source_or_luma_switched_on_without_a_recorded_permission_is_refused(tmp_path, sid):
    text = REAL.read_text()
    head, tail = text.split(f'id = "{sid}"\n', 1)
    if sid == "luma:nairobi":  # committed on with its permission: take the permission away
        tail = re.sub(r"^permission = .*\n", "", tail, count=1, flags=re.M)
    else:
        tail = tail.replace("enabled = false", "enabled = true", 1)
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(head + f'id = "{sid}"\n' + tail)
    city = load_city("nairobi", tmp_path)
    assert city.source(sid).enabled
    with pytest.raises(SiteNotAllowed, match="no recorded permission"):
        check_permissions(city)
    # The adapter refuses too, before any request.
    log: list[str] = []

    def transport(url, headers, timeout):  # pragma: no cover (must never be called)
        log.append(url)
        raise AssertionError(f"fetched {url}")

    fetcher = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    ctx = AdapterContext(city=city, fetcher=fetcher, optout=OptOutList(), now=datetime(2026, 12, 3, 1, tzinfo=NAIROBI),
                         data_dir=ROOT)
    src = city.source(sid)
    res = REGISTRY[src.adapter](src, ctx).collect()
    assert res.items == [] and log == []
    assert any("refused" in e and "permission" in e for e in res.errors)


def test_a_half_recorded_permission_is_refused_and_a_full_one_passes(tmp_path):
    half = _real_with(tmp_path, "ticketing:mookh", 'permission = { by = "Nilay", date = "2026-12-20" }')
    text = (half / "cities" / "nairobi.toml").read_text()
    head, tail = text.split('id = "ticketing:mookh"\n', 1)
    (half / "cities" / "nairobi.toml").write_text(head + 'id = "ticketing:mookh"\n' + tail.replace("enabled = false", "enabled = true", 1))
    with pytest.raises(SiteNotAllowed, match="missing kept_at"):
        check_permissions(load_city("nairobi", half))
    full = text.replace('date = "2026-12-20" }', 'date = "2026-12-20", kept_at = "legal/consents/mookh.pdf", kind = "site_consent" }')
    head, tail = full.split('id = "ticketing:mookh"\n', 1)
    (half / "cities" / "nairobi.toml").write_text(head + 'id = "ticketing:mookh"\n' + tail.replace("enabled = false", "enabled = true", 1))
    city = load_city("nairobi", half)
    check_permissions(city)
    assert city.source("ticketing:mookh").enabled


# ------------------------------------------------------------------ 3. the newly listed sites are never read

NEW_SITES = {
    "madfun": "https://madfun.com/event/fx-show",
    "myjiji": "https://www.myjiji.co.ke/events/fx",
    "allevents": "https://allevents.in/nairobi/fx-show",
    "kenyabuzz": "https://www.kenyabuzz.com/events/fx",
    "eatout": "https://eatout.co.ke/events/fx",
    "eatout ": "https://nairobirestaurantweek.co.ke/",
    "eatapp": "https://eatapp.co/restaurants/fx",
    "hustlesasa": "https://hustle.events/fx-show",
}


@pytest.mark.parametrize("name,url", list(NEW_SITES.items()))
def test_a_config_or_link_pointing_at_a_never_read_site_is_refused(name, url):
    site = no_parser_site(url)
    assert site is not None and site.name == name.strip()  # the fetcher and the seed reader refuse it too
    with pytest.raises(SiteNotAllowed, match="never read"):
        check_source("ical:venues", "ical", {"urls": [url]})
    with pytest.raises(SiteNotAllowed, match="never read"):
        check_source("ical:venues", "ical", {"urls": [], "cleared": [{"url": url, "note": "someone said yes"}]})
    with pytest.raises(SiteNotAllowed, match="has no parser"):
        check_source(f"ticketing:{name.strip()}", "ticketing", {"site": name.strip(), "listing_urls": [url]})


def test_the_fetcher_never_asks_a_never_read_site_for_anything():
    from discovery.fetch import Blocked

    asked: list[str] = []
    f = PoliteFetcher(transport=lambda u, h, t: asked.append(u), optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    for url in NEW_SITES.values():
        with pytest.raises(Blocked):
            f.get(url)
    assert asked == []


# ------------------------------------------------------------------ 4. official ticket links only

@pytest.mark.parametrize("url", [
    "tel:+254712345678",
    "sms:0712345678",
    "mailto:tickets@example.com",
    "https://wa.me/254712345678",
    "https://api.whatsapp.com/send?phone=254712345678",
    "https://chat.whatsapp.com/AbCdEf",
    "https://t.me/fxshowtickets",
    "https://telegram.me/fxshow",
    "https://bit.ly/3fxShow",
    "https://tinyurl.com/fxshow",
    "https://linktr.ee/fxshow",
    "https://www.instagram.com/fx.promoter/",
    "https://m.facebook.com/fxpromoter",
    "https://www.tiktok.com/@fxpromoter",
    "https://x.com/fxpromoter",
    "https://venue.example/tickets?phone=0712345678",
    "https://example.com/pay?phone=0712.345.678",
    "https://example.com/pay?phone=0712/345/678",
    "https://venue.example/pay/+254-712-345-678",
    "https://venue.example/book?till=5123456",
    "https://venue.example/lipa/mpesa-0712345678",
    "https://tickets.example@evil.example/e/1",
    "javascript:alert(1)",
    "ftp://venue.example/e",
    "",
])
def test_contact_shortener_social_and_number_links_never_become_a_ticket_link(url):
    assert ticket_link(url) is None


@pytest.mark.parametrize("url", [
    "https://www.ticketsasa.com/events/fx-gengetone-friday",
    "https://mookh.com/event/fx-rhumba-sunday/",
    "https://www.quicket.co.ke/events/9101-open-mic-comedy/",
    "https://luma.com/fx002",
    "https://madfun.com/event/fx-show",  # an organiser may link out to it; we never read it
    "http://venue.example/events/jazz-thursday",
    "https://venue.example/events/2026-12-12-jazz",
])
def test_an_official_event_page_is_kept_as_the_ticket_link(url):
    assert ticket_link(url) == url


def test_every_adapter_goes_through_the_ticket_link_rule(now):
    city = load_city("nairobi", FIXTURES / "config")
    raw = _raw(now, ticket_url="https://wa.me/254712345678")
    ev = normalise(raw, city)
    assert ev.ticket_url is None and "contact_link_removed" in ev.flags


# ------------------------------------------------------------------ 5. personal pay routes

PERSONAL = [
    "Tickets KES 500, M-Pesa 0712345678 to reserve",
    "Send money to 0712 345 678 via M-Pesa",
    "Pay to +254 712 345 678 before Friday",
    "Tuma 1000 kwa 0712 345 678 upate ticket",
    "Tuma pesa kwa +254 (0) 712-345-678",
    "Lipa kwa simu 07 12 34 56 78",
    "Tiketi: nitumie doh 0733 123 456 alafu nikutumie code",
    "Till: 0712-345-678",
    "Buy goods till number 0712345678",
    "Pochi la Biashara 0712 345 678",
    "0712 345 678 (M-Pesa) for VIP",
    "Kids fun day! Pay 0712 345 678 to book",
    "Advance 500, mpesa 0712.345.678",
    "Lipa kwa 0712.345.678",
    "Send money to (0712) 345 678",
    "M-Pesa 0712/345/678 for VIP",
]
BUSINESS = [
    "Pay via M-Pesa Paybill 123456, account TICKET",
    "Pay via M-Pesa Paybill 123456, account TICKET. Enquiries 0712 345 678",
    "Lipa na M-Pesa Buy Goods Till 5123456. Table bookings call 0712 345 678",
    "Tickets on the door",
    "Doors 19:00 on 12/12/2026, KES 1 000 - 2 500",
    "Doors 07.30pm on 01.12.2026 07.30, KES 1.500 - 2.500",
    "Open 07/12/2026 to 10/12/2026, entry KES 1,000",
]


@pytest.mark.parametrize("text", PERSONAL)
def test_personal_pay_wording_in_english_swahili_and_sheng_is_spotted(text):
    import re

    assert asks_personal_mpesa(text)
    clean = scrub(text)
    assert "[phone removed]" in clean and not re.search(r"\d{6,}", re.sub(r"[\s().+-]", "", clean))


@pytest.mark.parametrize("text", BUSINESS)
def test_a_paybill_or_business_till_is_not_personal(text):
    assert not asks_personal_mpesa(text)


def _raw(now, source="submissions:form", st=SourceType.PROMOTER_SUBMISSION, **fields):
    from discovery.models import ItemKind, RawItem

    base = {"title": "Fx Amapiano Night", "start": now + timedelta(days=2), "venue_name": "Fx Lounge, Westlands"}
    base.update(fields)
    return RawItem(source=source, source_type=st, url="submission:fx", licence="submitted-with-consent",
                   fetched_at=now, kind=ItemKind.EVENT, fields=base, external_id=f"{source}:{base['title']}")


def _decided(item, city, now):
    cluster = dedupe([item], now).clusters[0]
    return cluster.item, decide(cluster, ScoringContext(city=city, now=now, link_checker=lambda u, i: True))


def _no_number_anywhere(ev) -> None:
    blob = json.dumps(to_jsonable(ev))
    for digits in ("712345678", "712 345 678", "345 678", "345678", "12 34 56 78", "733 123 456"):
        assert digits not in blob, digits


def test_a_submission_asking_to_pay_a_person_is_queued_with_no_payment_route_and_no_number(now):
    ctx = fixture_ctx(now)
    adapter = SubmissionsAdapter(ctx.city.source("submissions:form"), ctx)
    raw = adapter.from_payload({
        "id": "sub-fx-1", "kind": "event", "consent": True, "submitted_by": {"role": "promoter"},
        "fields": {"title": "Fx Amapiano Night. Tuma 1000 kwa 0712 345 678", "start": "2026-12-05T21:00:00+03:00",
                   "venue_name": "Fx Lounge, Westlands", "organiser": "Fx Events +254 712 345 678",
                   "ticket_url": "https://wa.me/254712345678", "notes": "Lipa kwa simu 0712 345 678 upate ticket"},
    })
    ev = normalise(raw, ctx.city)
    assert {"personal_mpesa", "no_payment_route", "contact_link_removed"} <= ev.flags
    assert ev.ticket_url is None
    _no_number_anywhere(ev)
    item, verdict = _decided(ev, ctx.city, now)
    assert verdict.decision == Decision.QUEUE
    assert any("personal M-Pesa" in r and "no payment route" in r for r in verdict.reasons)
    _no_number_anywhere(item)


def test_a_poster_asking_to_send_money_to_a_number_is_queued_with_no_number(now, tmp_path):
    class Reader:
        def read(self, image, hint):
            return PosterReading(fields={
                "title": "Fx Rhumba Sunday", "start": "2026-12-06T16:00:00+03:00", "venue_name": "Fx Gardens, Karen",
                "organiser": "Fx Rhumba Club", "payment_text": "Send money to +254 733 123 456 to book"},
                confidence=0.95, model="fixture")

    (tmp_path / "p1.json").write_text(json.dumps({"consent": True, "image": "p1.jpg", "submitted_by": "promoter"}))
    (tmp_path / "p1.jpg").write_bytes(b"fx")
    ctx = fixture_ctx(now)
    src = ctx.city.source("poster:inbox")
    src.options["dir"] = str(tmp_path)
    [raw] = PosterAdapter(src, ctx, reader=Reader(), second=Reader()).fetch()
    ev = normalise(raw, ctx.city)
    assert "personal_mpesa" in ev.flags and "no_payment_route" in ev.flags and ev.ticket_url is None
    _no_number_anywhere(ev)
    assert _decided(ev, ctx.city, now)[1].decision == Decision.QUEUE


def test_a_feed_item_with_a_personal_number_in_any_field_is_flagged(now):
    city = load_city("nairobi", FIXTURES / "config")
    ev = normalise(_raw(now, source="ical:venues", st=SourceType.CALENDAR_FEED,
                        _text="Reserve your slot: M-Pesa 0712 345 678"), city)
    assert "personal_mpesa" in ev.flags and ev.ticket_url is None
    _no_number_anywhere(ev)


def test_a_paybill_with_an_official_page_is_not_personal_and_keeps_its_link(now):
    city = load_city("nairobi", FIXTURES / "config")
    ev = normalise(_raw(now, ticket_url="https://venue.example/events/fx-night",
                        _text="Pay via M-Pesa Paybill 123456, account FXNIGHT. Enquiries 0712 345 678"), city)
    assert "personal_mpesa" not in ev.flags and "no_payment_route" not in ev.flags
    assert ev.ticket_url == "https://venue.example/events/fx-night"


def test_a_personal_number_beside_an_official_page_is_still_checked_but_keeps_the_page(now):
    city = load_city("nairobi", FIXTURES / "config")
    ev = normalise(_raw(now, ticket_url="https://venue.example/events/fx-night", _text="or M-Pesa 0712 345 678"), city)
    assert "personal_mpesa" in ev.flags and "no_payment_route" not in ev.flags
    assert ev.ticket_url == "https://venue.example/events/fx-night"
    assert _decided(ev, city, now)[1].decision == Decision.QUEUE


# ------------------------------------------------------------------ 6. one cleared feed at a time


def test_one_cleared_feed_is_read_and_the_uncleared_one_in_the_same_source_is_not(now):
    ctx = fixture_ctx(now)
    src = ctx.city.source("ical:venues")
    src.options["urls"] = ["https://mtaasocial.example/events.ics", "https://uncleared.example/events.ics"]
    src.options["cleared"] = [{"url": "https://mtaasocial.example/events.ics", "note": "test fixture"}]
    res = collect("ical:venues", ctx)
    assert res.items
    assert not any("uncleared.example" in u for u in ctx.fetcher.log)
    assert any("1 feed(s) not cleared" in e for e in res.errors)


def test_a_feed_source_switched_on_with_nothing_cleared_reads_nothing(now):
    ctx = fixture_ctx(now)
    src = ctx.city.source("rss:organisers")
    src.options["cleared"] = []
    res = collect("rss:organisers", ctx)
    assert res.items == [] and ctx.fetcher.log == []


def test_a_cleared_feed_needs_a_note():
    with pytest.raises(SiteNotAllowed, match="needs a url and a note"):
        check_source("ical:venues", "ical", {"urls": ["https://v.example/e.ics"],
                                             "cleared": [{"url": "https://v.example/e.ics", "note": " "}]})


# ------------------------------------------------------------------ 7. the 14-day count


def _ev(start, area=None, status=EventStatus.SCHEDULED, sources=("ical:venues",)):
    return Event(id=f"evt_{start.isoformat()}_{area}", title="Fx", start=start, end=None, timezone="Africa/Nairobi",
                 category="music", area=area, status=status,
                 sources=[SourceLink(source=s, source_type=SourceType.CALENDAR_FEED, url="https://v.example",
                                     licence="t", fetched_at=start) for s in sources])


def test_the_14_day_window_ends_at_nairobi_midnight_of_day_15():
    now = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
    start, end = window(now, NAIROBI)
    assert start == now and end == datetime(2026, 12, 17, 0, 0, tzinfo=NAIROBI)
    # 21:00 UTC is midnight in Nairobi: a UTC clock still on the 2nd gives the same window as Nairobi's 3rd.
    utc_now = datetime(2026, 12, 2, 21, 30, tzinfo=ZoneInfo("UTC"))
    assert window(utc_now, NAIROBI)[1] == datetime(2026, 12, 17, 0, 0, tzinfo=NAIROBI)


def test_the_count_handles_the_edge_cancelled_past_no_area_and_zero_areas():
    now = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
    utc = ZoneInfo("UTC")
    events = [
        _ev(datetime(2026, 12, 3, 20, 0, tzinfo=NAIROBI), "Westlands", sources=("ical:venues", "jsonld:seeds")),
        _ev(datetime(2026, 12, 16, 23, 59, tzinfo=NAIROBI), "Westlands"),        # last minute of day 14: in
        _ev(datetime(2026, 12, 16, 20, 59, tzinfo=utc), "Kilimani"),              # 23:59 Nairobi: in
        _ev(datetime(2026, 12, 16, 21, 0, tzinfo=utc), "Kilimani"),               # 00:00 on the 17th Nairobi: out
        _ev(datetime(2026, 12, 17, 0, 0, tzinfo=NAIROBI), "Karen"),               # out
        _ev(datetime(2026, 12, 3, 8, 59, tzinfo=NAIROBI), "Karen"),               # already started: out
        _ev(datetime(2026, 12, 1, 20, 0, tzinfo=NAIROBI), "Karen"),               # past: out
        _ev(datetime(2026, 12, 5, 20, 0, tzinfo=NAIROBI), "Karen", EventStatus.CANCELLED),
        _ev(datetime(2026, 12, 5, 20, 0, tzinfo=NAIROBI), "Karen", EventStatus.POSTPONED),
        _ev(datetime(2026, 12, 5, 20, 0, tzinfo=NAIROBI), "Karen", EventStatus.SOLD_OUT),   # still on: counts
        _ev(datetime(2026, 12, 6, 20, 0, tzinfo=NAIROBI), None),
        _ev(datetime(2026, 12, 6, 21, 0, tzinfo=NAIROBI), "  "),
    ]
    events.append(Event(id="evt_nodate", title="Fx", start=None, end=None, timezone="Africa/Nairobi", category="music"))
    cov = count_events(events, now, NAIROBI, ["Westlands", "Kilimani", "Karen", "CBD"])
    assert cov.total == 6
    assert cov.by_area == {"Westlands": 2, "Kilimani": 1, "Karen": 1, "CBD": 0, NO_AREA: 2}
    assert cov.by_source == {"ical:venues": 6, "jsonld:seeds": 1}
    assert list(cov.as_dict()) == ["from", "until", "total", "by_area", "by_source"]


def test_an_empty_store_lists_every_area_with_zero():
    city = load_city("nairobi")
    cov = count_events([], datetime(2026, 12, 3, 9, tzinfo=NAIROBI), city.tz, city.areas)
    assert cov.total == 0 and cov.by_source == {}
    assert set(cov.by_area) == set(city.areas) | {NO_AREA} and not any(cov.by_area.values())


def test_the_events_coverage_command_counts_the_live_store(tmp_path, capsys):
    from discovery.cli import main

    db = tmp_path / "d.db"
    assert main(["run", "--source", "all", "--city", "nairobi", "--fixtures", str(FIXTURES), "--db", str(db),
                 "--now", "2026-12-03T09:00:00+03:00", "--no-link-check"]) == 0
    capsys.readouterr()
    # The fixture run sends everything to a person; a person approves the queued events, so they go live.
    from discovery.store import Store

    now = datetime(2026, 12, 3, 9, 0, tzinfo=NAIROBI)
    store = Store(str(db))
    approved = [r["item_id"] for r in store.queue() if r["kind"] == "event"]
    for item_id in approved:
        store.resolve(item_id, "approved", "ops-1", now)
    live = [r for r in store.live_items() if r["kind"] == "event"]
    in_window = [r for r in live if r["start_at"] and now <= datetime.fromisoformat(r["start_at"]) < datetime(2026, 12, 17, tzinfo=NAIROBI)
                 and r["status"] not in ("cancelled", "postponed", "removed")]
    store.close()
    assert in_window
    assert main(["events-coverage", "--city", "nairobi", "--db", str(db), "--now", "2026-12-03T09:00:00+03:00",
                 "--config-dir", str(FIXTURES / "config"), "--json"]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["until"].startswith("2026-12-17T00:00:00+03:00")
    assert out["total"] == len(in_window) > 0
    assert out["total"] == sum(out["by_area"].values())
    assert NO_AREA in out["by_area"] and "CBD" in out["by_area"]
    assert all(isinstance(v, int) for v in out["by_source"].values())  # counts only, no titles


# ------------------------------------------------------------------ 6. Luma: feed only, never pages (D6)

LUMA_URLS = ["https://luma.com/fx002", "https://lu.ma/fx002", "https://api.lu.ma/ics/get?entity=discover&id=x"]


def test_luma_hosts_are_held_while_luma_is_off_and_only_its_feed_is_open_with_a_full_permission(tmp_path):
    off = load_city("nairobi")
    off.source("luma:nairobi").enabled = False  # committed on (DECISIONS #53): switch it off here
    assert {"lu.ma", "luma.com", "api.lu.ma"} <= off.held_hosts()
    on = load_city("nairobi", FIXTURES / "config")  # the fixture's luma source has a full permission
    assert not ({"lu.ma", "luma.com", "api.lu.ma"} & on.held_hosts())


@pytest.mark.parametrize("adapter,extra", [
    ("ical", 'urls = ["https://lu.ma/ics/fx"]'),
    ("rss", 'urls = ["https://luma.com/fx.rss"]'),
    ("jsonld", 'seeds = ["https://luma.com/fx002"]'),
    ("ical", 'urls = ["https://api.lu.ma/ics/get?entity=discover&id=x"]'),
])
def test_an_ical_rss_or_jsonld_entry_on_luma_is_refused(adapter, extra):
    opts = {}
    key, _, val = extra.partition(" = ")
    opts[key] = json.loads(val)
    with pytest.raises(SiteNotAllowed, match="Luma"):
        check_source(f"{adapter}:x", adapter, opts)
    check_source("luma:nairobi", "luma", {"url": LUMA_URLS[2]})  # the luma source's own feed is fine


def _recording_fetcher(held):
    log: list[str] = []

    def transport(url, headers, timeout):
        log.append(url)
        from discovery.fetch import Response

        return Response(url=url, status=200, text="<p>Fx Show</p>", content_type="text/html", final_url=url)

    f = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    f.held_hosts |= held
    return f, log


@pytest.mark.parametrize("luma_off", [True, False])
def test_the_link_check_never_opens_a_luma_page(luma_off):
    from discovery.pipeline import PageLinkChecker

    city = load_city("nairobi")
    city.source("luma:nairobi").enabled = not luma_off
    held = city.held_hosts()  # with Luma on, the check itself skips Luma
    f, log = _recording_fetcher(held)
    checker = PageLinkChecker(f)
    for u in LUMA_URLS:
        assert checker(u, Event(id="e", title="Fx Show", start=datetime(2026, 12, 12, tzinfo=NAIROBI), end=None,
                                timezone="Africa/Nairobi", category="events", ticket_url=u)) is None
    assert log == []


@pytest.mark.parametrize("luma_off", [True, False])
def test_the_recheck_never_opens_a_luma_page_and_it_leaves_the_queue_for_a_day(make_store, now, luma_off):
    from discovery.freshness import run_rechecks

    store = make_store()
    f, log = _recording_fetcher(load_city("nairobi").held_hosts() if luma_off else set())
    link = SourceLink("luma:nairobi", SourceType.TICKETING, "https://api.lu.ma/ics/get?x=1", "t", now - timedelta(days=1))
    store.seed_source_checks({"luma:nairobi": 0}, now)
    ev = Event(id="evt_l", title="Show L", start=now + timedelta(days=2), end=None, timezone="Africa/Nairobi",
               category="events", ticket_url="https://luma.com/fx002", sources=[link], first_seen=now,
               last_checked=now - timedelta(days=1))
    from discovery.models import Decision
    from discovery.scoring import Verdict

    store.save(dedupe([ev], now).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), now, now - timedelta(minutes=1))
    res = run_rechecks(store, f, OptOutList(), now)
    assert [r.action for r in res] == ["skipped: site switched off"] and log == []
    assert not [i for i in store.due_for_recheck(now + timedelta(hours=1)) if i.id == "evt_l"]


# ------------------------------------------------------------------ 7. coverage reads what people see (public.events)


def test_coverage_counts_a_published_form_submission_and_not_a_removed_listing():
    from discovery.event_coverage import NO_SOURCE_ROW, count_rows

    now = datetime(2026, 12, 3, 9, tzinfo=NAIROBI)
    soon = now + timedelta(days=2)
    rows = [
        # a form submission a curator published: in public.events, never in discovery_items
        {"starts_at": soon, "status": "scheduled", "listing_status": "live", "area": "Westlands", "sources": ["submissions"]},
        # an admin removed it in public.events (its discovery item may still say live)
        {"starts_at": soon, "status": "scheduled", "listing_status": "removed", "area": "Westlands", "sources": ["luma:nairobi"]},
        {"starts_at": soon, "status": "scheduled", "listing_status": "hidden", "area": "CBD", "sources": ["ical:venues"]},
        # live with no source row: counted, under a named bucket
        {"starts_at": soon.isoformat(), "status": "scheduled", "listing_status": "live", "area": None, "sources": []},
        {"starts_at": soon, "status": "cancelled", "listing_status": "live", "area": "CBD", "sources": ["ical:venues"]},
        {"starts_at": now + timedelta(days=20), "status": "scheduled", "listing_status": "live", "area": "CBD", "sources": ["x"]},
    ]
    cov = count_rows(rows, now, NAIROBI, ["Westlands", "CBD"])
    assert cov.total == 2
    assert cov.by_area == {"Westlands": 1, "CBD": 0, NO_AREA: 1}
    assert cov.by_source == {"submissions": 1, NO_SOURCE_ROW: 1}


@pytest.mark.postgres
def test_coverage_sql_runs_on_postgres():
    import os

    url = os.environ.get("DISCOVERY_TEST_DATABASE_URL")
    if not url:
        pytest.skip("set DISCOVERY_TEST_DATABASE_URL to run on Postgres")
    from discovery.db import connect_postgres
    from discovery.event_coverage import public_event_rows

    conn = connect_postgres(url)
    conn.no_commit = True
    try:
        now = datetime(2026, 12, 3, 9, tzinfo=NAIROBI)
        assert public_event_rows(conn, "no-such-city", now, NAIROBI) == []

        def one(sql, *args):
            return conn.execute(sql, args).fetchone()

        city = one("select id from public.cities where slug = ?", "nairobi")["id"]
        src = one("insert into public.sources (key, type, name, url_or_handle, licence_class) "
                  "values ('fx-ps206-form', 'form', 'Fx form', 'fx-ps206', 'ours') returning id")["id"]
        ids = {}
        for state in ("live", "removed"):
            ids[state] = one("insert into public.events (title, city_id, venue_text, starts_at, listing_status) "
                             "values ('Fx show', ?, 'Fx hall', ?, ?) returning id",
                             city, now + timedelta(days=2), state)["id"]
            conn.execute("insert into public.event_sources (event_id, source_id, url) values (?, ?, ?)",
                         (ids[state], src, f"https://fx.example/{state}"))
        rows = {r["id"]: r for r in public_event_rows(conn, "nairobi", now, NAIROBI)}
        assert ids["removed"] not in rows
        assert list(rows[ids["live"]]["sources"]) == ["fx-ps206-form"]
    finally:
        conn.raw.rollback()
        conn.close()


def test_with_a_full_permission_the_luma_feed_is_still_read_and_the_link_stays_a_link(now):
    ctx = fixture_ctx(now)
    ctx.fetcher.held_hosts |= ctx.city.held_hosts()
    res = collect("luma:nairobi", ctx)
    assert res.items and not res.errors
    assert any(i.fields.get("ticket_url", "").startswith("https://luma.com/") for i in res.items)


def test_with_luma_permitted_only_its_own_feed_path_is_ever_fetched():
    f, log = _recording_fetcher(set())
    for url in ("https://luma.com/nairobi", "https://lu.ma/fx002", LUMA_URLS[2]):
        with pytest.raises(Blocked):
            f.get(url)
    with f.luma_feed(LUMA_URLS[2]):
        with pytest.raises(Blocked):
            f.get("https://lu.ma/fx002")  # an event page, even while the feed is being read
        f.get(LUMA_URLS[2])
    assert [u for u in log if not u.endswith("/robots.txt")] == [LUMA_URLS[2]]


def test_a_uuid_is_not_read_as_a_phone_number():
    uid = "3633aeda-0712-4567-89fd-0c7003a2907e"
    assert not has_phone(uid) and scrub(uid) == uid
    assert scrub(f"{uid} call 0712 345 678") == f"{uid} call [phone removed]"
    assert ticket_link(f"https://tickets.fx.test/e/{uid}")


@pytest.mark.parametrize("text", [
    "00000000-0000-0000-0000-254712345678",  # shaped like a UUID, but no UUID version or variant
    "00000000-2547-1234-5678-000000000000",
    "x00000000-0000-4000-8000-254712345678",  # the shape only appears inside a longer run
    "call 07 12345678-0000-4000-8000-000000000000",  # the number starts before the UUID
])
def test_a_number_dressed_up_as_part_of_a_uuid_is_still_removed(text):
    assert has_phone(text)
    assert "[phone removed]" in scrub(text)
