"""The Commons photo job without a network or a database: a fake transport and a fake store.

All places, files and contacts here are made up.
"""

from __future__ import annotations

import inspect
import json
import urllib.parse
from dataclasses import replace
from pathlib import Path

import pytest

from tonightly_ingest import commons
from tonightly_ingest.areas import AREAS
from tonightly_ingest.commons_fetch import (
    EXTMETADATA,
    IIPROP,
    Blocked,
    Busy,
    CapReached,
    Client,
    Response,
    RobotsDisallowed,
    user_agent,
)
from tonightly_ingest.commons_load import SourceState
from tonightly_ingest.commons_match import (
    MAX_PER_PLACE,
    CommonsFile,
    Diff,
    Held,
    Place,
    commons_venue_pattern,
    file_page_url,
    file_skip,
    link_held,
    names_place,
    original_url,
    parse_page,
    plan_place,
    plan_refresh,
    shows_people,
    thumb_url,
    title_from_url,
)

NAIROBI = AREAS["nairobi"]
FIX = Path(__file__).parent / "fixtures"
ROBOTS_NO = (FIX / "commons_robots_disallow.txt").read_bytes()
ROBOTS_OK = (FIX / "commons_robots_allow.txt").read_bytes()
CONTACT = "https://contact-sentinel.example.invalid/ops"
SENTINELS = ("SentinelArtistName", "SentinelUploaderName", "SentinelCreditLine", "contact-sentinel")

LOUNGE = Place("00000000-0000-4000-8000-000000000001", "Sample Rooftop Lounge", 36.8000, -1.2700, "drinks")
NEAR = (-1.27045, 36.8000)  # about 50 m
FAR = (-1.2720, 36.8000)  # about 220 m


class FailingTransport:
    def __call__(self, url, headers, timeout):
        raise AssertionError(f"no request may be made, got {url}")


class FakeTransport:
    """Serves robots.txt and queued API answers; records every URL."""

    def __init__(self, robots=ROBOTS_OK, answers=None, robots_status=200, robots_type="text/plain"):
        self.robots = Response(robots_status, {"content-type": robots_type}, robots)
        self.answers = list(answers or [])
        self.urls: list[str] = []
        self.headers: list[dict] = []

    def __call__(self, url, headers, timeout):
        self.urls.append(url)
        self.headers.append(headers)
        if url.endswith("/robots.txt"):
            return self.robots
        if not self.answers:
            return api({"batchcomplete": True, "query": {"pages": []}})
        return self.answers.pop(0)


def api(doc, status=200, headers=None):
    return Response(status, {"content-type": "application/json; charset=utf-8", **(headers or {})},
                    json.dumps(doc).encode())


def page(pageid, title, lat=NEAR[0], lng=NEAR[1], licence="cc-by-sa-4.0", short="CC BY-SA 4.0",
         categories=(), width=2000, height=1500, mime="image/jpeg", restrictions="", **extra):
    """An API page as Commons sends it (formatversion=2), with author fields our code must never keep."""
    return {
        "pageid": pageid, "ns": 6, "title": title,
        "user": "SentinelUploaderName",
        "imageinfo": [{
            "width": width, "height": height, "mime": mime, "user": "SentinelUploaderName",
            "extmetadata": {
                "License": {"value": licence}, "LicenseShortName": {"value": short},
                "Restrictions": {"value": restrictions},
                "Artist": {"value": "<a href='//x'>SentinelArtistName</a>"},
                "Credit": {"value": "SentinelCreditLine"},
            },
        }],
        "categories": [{"ns": 14, "title": f"Category:{c}"} for c in categories],
        "coordinates": [{"lat": lat, "lon": lng, "primary": True}],
        **extra,
    }


def answer(*pages):
    return api({"batchcomplete": True, "query": {"pages": list(pages)}})


class FakeStore:
    def __init__(self, paused=False, opted_out=False, places=(LOUNGE,), optouts=(), sources=(), photos=()):
        self.state = SourceState("11111111-1111-4111-8111-111111111111", paused, opted_out)
        self._places = list(places)
        self._optouts = list(optouts)
        self.sources = list(sources)
        self.photos = list(photos)
        self.calls: list[str] = []
        self.applied: list[Diff] = []
        self.pause_after: int | None = None   # a pause that arrives after this many switch reads

    def source(self, create):
        self.calls.append("source")
        return self.state

    def is_stopped(self, src):
        self.calls.append("is_stopped")
        if self.pause_after is not None and self.calls.count("is_stopped") > self.pause_after:
            return True
        return self.state.paused or self.state.opted_out

    def optouts(self):
        return self._optouts

    def places(self, bbox):
        return self._places

    def held(self, src):
        return link_held(self.sources, self.photos)

    def apply(self, src, diff):
        self.calls.append("apply")
        self.applied.append(diff)

    def written_rows(self):
        rows = []
        for d in self.applied:
            for p in d.adds + [p for _, p in d.updates]:
                rows += [p.photo_row(self.state.id), p.source_row()]
        return rows


def run(store, transport, **kw):
    lines: list[str] = []
    rep = commons.run_job(store, CONTACT, NAIROBI, transport=transport, log=lines.append,
                          client_opts={"sleep": lambda s: None, **kw.pop("client_opts", {})}, **kw)
    return rep, lines


# Switches: nothing is read from the network, nothing is written -----------------------------------


@pytest.mark.parametrize("contact", [None, "", "  "])
def test_no_contact_waits_on_d11_without_a_request_or_a_write(contact):
    store = FakeStore()
    rep = commons.run_job(store, contact, NAIROBI, transport=FailingTransport())
    assert rep.state == "waiting_d11" and rep.exit_code == 0 and "D11" in rep.message
    assert store.calls == []


def test_cli_without_contact_exits_0_before_touching_the_database(capsys):
    def no_db():
        raise AssertionError("no database connection may be made")

    code = commons.main(["run", "--area", "nairobi"], connect=no_db, transport=FailingTransport(), env={})
    assert code == 0 and "D11" in capsys.readouterr().out


@pytest.mark.parametrize("paused,opted_out", [(True, False), (False, True), (True, True)])
def test_a_switched_off_source_makes_no_request_and_writes_nothing(paused, opted_out):
    store = FakeStore(paused=paused, opted_out=opted_out)
    rep, _ = run(store, FailingTransport())
    assert rep.state == "switched_off" and rep.exit_code == 0
    assert "apply" not in store.calls


def test_a_domain_opt_out_for_commons_stops_the_job():
    store = FakeStore(optouts=[("commons.wikimedia.org", "domain")])
    rep, _ = run(store, FailingTransport())
    assert rep.state == "switched_off" and "apply" not in store.calls


# robots.txt, blocks, back-off and the cap ---------------------------------------------------------


def test_robots_disallowing_the_api_path_stops_the_run_after_reading_robots_only():
    t = FakeTransport(robots=ROBOTS_NO)
    store = FakeStore()
    rep, _ = run(store, t)
    assert rep.state == "RobotsDisallowed" and rep.exit_code == 3
    assert "Disallow: /w/" in rep.message
    assert [u for u in t.urls if "/w/api.php" in u] == []
    assert len(t.urls) == 1 and "apply" not in store.calls


def test_the_client_refuses_a_disallowed_path_even_when_asked_directly():
    t = FakeTransport(robots=ROBOTS_NO)
    c = Client(CONTACT, t, sleep=lambda s: None)
    with pytest.raises(RobotsDisallowed):
        c.get_json({"action": "query"})
    assert all("/w/api.php" not in u for u in t.urls)


@pytest.mark.parametrize("status", [500, 503])
def test_robots_unreadable_stops(status):
    t = FakeTransport(robots_status=status, robots=b"")
    with pytest.raises(RobotsDisallowed):
        Client(CONTACT, t, sleep=lambda s: None).get_json({"action": "query"})


@pytest.mark.parametrize("res", [
    api({}, status=401),
    api({}, status=403),
    Response(200, {"content-type": "text/html"}, b"<html>Your access has been blocked</html>"),
    Response(200, {"content-type": "application/json"}, b"<html>not json</html>"),
    api({"error": {"code": "blocked", "info": "blocked"}}),
])
def test_401_403_block_errors_and_block_pages_stop_the_run(res):
    t = FakeTransport(answers=[res, answer()])
    store = FakeStore()
    rep, _ = run(store, t)
    assert rep.state == "Blocked" and rep.exit_code == 4 and "apply" not in store.calls
    assert sum("/w/api.php" in u for u in t.urls) == 1  # no retry after a block


def test_robots_as_a_block_page_stops():
    t = FakeTransport(robots_type="text/html", robots=b"<html>blocked</html>")
    with pytest.raises(Blocked):
        Client(CONTACT, t, sleep=lambda s: None).check_robots()


def test_429_and_maxlag_back_off_then_go_on():
    waits: list[float] = []
    t = FakeTransport(answers=[
        api({}, status=429, headers={"retry-after": "7"}),
        api({"error": {"code": "maxlag", "info": "lagged"}}, headers={"retry-after": "5"}),
        api({}, status=503),
        answer(),
    ])
    c = Client(CONTACT, t, sleep=waits.append, pause_s=2.0)
    assert c.get_json({"action": "query"})["batchcomplete"] is True
    # pause before robots->api, then 7 (Retry-After), pause, 5, pause, exponential 40 (third try), pause
    assert 7.0 in waits and 5.0 in waits and 40.0 in waits
    assert waits.count(2.0) == 4  # the fixed pause before each of the 4 API requests after robots.txt


def test_back_off_gives_up_after_the_retries():
    t = FakeTransport(answers=[api({}, status=503)] * 10)
    c = Client(CONTACT, t, sleep=lambda s: None, max_retries=2)
    with pytest.raises(Busy):
        c.get_json({"action": "query"})
    assert sum("/w/api.php" in u for u in t.urls) == 3


def test_the_request_cap_holds():
    t = FakeTransport()
    c = Client(CONTACT, t, sleep=lambda s: None, max_requests=3)
    c.get_json({"action": "query"})
    c.get_json({"action": "query"})
    with pytest.raises(CapReached):
        c.get_json({"action": "query"})
    assert len(t.urls) == 3  # robots.txt + 2


def test_a_run_that_hits_the_cap_writes_what_it_has():
    other = Place("00000000-0000-4000-8000-000000000002", "Sample Garden Grill", 36.81, -1.28, "food")
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    store = FakeStore(places=[LOUNGE, other])
    rep, _ = run(store, t, client_opts={"max_requests": 2})
    assert rep.state == "cap_reached" and rep.counts["places_searched"] == 1
    assert [p.pageid for p in store.applied[0].adds] == ["10"]


def test_a_pause_during_a_run_stops_fetching_and_writes_nothing():
    other = Place("00000000-0000-4000-8000-000000000002", "Sample Garden Grill", 36.81, -1.28, "food")
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    store = FakeStore(places=[LOUNGE, other])
    store.pause_after = 1   # the switch is on before the first place, off before the second
    rep, _ = run(store, t)
    assert rep.state == "switched_off" and rep.exit_code == 0
    assert sum("/w/api.php" in u for u in t.urls) == 1   # only the first place was searched
    assert store.applied == [] and "apply" not in store.calls


def test_user_agent_names_the_contact_and_the_requests_ask_for_no_author_field():
    t = FakeTransport(answers=[answer()])
    run(FakeStore(), t)
    assert all(h["User-Agent"] == user_agent(CONTACT) for h in t.headers)
    q = urllib.parse.parse_qs(urllib.parse.urlsplit(t.urls[1]).query)
    assert q["iiprop"] == [IIPROP] and "user" not in IIPROP.split("|")
    assert q["iiextmetadatafilter"] == [EXTMETADATA]
    assert not {"Artist", "Credit", "ImageDescription", "Attribution"} & set(EXTMETADATA.split("|"))
    assert q["maxlag"] == ["5"] and q["ggsradius"] == ["150"]


# Licences -----------------------------------------------------------------------------------------


@pytest.mark.parametrize("licence,short,code", [
    ("cc0", "CC0", "CC0-1.0"),
    ("pd", "Public domain", "PD"),
    ("cc-by-4.0", "CC BY 4.0", "CC-BY-4.0"),
    ("cc-by-sa-4.0", "CC BY-SA 4.0", "CC-BY-SA-4.0"),
])
def test_the_four_licence_kinds_pass(licence, short, code):
    f = parse_page(page(1, "File:Sample Rooftop Lounge.jpg", licence=licence, short=short))
    assert f.licence == code and file_skip(f, LOUNGE, []) is None


@pytest.mark.parametrize("licence,short", [
    ("cc-by-sa-3.0", "CC BY-SA 3.0"),
    ("cc-by-2.0", "CC BY 2.0"),
    ("cc-by-nc-4.0", "CC BY-NC 4.0"),
    ("cc-by-nd-4.0", "CC BY-ND 4.0"),
    ("gfdl", "GFDL"),
    ("", ""),
])
def test_other_licences_are_skipped_and_counted(licence, short):
    diff = Diff()
    plan_place(diff, LOUNGE, [parse_page(page(1, "File:Sample Rooftop Lounge.jpg", licence=licence, short=short))],
               0, set(), [])
    assert diff.adds == [] and diff.counts["skipped:licence"] == 1
    assert sum(v for k, v in diff.counts.items() if k.startswith("skipped_licence:")) == 1


# Matching -----------------------------------------------------------------------------------------


def test_a_near_file_that_does_not_name_the_place_is_not_matched():
    f = parse_page(page(1, "File:Street view Nairobi 2024.jpg", categories=["Streets in Nairobi"]))
    assert file_skip(f, LOUNGE, []) == "does_not_name_place"


def test_a_category_naming_the_place_is_evidence():
    f = parse_page(page(1, "File:IMG 2041.jpg", categories=["Sample Rooftop Lounge"]))
    assert file_skip(f, LOUNGE, []) is None


def test_a_far_file_that_names_the_place_is_not_matched():
    f = parse_page(page(1, "File:Sample Rooftop Lounge.jpg", lat=FAR[0], lng=FAR[1]))
    assert file_skip(f, LOUNGE, []) == "too_far"


@pytest.mark.parametrize("title,cats,restrictions", [
    ("File:Sample Rooftop Lounge crowd.jpg", (), ""),
    ("File:Sample Rooftop Lounge.jpg", ("Wedding receptions in Kenya",), ""),
    ("File:Sample Rooftop Lounge.jpg", ("Musicians performing in Nairobi",), ""),
    ("File:Sample Rooftop Lounge.jpg", ("Living people",), ""),
    ("File:Sample Rooftop Lounge.jpg", (), "personality"),
    ("File:Mr Example at Sample Rooftop Lounge.jpg", (), ""),
])
def test_files_that_show_people_are_not_matched(title, cats, restrictions):
    f = parse_page(page(1, title, categories=cats, restrictions=restrictions))
    assert shows_people(f) and file_skip(f, LOUNGE, []) == "people"


@pytest.mark.parametrize("word", ["guests", "guest", "diners", "diner", "patrons", "patron", "customers",
                                  "customer", "visitors", "visitor", "tourists", "tourist", "revellers",
                                  "reveller"])
def test_each_added_people_word_skips_a_title_and_a_category(word):
    f = parse_page(page(1, f"File:Sample Rooftop Lounge {word}.jpg"))
    assert file_skip(f, LOUNGE, []) == "people"
    f = parse_page(page(1, "File:Sample Rooftop Lounge.jpg", categories=[f"{word.title()} in Nairobi"]))
    assert file_skip(f, LOUNGE, []) == "people"


def test_guests_at_carnivore_is_skipped():
    carnivore = Place("00000000-0000-4000-8000-000000000002", "Carnivore", 36.8, -1.27, "restaurant")
    f = parse_page(page(1, "File:Guests at Carnivore.jpg"))
    assert file_skip(f, carnivore, []) == "people"


@pytest.mark.parametrize("title", [
    "File:Sample Rooftop Lounge Nairobi by Jane Wanjiru.jpg",
    "File:John Kamau at Sample Rooftop Lounge.jpg",
    "File:Sample Rooftop Lounge, photo by someone.jpg",
    "File:Sample Rooftop Lounge photographer view.jpg",
    "File:Sample Rooftop Lounge © 2024.jpg",
    "File:Sample Rooftop Lounge (c) 2024.jpg",
    "File:Jane Wanjiru in Sample Rooftop Lounge.jpg",
])
def test_a_title_carrying_a_person_name_is_skipped_and_counted(title):
    f = parse_page(page(1, title))
    assert file_skip(f, LOUNGE, []) == "person_name"
    diff = Diff()
    plan_place(diff, LOUNGE, [f], 0, set(), [])
    assert diff.adds == [] and diff.counts["skipped:person_name"] == 1


def test_the_made_up_name_titles_from_the_review_are_skipped():
    carnivore = Place("00000000-0000-4000-8000-000000000002", "Carnivore Restaurant", 36.8, -1.27, "restaurant")
    for title in ("File:Carnivore restaurant Nairobi by Jane Wanjiru.jpg",
                  "File:John Kamau at Carnivore restaurant.jpg"):
        assert file_skip(parse_page(page(1, title)), carnivore, []) == "person_name"


@pytest.mark.parametrize("title", [
    "File:Carnivore restaurant BY JANE WANJIRU.jpg",
    "File:Carnivore, Nairobi (Jane Wanjiru).jpg",
    "File:Jane Wanjiru, Carnivore restaurant.jpg",
    "File:Carnivore restaurant - John Kamau.jpg",
    "File:Carnivore restaurant Jane Wanjiru 2019.jpg",
    "File:Carnivore restaurant, photo Jane Wanjiru.jpg",
    "File:John Kamau dining at Carnivore.jpg",
])
def test_more_name_forms_are_skipped_and_counted(title):
    carnivore = Place("00000000-0000-4000-8000-000000000002", "Carnivore", 36.8, -1.27, "restaurant")
    f = parse_page(page(1, title))
    assert file_skip(f, carnivore, []) == "person_name"
    diff = Diff()
    plan_place(diff, carnivore, [f], 0, set(), [])
    assert diff.adds == [] and diff.counts["skipped:person_name"] == 1


@pytest.mark.parametrize("title", [
    "File:Sample Rooftop Lounge - terrace.jpg",
    "File:Sample Rooftop Lounge Nairobi Kenya - terrace.jpg",
    "File:Sample Rooftop Lounge, Nairobi.jpg",
    "File:Sample Rooftop Lounge (terrace).jpg",
    "File:Sample Rooftop Lounge terrace 2019.jpg",
])
def test_place_only_titles_in_the_new_forms_still_match(title):
    assert file_skip(parse_page(page(1, title)), LOUNGE, []) is None


@pytest.mark.parametrize("title", [
    "File:Carnivore restaurant BY JANE WANJIRU.jpg",
    "File:Jane Wanjiru, Carnivore restaurant.jpg",
    "File:John Kamau dining at Carnivore.jpg",
])
def test_a_held_file_with_a_new_name_form_is_removed_on_refresh(title):
    carnivore = Place("00000000-0000-4000-8000-000000000002", "Carnivore", 36.8, -1.27, "restaurant")
    src, ph = held_lounge()
    held, _ = link_held(src, ph)
    diff = Diff()
    plan_refresh(diff, held, {"10": parse_page(page(10, title))}, {LOUNGE.id: carnivore}, NAIROBI, [])
    assert [(h.pageid, w) for h, w in diff.removes] == [("10", "person_name")]


@pytest.mark.parametrize("title", ["File:Sample Rooftop Lounge terrace.jpg",
                                   "File:Sample Rooftop Lounge Nairobi at night.jpg",
                                   "File:Sample Rooftop Lounge in Westlands.jpg"])
def test_a_title_naming_only_the_place_still_matches(title):
    assert file_skip(parse_page(page(1, title)), LOUNGE, []) is None


def test_a_held_file_whose_title_now_names_a_person_is_removed_on_refresh():
    src, ph = held_lounge()
    held, _ = link_held(src, ph)
    diff = Diff()
    f = parse_page(page(10, "File:Sample Rooftop Lounge by Jane Wanjiru.jpg"))
    plan_refresh(diff, held, {"10": f}, {LOUNGE.id: LOUNGE}, NAIROBI, [])
    assert [(h.pageid, w) for h, w in diff.removes] == [("10", "person_name")]
    assert diff.updates == []


@pytest.mark.parametrize("title,cats,mime", [
    ("File:Sample Rooftop Lounge location map.png", (), "image/png"),
    ("File:Sample Rooftop Lounge logo.png", (), "image/png"),
    ("File:Sample Rooftop Lounge.jpg", ("Diagrams of buildings",), "image/jpeg"),
    ("File:Sample Rooftop Lounge.svg", (), "image/svg+xml"),
])
def test_maps_logos_and_diagrams_are_not_matched(title, cats, mime):
    f = parse_page(page(1, title, categories=cats, mime=mime))
    assert file_skip(f, LOUNGE, []) == "not_a_photo"


def test_small_images_are_not_matched():
    f = parse_page(page(1, "File:Sample Rooftop Lounge.jpg", width=640, height=480))
    assert file_skip(f, LOUNGE, []) == "too_small"


@pytest.mark.parametrize("place,text,ok", [
    ("Java House Westlands", "Westlands", False),
    ("Java House Westlands", "Java House Westlands interior", True),
    ("Sky Bar", "Sky over Nairobi", False),
    ("Sky Bar", "Sky Bar terrace at night", True),
    ("Carnivore Restaurant", "Carnivore Nairobi entrance", True),
    ("The Club", "The Club entrance", False),  # no distinctive word
    ("Sample Rooftop Lounge", "Sample Rooftp Lounge", True),  # spelling variant (match.py score)
])
def test_name_evidence_rules(place, text, ok):
    assert names_place(place, text) is ok


def test_at_most_three_a_place_nearest_first():
    files = [parse_page(page(i, f"File:Sample Rooftop Lounge {i}.jpg", lat=-1.2700 - i * 0.0001)) for i in range(1, 6)]
    diff = Diff()
    plan_place(diff, LOUNGE, files, 0, set(), [])
    assert [p.pageid for p in diff.adds] == ["1", "2", "3"] and MAX_PER_PLACE == 3
    diff2 = Diff()
    plan_place(diff2, LOUNGE, files, 2, set(), [])
    assert len(diff2.adds) == 1


@pytest.mark.parametrize("place", [
    Place(LOUNGE.id, LOUNGE.name, LOUNGE.lng, LOUNGE.lat, "other"),
    Place(LOUNGE.id, LOUNGE.name, LOUNGE.lng, LOUNGE.lat, "drinks", status="closed_permanently"),
    Place(LOUNGE.id, LOUNGE.name, LOUNGE.lng, LOUNGE.lat, "drinks", listing_status="removed"),
    Place(LOUNGE.id, LOUNGE.name, LOUNGE.lng, LOUNGE.lat, "drinks", held=True),
    Place(LOUNGE.id, LOUNGE.name, 0.0, 51.5, "drinks"),
])
def test_places_that_are_not_searched(place):
    t = FakeTransport()
    rep, _ = run(FakeStore(places=[place]), t)
    assert rep.counts["places_searched"] == 0 and [u for u in t.urls if "geosearch" in u] == []


def test_a_venue_opt_out_stops_the_job_for_that_place_and_removes_its_photos():
    held_src = [("77", LOUNGE.id, "CC-BY-4.0", f"Wikimedia Commons, CC BY 4.0, {file_page_url('File:A.jpg')}")]
    held_ph = [("ph-1", LOUNGE.id, thumb_url("File:A.jpg"))]
    store = FakeStore(optouts=[("sample rooftop lounge", "venue")], sources=held_src, photos=held_ph)
    t = FakeTransport()
    rep, _ = run(store, t)
    assert rep.counts["places_searched"] == 0 and [u for u in t.urls if "/w/api.php" in u] == []
    assert [(h.pageid, why) for h, why in store.applied[0].removes] == [("77", "venue_opted_out")]


# No author, uploader or contact reaches a row or a log line --------------------------------------


def test_no_author_uploader_or_contact_value_is_written_or_logged(capsys):
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    store = FakeStore()
    rep, lines = run(store, t)
    assert rep.counts["added"] == 1
    out = json.dumps(store.written_rows()) + "\n".join(lines + rep.lines()) + capsys.readouterr().out
    for s in SENTINELS:
        assert s.lower() not in out.lower()


# Row shaping and reruns ---------------------------------------------------------------------------


def test_rows_carry_source_licence_credit_file_page_and_link_only():
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    store = FakeStore()
    run(store, t)
    photo, prov = store.written_rows()
    assert photo == {
        "place_id": LOUNGE.id, "origin": "link_only", "source_id": store.state.id, "licence": "CC-BY-SA-4.0",
        "credit": "Wikimedia Commons, CC BY-SA 4.0",
        "outside_url": thumb_url("File:Sample Rooftop Lounge terrace.jpg"),
    }
    page_url = "https://commons.wikimedia.org/wiki/File:Sample_Rooftop_Lounge_terrace.jpg"
    assert prov["source"] == "wikimedia_commons" and prov["source_id"] == "10"
    assert prov["attribution"] == f"Wikimedia Commons, CC BY-SA 4.0, {page_url}"
    assert set(prov["raw_facts"]) == {"file_page", "licence_url", "title", "distance_m"}
    assert prov["raw_facts"]["file_page"] == page_url
    assert prov["raw_facts"]["licence_url"] == "https://creativecommons.org/licenses/by-sa/4.0/"


def held_lounge(pageid="10", title="File:Sample Rooftop Lounge terrace.jpg", licence="CC-BY-SA-4.0"):
    src = [(pageid, LOUNGE.id, licence, f"Wikimedia Commons, CC BY-SA 4.0, {file_page_url(title)}")]
    ph = [("ph-" + pageid, LOUNGE.id, thumb_url(title))]
    return src, ph


def test_a_rerun_adds_nothing_twice_and_refreshes_what_it_holds():
    src, ph = held_lounge()
    f = page(10, "File:Sample Rooftop Lounge terrace.jpg", licence="cc-by-4.0", short="CC BY 4.0")
    t = FakeTransport(answers=[answer(f), answer(f)])  # refresh by page id, then the place search
    store = FakeStore(sources=src, photos=ph)
    run(store, t)
    d = store.applied[0]
    assert d.adds == [] and [(h.pageid, p.licence) for h, p in d.updates] == [("10", "CC-BY-4.0")]
    assert d.updates[0][0].photo_ids == ("ph-10",)


@pytest.mark.parametrize("fetched,why", [
    ({"pageid": 10, "title": "File:Sample Rooftop Lounge terrace.jpg", "missing": True}, "deleted"),
    (page(10, "File:Sample Rooftop Lounge terrace.jpg", licence="cc-by-sa-3.0", short="CC BY-SA 3.0"), "relicensed"),
    (page(10, "File:Sample Rooftop Lounge terrace.jpg", categories=["Crowds in Nairobi"]), "people"),
])
def test_deleted_relicensed_or_now_people_files_are_removed(fetched, why):
    src, ph = held_lounge()
    held, _ = link_held(src, ph)
    diff = Diff()
    plan_refresh(diff, held, {"10": parse_page(fetched)}, {LOUNGE.id: LOUNGE}, NAIROBI, [])
    assert [(h.pageid, w, h.photo_ids) for h, w in diff.removes] == [("10", why, ("ph-10",))]


def test_a_file_not_rechecked_this_run_is_left_alone():
    src, ph = held_lounge()
    held, _ = link_held(src, ph)
    diff = Diff()
    plan_refresh(diff, held, {}, {LOUNGE.id: LOUNGE}, NAIROBI, [])
    assert diff.removes == [] and diff.updates == []


def test_photos_without_a_provenance_row_are_cleared():
    held, orphans = link_held([], [("ph-x", LOUNGE.id, thumb_url("File:Gone.jpg"))])
    assert held == [] and orphans == ["ph-x"]


# Takedown -----------------------------------------------------------------------------------------


@pytest.mark.parametrize("url", [
    "https://commons.wikimedia.org/wiki/File:Sample_Rooftop_Lounge_terrace.jpg",
    "https://commons.wikimedia.org/wiki/File:Sample%20Rooftop%20Lounge%20terrace.jpg",
    "https://commons.m.wikimedia.org/wiki/file:Sample_Rooftop_Lounge_terrace.jpg",
    "https://commons.wikimedia.org/w/index.php?title=File:Sample_Rooftop_Lounge_terrace.jpg",
    thumb_url("File:Sample Rooftop Lounge terrace.jpg"),
    original_url("File:Sample Rooftop Lounge terrace.jpg"),
])
def test_takedown_urls_are_read_in_every_common_form(url):
    assert title_from_url(url) == "File:Sample Rooftop Lounge terrace.jpg"


@pytest.mark.parametrize("url", ["https://example.org/wiki/File:A.jpg",
                                 "https://commons.wikimedia.org/wiki/Category:Nairobi", "not a url"])
def test_takedown_refuses_other_urls(url):
    assert title_from_url(url) is None


def test_thumbnail_path_follows_mediawiki_hashing():
    assert original_url("File:Example.jpg") == "https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg"
    assert thumb_url("Example.jpg").endswith("/thumb/a/a9/Example.jpg/960px-Example.jpg")


class TakedownStore(FakeStore):
    def takedown(self, file_page, urls, request):
        self.taken = (file_page, urls, request)
        self._optouts.append((file_page.lower(), "url"))
        return {"photos_removed": 1, "provenance_removed": 1}


def test_a_taken_down_file_is_recorded_and_never_added_again():
    store = TakedownStore()
    rep = commons.takedown(store, "https://commons.wikimedia.org/wiki/File:Sample_Rooftop_Lounge_terrace.jpg",
                           "2b8f3c1e-0000-4000-8000-000000000009")
    assert rep.state == "taken_down" and store.taken[2] == "2b8f3c1e-0000-4000-8000-000000000009"
    assert thumb_url("File:Sample Rooftop Lounge terrace.jpg") in store.taken[1]
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    run(store, t)
    assert store.applied[0].adds == [] and store.applied[0].counts["skipped:taken_down"] == 1


def test_takedown_rejects_a_bad_request_id():
    assert commons.takedown(TakedownStore(), file_page_url("File:A.jpg"), "nope").exit_code == 2


class PlaceTakedownStore(FakeStore):
    """No network and no source switch is read: takedown_place is the only call made."""

    def takedown_place(self, place_id, request):
        self.calls.append("takedown_place")
        self.taken_place = (place_id, request)
        self._optouts.append((commons_venue_pattern(place_id), "venue"))
        self.photos = [p for p in self.photos if p[1] != place_id]
        self.sources = [s for s in self.sources if s[1] != place_id]
        return {"photos_removed": 1, "provenance_removed": 1}


def test_a_venue_takedown_acts_at_once_with_the_source_paused_and_no_network():
    src, ph = held_lounge()
    store = PlaceTakedownStore(paused=True, sources=src, photos=ph)
    rep = commons.takedown_place(store, LOUNGE.id.upper(), "2b8f3c1e-0000-4000-8000-000000000009")
    assert rep.state == "taken_down" and rep.exit_code == 0
    assert rep.counts == {"photos_removed": 1, "provenance_removed": 1}
    assert store.calls == ["takedown_place"]  # no source() or apply(): not blocked by the switch
    assert store.taken_place == (LOUNGE.id, "2b8f3c1e-0000-4000-8000-000000000009")
    assert (f"wikimedia_commons:{LOUNGE.id}", "venue") in store._optouts
    assert (LOUNGE.id, "venue") not in store._optouts  # never the plain, global id
    assert store.photos == [] and store.sources == []


@pytest.mark.parametrize("place,request_id", [("not-a-uuid", None), ("", None), (LOUNGE.id, "nope")])
def test_a_venue_takedown_rejects_a_bad_id_before_touching_the_database(place, request_id):
    store = PlaceTakedownStore()
    assert commons.takedown_place(store, place, request_id).exit_code == 2
    assert store.calls == []


def test_the_venue_takedown_command_needs_no_contact_and_no_network(capsys):
    store = PlaceTakedownStore(paused=True)

    class Conn:
        def close(self):
            pass

    import tonightly_ingest.commons_load as load

    original = load.PgStore
    load.PgStore = lambda conn: store
    try:
        code = commons.main(["takedown", "--place", LOUNGE.id], connect=lambda: Conn(), transport=FailingTransport(),
                            env={})
    finally:
        load.PgStore = original
    assert code == 0 and store.taken_place == (LOUNGE.id, None)
    assert "removed" in capsys.readouterr().out


def test_takedown_needs_a_url_or_a_place_and_not_both():
    for argv in (["takedown"], ["takedown", "--url", "x", "--place", LOUNGE.id]):
        with pytest.raises(SystemExit):
            commons.main(argv, connect=lambda: None, env={})


def test_the_venue_takedown_sql_touches_only_this_place_and_this_source():
    from tonightly_ingest import commons_load as load

    assert "source_id = %(src)s AND place_id" in load.TAKEDOWN_PLACE_PHOTOS
    assert "source = %(key)s AND place_id" in load.TAKEDOWN_PLACE_SOURCES
    assert "'venue'" in load.ADD_VENUE_OPTOUT
    assert "commons_venue_pattern(place_id)" in inspect.getsource(load.PgStore.takedown_place)


def test_the_commons_venue_optout_counts_for_that_place_only_and_plain_ones_still_count():
    from tonightly_ingest.commons_match import commons_venue_pattern, venue_opted_out

    pat = commons_venue_pattern(LOUNGE.id.upper())
    assert pat == f"wikimedia_commons:{LOUNGE.id.lower()}"
    assert venue_opted_out(LOUNGE, [(pat, "venue")])
    other = replace(LOUNGE, id="2b8f3c1e-0000-4000-8000-0000000000aa", name="Another Place")
    assert not venue_opted_out(other, [(pat, "venue")])
    assert not venue_opted_out(LOUNGE, [(pat, "url")])
    assert venue_opted_out(LOUNGE, [(LOUNGE.id, "venue")])  # admin console: plain id
    assert venue_opted_out(LOUNGE, [(LOUNGE.name.upper(), "venue")])  # admin console: name


def test_dry_run_writes_nothing():
    t = FakeTransport(answers=[answer(page(10, "File:Sample Rooftop Lounge terrace.jpg"))])
    store = FakeStore()
    rep, _ = run(store, t, dry_run=True)
    assert rep.state == "dry_run" and rep.counts["added"] == 1 and "apply" not in store.calls


def test_commons_file_has_no_author_field():
    assert not {"artist", "author", "user", "uploader", "credit"} & set(CommonsFile.__dataclass_fields__)


def test_held_dataclass_reads_title_back_from_attribution():
    src, ph = held_lounge()
    held, _ = link_held(src, ph)
    assert held == [Held("10", LOUNGE.id, "CC-BY-SA-4.0", "File:Sample Rooftop Lounge terrace.jpg", ("ph-10",))]
