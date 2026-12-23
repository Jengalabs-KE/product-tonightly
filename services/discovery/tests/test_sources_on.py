"""pfsrc: which outside sources the committed Nairobi config switches on, and that each one's kill switch works.

Offline: SQLite and a transport that records what would have been asked for. No live call anywhere.
"""

from __future__ import annotations

from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from discovery import search_trends as st
from discovery.adapters.base import AdapterContext
from discovery.adapters.feeds import LumaAdapter
from discovery.cli import main
from discovery.config import load_city
from discovery.fetch import Blocked, FetchError, PoliteFetcher, Response
from discovery.normalise import normalise_event
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.sites import permission_problem
from discovery.store import Store

ROOT = Path(__file__).resolve().parents[1]
NIGHT = datetime(2026, 12, 23, 1, tzinfo=ZoneInfo("Africa/Nairobi"))
LUMA, TRENDS = "luma:nairobi", "gtrends:nairobi"
# On by default in the config (no `enabled` line). Neither asks a site for anything: a poster queue, and seed pages
# that are read only when cleared in config/seeds/nairobi-clearance.toml (none is).
ON_BY_DEFAULT = {"jsonld:seeds", "poster:whatsapp"}


class Recorder:
    def __init__(self) -> None:
        self.asked: list[str] = []

    def __call__(self, url, headers, timeout):
        self.asked.append(url)
        return Response(url=url, status=404, text="", final_url=url)


def fetcher(rec: Recorder) -> PoliteFetcher:
    return PoliteFetcher(transport=rec, optout=OptOutList(), min_interval=0, sleep=lambda s: None)


def test_only_luma_and_search_trends_are_switched_on_by_decision():
    city = load_city("nairobi")
    assert {s.id for s in city.sources if s.enabled} == {LUMA, TRENDS} | ON_BY_DEFAULT
    assert city.source(LUMA).options["permission"] == {
        "by": "Nilay", "date": "2026-12-22", "kept_at": "DECISIONS.md row 53", "kind": "founder_decision"}
    decisions = (ROOT.parents[1] / "DECISIONS.md").read_text()
    row = next(line for line in decisions.splitlines() if line.startswith("| 53 |"))
    assert "Luma" in row and "Google Trends" in row and "22 Dec 2026" in row


def test_the_seed_pages_left_on_ask_no_site_for_anything():
    rec = Recorder()
    run(load_city("nairobi"), "jsonld:seeds", store=Store(), fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT,
        data_dir=ROOT, dry_run=True)
    assert rec.asked == []


def test_luma_asks_only_for_its_feed_and_its_host_s_robots_txt():
    rec, city = Recorder(), load_city("nairobi")
    run(city, LUMA, store=Store(), fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT, data_dir=ROOT)
    feed = city.source(LUMA).options["url"]
    assert rec.asked and set(rec.asked) <= {"https://api.lu.ma/robots.txt", feed}


@pytest.mark.parametrize("kill", ["switch", "purge"])
def test_luma_s_kill_switch_stops_every_request(kill):
    rec, city, store = Recorder(), load_city("nairobi"), Store()
    store.ensure_sources(city, NIGHT)
    if kill == "switch":
        city.source(LUMA).enabled = False
    else:
        store.purge_source(LUMA, NIGHT, "pfsrc test")
    run(city, LUMA, store=store, fetcher=fetcher(rec), optout=OptOutList(), now=NIGHT, data_dir=ROOT)
    assert rec.asked == []


@pytest.mark.parametrize("kill", ["switch", "purge"])
def test_search_trends_kill_switch_stops_every_request(kill):
    rec, city, store = Recorder(), load_city("nairobi"), Store()
    store.ensure_sources(city, NIGHT)
    if kill == "switch":
        city.source(TRENDS).enabled = False
    else:
        store.purge_source(TRENDS, NIGHT, "pfsrc test")
    res = st.run_once(city, store, fetcher(rec), OptOutList(), NIGHT, state=st.RunState(None), notifier=None)
    assert res.status == "skipped" and rec.asked == []


def test_a_robots_redirect_from_another_site_never_reaches_a_luma_page():
    """With Luma on: a promoter whose robots.txt forwards to its Luma page is not followed (plan/18 2c)."""
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        return Response(url=url, status=302, text="", final_url=url, location="https://luma.com/made-up-event")

    f = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    feed = load_city("nairobi").source(LUMA).options["url"]
    for reading_feed in (False, True):
        asked.clear()
        f._robots.clear()
        with pytest.raises(Blocked):
            if reading_feed:
                with f.luma_feed(feed):
                    f.get("https://promoter.example/")
            else:
                f.get("https://promoter.example/")
        assert asked == ["https://promoter.example/robots.txt"]


def test_luma_s_own_robots_txt_may_move_between_its_hosts_while_the_feed_is_read():
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        if url == "https://lu.ma/robots.txt":
            return Response(url=url, status=301, text="", final_url=url, location="https://luma.com/robots.txt")
        return Response(url=url, status=404 if url.endswith("robots.txt") else 200, text="x", final_url=url)

    f = PoliteFetcher(transport=transport, optout=OptOutList(), min_interval=0, sleep=lambda s: None)
    with f.luma_feed("https://lu.ma/ics/made-up"):
        f.get("https://lu.ma/ics/made-up")
    assert "https://luma.com/robots.txt" in asked


@pytest.mark.parametrize("host", ["JANE TESTPERSON", "Jane Testperson | Nairobi", "Jane Bar", "Kilele Hub"])
def test_no_luma_host_name_is_kept_anywhere(host):
    city, rec = load_city("nairobi"), Recorder()
    ics = "\r\n".join([
        "BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:evt-made-up@events.lu.ma", "DTSTART:20261226T150000Z",
        f'ORGANIZER;CN="{host}":MAILTO:calendar-invite@lu.ma', "SUMMARY:Made-up rooftop night",
        "LOCATION:Made-up Hall\\, Westlands\\, Nairobi", "END:VEVENT", "END:VCALENDAR", ""])
    ctx = AdapterContext(city=city, fetcher=fetcher(rec), now=NIGHT, data_dir=ROOT, optout=OptOutList())
    adapter = LumaAdapter(city.source(LUMA), ctx)
    raw = adapter.from_ics("https://api.lu.ma/ics/made-up", ics)[0]
    assert raw.fields["organiser"] is None and host not in repr(raw)
    raw.fields["organiser"] = host  # an item read before this rule: normalise drops it too
    assert normalise_event(raw, city).organiser is None


@pytest.mark.parametrize("source", [LUMA, TRENDS])
def test_a_purge_before_the_first_run_holds(source):
    store = Store()
    store.purge_source(source, NIGHT, "pfsrc test")
    assert source in store.purged_sources()
    store.ensure_sources(load_city("nairobi"), NIGHT)  # the first run does not undo it
    assert source in store.purged_sources()


def test_the_founder_s_yes_does_not_open_a_ticket_site():
    yes = {"by": "Nilay", "date": "2026-12-22", "kept_at": "DECISIONS.md row 53"}
    assert "consent" in permission_problem("ticketing", True, {"permission": {**yes, "kind": "founder_decision"}})
    assert "kind" in permission_problem("ticketing", True, {"permission": yes})
    assert permission_problem("luma", True, {"permission": {**yes, "kind": "founder_decision"}}) is None


# ---------------------------------------------------------------- a stored Luma run (pfsrc-fix2)
#
# Made-up hosts. The whole run goes through: fetch, parse, page memory, save. Then every table is searched.

HOSTS = ["JANE TESTPERSON", "Jane Testperson | Nairobi", "Jane Bar", "Kilele Hub"]
COHOST = "Joan Samplename"


def luma_feed(hosts=HOSTS, note: str = "") -> str:
    out = ["BEGIN:VCALENDAR"]
    for i, host in enumerate(hosts):
        title = "Made-up supper hosted by Jane Testperson" if i == 1 else f"Made-up evening {i}"
        out += ["BEGIN:VEVENT", f"UID:evt-made-up-{i}@events.lu.ma", f"DTSTART:202612{26 + i}T150000Z",
                f'ORGANIZER;CN="{host}":MAILTO:calendar-invite@lu.ma', f"SUMMARY:{title}",
                f"DESCRIPTION:Get up-to-date information at: https://luma.com/made-up-{i}\\n\\nHosted by {COHOST} "
                f"& Pat Placeholder\\nFree entry.{note}",
                f"LOCATION:Made-up Hall {i}\\, Westlands\\, Nairobi", "END:VEVENT"]
    return "\r\n".join([*out, "END:VCALENDAR", ""])


class LumaSite:
    """Serves the feed with an ETag, and answers a conditional request with a 304, as the real host may."""

    def __init__(self, text: str) -> None:
        self.text, self.down = text, False

    def __call__(self, url, headers, timeout):
        if url.endswith("/robots.txt"):
            return Response(url=url, status=404, text="", final_url=url)
        if self.down:
            raise FetchError(f"{url}: timed out")
        if headers.get("If-None-Match") == '"v1"':
            return Response(url=url, status=304, text="", final_url=url)
        return Response(url=url, status=200, text=self.text, content_type="text/calendar", final_url=url,
                        headers={"etag": '"v1"'})


def luma_run(store, site, optout=None, now=NIGHT):
    return run(load_city("nairobi"), LUMA, store=store, fetcher=fetcher(site), optout=optout or OptOutList(), now=now,
               data_dir=ROOT, dry_run=False)


def everything_stored(store) -> dict[str, str]:
    q = ("select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and "
         "n.nspname = 'public' and has_table_privilege(c.oid, 'select')" if store.db.is_pg
         else "select name from sqlite_master where type = 'table'")
    return {t: repr([tuple(r) for r in store.db.execute(f'select * from "{t}"').fetchall()]).lower()
            for t in [r[0] for r in store.db.execute(q).fetchall()]}


def visible(store) -> dict[str, str]:
    return {r["title"]: r["visibility"] for r in store.db.execute("select title, visibility from discovery_items").fetchall()}


def test_a_stored_luma_run_keeps_no_host_name_in_any_table(make_store):
    store = make_store()
    site = LumaSite(luma_feed())
    for night in range(2):  # the second night would be a 304 if we asked for one
        luma_run(store, site, now=NIGHT + timedelta(days=night))
        assert len(visible(store)) == 4
        tables = everything_stored(store)
        assert "made-up evening 0" in tables["discovery_items"] and "discovery_page_state" in tables
        for name in ("testperson", "jane bar", "kilele hub", COHOST.lower(), "placeholder", "organizer"):
            assert [t for t, rows in tables.items() if name in rows] == [], name
    row = store.db.execute("select body, items, content_hash from discovery_page_state where source_id = ?", (LUMA,)).fetchone()
    assert row["body"] is None and row["items"] in ("[]", []) and row["content_hash"]


def test_luma_text_kept_by_an_earlier_version_goes_even_when_the_feed_is_down(make_store):
    store = make_store()
    site = LumaSite(luma_feed())
    luma_run(store, site)
    store.db.execute("update discovery_page_state set body = ? where source_id = ?", (luma_feed(), LUMA))
    site.down = True
    luma_run(store, site, now=NIGHT + timedelta(days=1))
    assert "testperson" not in everything_stored(store)["discovery_page_state"]


def test_an_opted_out_luma_organiser_is_dropped_before_the_name_is_forgotten(make_store):
    """The check's trigger A, plus a host named only in the description."""
    store, optout = make_store(), OptOutList()
    for name in ("Kilele Hub", "Jane Testperson"):
        optout.add("organisers", name)
    rep = luma_run(store, LumaSite(luma_feed(["Kilele Hub", "Made-up Collective", "Jane Testperson"])), optout)
    assert visible(store) == {}
    # event 1 goes too: its title says "hosted by Jane Testperson"
    assert [why for _, why in rep.dropped] == ["opted-out organiser"] * 3
    other = OptOutList()
    other.add("organisers", COHOST)
    store = make_store()
    luma_run(store, LumaSite(luma_feed()), other)
    assert visible(store) == {}


def test_a_takedown_by_organiser_reaches_stored_luma_events_on_the_next_run(make_store):
    """The check's trigger B, with an unchanged feed."""
    store, site, optout = make_store(), LumaSite(luma_feed()), OptOutList()
    luma_run(store, site, optout)
    res = store.takedown(optout, NIGHT, reason="organiser asked", requested_by="organiser", organiser="Kilele Hub")
    assert res.items_hidden == 0  # nothing stored says whose the events are: the command says so (next test)
    assert store.db.execute("select count(*) from discovery_page_state where source_id = ?", (LUMA,)).fetchone()[0] == 0
    for night in (1, 2):
        luma_run(store, site, OptOutList(), now=NIGHT + timedelta(days=night))  # the opt-out comes from the database
        seen = visible(store)
        assert seen["Made-up evening 3"] == "taken_down"
        assert "taken_down" not in (seen["Made-up evening 0"], seen["Made-up evening 2"])
    assert all(q["title"] != "Made-up evening 3" for q in store.queue())
    links = store.db.execute("""select s.hidden from discovery_item_sources s join discovery_items i on i.id = s.item_id
                                 where i.title = 'Made-up evening 3'""").fetchall()
    assert links and all(r[0] for r in links)


def test_a_dry_run_takes_nothing_down():
    store, site, optout = Store(), LumaSite(luma_feed()), OptOutList()
    luma_run(store, site)
    optout.add("organisers", "Kilele Hub")
    run(load_city("nairobi"), LUMA, store=store, fetcher=fetcher(site), optout=optout, now=NIGHT, data_dir=ROOT, dry_run=True)
    assert "taken_down" not in visible(store).values()


def test_the_organiser_takedown_command_says_luma_needs_a_link_or_an_item_and_the_link_works(tmp_path, capsys, monkeypatch):
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)
    db = tmp_path / "d.db"
    store = Store(str(db))
    luma_run(store, LumaSite(luma_feed()))
    store.db.commit()
    store.db.close()
    base = ["takedown", "--city", "nairobi", "--db", str(db), "--optout", str(tmp_path / "optout.json"), "--reason", "asked"]
    assert main([*base, "--organiser", "Kilele Hub"]) == 0
    said = capsys.readouterr().out
    assert "0 items" in said and "Luma events hold no organiser" in said and "--url" in said and "--item" in said
    assert main([*base, "--url", "https://luma.com/made-up-3"]) == 0
    assert "1 items" in capsys.readouterr().out
    assert visible(Store(str(db)))["Made-up evening 3"] == "taken_down"


# ---------------------------------------------------------------- words after a host's name (pfsrc-fix3)


def luma_event(title: str, host: str = "Kilele Hub"):
    """One made-up Luma event with this title: (as read, as cleaned)."""
    ics = "\r\n".join([
        "BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:evt-made-up@events.lu.ma", "DTSTART:20261226T150000Z",
        f'ORGANIZER;CN="{host}":MAILTO:calendar-invite@lu.ma', f"SUMMARY:{title}",
        "LOCATION:Made-up Hall\\, Westlands\\, Nairobi", "END:VEVENT", "END:VCALENDAR", ""])
    city = load_city("nairobi")
    adapter = LumaAdapter(city.source(LUMA), AdapterContext(city=city, fetcher=fetcher(Recorder()), now=NIGHT,
                                                            data_dir=ROOT, optout=OptOutList()))
    raw = adapter.from_ics("https://api.lu.ma/ics/made-up", ics)[0]
    return raw, normalise_event(raw, city)


@pytest.mark.parametrize("words, status", [("- CANCELLED", "cancelled"), ("(postponed)", "postponed"),
                                           ("- sold out", "sold_out"), ("", "scheduled")])
def test_a_status_word_after_a_host_s_name_counts(words, status):
    _, ev = luma_event(f"Made-up supper hosted by Jane Testperson {words}".strip())
    assert (ev.title, str(ev.status)) == ("Made-up supper", status)


def test_an_age_limit_a_private_party_children_and_free_entry_after_a_host_s_name_count():
    _, adult = luma_event("Made-up supper hosted by Jane Testperson (18+)")
    assert adult.age_limit == "18+" and "adult" in adult.flags
    assert luma_event("Made-up supper hosted by Jane Testperson 21+")[1].age_limit == "21+"
    assert "looks_private" in luma_event("Made-up supper hosted by Jane Testperson - invite only")[1].flags
    _, kids = luma_event("Made-up crafts hosted by Jane Testperson, for kids")
    assert "aimed_at_children" in kids.flags and kids.age_limit == "family"
    assert luma_event("Made-up supper hosted by Jane Testperson - free")[1].is_free is True
    assert luma_event("Made-up supper hosted by Jane Testperson")[1].is_free is None


@pytest.mark.parametrize("title, kept", [
    ("Hosted by Kilele Hub: Made-up jazz night", "Made-up jazz night"),
    ("Hosted by Jane Testperson - Kilele Hub: Made-up jazz night", "Made-up jazz night"),
    ("Hosted by Kilele Hub | Jane Testperson: Made-up jazz night", "Made-up jazz night"),
    ("(Hosted by Jane Testperson) Made-up jazz night", "Made-up jazz night"),
    ("(Hosted by Jane Testperson [Kilele Hub] | Pat Testperson) Made-up jazz night", "Made-up jazz night"),
    ("(Hosted by Kilele Hub: Jane Testperson) Made-up jazz night", "Made-up jazz night"),
    ("Hosted by Kilele Hub: Made-up jazz, hosted by Jane Testperson", "Made-up jazz"),
    ("Hosted by Jane Testperson", ""),
    ("Hosted by Jane Testperson (Kilele Hub)", ""),
])
def test_a_title_that_starts_with_hosted_by_keeps_the_words_after_the_name(title, kept):
    _, ev = luma_event(title)
    assert ev.title == kept
    assert "testperson" not in repr(ev).lower() and "kilele" not in repr(ev).lower()


@pytest.mark.parametrize("title", [
    "Hosted by Kilele Hub | Jane Testperson - Made-up jazz night",
    "Hosted by Kilele Hub - Jane Testperson",
    "Hosted by Kilele Hub – Jane Testperson",
    "Hosted by Kilele Hub (Westlands) Jane Testperson",
    "(Hosted by Kilele Hub) | Jane Testperson - Made-up jazz night",
    "(Hosted by Kilele Hub) and Jane Testperson",
    "(Hosted by Kilele Hub | Jane Testperson",
])
@pytest.mark.parametrize("host", ["Kilele Hub", "Kilele Hub and Jane Testperson"])
def test_nothing_is_kept_when_a_second_name_may_follow_the_first(title, host):
    _, ev = luma_event(title, host)
    assert ev.title == "" and "testperson" not in repr(ev).lower()


@pytest.mark.parametrize("title", ["Hosted by Kilele Hub: Jane Testperson - Made-up jazz night",
                                   "(Hosted by Kilele Hub) Jane Testperson - Made-up jazz night"])
@pytest.mark.parametrize("host", ["Kilele Hub and Jane Testperson", "Kilele Hub, Jane Testperson", "Jane Testperson & Kilele Hub"])
def test_each_name_in_the_organiser_line_is_taken_out_of_the_words_kept(title, host):
    _, ev = luma_event(title, host)
    assert ev.title == "Made-up jazz night" and "testperson" not in repr(ev).lower()


def test_a_second_name_in_a_title_is_in_no_table_after_three_nights(make_store):
    store = make_store()
    feed = (luma_feed(["Kilele Hub and Jane Testperson"] * 4)
            .replace("SUMMARY:Made-up evening 0", "SUMMARY:Hosted by Kilele Hub | Jane Testperson - Made-up evening 0")
            .replace("SUMMARY:Made-up evening 2", "SUMMARY:Hosted by Kilele Hub - Jane Testperson"))
    for night in range(3):
        luma_run(store, LumaSite(feed), now=NIGHT + timedelta(days=night))
    assert set(visible(store)) - {""} == {"Made-up supper", "Made-up evening 3"}
    assert [t for t, rows in everything_stored(store).items() if "testperson" in rows] == []


def test_a_luma_rss_title_is_read_whole_before_the_name_is_cut():
    city = load_city("nairobi")
    adapter = LumaAdapter(city.source(LUMA), AdapterContext(city=city, fetcher=fetcher(Recorder()), now=NIGHT,
                                                            data_dir=ROOT, optout=OptOutList()))
    rss = """<rss><channel><item><title>Made-up supper hosted by Jane Testperson (18+, invite only) CANCELLED</title>
             <link>https://luma.com/made-up</link></item></channel></rss>"""
    raw = adapter.from_rss("https://api.lu.ma/rss/made-up", rss)[0]
    ev = normalise_event(raw, city)
    assert (ev.title, str(ev.status), ev.age_limit) == ("Made-up supper", "cancelled", "18+")
    assert "looks_private" in ev.flags and "testperson" not in repr(ev).lower()


def test_the_whole_title_is_never_remembered():
    from discovery.pages import cache_form

    raw, _ = luma_event("Made-up supper hosted by Jane Testperson - CANCELLED")
    assert "Testperson" in raw.fields["_title"]
    assert "testperson" not in repr(cache_form(raw, load_city("nairobi"))).lower()


def test_an_approved_luma_event_cancelled_after_the_host_s_name_is_marked_cancelled(make_store):
    """The check's own case, and a search of every table for the name."""
    store = make_store()
    title = "SUMMARY:Made-up supper hosted by Jane Testperson"
    luma_run(store, LumaSite(luma_feed()))
    row = store.db.execute("select id from discovery_items where title = 'Made-up supper'").fetchone()
    store.resolve(row["id"], "approved", "ops-1", NIGHT)
    site = LumaSite(luma_feed().replace(title, title + " - CANCELLED")
                    .replace("SUMMARY:Made-up evening 0", "SUMMARY:Hosted by Jane Testperson: Made-up evening 0 (18+)"))
    luma_run(store, site, now=NIGHT + timedelta(days=1))
    assert store.get(row["id"])["status"] == "cancelled"
    tables = everything_stored(store)
    assert "made-up evening 0 (18+)" in tables["discovery_items"]
    assert [t for t, rows in tables.items() if "testperson" in rows] == []


# ---------------------------------------------------------------- takedowns (pfsrc-fix3)


@pytest.mark.parametrize("target", [{"organiser": "Somebody Unrelated"}, {"url": "https://lu.ma/made-up-3"}])
def test_a_takedown_does_not_make_us_ask_a_page_that_refused_us(make_store, target):
    store, site = make_store(), LumaSite(luma_feed())
    luma_run(store, site)
    store.db.execute("update discovery_page_state set parser_version = 'refused', body = 'old text' where source_id = ?", (LUMA,))
    store.takedown(OptOutList(), NIGHT, reason="asked", requested_by="organiser", **target)
    rows = store.db.execute("select parser_version, body from discovery_page_state where source_id = ?", (LUMA,)).fetchall()
    assert [tuple(r) for r in rows] == [("refused", None)]
    asked: list[str] = []

    def transport(url, headers, timeout):
        asked.append(url)
        return site(url, headers, timeout)

    luma_run(store, transport, now=NIGHT + timedelta(days=1))
    assert [u for u in asked if not u.endswith("/robots.txt")] == []


@pytest.mark.parametrize("asked_for", ["https://lu.ma/made-up-3", "https://www.lu.ma/made-up-3/?tk=x", "luma.com/made-up-3"])
def test_either_luma_address_takes_the_event_down_and_keeps_it_down(make_store, asked_for):
    store, site, optout = make_store(), LumaSite(luma_feed()), OptOutList()
    luma_run(store, site)
    res = store.takedown(optout, NIGHT, reason="asked", requested_by="organiser", url=asked_for)
    assert res.items_hidden == 1 and visible(store)["Made-up evening 3"] == "taken_down"
    assert optout.url_blocked("https://luma.com/made-up-3") and optout.url_blocked("https://lu.ma/made-up-3")
    assert not optout.url_blocked("https://luma.com/made-up-30") and not optout.url_blocked("https://notlu.ma/made-up-3")
    luma_run(store, LumaSite(luma_feed().replace("https://luma.com/", "https://lu.ma/")), now=NIGHT + timedelta(days=1))
    assert [t for t, v in visible(store).items() if v == "taken_down"] == ["Made-up evening 3"]
