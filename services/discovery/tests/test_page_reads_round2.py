"""pxread1, repair of round 2: a fact never carries a newer date than its own read, on the whole way from the page to
what a person sees. Made-up pages only. The last test here walks an event along that way in random orders; the leg
in Tilly's own code has the same walk in services/agents/test/page-reads.test.ts.
"""

from __future__ import annotations

import json
import random
from collections import Counter
from dataclasses import replace
from datetime import datetime, timedelta

import pytest

from discovery.adapters.eventbrite import TOKEN_ENV
from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.config import SourceConfig, load_city
from discovery.db import connect_postgres
from discovery.dedupe import dedupe, merge_items
from discovery.fetch import FetchError, PoliteFetcher, Response
from discovery.freshness import run_rechecks
from discovery.models import Decision, Event, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.pages import PageStates, content_hash, page_mark
from discovery.pipeline import run
from discovery.scoring import Verdict
from discovery.store import Store
from discovery.writer import LiveWriter

from conftest import FIXTURES, NOW, PG_URL
from test_page_reads import HTML, PAGE, START, World, most_viewed, raw, recheck

MINUTE = timedelta(minutes=1)
HOUR = timedelta(hours=1)
DAY = timedelta(days=1)
SATURDAY = NOW.replace(hour=20) + 2 * DAY  # NOW is a Thursday
OTHER = HTML.replace("Doors at seven", "Doors at nine, KES 2,500")


def when(row, col):
    return datetime.fromisoformat(str(row[col])) if row[col] else None


def dates(w: World, item: str):
    row = w.seed.get(item)
    return when(row, "last_checked"), when(row, "checked_at")


# ------------------------------------------------------------------ major 1: a re-check reads the status only


@pytest.mark.parametrize("now_says,moves", [(HTML, True), (OTHER, False), (HTML + "<!-- 17 ms --><script>1</script>", True)])
def test_a_recheck_dates_the_facts_only_when_their_page_is_the_same(tmp_path, now_says, moves):
    w = World(tmp_path, {PAGE: (200, now_says)})
    w.event("a", SATURDAY)
    w.facts_from(HTML)
    [r] = recheck(w)
    assert r.action == "unchanged"
    assert dates(w, "evt_a") == (START if moves else NOW, START)  # (the facts, the look)


def test_a_changed_page_still_gives_its_status_with_the_new_time(tmp_path):
    w = World(tmp_path, {PAGE: (200, OTHER.replace("</main>", "<p>Sold out</p></main>"))})
    w.event("a", SATURDAY)
    w.facts_from(HTML)
    recheck(w)
    row = w.seed.get("evt_a")
    assert (row["status"], row["checked_status"]) == ("sold_out", "sold_out") and dates(w, "evt_a") == (NOW, START)


def test_with_nothing_kept_to_compare_with_the_date_stays(tmp_path):
    w = World(tmp_path)
    w.event("a", SATURDAY)
    recheck(w)
    assert dates(w, "evt_a") == (NOW, START)


def test_nor_does_it_move_when_what_is_kept_comes_from_another_read(tmp_path):
    """The page was read again after the item was saved (that run stopped half-way): its mark says nothing of our facts."""
    w = World(tmp_path)
    w.event("a", SATURDAY)
    w.facts_from(HTML)
    items = json.loads(w.seed.db.execute("select items from discovery_page_state").fetchone()[0])
    for i in items:
        i["fetched_at"] = (NOW + HOUR).isoformat()
    w.seed.db.execute("update discovery_page_state set items = ?", (json.dumps(items),))
    w.seed.db.commit()
    recheck(w)
    assert dates(w, "evt_a") == (NOW, START)


@pytest.mark.parametrize("page", [
    "<html><main><h1>Marula Night</h1><p>" + "Live music in the garden. " * 700 + "</p><p>Tickets KES {}</p></main></html>",
    "<html><head><script type='application/ld+json'>{{\"@type\": \"Event\", \"offers\": {{\"price\": {}}}}}</script></head><main>x</main></html>",
])
def test_a_price_anywhere_on_the_page_counts(tmp_path, page):
    """The hash that says "read no further" stops after the first 12,000 characters; the one that confirms facts must not."""
    before, after = page.format(1000), page.format(2500)
    if "garden" in page:
        assert content_hash(Response(PAGE, 200, before)) == content_hash(Response(PAGE, 200, after))
    assert page_mark(Response(PAGE, 200, before)) != page_mark(Response(PAGE, 200, after))
    w = World(tmp_path, {PAGE: (200, after)})
    w.event("a", SATURDAY)
    w.facts_from(before)
    recheck(w)
    assert dates(w, "evt_a") == (NOW, START)


@pytest.mark.parametrize("kept", [True, False])
def test_an_event_whose_page_changed_is_not_asked_again_each_hour(tmp_path, kept):
    w = World(tmp_path, {PAGE: (200, OTHER)})
    w.event("a", SATURDAY)
    if kept:
        w.facts_from(HTML)
    w.seed.db.execute("update discovery_items set next_check_at = ?", ((NOW + 5 * DAY).isoformat(),))  # only the weekend check is due
    w.seed.db.commit()
    for _ in range(4 * 10):  # Thursday 13:00 to 23:00, the job every 15 minutes
        recheck(w)
        w.at += 15 * MINUTE
    w.seed.db.execute("update discovery_items set next_check_at = ?", ((NOW + 5 * DAY).isoformat(),))
    w.seed.db.commit()
    w.at = START + DAY  # and once more on Friday
    for _ in range(4 * 6):
        recheck(w)
        w.at += 15 * MINUTE
    asked = w.reads_of()
    assert [t for t in asked if t.date() == START.date()] == [START]
    assert [t for t in asked if t.date() != START.date()] == [START + DAY]


def test_the_stale_mark_goes_by_the_last_look(tmp_path):
    w = World(tmp_path, {PAGE: (200, OTHER)})
    w.at = START + 2 * DAY  # Saturday: the facts are 52 hours old, and the event starts tonight
    w.event("a", SATURDAY)
    w.event("b", SATURDAY, "https://other.example/b")  # no answer from this page
    w.facts_from(HTML)
    w.pages["https://other.example/b"] = "down"
    recheck(w)
    assert dates(w, "evt_a") == (NOW, w.at)
    assert [bool(w.seed.get(i)["stale"]) for i in ("evt_a", "evt_b")] == [False, True]


def test_a_merged_event_is_as_old_as_the_page_that_was_not_seen_again(tmp_path):
    w = World(tmp_path)
    second = "https://second.example/events/night"
    a = Event(id="evt_a", title="Marula Night", start=SATURDAY, end=None, timezone="Africa/Nairobi", category="events", ticket_url=PAGE,
              sources=[w.link(PAGE)], first_seen=NOW, last_checked=NOW)
    b = replace(a, id="evt_b", ticket_url=None, price_min=1000, last_checked=NOW - DAY,
                sources=[SourceLink("web:second", SourceType.WEB_SEARCH, second, "t", NOW - DAY)])
    w.seed.seed_source_checks({"ticketing:partner": 0, "web:second": 0}, NOW)
    w.seed.save(merge_items([a, b], "evt_a", NOW, 1.0, []), Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, NOW)
    w.facts_from(HTML)
    recheck(w)
    assert dates(w, "evt_a") == (NOW - DAY, START)  # the price is from the second page
    w.seed.save(merge_items([a, replace(b, price_min=None)], "evt_a", NOW, 1.0, []), Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, NOW)
    w.at += HOUR
    recheck(w)
    assert dates(w, "evt_a") == (START + HOUR, START + HOUR)  # all of it is from the first


def test_an_answer_of_the_official_interface_is_a_look_and_no_read_of_the_facts(make_store, monkeypatch):
    from test_eventbrite import NOW as THEN
    from test_eventbrite_rechecks import Api, _store_event

    monkeypatch.setenv(TOKEN_ENV, "made-up")
    store = make_store()
    _store_event(store)
    api = Api().on("/v3/events/", text=json.dumps({"id": "900000000001", "status": "live"}))
    [r] = run_rechecks(store, api.fetcher(), OptOutList(), THEN)
    [row] = store.live_items()
    assert r.action == "unchanged" and (when(row, "last_checked"), when(row, "checked_at")) == (THEN - DAY, THEN)


@pytest.mark.parametrize("job", [most_viewed, recheck])
def test_places_the_same(tmp_path, job):
    w = World(tmp_path, {PAGE: (200, OTHER)})
    w.place()
    w.facts_from(HTML)
    job(w)
    assert dates(w, "plc_a") == (NOW, START)
    w.at += 8 * DAY
    w.seed.db.execute("update discovery_items set next_check_at = ?", (NOW.isoformat(),))
    w.seed.db.commit()
    job(w)  # nothing new since our last look, but still not the page that the facts came from
    assert dates(w, "plc_a") == (NOW, w.at)
    w.pages[PAGE] = (200, HTML)
    w.at += 8 * DAY
    w.seed.db.execute("update discovery_items set next_check_at = ?", (NOW.isoformat(),))
    w.seed.db.commit()
    job(w)
    assert dates(w, "plc_a") == (w.at, w.at)


@pytest.mark.parametrize("read_tag,moves", [('"v1"', True), ('"v0"', False), (None, False)])
def test_a_304_to_the_most_viewed_check_confirms_only_the_page_it_was_asked_about(tmp_path, read_tag, moves):
    w = World(tmp_path)
    w.place()
    w.facts_from(HTML if moves else OTHER, headers={"etag": read_tag} if read_tag else {})
    plain = w.web

    def web(url, headers, timeout):
        got = plain(url, headers, timeout)
        got.headers["etag"] = '"v1"'
        return replace(got, status=304, text="") if headers.get("If-None-Match") == '"v1"' else got

    w.web = web
    most_viewed(w)
    w.at += 8 * DAY
    assert [r.http_status for r in most_viewed(w).results] == [304]
    assert dates(w, "plc_a") == (w.at if moves else NOW, w.at)


# ------------------------------------------------------------------ major 4: "changed since?" is asked of one page only


def dated_web(w: World, made: dict[str, datetime]):
    """Pages with a Last-Modified, that answer "not changed" when they are not newer than the question."""
    plain = w.web

    def web(url, headers, timeout):
        got = plain(url, headers, timeout)
        if url in made and got.status == 200:
            got.headers["last-modified"] = made[url].isoformat()
            since = headers.get("If-Modified-Since")
            if since and made[url] <= datetime.fromisoformat(since):
                return replace(got, status=304, text="")
        return got

    w.web = web


@pytest.mark.parametrize("first,then", [("B", "C"), ("A", "C"), ("B", "A")])
def test_a_forward_that_moves_is_read_in_full(tmp_path, first, then):
    """The address answers itself (A), or forwards to B or to C. What came first is newer than what comes next, so
    "changed since?" would say no about another page's facts."""
    urls = {"A": PAGE, "B": "https://partner.example/b", "C": "https://partner.example/c"}
    w = World(tmp_path, {u: (200, HTML.replace("Marula", k)) for k, u in urls.items()})
    dated_web(w, {urls[first]: NOW - DAY, urls[then]: NOW - 9 * DAY})
    own = w.pages[PAGE]

    def night(at):
        w.pages[PAGE] = own if at == "A" else (302, "", urls[at])
        store, f = w.process()
        try:
            return PageStates(store).read(f, "ticketing:partner", PAGE, lambda r: [replace(raw(), fields={"title": r.text[16:30]})], w.at)
        finally:
            store.db.commit()

    [was] = night(first)
    w.at += DAY
    [now] = night(then)
    assert now.fields != was.fields and now.fetched_at == w.at


def test_the_question_is_still_asked_of_a_page_that_answers_itself(tmp_path):
    w = World(tmp_path)
    dated_web(w, {PAGE: NOW})
    for _ in range(2):
        store, f = w.process()
        PageStates(store).read(f, "ticketing:partner", PAGE, lambda r: [raw()], w.at)
        store.db.commit()
        w.at += DAY
    store, _ = w.process()
    assert when(json.loads(store.db.execute("select items from discovery_page_state").fetchone()[0])[0], "fetched_at") == START + DAY
    assert len(w.reads_of()) == 2


# ------------------------------------------------------------------ minor 5: every fact a merged event shows


@pytest.mark.parametrize("fact", [{"performers": ["Made Up Trio"]}, {"organiser": "Made Up Events Ltd"}, {"address": "1 Example Lane"}, {"age_limit": "18+"}, {"price_min": 500.0}])
def test_an_older_record_that_gave_any_shown_fact_dates_the_merged_event(fact):
    new = Event(id="a", title="Marula Night", start=SATURDAY, end=None, timezone="Africa/Nairobi", category="music", last_checked=NOW,
                sources=[SourceLink("a", SourceType.PARTNER_FEED, "https://a.example/e", "t", NOW)])
    old = replace(new, id="b", last_checked=NOW - DAY, sources=[SourceLink("b", SourceType.WEB_SEARCH, "https://b.example/e", "t", NOW - DAY)])
    assert merge_items([new, old], "x", NOW, 1.0, []).item.last_checked == NOW  # it gave nothing of its own
    assert merge_items([new, replace(old, **fact)], "x", NOW, 1.0, []).item.last_checked == NOW - DAY
    # The one that names the event is always among them.
    first = replace(new, last_checked=NOW - DAY, start=None)
    assert merge_items([first, replace(old, last_checked=NOW)], "x", NOW, 1.0, []).item.last_checked == NOW - DAY


# ------------------------------------------------------------------ the whole way, to the listing a person sees (Postgres)

A, B, C, D = (f"https://{x}.example/events/night" for x in ("a", "b", "c", "d"))
SHOW = NOW.replace(hour=18) + 12 * DAY
ACTS = [f"Made Up {x}" for x in ("Trio", "Quartet", "Choir", "Orchestra", "Brass", "Drummers", "Singers", "Strings", "Duo", "Band")]
CLEARED = "".join(f"""
[[site]]
name = "Made up {h}"
host = "{h}.example"
allowed_paths = ["/events/"]
robots = "test"
terms = "test"
checked = "2026-12-03"
where = "test"
cleared = "yes"
reason = "test site"
""" for h in "abcd")


def pg(test):
    return pytest.mark.postgres(pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")(test))


class Way:
    """One made-up web, one clock, one database (rolled back), and the real jobs in between. `true` holds the last time
    that a page we asked really said a fact; what a person typed is as old as the listing was when it was typed."""

    tag = "<script type='application/ld+json'>"  # how the pages write the tag of their data block

    def __init__(self, tmp_path, both=True):
        self.at, self.n = START, 0
        self.conn = connect_postgres(PG_URL)
        self.conn.no_commit = True
        self.store = Store(conn=self.conn)
        (tmp_path / "clear.toml").write_text(CLEARED)
        self.city = load_city("nairobi", FIXTURES / "config")
        self.city.sources = [
            SourceConfig(f"jsonld:{k}", "jsonld", kind, "facts", onboarded=True, options={"seeds": [url], "clearance_file": "clear.toml"})
            for k, url, kind in (("a", A, SourceType.STRUCTURED_MARKUP), ("b", B, SourceType.TICKETING), ("d", D, SourceType.STRUCTURED_MARKUP))]
        self.city.rules.publish_at = 0.5
        self.dir = tmp_path
        self.writer = LiveWriter(self.store, self.city)
        self.conn.execute("select set_config('tonightly.source', 'overture', true)")
        self.conn.execute("""insert into places (name, category, location, status, listing_status, source_ids, last_verified)
                             values ('Made Up Marula Hall', 'food', 'SRID=4326;POINT(36.79 -1.27)', 'open', 'live', '{"overture": "fx"}', now())""")
        self.conn.execute("select set_config('tonightly.source', '', true)")
        self.writer.ensure_sources(self.at)
        self.pages: dict[str, dict] = {}
        self.forward = self.down = False
        self.true: dict[tuple, datetime] = {}
        self.asked: list[tuple[str, datetime]] = []
        self.ours, self.typed = True, False
        for url in (A, B, C) if both else (A, C):
            self.change(url)
        self.pages[C]["made"] = self.at - 30 * DAY  # the page behind A's forward is an old one

    def close(self):
        self.conn.raw.rollback()
        self.conn.close()

    # ---- the web

    def change(self, url):
        self.n += 1
        was = self.pages.get(url, {})
        self.pages[url] = {"price": 1000 + self.n, "starts": SHOW + (self.n % 60) * MINUTE, "acts": ACTS[self.n % 10] if url != B else None,
                           "made": self.at, "title": was.get("title", "Marula Night")}

    def facts(self, url):
        p = self.pages[url]
        return [("price", p["price"]), ("starts", p["starts"]), ("acts", p["acts"])]

    def web(self, url, headers, timeout):
        if url.endswith("robots.txt"):
            return Response(url=url, status=404, text="", final_url=url)
        self.asked.append((url, self.at))
        if self.down and url == A:
            raise FetchError(f"{url}: timed out")
        if self.forward and url == A:
            return Response(url=url, status=302, text="", final_url=url, location=C)
        if url not in self.pages:
            return Response(url=url, status=404, text="", final_url=url)
        p = self.pages[url]
        if self.ours:
            self.true.update({f: self.at for f in self.facts(url)})
        since = headers.get("If-Modified-Since")
        if since and p["made"] <= datetime.fromisoformat(since):
            return Response(url=url, status=304, text="", final_url=url)
        node = {"@type": "MusicEvent", "@id": url, "name": p["title"], "startDate": p["starts"].isoformat(),
                "location": {"@type": "Place", "name": "Made Up Marula Hall", "geo": {"latitude": -1.27, "longitude": 36.79}},
                "offers": {"@type": "Offer", "price": p["price"], "priceCurrency": "KES"}, "eventStatus": "https://schema.org/EventScheduled"}
        if p["acts"]:
            node["performer"] = {"@type": "MusicGroup", "name": p["acts"]}
        text = f"<html><head>{self.tag}{json.dumps(node)}</script></head><main><h1>{p['title']}</h1></main></html>"
        return Response(url=url, status=200, text=text, content_type="text/html", final_url=url, headers={"last-modified": p["made"].isoformat()})

    def fetcher(self):
        return PoliteFetcher(transport=self.web, min_interval=0, sleep=lambda s: None, reads=self.store.page_reads(lambda: self.at))

    # ---- the jobs and the people

    def main(self):
        rows = self.conn.execute("""select i.id from discovery_items i join discovery_item_sources s on s.item_id = i.id
                                     where s.source_id in ('jsonld:a', 'jsonld:b') order by i.listing_id is null, i.id limit 1""").fetchall()
        return self.store.get(rows[0][0]) if rows else None

    def listing(self):
        """The listing that a person sees for this night."""
        i = self.main()
        return self.conn.execute("select * from events where id = ? and listing_status = 'live'", (i["listing_id"],)).fetchone() if i and i["listing_id"] else None

    def sync(self):
        rep = self.writer.sync(self.at)
        assert not rep.errors, rep.errors

    def nightly(self):
        rep = run(self.city, "all", store=self.store, fetcher=self.fetcher(), optout=OptOutList(), now=self.at, data_dir=self.dir, dry_run=False,
                  known_venues=self.writer.known_venues())
        assert not [e for e in rep.errors if "timed out" not in e and "not looked up again" not in e and "404" not in e], rep.errors
        self.sync()

    def recheck(self):
        self.conn.execute("update discovery_items set next_check_at = ?", (self.at.isoformat(),))
        run_rechecks(self.store, BudgetedFetcher(self.fetcher(), SourceBudget()), OptOutList(), self.at)
        self.sync()

    def approved(self):
        """A person approves it. A listing that is in the app gets the time of the click, as the console gave it
        before pxread1_01: rows from then are still there. One that waits keeps its time: the console's own buttons leave it (pxread1_01, pressed in round 3's tests)."""
        i = self.main()
        if i and i["listing_id"] and not i["human_resolved"]:
            self.store.resolve(i["id"], "approved", "staff", self.at)
            if i["listing_role"] == "created" and not self.typed:
                self.conn.execute("update events set last_checked = ? where id = ? and listing_status = 'live'", (self.at.isoformat(), i["listing_id"]))
            self.sync()

    def edited(self):
        row = self.listing()
        if row:
            self.n, self.typed = self.n + 1, True
            self.true["price", 1000 + self.n] = when(row, "last_checked")
            self.conn.execute("reset role")
            self.conn.execute("update events set price_from_minor = ? where id = ?", ((1000 + self.n) * 100, row["id"]))
            self.conn.execute("set role tonightly_discovery")

    def merged(self):
        """A person says that the find of a third page, which we did not dare to join, is the same night."""
        i = self.main()
        if D not in self.pages:
            self.change(D)
            self.pages[D].update(title="Marula Late Session", starts=SHOW + 100 * MINUTE + self.n * MINUTE)
            self.nightly()
        other = self.conn.execute("select item_id from discovery_item_sources where source_id = 'jsonld:d'").fetchone()
        if i and other and other[0] != i["id"]:
            self.store.resolve(other[0], "merged", "staff", self.at, same_as=i["id"])
            self.sync()

    def other_reader(self):
        """Tilly, or any other job, reads a page: our kept facts are no newer for it."""
        self.ours = False
        try:
            self.fetcher().get(random.Random(self.n).choice([A, B]))
        except FetchError:
            pass
        self.ours = True

    # ---- what must hold

    def check(self, trail):
        row, item = self.listing(), self.main()
        if row:
            shown = [("price", row["price_from_minor"] / 100), ("starts", when(row, "starts_at")), *(("acts", a) for a in row["performers"])]
            for f in shown:
                assert when(row, "last_checked") <= self.true[f], (f, trail)
            assert when(row, "last_seen") <= max(t for _, t in self.asked), ("last seen", trail)
        if item:
            e = self.store.item(item["id"])
            for f in [("price", e.price_min), ("starts", e.start), *(("acts", a) for a in e.performers)]:
                assert e.last_checked <= self.true[f], (f, trail)


@pytest.fixture
def way(tmp_path):
    w = Way(tmp_path, both=False)
    yield w
    w.close()


def approve(w):
    w.approved()


def edit(w):
    """Staff put a title right; the facts are still what was read."""
    w.conn.execute("reset role")
    w.conn.execute("update events set title = 'Marula  Night!' where id = ?", (w.listing()["id"],))
    w.conn.execute("set role tonightly_discovery")


def pause(w):
    w.conn.execute("reset role")
    w.conn.execute("update sources set paused = true where key = 'jsonld:b'")
    w.conn.execute("set role tonightly_discovery")
    w.writer.load_controls()


@pg
@pytest.mark.parametrize("person", [approve, edit])
@pytest.mark.parametrize("changes", [False, True])
def test_a_listing_that_a_person_touched_moves_its_date_only_with_its_own_facts(way, person, changes):
    way.nightly()
    person(way)
    was = way.listing()
    assert when(was, "last_checked") == START
    way.at += 2 * DAY
    if changes:
        way.change(A)
    way.nightly()
    now = way.listing()
    assert now["price_from_minor"] == was["price_from_minor"]  # it keeps what the person saw
    assert when(now, "last_checked") == (START if changes else way.at)


@pg
@pytest.mark.parametrize("fact,value", [("price_from_minor", 5000), ("starts_at", SHOW - HOUR), ("ends_at", SHOW + 9 * HOUR), ("venue_text", None),
                                        ("title", "Baobab Party"), ("performers", ["Somebody Else"]), ("organiser_name", "Other Events Ltd"), ("age_limit", 21), ("currency", "USD"),
                                        ("ticket_url", "https://a.example/events/other")])
def test_any_fact_that_was_not_read_tonight_holds_the_date(way, fact, value):
    way.nightly()
    way.approved()
    lid = way.listing()["id"]
    way.conn.execute("reset role")
    if fact == "venue_text":  # another hall
        way.conn.execute("update events set place_id = null, venue_text = 'Another Hall' where id = ?", (lid,))
    else:
        way.conn.execute(f"update events set {fact} = ? where id = ?", (value.isoformat() if isinstance(value, datetime) else value, lid))
    way.conn.execute("set role tonightly_discovery")
    way.at += 2 * DAY
    way.nightly()
    assert when(way.listing(), "last_checked") == START


@pg
def test_the_time_of_a_click_is_no_time_of_a_read(way):
    """A correction on the event page of the console dated the listing by the moment of the click until pxread1_02, and such
    rows are still there. The next run puts that right."""
    way.nightly()
    way.at += DAY
    way.store.resolve(way.main()["id"], "edited", "staff", way.at)
    way.conn.execute("reset role")
    way.conn.execute("update events set price_from_minor = 500000, last_checked = ? where id = ?", (way.at.isoformat(), way.listing()["id"]))
    way.conn.execute("set role tonightly_discovery")
    way.sync()
    assert way.listing()["price_from_minor"] == 500000 and when(way.listing(), "last_checked") == START


@pg
@pytest.mark.parametrize("same", [True, False])
def test_a_listing_with_a_paused_source_the_same(way, same):
    way.change(B)
    way.nightly()
    pause(way)
    way.at += DAY
    i = way.main()
    item = way.store.item(i["id"])  # another source of the item was read tonight
    way.store.update_item(replace(item, last_checked=way.at, price_min=item.price_min + (0 if same else 500)), way.at)
    way.sync()
    assert when(way.listing(), "last_checked") == (way.at if same else START)


@pg
@pytest.mark.parametrize("same", [True, False])
def test_a_listing_that_we_join_gets_our_date_only_with_our_facts(way, same):
    old = START - 5 * DAY
    p = way.pages[A]
    lid = way.conn.execute("""insert into events (title, category, starts_at, venue_text, price_from_minor, currency, label, listing_status, city_id,
                                last_seen, last_checked) values ('Marula Night', 'events', ?, 'Made Up Marula Hall', ?, 'KES', 'verified', 'live', ?, ?, ?)
                              returning id""", (p["starts"].isoformat(), p["price"] * 100 if same else 90000, way.writer.city_uuid, old.isoformat(),
                                                old.isoformat())).fetchone()[0]
    way.nightly()
    assert (str(way.main()["listing_id"]), way.main()["listing_role"]) == (str(lid), "attached")
    assert when(way.listing(), "last_checked") == (START if same else old)


@pg
@pytest.mark.parametrize("how", ["created", "approved", "attached"])
def test_last_seen_does_not_move_when_nothing_was_read(way, how):
    if how == "attached":
        way.conn.execute("""insert into events (title, category, starts_at, venue_text, label, listing_status, city_id, last_seen)
                            values ('Marula Night', 'events', ?, 'Made Up Marula Hall', 'verified', 'live', ?, ?)""",
                         (way.pages[A]["starts"].isoformat(), way.writer.city_uuid, (START - DAY).isoformat()))
    way.nightly()
    if how == "approved":
        way.approved()
    assert when(way.listing(), "last_seen") == START
    way.at += 30 * MINUTE  # inside the hour: answered from the kept copy
    way.nightly()
    way.conn.execute("update discovery_items set listing_sync_key = null")  # and the listing is written again
    way.sync()
    assert way.main()["listing_role"] == ("attached" if how == "attached" else "created")
    assert when(way.listing(), "last_seen") == START and [u for u, _ in way.asked].count(A) == 1
    way.at += DAY
    way.nightly()
    assert when(way.listing(), "last_seen") == way.at


@pg
def test_a_place_was_last_seen_when_its_page_was_read(way):
    """A plan card says "checked" with this day for a place that nobody ever checked."""
    from discovery.models import Place

    way.conn.execute("update discovery_sources set checks = 99")
    item = Place(id="plc_x", name="Made Up Baobab Terrace", category="nightlife", website=B, lat=-1.30, lng=36.70, first_seen=START - 9 * DAY,
                 last_checked=START - 9 * DAY, sources=[SourceLink("jsonld:b", SourceType.TICKETING, B, "facts", START - 9 * DAY)])
    way.store.save(dedupe([item], way.at).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), way.at, way.at)
    for _ in range(2):  # a new listing, and one that is written again
        way.conn.execute("update discovery_items set listing_sync_key = null")
        way.sync()
        row = way.conn.execute("select last_seen from places where name = 'Made Up Baobab Terrace'").fetchone()
        assert when(row, "last_seen") == START - 9 * DAY
        way.at += DAY


STEPS = [*["nightly"] * 3, *["recheck"] * 6, "approved", "edited", "merged", "other_reader", "change A", "change B", "forward", "down"]


def walk(tmp_path, seed: int, done: Counter, way=Way, steps=STEPS) -> None:
    r = random.Random(seed)
    w = way(tmp_path, both=seed % 2 == 0)  # one page tells of the night, or two
    try:
        if seed % 3 == 0:  # somebody else's listing of this night is in the app already, with facts of its own
            w.true.update({("price", 900): START - 5 * DAY, ("starts", SHOW): START - 5 * DAY})
            w.conn.execute("""insert into events (title, category, starts_at, venue_text, price_from_minor, currency, label, listing_status, city_id,
                                last_seen, last_checked) values ('Marula Night', 'events', ?, 'Made Up Marula Hall', 90000, 'KES', 'verified', 'live', ?, ?, ?)""",
                           (SHOW.isoformat(), w.writer.city_uuid, (START - 5 * DAY).isoformat(), (START - 5 * DAY).isoformat()))
        trail = ["nightly"]
        w.nightly()
        w.check(trail)
        while len(trail) < 12 and w.at < START + 9 * DAY:
            w.at += r.choice([20 * MINUTE, HOUR, 3 * HOUR, 12 * HOUR, 26 * HOUR])
            step = r.choice(steps)
            before, kept = w.listing(), w.main()
            if step.startswith("change"):
                url = {"A": A, "B": B}[step[-1]]
                if url in w.pages:
                    w.change(url)
            elif step in ("forward", "down"):
                setattr(w, step, not getattr(w, step))
            else:
                getattr(w, step)()
            trail.append(f"{step} at {w.at:%d %H:%M}")
            w.check(trail)
            after = w.listing()
            done[step] += 1
            now = w.main()
            done[f"{step} moved the item"] += bool(kept and now and when(now, "last_checked") > when(kept, "last_checked"))
            if before and after and when(after, "last_checked") > when(before, "last_checked"):
                human = " of an approved one" if now["human_resolved"] else ""
                done[f"{step} moved the date{human}"] += 1
    finally:
        w.close()


@pg
@pytest.mark.parametrize("part", range(4), ids=lambda p: f"part{p + 1}")
def test_from_the_page_to_the_screen_no_fact_is_newer_than_its_own_read(tmp_path, part):
    done: Counter = Counter()
    for seed in range(part * 20, part * 20 + 20):
        walk(tmp_path, seed, done)
    assert all(done[s] >= 3 for s in STEPS), done
    # And the date does move where it may: a check that never finds anything newer would prove nothing.
    assert done["nightly moved the date"] and done["nightly moved the date of an approved one"] and done["recheck moved the item"], done


