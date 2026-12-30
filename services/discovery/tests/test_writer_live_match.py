"""The live writer matches a new sighting to listings (pex12 fix1, findings 5 and 6). No database needed:
the writer's own decisions run against stand-ins for the database calls. The Postgres variants are in
test_writer.py (they skip without DISCOVERY_TEST_DATABASE_URL).
"""

from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

import pytest
from conftest import NAIROBI

from discovery.dedupe import KnownVenue, VenueRegistry
from discovery.models import Event, Place, SourceLink, SourceType
from discovery.writer import HIDDEN_NOTE, TWIN_NOTE, VENUE_NOTE, LiveWriter, SyncReport, find_live_match

START = datetime(2026, 12, 5, 19, 0, tzinfo=NAIROBI)
PLACE = "11111111-1111-1111-1111-111111111111"
LAT, LNG = -1.2890, 36.7870


def sighting(title="Kilele Jazz Night", start=START, link=None, src="tix-a") -> Event:
    ev = Event(id="item-1", title=title, start=start, end=None, timezone="Africa/Nairobi", category="music",
               venue_name="Kilele Rooftop", venue_place_id=PLACE, lat=LAT, lng=LNG, ticket_url=link)
    ev.sources = [SourceLink(src, SourceType("ticketing"), f"https://{src}.test/x", "test", START, None)]
    return ev


def row(lid="L-1", title="Kilele Jazz Night", start=START, link=None, status="live", place=PLACE) -> dict[str, Any]:
    return {"id": lid, "title": title, "starts_at": start, "place_id": place, "venue_text": "Kilele Rooftop",
            "listing_status": status, "ticket_url": link, "performers": [], "lat": LAT, "lng": LNG}


class Cursor:
    def __init__(self, one: Any = None):
        self.one = one

    def fetchone(self):
        return self.one

    def fetchall(self):
        return []


class FakeDb:
    def __init__(self):
        self.calls: list[tuple[str, tuple]] = []

    def execute(self, sql, params=()):
        self.calls.append((sql, tuple(params)))
        if "select listing_status from" in sql:
            return Cursor(("removed",))  # only asked about a listing the matcher found closed
        return Cursor(("new-listing",))

    def sql(self, needle: str) -> list[tuple[str, tuple]]:
        return [c for c in self.calls if needle in c[0]]


class FakeStore:
    def __init__(self):
        self.history_rows: list[tuple[str, str, dict]] = []
        self.enqueued: list[Any] = []

    def history(self, item_id, now, action, detail):
        self.history_rows.append((item_id, action, detail))

    def enqueue(self, item, verdict, now):
        self.enqueued.append((item.id, verdict))


def make_writer(rows: list[dict], held: set[str] = frozenset(), link_row: Any = None,
                open_places: list[KnownVenue] = (), held_places: list[KnownVenue] = (), hidden_places: list[KnownVenue] = (), venue_open=True):
    w = LiveWriter.__new__(LiveWriter)
    w.db, w.store = FakeDb(), FakeStore()
    w.links, w.sources = [], []
    w._events_near = lambda start: rows
    w._held = lambda table, lid: lid in held
    w._event_with_ticket = lambda url: link_row
    w._registry, w._held_registry = VenueRegistry(list(open_places)), VenueRegistry(list(held_places))
    w._hidden_registry = VenueRegistry(list(hidden_places))
    w._place_uuid = lambda item: PLACE if venue_open else None
    w._usable_place = lambda pid: pid
    w._event_cols = lambda item, human: {
        "title": item.title, "category": "music", "subcategories": [], "description": None, "starts_at": item.start.isoformat(),
        "ends_at": None, "place_id": PLACE if venue_open else None, "venue_text": item.venue_name, "venue_location": None, "ticket_url": item.ticket_url,
        "price_from_minor": None, "currency": "KES", "organiser_name": None, "performers": [], "age_limit": None,
        "time_zone": "Africa/Nairobi", "status": "scheduled", "label": "found", "confidence": None}
    w._shows_what_was_read = lambda lid, cols: True  # asks the database; test_page_reads_round2.py has it on Postgres
    w._link = lambda item_id, table, lid, role: w.links.append((item_id, lid, role))
    w._event_sources = lambda lid, item, conf, now: w.sources.append(lid)
    w._remember_write = lambda *a, **k: None
    w._spot_check = lambda *a, **k: None
    w.city_uuid = "city"
    return w


R = {"human_resolved": False, "confidence": 0.8, "spot_check": False}


def publish(w: LiveWriter, item: Event, human: bool = False) -> SyncReport:
    rep = SyncReport()
    w._publish_event({**R, "human_resolved": human}, item, START, rep)
    return rep


def wiped(w: LiveWriter) -> bool:
    return bool(w.db.sql("discovery_forget_twin"))


def asked(w: LiveWriter, rep: SyncReport, note: str) -> bool:
    """Not published and not emptied: one question for a curator, with this note."""
    return (not inserted(w) and not w.db.sql("insert into places") and not wiped(w) and w.links == [] and rep.asked == 1
            and rep.refused == [] and [v.reasons for _, v in w.store.enqueued] == [[note]])


def inserted(w: LiveWriter) -> bool:
    return bool(w.db.sql("insert into events"))


def test_a_sighting_with_no_ticket_link_attaches_to_the_live_listing_it_matches():
    w = make_writer([row(link="https://tix-b.test/e/jazz-night")])
    rep = publish(w, sighting(link=None))
    assert w.links == [("item-1", "L-1", "attached")] and rep.attached == 1 and not inserted(w)


def test_a_sighting_with_another_ticket_link_attaches_too():
    w = make_writer([row(link="https://tix-b.test/e/jazz-night")])
    rep = publish(w, sighting(link="https://tix-a.test/e/kilele-jazz"))
    assert w.links == [("item-1", "L-1", "attached")] and rep.attached == 1 and not inserted(w)


def test_a_different_event_at_the_same_venue_is_published_new():
    w = make_writer([row(title="Sunset Yoga", start=START + timedelta(hours=2))])
    rep = publish(w, sighting())
    assert w.links == [("item-1", "new-listing", "created")] and inserted(w) and rep.published == 1


def test_an_ask_is_not_published_and_goes_to_the_console_queue_with_the_listing():
    # The same title at the same venue, 2.5 hours later: an early and a late show, or one event?
    w = make_writer([row(start=START + timedelta(hours=2, minutes=30))])
    rep = publish(w, sighting())
    assert not inserted(w) and w.links == [] and rep.published == 0 and rep.asked == 1
    (item_id, verdict), = w.store.enqueued
    assert item_id == "item-1" and "same event as a live listing" in verdict.reasons[0]
    (_, action, detail), = w.store.history_rows
    assert action == "same_event_question" and detail["listings"] == ["L-1"]
    update, = w.db.sql("update discovery_items set visibility = 'pending'")
    assert update[1][-1] == "item-1"


def test_the_console_candidate_suggests_the_matched_listing():
    w = make_writer([row(link="https://tix-b.test/e/jazz-night")])
    w._usable_place = lambda pid: pid
    w._place_uuid = lambda item: PLACE
    _, fields, match = w._candidate_fields(sighting(link=None))
    assert match == "L-1"
    ask = make_writer([row(start=START + timedelta(hours=2, minutes=30))])
    ask._usable_place = lambda pid: pid
    ask._place_uuid = lambda item: PLACE
    assert ask._candidate_fields(sighting())[2] == "L-1"


def test_a_removed_listing_refuses_the_sighting_as_today():
    w = make_writer([row(status="removed", link="https://tix-b.test/e/jazz-night")])
    rep = publish(w, sighting(link="https://tix-b.test/e/jazz-night"))
    assert not inserted(w) and w.links == [] and len(rep.refused) == 1


def test_a_listing_under_a_takedown_refuses_the_sighting():
    w = make_writer([row(lid="L-9")], held={"L-9"})
    rep = publish(w, sighting())
    assert not inserted(w) and w.links == [] and len(rep.refused) == 1


def test_a_clear_match_to_a_removed_listing_is_emptied():
    w = make_writer([row(status="removed")])
    publish(w, sighting())
    assert wiped(w) and w.store.enqueued == []


# ---- pf18 review, finding 1: only a clear match is emptied; an unsure one goes to a curator


def test_another_start_the_same_night_as_a_removed_event_goes_to_a_curator():
    w = make_writer([row(title="Jazz Night", status="removed")])
    rep = publish(w, sighting(title="Jazz Night", start=START + timedelta(hours=2)))
    assert asked(w, rep, TWIN_NOTE)


def test_another_act_at_the_venue_of_a_removed_event_goes_to_a_curator():
    w = make_writer([row(title="Comedy Night with Oketch", status="removed")])
    rep = publish(w, sighting(title="Comedy Night with Wanjiru"))
    assert asked(w, rep, TWIN_NOTE)


@pytest.mark.parametrize("removed_title", ["Comedy Night with Oketch", "Comedy Night with Wanjiru"])
def test_a_find_that_may_also_be_a_live_event_is_never_emptied(removed_title):
    # Also when the removed one is the clear match and the live one only a possible match.
    live = row(lid="L-2", title="Comedy Night with Achieng")
    w = make_writer([row(title=removed_title, status="removed"), live])
    rep = publish(w, sighting(title="Comedy Night with Wanjiru"))
    assert asked(w, rep, TWIN_NOTE)
    assert w._candidate_fields(sighting(title="Comedy Night with Wanjiru"))[2] == "L-2"  # the curator is shown the live one


def test_a_clear_live_match_wins_over_a_partly_alike_removed_one():
    w = make_writer([row(title="Comedy Night with Oketch", status="removed"), row(lid="L-2", title="Comedy Night with Wanjiru")])
    rep = publish(w, sighting(title="Comedy Night with Wanjiru"))
    assert w.links == [("item-1", "L-2", "attached")] and rep.attached == 1 and not wiped(w)


def test_a_person_who_approved_an_unsure_find_is_not_asked_again():
    w = make_writer([row(title="Comedy Night with Oketch", status="removed")])
    rep = publish(w, sighting(title="Comedy Night with Wanjiru"), human=True)
    assert inserted(w) and rep.published == 1 and not wiped(w)
    clear = make_writer([row(status="removed")])
    assert publish(clear, sighting(), human=True).published == 0 and not inserted(clear)


@pytest.mark.parametrize("link,start", [("https://tix-a.test/o/kilele-events", START), (None, START + timedelta(hours=2))])
def test_a_shared_organiser_link_or_a_later_start_on_it_is_not_a_clear_match(link, start):
    link = link or "https://kilele.test/jazz"
    w = make_writer([], link_row={"id": "L-1", "listing_status": "removed", "starts_at": START.isoformat()})
    rep = publish(w, sighting(title="Friday Sounds with Trio Amani", link=link, start=start))
    assert asked(w, rep, TWIN_NOTE)


def place(name: str, lat=LAT, lng=LNG) -> Place:
    p = Place(id="item-p", name=name, category="food", lat=lat, lng=lng)
    p.sources = [SourceLink("tix-a", SourceType("ticketing"), "https://tix-a.test/p", "test", START, None)]
    return p


def publish_place(w: LiveWriter, item: Place) -> SyncReport:
    rep = SyncReport()
    w._publish_place(R, item, START, rep)
    return rep


def test_a_new_venue_near_a_removed_one_with_a_partly_alike_name_goes_to_a_curator():
    w = make_writer([], held_places=[KnownVenue(PLACE, "Nyama Mama", LAT + 0.00014, LNG, False)])
    rep = publish_place(w, place("Nyama Choma Place"))
    assert asked(w, rep, TWIN_NOTE)


def test_the_removed_venue_itself_is_emptied_unless_an_open_one_matches():
    gone = KnownVenue(PLACE, "Zebra Terrace Lounge", LAT, LNG, False)
    w = make_writer([], held_places=[gone])
    rep = publish_place(w, place("Zebra Terrace Lounge"))
    assert wiped(w) and w.store.enqueued == [] and len(rep.refused) == 1
    w = make_writer([], held_places=[gone], open_places=[KnownVenue("open", "Zebra Terrace Lounge", LAT, LNG, True)])
    assert w._taken_down_twin(place("Zebra Terrace Lounge")) is None


@pytest.mark.parametrize("name,removed,metres", [
    ("Marula Cafe", "Marula Mercantile", 120), ("Zebra Bar", "Zebra Restaurant", 5),
    ("Zebra Terrace Lounge", "Zebra Terrace Lounge", 60), ("Zebra Terrace", "Zebra Terrace Lounge", 5)])
def test_a_neighbour_with_a_partly_alike_name_or_further_off_goes_to_a_curator(name, removed, metres):
    w = make_writer([], held_places=[KnownVenue(PLACE, removed, LAT + metres / 111_195, LNG, False)])
    rep = publish_place(w, place(name))
    assert asked(w, rep, TWIN_NOTE)


def test_the_full_name_ignores_case_and_accents():
    w = make_writer([], held_places=[KnownVenue(PLACE, "Café Zébra", LAT + 40 / 111_195, LNG, False)])
    publish_place(w, place("CAFE ZEBRA"))
    assert wiped(w) and w.store.enqueued == []


def test_a_find_that_may_be_a_place_staff_hid_is_never_emptied():
    gone, hid = KnownVenue(PLACE, "Zebra Terrace Lounge", LAT, LNG, False), KnownVenue("hid", "Zebra Terrace", LAT, LNG, False)
    w = make_writer([], held_places=[gone], hidden_places=[hid])
    rep = publish_place(w, place("Zebra Terrace Lounge"))
    assert asked(w, rep, TWIN_NOTE)


@pytest.mark.parametrize("metres,question", [(160, True), (480, True), (520, False)])
def test_the_full_name_of_a_removed_venue_further_off_goes_to_a_curator_up_to_500_m(metres, question):
    w = make_writer([], held_places=[KnownVenue(PLACE, "Zebra Terrace Lounge", LAT + metres / 111_195, LNG, False)])
    assert w._taken_down_twin(place("ZEBRA Terrace Lounge")) == (("places", PLACE, False) if question else None)
    assert w._taken_down_twin(place("Zebra Terrace")) is None  # partly alike and this far off: another place


def test_a_find_that_matches_only_a_place_staff_hid_goes_to_a_curator():
    hid = KnownVenue("hid", "Zebra Terrace Lounge", LAT, LNG, False)
    w = make_writer([], hidden_places=[hid])
    assert asked(w, publish_place(w, place("Zebra Terrace Lounge")), HIDDEN_NOTE)


def test_the_note_on_a_hidden_place_does_not_say_who_hid_it():  # pxdrill: its source may be off, or it was merged away
    assert "hidden" in HIDDEN_NOTE and "staff" not in HIDDEN_NOTE and "removed" not in HIDDEN_NOTE


def test_a_removed_venue_found_with_no_map_point_goes_to_a_curator():  # finding 2
    w = make_writer([], held_places=[KnownVenue(PLACE, "Zebra Terrace Lounge", LAT, LNG, False)])
    rep = publish_place(w, place("Zebra Terrace Lounge", None, None))
    assert asked(w, rep, TWIN_NOTE)


def test_a_new_event_at_a_removed_venue_goes_to_a_curator():  # finding 3
    gone = [KnownVenue(PLACE, "Kilele Rooftop", LAT, LNG, False)]
    w = make_writer([], held_places=gone, venue_open=False)
    rep = publish(w, sighting(title="Karaoke Fridays"))
    assert asked(w, rep, VENUE_NOTE)
    # An event already listed there takes the sighting as before, and a person's yes stands.
    w = make_writer([row(title="Karaoke Fridays", place=None)], held_places=gone, venue_open=False)
    assert publish(w, sighting(title="Karaoke Fridays")).attached == 1
    w = make_writer([], held_places=gone, venue_open=False)
    assert publish(w, sighting(title="Karaoke Fridays"), human=True).published == 1


def test_a_hidden_listing_takes_the_sighting_without_being_shown():
    w = make_writer([row(status="hidden")])
    rep = publish(w, sighting())
    assert w.links == [("item-1", "L-1", "attached")] and rep.attached == 1 and not inserted(w)
    update, = w.db.sql("update events set last_seen")
    assert "listing_status = 'live'" in update[0]  # a hidden listing is not touched, so it stays hidden


def test_the_ticket_link_lookup_backs_up_a_row_the_window_did_not_read():
    far = {"id": "L-far", "listing_status": "live", "starts_at": START.isoformat()}
    w = make_writer([], link_row=far)
    rep = publish(w, sighting(link="https://tix-a.test/e/kilele-jazz"))
    assert w.links == [("item-1", "L-far", "attached")] and rep.attached == 1 and not inserted(w)


def test_the_backstop_refuses_a_removed_listing_holding_the_link():
    gone = {"id": "L-gone", "listing_status": "removed", "starts_at": START.isoformat()}
    w = make_writer([], link_row=gone)
    rep = publish(w, sighting(link="https://tix-a.test/e/kilele-jazz"))
    assert not inserted(w) and len(rep.refused) == 1


def test_another_date_of_a_series_holding_the_link_is_still_published_without_it():
    other_week = {"id": "L-wk", "listing_status": "live", "starts_at": (START - timedelta(days=7)).isoformat()}
    w = make_writer([], link_row=other_week)
    publish(w, sighting(link="https://tix-a.test/e/quiz-weekly"))
    ins, = w.db.sql("insert into events")
    assert None in ins[1]  # the link stays on the other date; ours is kept on the sighting


@pytest.mark.parametrize("status", ["live", "hidden"])
def test_find_live_match_reports_each_rows_status(status):
    m, st = find_live_match(sighting(), PLACE, [row(status=status)])
    assert m is not None and m.listing_ids == ["L-1"] and st == {"L-1": status}


# ---------------------------------------------------------------- review round 2 (pex12 fix2)

VENUE_PAGE_LINK = "https://kilele.test/jazz"  # not on a ticket site's event path


def _unlike_sighting() -> Event:
    return sighting(title="Friday Sounds with Trio Amani", link=VENUE_PAGE_LINK)


def test_a_removed_listing_with_the_same_link_blocks_a_sighting_with_an_unlike_title():
    gone = row(status="removed", link=VENUE_PAGE_LINK)
    w = make_writer([gone], link_row={"id": "L-1", "listing_status": "removed", "starts_at": START.isoformat()})
    rep = publish(w, _unlike_sighting())
    assert not inserted(w) and w.links == [] and len(rep.refused) == 1


def test_a_listing_under_a_takedown_with_the_same_link_blocks_a_sighting_with_an_unlike_title():
    held = row(lid="L-9", link=VENUE_PAGE_LINK)
    w = make_writer([held], held={"L-9"}, link_row={"id": "L-9", "listing_status": "live", "starts_at": START.isoformat()})
    rep = publish(w, _unlike_sighting())
    assert not inserted(w) and w.links == [] and len(rep.refused) == 1


def test_the_unlike_title_sighting_is_not_matched_by_the_matcher_alone():
    """The two tests above only mean something if the matcher finds nothing for this title."""
    m, _ = find_live_match(_unlike_sighting(), PLACE, [row(status="removed", link=VENUE_PAGE_LINK)])
    assert m is None


def test_a_series_date_over_three_hours_from_the_link_holder_is_still_published():
    holder = {"id": "L-wk", "listing_status": "removed", "starts_at": (START - timedelta(hours=4)).isoformat()}
    w = make_writer([], link_row=holder)
    rep = publish(w, sighting(link=VENUE_PAGE_LINK))
    assert inserted(w) and rep.published == 1


@pytest.mark.parametrize("status,held", [("removed", False), ("live", True)])
def test_the_console_never_suggests_a_removed_or_held_listing_through_the_link(status, held):
    link_row = {"id": "L-9", "listing_status": status, "starts_at": START.isoformat()}
    w = make_writer([], held={"L-9"} if held else set(), link_row=link_row)
    w._usable_place = lambda pid: pid
    w._place_uuid = lambda item: PLACE
    w._existing_event_by_ticket = lambda url, start=None: link_row
    assert w._candidate_fields(_unlike_sighting())[2] is None


def test_the_console_still_suggests_a_live_listing_holding_the_link():
    link_row = {"id": "L-9", "listing_status": "live", "starts_at": START.isoformat()}
    w = make_writer([], link_row=link_row)
    w._usable_place = lambda pid: pid
    w._place_uuid = lambda item: PLACE
    assert w._candidate_fields(_unlike_sighting())[2] == "L-9"
