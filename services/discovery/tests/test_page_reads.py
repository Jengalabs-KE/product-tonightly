"""pxread1: the same page is read at most once an hour, whoever asks. Made-up pages on this machine only.

`WAYS` is the one list of the ways this service reads a page of a partner. Each is tried every five minutes for
some hours, every time by a new process (its own store connection and fetcher, as cron starts it), and the shortest
time between two requests for the page is measured. Tilly's page reader has the same table on its side
(services/agents/test/page-reads.test.ts) and shares the rows (apps/api/src/modules/ask/test/page-reads.test.ts).
"""

from __future__ import annotations

import json
import threading
from dataclasses import replace
from datetime import datetime, timedelta, timezone

import pytest

from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.dedupe import dedupe
from discovery.fetch import Blocked, FetchError, PoliteFetcher, ReadRecently, Response
from discovery.freshness import run_rechecks
from discovery.models import Decision, Event, ItemKind, Place, RawItem, SourceLink, SourceType
from discovery.optout import OptOutList
from discovery.page_reads import ANSWERED, ASKED, PREFIX, READ_GAP, PageReads, page_key, path_key
from discovery.pages import PageStates
from discovery.pipeline import PageLinkChecker
from discovery.scoring import Verdict
from discovery.store import Store
from discovery.toprecheck import run_top_recheck

from conftest import FIXTURES, NOW, PG_URL

PAGE = "https://partner.example/events/night"
START = NOW.replace(hour=13)  # a Thursday, after noon: the extra weekend check is due too
HTML = "<html><main><h1>Marula Night</h1><p>Doors at seven, tickets at the gate.</p></main></html>"
SHARED = json.loads((FIXTURES / "page_reads.json").read_text())


class World:
    """One database file, one clock and one made-up web; every `process()` is a job started afresh."""

    def __init__(self, tmp_path, pages=None):
        self.at = START
        self.path = tmp_path / "d.sqlite"
        self.pages = {PAGE: (200, HTML)} if pages is None else pages
        self.asked: list[tuple[str, datetime]] = []
        self.optout = OptOutList()
        self.held: set[str] = set()
        self.seed = Store(self.path)

    def web(self, url, headers, timeout):
        self.asked.append((url, self.at))
        got = self.pages.get(url, (404, ""))
        if got == "down":
            raise FetchError(f"{url}: timed out")
        loc = got[2] if len(got) > 2 else ""
        return Response(url=url, status=got[0], text=got[1], content_type="text/html", final_url=url, location=loc)

    def process(self):
        store = Store(self.path)
        f = PoliteFetcher(transport=self.web, optout=self.optout, min_interval=0, sleep=lambda s: None,
                          held_hosts=set(self.held), reads=store.page_reads(lambda: self.at))
        return store, f

    def reads_of(self, url=PAGE):
        return [t for u, t in self.asked if page_key(u) == page_key(url)]

    def event(self, key, start, url=PAGE, last_checked=None):
        self._save(Event(id=f"evt_{key}", title=f"Show {key}", start=start, end=None, timezone="Africa/Nairobi", category="events",
                         ticket_url=url, sources=[self.link(url)], first_seen=NOW, last_checked=last_checked or NOW))

    def place(self, url=PAGE):
        self._save(Place(id="plc_a", name="Marula Hall", category="bars", website=url, sources=[self.link(url)], first_seen=NOW,
                         last_checked=NOW))

    def facts_from(self, html=HTML, url=PAGE, headers=None):
        """The facts of what `event` and `place` saved were read (at NOW) from this very page."""
        page = Response(url=url, status=200, text=html, content_type="text/html", final_url=url, headers=headers or {}, read_at=NOW)
        reader = type("Reader", (), {"get": staticmethod(lambda *a, **k: page)})
        PageStates(self.seed).read(reader, "ticketing:partner", url, lambda r: [replace(raw(url), external_id=None)], NOW)
        self.seed.db.commit()

    @staticmethod
    def link(url):
        return SourceLink("ticketing:partner", SourceType.TICKETING, url, "t", NOW)

    def _save(self, item):
        self.seed.seed_source_checks({"ticketing:partner": 0}, NOW)
        self.seed.save(dedupe([item], NOW).clusters[0], Verdict(Decision.PUBLISH, 0.95, {}, {}, []), NOW, NOW)
        self.seed.db.commit()


def raw(url=PAGE):
    return RawItem("ticketing:partner", SourceType.TICKETING, url, "t", NOW, ItemKind.EVENT, {"title": "Marula Night"}, {}, set(), "x1")


def nightly(w):
    store, f = w.process()
    try:
        return PageStates(store).read(BudgetedFetcher(f, SourceBudget()), "ticketing:partner", PAGE, lambda r: [raw()], w.at)
    except FetchError:
        return []
    finally:
        store.db.commit()


def recheck(w):
    store, f = w.process()
    return run_rechecks(store, BudgetedFetcher(f, SourceBudget()), w.optout, w.at)


def most_viewed(w):
    store, f = w.process()
    return run_top_recheck(store, f, PageStates(store), w.optout, w.at, [store.item("plc_a")])


def link_check(w):
    _, f = w.process()
    return PageLinkChecker(f)(PAGE, w.seed.item("evt_a"))


def forward(w):
    for start in ("https://short.example/1", "https://short.example/2", "http://www.partner.example/events/night/"):
        _, f = w.process()
        try:
            f.get(start)
        except FetchError:
            pass


def two_workers(w):
    """Two processes that ask in the same moment, each with its own connection."""
    both = threading.Barrier(2)

    def one():
        _, f = w.process()
        both.wait()
        try:
            f.get(PAGE)
        except FetchError:
            pass

    ts = [threading.Thread(target=one) for _ in range(2)]
    [t.start() for t in ts]
    [t.join() for t in ts]


def everything(w):
    for way in (recheck, nightly, forward, most_viewed, link_check, two_workers):
        way(w)


SOON = START + timedelta(hours=3)
# way -> (what is stored before, how it reads)
WAYS = {
    "the nightly read, run again and again": (lambda w: None, nightly),
    "the re-check of an event": (lambda w: w.event("a", SOON), recheck),
    "the extra check of a weekend event": (lambda w: w.event("a", START + timedelta(days=2)), recheck),
    "a page that lists several events": (
        lambda w: [w.event(k, SOON + timedelta(minutes=20 * n)) for n, k in enumerate("abcd")], recheck),
    "a page that fails, tried again": (lambda w: (w.event("a", SOON), w.pages.update({PAGE: "down"})), recheck),
    "a page that answers with an error, read by night": (lambda w: w.pages.update({PAGE: (500, "")}), nightly),
    "the check of the most-viewed places": (lambda w: w.place(), most_viewed),
    "the check of a ticket link": (lambda w: w.event("a", SOON), link_check),
    "a forward from another address": (
        lambda w: w.pages.update({"https://short.example/1": (302, "", PAGE), "https://short.example/2": (302, "", PAGE),
                                  "http://www.partner.example/events/night/": (301, "", PAGE)}), forward),
    "two workers at once": (lambda w: None, two_workers),
    "all of them together": (lambda w: (w.event("a", SOON), w.place()), everything),
}


@pytest.mark.parametrize("way", WAYS)
def test_the_shortest_time_between_two_reads_of_one_page_is_an_hour(tmp_path, way):
    w = World(tmp_path)
    before, read = WAYS[way]
    before(w)
    for _ in range(0, 150, 5):
        read(w)
        w.at += timedelta(minutes=5)
    times = w.reads_of()
    # http://www. -> https:// is one read of two requests, in the same moment; every other gap is a real one.
    if way in ("a forward from another address", "all of them together"):
        times = sorted(set(times))
    gaps = [b - a for a, b in zip(times, times[1:])]
    # The extra weekend check is once an afternoon by itself; every other way does come back.
    assert len(times) == 1 if "weekend" in way else len(times) >= 2, times
    assert all(g >= timedelta(hours=1) for g in gaps), gaps


@pytest.mark.parametrize("way", WAYS)
def test_no_way_reads_a_page_that_another_job_read_twenty_minutes_ago(tmp_path, way):
    w = World(tmp_path)
    before, read = WAYS[way]
    before(w)
    _, other = w.process()
    try:
        other.get(PAGE)
    except FetchError:
        pass
    for _ in range(0, 90, 5):
        w.at += timedelta(minutes=20 if w.at == START else 5)
        read(w)
    times = sorted(set(w.reads_of()))
    assert times[0] == START and len(times) >= 2 and times[1] - times[0] == timedelta(hours=1), times


def test_a_weekend_event_checked_just_before_noon_is_not_read_again_at_noon(tmp_path):
    w = World(tmp_path)
    w.at = START.replace(hour=11, minute=45)
    w.event("a", START + timedelta(days=2))
    recheck(w)
    for w.at in (START.replace(hour=12), START.replace(hour=12, minute=30), START.replace(hour=12, minute=45)):
        out = recheck(w)
    assert [t.strftime("%H:%M") for t in w.reads_of()] == ["11:45", "12:45"] and out[0].action == "unchanged"


@pytest.mark.parametrize("no", ["domain", "page", "robots", "robots for us by name", "robots unread", "switched off"])
@pytest.mark.parametrize("way", [k for k in WAYS if k != "a page that fails, tried again"])
def test_a_no_holds_for_every_way(tmp_path, way, no):
    w = World(tmp_path)
    before, read = WAYS[way]
    before(w)
    rules = {"robots": (200, "User-agent: *\nDisallow: /events/\n"), "robots unread": "down",
             "robots for us by name": (200, "User-agent: PlansyDiscoveryBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n")}
    if no == "domain":
        w.optout.add("domains", "partner.example")
    elif no == "page":
        w.optout.add("urls", PAGE)
    elif no == "switched off":
        w.held.add("partner.example")
    else:
        for scheme in ("https://", "http://www."):
            w.pages[f"{scheme}partner.example/robots.txt"] = rules[no]
    for _ in range(3):
        read(w)
        w.at += timedelta(minutes=61)
    assert w.reads_of() == []


def test_the_kept_answer_is_given_with_the_time_it_was_really_read(tmp_path):
    w = World(tmp_path)
    nightly(w)
    w.at += timedelta(minutes=40)
    kept = nightly(w)
    assert len(w.reads_of()) == 1
    assert [i.fields["title"] for i in kept] == ["Marula Night"] and kept[0].fetched_at == START
    _, f = w.process()
    with pytest.raises(ReadRecently, match=r"read 40 min ago; not looked up again before 11:00 UTC") as e:
        f.get(PAGE)
    assert e.value.last.age == timedelta(minutes=40) and e.value.last.answered


def test_a_failed_read_is_never_passed_off_as_the_kept_answer(tmp_path):
    w = World(tmp_path)
    nightly(w)
    w.at += timedelta(minutes=61)
    w.pages[PAGE] = (404, "")
    nightly(w)
    w.at += timedelta(minutes=5)
    store, f = w.process()
    with pytest.raises(ReadRecently) as e:
        PageStates(store).read(f, "ticketing:partner", PAGE, lambda r: [raw()], w.at)
    assert not e.value.last.answered


def test_a_re_check_too_soon_says_so_and_comes_back_when_the_hour_is_over(tmp_path):
    w = World(tmp_path)
    w.event("a", SOON)
    nightly(w)
    w.at += timedelta(minutes=20)
    store, f = w.process()
    fetcher = BudgetedFetcher(f, SourceBudget())
    out = run_rechecks(store, fetcher, w.optout, w.at)
    assert [r.action for r in out] == ["not looked up again: read 20 min ago"]
    row = store.get("evt_a")
    assert datetime.fromisoformat(row["next_check_at"]) == START + READ_GAP
    assert datetime.fromisoformat(row["last_checked"]) == NOW  # it was not checked, and does not claim to be
    assert fetcher.budget.fetches == 0  # and it took no page from the others
    w.at = START + READ_GAP
    assert [r.action for r in recheck(w)] == ["unchanged"]


def test_the_link_check_keeps_what_it_said_when_the_page_was_read_within_the_hour(tmp_path):
    w = World(tmp_path)
    for key, part in (("good", 1.0), ("bad", 0.0), ("unknown", 0.5)):
        url = f"https://partner.example/events/{key}"
        w.pages[url] = (200, HTML)
        w.event(key, SOON, url)
        w.seed.db.execute("update discovery_items set score_parts = ? where id = ?", (json.dumps({"link_check": part}), f"evt_{key}"))
    w.seed.db.commit()
    recheck(w)
    said = {}
    for key in ("good", "bad", "unknown"):
        store, f = w.process()
        said[key] = PageLinkChecker(f, kept=store.kept_link_check)(f"https://partner.example/events/{key}", store.item(f"evt_{key}"))
    assert said == {"good": True, "bad": False, "unknown": None}
    assert store.kept_link_check("evt_good", "https://partner.example/events/other") is None  # another link than the one checked


def test_a_link_found_broken_stays_broken_for_the_hour(tmp_path):
    w = World(tmp_path, pages={})  # the page is gone: 404
    for key, part in (("broken", 0.0), ("was_good", 1.0)):
        w.event(key, SOON, f"https://partner.example/events/{key}")
        w.seed.db.execute("update discovery_items set score_parts = ? where id = ?", (json.dumps({"link_check": part}), f"evt_{key}"))
    w.seed.db.commit()
    said = []
    for key in ("broken", "was_good"):
        for _ in range(2):
            store, f = w.process()
            said.append(PageLinkChecker(f, kept=store.kept_link_check)(f"https://partner.example/events/{key}", store.item(f"evt_{key}")))
    # asked, then not asked again: broken stands, but an older good word does not outlive a read that failed
    assert said == [False, False, False, None]


def test_a_retry_of_a_ticket_site_within_the_hour_still_finds_its_event_pages(tmp_path):
    from discovery.adapters import AdapterContext
    from discovery.adapters.ticketing import TicketingAdapter
    from discovery.config import SourceConfig, load_city

    w = World(tmp_path)
    loc = "<url><loc>https://partner.example/events/{}</loc></url>"
    w.pages["https://partner.example/sitemap.xml"] = (
        200, '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + loc.format(1) + loc.format(2) + "</urlset>")
    src = SourceConfig("ticketing:partner", "ticketing", SourceType.TICKETING, "public-page-facts", options={
        "site": "mookh", "sitemap_url": "https://partner.example/sitemap.xml"})
    w.seed.seed_source_checks({"ticketing:partner": 0}, NOW)
    found = []
    for _ in range(2):
        store, f = w.process()
        a = TicketingAdapter(src, AdapterContext(load_city("nairobi", FIXTURES / "config"), f, OptOutList(), w.at, tmp_path,
                                                 pages=PageStates(store)))
        found.append([u for u, _ in a.from_sitemap("https://partner.example/sitemap.xml")])
        store.db.commit()
        assert a.errors == []
        w.at += timedelta(minutes=15)
    assert found[0] == found[1] == ["https://partner.example/events/1", "https://partner.example/events/2"]
    assert len(w.reads_of("https://partner.example/sitemap.xml")) == 1


# ------------------------------------------------------------------ the limit itself


@pytest.mark.parametrize("url,key", SHARED["keys"])
def test_the_key_is_the_shared_one(url, key):
    assert page_key(url) == key


def test_the_limit_is_the_shared_one():
    assert (READ_GAP, PREFIX, ASKED, ANSWERED) == (timedelta(minutes=SHARED["gap_minutes"]), SHARED["prefix"], SHARED["asked"],
                                                   SHARED["answered"])


def test_the_mark_holds_on_both_databases_and_is_no_host(make_store):
    store = make_store()
    at = [datetime(2026, 12, 3, 9, 0, tzinfo=timezone.utc)]
    reads = store.page_reads(lambda: at[0])
    assert reads.claim(PAGE) is None
    at[0] += timedelta(minutes=59, seconds=59)
    last = store.page_reads(lambda: at[0]).claim("http://www.partner.example/events/night/?utm_source=x")
    assert last is not None and last.minutes == 59 and not last.answered
    reads.answered(PAGE)
    assert reads.claim(PAGE).answered
    assert store.host_blocks(at[0]) == {}  # never taken for a host that pushed back
    row = store.db.execute("select host, reason from discovery_host_blocks where host = ?", (page_key(PAGE),)).fetchone()
    assert (row[0], row[1]) == (page_key(PAGE), ANSWERED)  # a hash and a word: not the address
    at[0] += timedelta(seconds=1)
    assert reads.claim(PAGE) is None and not reads.claim(PAGE).answered  # a new read, not yet answered
    at[0] += READ_GAP
    store.page_reads(lambda: at[0])
    assert store.db.execute("select count(*) from discovery_host_blocks").fetchone()[0] == 0  # marks that ran out go


@pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")
def test_two_workers_on_the_real_database_one_reads():
    from discovery.db import connect_postgres

    url = "https://two-workers.example/page"
    conns = [connect_postgres(PG_URL) for _ in range(2)]
    try:
        both, got = threading.Barrier(2), []

        def one(conn):
            reads = PageReads(Store(conn=conn))
            both.wait()
            got.append(reads.claim(url))

        ts = [threading.Thread(target=one, args=(c,)) for c in conns]
        [t.start() for t in ts]
        [t.join() for t in ts]
        assert sorted(g is None for g in got) == [False, True]
    finally:
        conns[0].execute("delete from discovery_host_blocks where host in (?, ?)", (page_key(url), path_key(url)))
        conns[0].commit()
        [c.close() for c in conns]


def test_a_fetcher_with_no_database_keeps_the_limit_for_itself():
    asked = []

    def web(url, headers, timeout):
        asked.append(url)
        return Response(url=url, status=404 if url.endswith("robots.txt") else 200, text=HTML, final_url=url)

    f = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None, cache=False)
    f.get(PAGE)
    with pytest.raises(ReadRecently):
        f.get(PAGE)
    assert asked.count(PAGE) == 1
    assert issubclass(ReadRecently, Blocked)  # every caller that knows "we may not look" knows this one


def test_an_answer_kept_within_a_run_serves_the_address_it_ended_at_too():
    pages = {"https://short.example/1": (302, PAGE), PAGE: (200, "")}
    asked = []

    def web(url, headers, timeout):
        asked.append(url)
        status, loc = pages.get(url, (404, ""))
        return Response(url=url, status=status, text=HTML, final_url=url, location=loc)

    f = PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None)
    assert f.get("https://short.example/1").text == f.get(PAGE).text == f.get(PAGE + "#tickets").text == HTML
    assert asked.count(PAGE) == 1


def test_a_page_that_forwards_to_itself_is_asked_once():
    asked = []

    def web(url, headers, timeout):
        asked.append(url)
        return Response(url=url, status=404 if url.endswith("robots.txt") else 302, text="", final_url=url, location=PAGE)

    with pytest.raises(FetchError, match="redirects to itself"):
        PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None).get(PAGE)
    assert asked.count(PAGE) == 1


def test_a_run_by_hand_keeps_the_shared_limit_the_rests_and_the_opt_outs(tmp_path, monkeypatch):
    import discovery.cli as cli

    db = tmp_path / "d.sqlite"
    store = Store(db)
    store.page_reads().claim(PAGE)
    store.block_host("resting.example", "HTTP 429", datetime.now(timezone.utc) + timedelta(hours=5))
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', 'saidno.example', '', 'x')")
    store.db.commit()
    seen = {}

    def fake(store_, fetcher, optout, now, dry_run=False, gate=None):
        seen.update(fetcher=fetcher, optout=optout)
        return []

    monkeypatch.setattr(cli, "run_rechecks", fake)
    monkeypatch.setenv("DISCOVERY_DATABASE_URL", "")
    assert cli.main(["recheck", "--db", str(db), "--optout", str(tmp_path / "none.json")]) == 0
    f = seen["fetcher"]
    f.transport = lambda url, headers, timeout: Response(url=url, status=404, text="", final_url=url)
    f.sleep = lambda s: None
    with pytest.raises(ReadRecently):
        f.get(PAGE)
    assert "resting" in f.may_fetch("https://resting.example/x")
    assert "opted out" in f.may_fetch("https://saidno.example/x")
