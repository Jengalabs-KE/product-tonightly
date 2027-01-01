"""pxread1, repair of round 1: a kept fact carries the time when IT was read, nothing of a feed is kept but facts and
links, only "gone" is an answer, and every reader shares the limit, the rests and the opt-outs. Made-up pages only.
"""

from __future__ import annotations

import json
import re
from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

import discovery.cli as cli
from discovery.adapters import AdapterContext
from discovery.budget import BudgetedFetcher, SourceBudget
from discovery.config import SourceConfig, load_city
from discovery.fetch import Blocked, FetchError, PoliteFetcher, ReadRecently, Response, gone_code
from discovery.freshness import run_rechecks
from discovery.models import Event, EventStatus, SourceLink, SourceType
from discovery.optout import OptOutList, host_of
from discovery.page_reads import PageReads, page_key, pasted_address, path_key
from discovery.pages import LINKS_PARSER, SITEMAP_TRUST, PageStates, read_time
from discovery.pipeline import PageLinkChecker, run
from discovery.store import Store
from discovery.toprecheck import run_top_recheck

from conftest import FIXTURES, NOW
from test_page_reads import HTML, PAGE, SHARED, SOON, START, World, nightly, raw, recheck  # noqa: F401

HOUR = timedelta(hours=1)
DAY = timedelta(days=1)


def tilly(w: World) -> None:
    """Another reader on the same database reads the page."""
    _, f = w.process()
    f.get(PAGE)


def kept_at(w: World):
    store, _ = w.process()
    return store.db.execute("select checked_at, items from discovery_page_state where url = ?", (PAGE,)).fetchone()


# ------------------------------------------------------------------ major 1: the time of the kept facts


def test_another_readers_look_never_makes_our_kept_facts_newer(tmp_path):
    w = World(tmp_path)
    nightly(w)
    w.at += DAY
    tilly(w)
    w.at += timedelta(minutes=20)
    kept = nightly(w)
    assert [i.fetched_at for i in kept] == [START]  # read by us a day ago, whatever Tilly did since
    assert datetime.fromisoformat(kept_at(w)[0]) == START


def test_nor_after_a_read_of_ours_that_failed(tmp_path):
    w = World(tmp_path)
    nightly(w)
    w.at += DAY
    w.pages[PAGE] = "down"
    assert nightly(w) == []
    w.at += 2 * HOUR
    w.pages[PAGE] = (200, HTML)
    tilly(w)
    w.at += timedelta(minutes=5)
    assert [i.fetched_at for i in nightly(w)] == [START]
    w.at += timedelta(minutes=5)
    assert [i.fetched_at for i in nightly(w)] == [START]  # and it does not creep on with each try


def test_the_time_reaches_last_checked(tmp_path):
    from discovery.normalise import normalise

    w = World(tmp_path)
    nightly(w)
    w.at += DAY
    tilly(w)
    w.at += timedelta(minutes=20)
    city = load_city("nairobi")
    r = replace(nightly(w)[0], fields={"title": "Marula Night", "start": START + 2 * DAY})
    assert normalise(r, city).last_checked == START


def test_a_304_is_an_answer_of_the_page_so_it_moves_the_time_on(tmp_path):
    w = World(tmp_path)
    w.etag = '"v"'
    plain = w.web

    def web(url, headers, timeout):
        got = plain(url, headers, timeout)
        got.headers["etag"] = '"v"'
        return replace(got, status=304, text="") if headers.get("If-None-Match") == '"v"' else got

    w.web = web
    nightly(w)
    w.at += DAY
    assert [i.fetched_at for i in nightly(w)] == [START + DAY]
    w.at += timedelta(minutes=10)
    assert [i.fetched_at for i in nightly(w)] == [START + DAY]  # from memory: the time of the 304


def test_facts_remembered_before_each_had_its_own_time_are_never_called_newer(tmp_path):
    w = World(tmp_path)
    nightly(w)
    items = [{k: v for k, v in i.items() if k != "fetched_at"} for i in json.loads(kept_at(w)[1])]
    w.seed.db.execute("update discovery_page_state set items = ?, checked_at = ?", (json.dumps(items), (START + 5 * HOUR).isoformat()))
    w.seed.db.commit()
    w.at += DAY
    tilly(w)
    assert [i.fetched_at for i in nightly(w)] == [START]


def test_a_sitemap_date_is_no_look_at_the_page(tmp_path):
    """The facts keep their own time while the sitemap says "not changed", and after 36 hours we ask the page itself."""
    w = World(tmp_path)

    def night():
        store, f = w.process()
        try:
            return PageStates(store).read(f, "ticketing:partner", PAGE, lambda r: [raw()], w.at, lastmod="2026-12-01")
        finally:
            store.db.commit()

    night()
    w.at += DAY
    assert [i.fetched_at for i in night()] == [START] and len(w.reads_of()) == 1
    w.at += DAY
    assert [i.fetched_at for i in night()] == [START + 2 * DAY] and len(w.reads_of()) == 2
    assert SITEMAP_TRUST < timedelta(hours=48)  # an event is stale after 48 hours (freshness.is_stale)


# ------------------------------------------------------------------ minor 4: an answer kept for the run keeps its time


def test_an_answer_kept_for_the_run_is_dated_when_the_site_gave_it(tmp_path):
    w = World(tmp_path)
    w.event("a", SOON)
    w.place()
    w.facts_from(HTML)  # round 2: only the page that the facts came from gives them a new date
    store, f = w.process()
    f.get(PAGE)  # early in a long run
    w.at += 5 * HOUR
    assert read_time(f.get(PAGE), w.at) == START and len(w.reads_of()) == 1
    out = run_rechecks(store, f, w.optout, w.at)
    assert [r.action for r in out if r.item_id == "evt_a"] == ["unchanged"]
    assert datetime.fromisoformat(store.get("evt_a")["last_checked"]) == START
    run_top_recheck(store, f, PageStates(store), w.optout, w.at, [store.item("plc_a")])
    assert datetime.fromisoformat(store.get("plc_a")["last_checked"]) == START
    times = {datetime.fromisoformat(r[0]) for r in store.db.execute("select checked_at from discovery_rechecks").fetchall()}
    assert times == {START}
    items = PageStates(store).read(f, "ticketing:partner", PAGE, lambda r: [raw()], w.at)
    assert [i.fetched_at for i in items] == [START]


# ------------------------------------------------------------------ major 5: only "gone" is an answer


@pytest.mark.parametrize("answer", [(500, ""), (502, ""), (503, ""), (400, ""), (408, ""), (418, ""), (451, ""), "down", (200, ""), (200, " \n")])
def test_an_error_leaves_status_and_date_alone(tmp_path, answer):
    w = World(tmp_path, {PAGE: answer})
    w.event("a", SOON)
    [r] = recheck(w)
    row = w.seed.get("evt_a")
    assert r.action.startswith("error") and row["status"] == "scheduled"
    assert datetime.fromisoformat(row["last_checked"]) == NOW and row["checked_status"] is None
    assert datetime.fromisoformat(row["next_check_at"]) == START + HOUR
    assert w.seed.db.execute("select count(*) from discovery_rechecks").fetchone()[0] == 0


@pytest.mark.parametrize("code", [404, 410])
def test_gone_is_an_answer(tmp_path, code):
    w = World(tmp_path, {PAGE: (code, "")})
    w.event("a", SOON)
    [r] = recheck(w)
    row = w.seed.get("evt_a")
    assert r.after == str(EventStatus.REMOVED) and datetime.fromisoformat(row["checked_at"]) == START
    assert datetime.fromisoformat(row["last_checked"]) == NOW  # round 2: a page that is gone gave no price and no time


@pytest.mark.parametrize("code,said", [(404, False), (410, False), (500, None), (400, None), (503, None)])
def test_the_link_check_calls_only_a_page_that_is_gone_broken(tmp_path, code, said):
    # The address itself says "HTTP 404": only the site's answer counts, not the words of the error.
    url = "https://partner.example/HTTP 404/night"
    w = World(tmp_path, {url: (code, "")})
    w.event("a", SOON, url)
    _, f = w.process()
    assert PageLinkChecker(f)(url, w.seed.item("evt_a")) is said


def test_a_code_in_the_words_of_an_error_is_not_an_answer(tmp_path):
    url = "https://partner.example/HTTP 410/night"
    w = World(tmp_path, {url: "down"})
    w.event("a", SOON, url)
    [r] = recheck(w)
    assert r.action.startswith("error") and w.seed.get("evt_a")["status"] == "scheduled"
    assert gone_code(FetchError("x: HTTP 404")) is None and gone_code(FetchError("x", status=404)) == 404


# ------------------------------------------------------------------ major 3: nothing of a feed is kept but facts and links

MARK = "Zebrafinch"
POSTER = "https://partner.example/zebrafinch-poster.jpg"
ICS = ("BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:e1@partner.example\nDTSTART:20261212T160000Z\nDTEND:20261212T200000Z\n"
       f"SUMMARY:Marula Night\nLOCATION:Marula Hall\\, Nairobi\nDESCRIPTION:{MARK} words of the partner. Entry KES 500.\\n{POSTER}\n"
       f"ATTACH:{POSTER}\nURL:https://partner.example/tickets/1\nX-ALT-DESC:{MARK}\nEND:VEVENT\nEND:VCALENDAR\n")
RSS = ('<?xml version="1.0"?><rss version="2.0" xmlns:ev="http://purl.org/rss/1.0/modules/event/"><channel><title>x</title><item>'
       f"<title>Marula Night</title><link>https://partner.example/tickets/1</link><description>{MARK} words. Entry KES 500. "
       f'&lt;img src="{POSTER}"&gt;</description><enclosure url="{POSTER}"/><ev:startdate>2026-12-12T19:00:00+03:00</ev:startdate>'
       "<ev:location>Marula Hall, Nairobi</ev:location></item></channel></rss>")


def partner_settings(name: str) -> dict:
    return json.loads((FIXTURES / "partner" / f"{name}.settings.json").read_text())


def partner_body(name: str) -> str:
    """The shipped made-up partner feed, with words of the partner and a poster put into every record."""
    path = next(p for p in (FIXTURES / "partner").glob(f"{name}-events.*"))
    text = path.read_text()
    if path.suffix == ".json":
        def mark(node):
            if isinstance(node, dict):
                return {**{k: mark(v) for k, v in node.items()}, "description": f"{MARK} words", "image": POSTER, "poster": POSTER, "blurb": MARK}
            return [mark(x) for x in node] if isinstance(node, list) else node
        return json.dumps(mark(json.loads(text)))
    if path.suffix == ".csv":
        head, *rows = text.strip().splitlines()
        return "\n".join([head + ",description,image", *(f"{r},{MARK} words,{POSTER}" for r in rows)]) + "\n"
    body = re.sub(r"(?m)^DESCRIPTION[;:].*(\n[ \t].*)*\n", "", text)
    return body.replace("END:VEVENT", f"DESCRIPTION:{MARK} words {POSTER}\nATTACH:{POSTER}\nEND:VEVENT")


def everything_kept(store: Store) -> str:
    """Every value of every table."""
    out = []
    for (t,) in store.db.execute("select name from sqlite_master where type = 'table'").fetchall():
        out += [f"{t}: {[str(v) for v in row[:]]}" for row in store.db.execute(f'select * from "{t}"').fetchall()]
    return "\n".join(out)


YES = {"name": "Partner Example", "agreement": "made-up yes"}  # what clears a partner's own feed
KINDS = ["ics", "rss", "rooftop", "brewhouse", "gallery"]


def feed_city(kind: str, tmp_path: Path):
    """A city with one feed source, its body, and the folder its settings live in."""
    city = load_city("nairobi", FIXTURES / "config")
    if kind in ("ics", "rss"):
        url = f"https://partner.example/feed.{kind}"
        src = SourceConfig("ics:partner", "ical", SourceType.PARTNER_FEED, "partner-feed", enabled=True, options={**YES, "urls": [url]})
        return replace(city, sources=[src]), {url: ICS if kind == "ics" else RSS}
    s = partner_settings(kind)
    url = s["feed"] = f"https://partner.example/{s['feed']}"
    (tmp_path / "s.json").write_text(json.dumps(s))
    body = partner_body(kind)
    src = SourceConfig(f"partner:{kind}", "partner", SourceType.PARTNER_FEED, "partner-feed", enabled=True, options={"settings": "s.json"})
    return replace(city, sources=[src]), {url: body}


@pytest.mark.parametrize("kind", KINDS)
def test_everything_kept_after_a_feed_is_facts_and_links(tmp_path, kind):
    city, pages = feed_city(kind, tmp_path)
    w = World(tmp_path, {u: (200, b) for u, b in pages.items()})
    for _ in range(2):  # read in full, then answered from memory within the hour
        store, f = w.process()
        rep = run(city, "all", store=store, fetcher=f, optout=OptOutList(), now=w.at, data_dir=tmp_path, dry_run=False)
        store.db.commit()
        assert rep.raw_count > 0, rep.errors
        kept = everything_kept(store)
        assert "discovery_page_state" in kept and "discovery_items" in kept
        assert MARK not in kept and "zebrafinch" not in kept.lower()
        w.at += timedelta(minutes=20)
    row = store.db.execute("select body, etag, last_modified, items from discovery_page_state").fetchone()
    assert row[0] is None and json.loads(row[3])
    if kind in ("ics", "rss"):  # what was read out of the words stays, as facts
        assert json.loads(row[3])[0]["fields"]["price_min"] == 500


def test_text_of_a_feed_stored_by_an_earlier_version_goes_at_the_next_read(tmp_path):
    w = World(tmp_path, {})
    insert = """insert into discovery_page_state (url_hash, url, source_id, etag, last_modified, content_hash, items, parser_version,
                  body, checked_at, changed_at, created_at, updated_at) values (?, ?, 'ics:partner', '"v"', 'x', 'h', '[]', ?, ?, 'x', 'x', 'x', 'x')"""
    for n, (parser, body) in enumerate([("ics:1", ICS), (None, RSS), (LINKS_PARSER, '["https://partner.example/a"]')]):
        w.seed.db.execute(insert, (f"h{n}", f"https://partner.example/{n}", parser, body))
    w.seed.db.commit()
    store, _ = w.process()
    PageStates(store, write=False)
    assert MARK in everything_kept(store)  # a run that writes nothing leaves it
    PageStates(store)  # the next read, of any page
    assert MARK not in everything_kept(store)
    rows = [tuple(r[:]) for r in store.db.execute("select parser_version, body, etag from discovery_page_state order by url_hash").fetchall()]
    assert rows == [("ics:1", None, None), (None, None, None), (LINKS_PARSER, '["https://partner.example/a"]', '"v"')]


def test_a_feed_is_read_in_full_every_night(tmp_path):
    """Its safety rules read the description, which is not kept: "not changed" would leave them nothing to read."""
    from discovery.adapters.feeds import FeedAdapter

    w = World(tmp_path)
    url, sent = "https://partner.example/feed.ics", []

    def web(u, headers, timeout):
        sent.append(headers.get("If-None-Match"))
        return Response(url=u, status=404 if u.endswith("robots.txt") else 200, text=ICS, final_url=u, headers={"etag": '"v"', "last-modified": "x"})

    w.web = web
    city = load_city("nairobi")
    src = SourceConfig("ics:partner", "ical", SourceType.PARTNER_FEED, "partner-feed", options={**YES, "urls": [url]})
    for _ in range(2):
        store, f = w.process()
        a = FeedAdapter(src, AdapterContext(city, f, OptOutList(), w.at, tmp_path, pages=PageStates(store)))
        items = a.fetch()
        store.db.commit()
        assert [i.fetched_at for i in items] == [w.at]
        w.at += DAY
    assert sent == [None] * 4


# ------------------------------------------------------------------ major 2, minors 3, 5, 6: one limit, one list of no


def test_a_refusal_that_another_reader_got_counts_from_the_next_request(tmp_path):
    w = World(tmp_path)
    store, f = w.process()
    store.join(f, lambda: w.at)
    other = Store(w.path)
    other.block_host("partner.example", "HTTP 429", datetime.now(timezone.utc) + HOUR)
    with pytest.raises(FetchError, match="resting until"):
        f.get(PAGE)
    assert w.reads_of() == []


def test_a_refusal_of_robots_txt_is_told_to_the_others(tmp_path):
    w = World(tmp_path, {"https://partner.example/robots.txt": (429, "")})
    store, f = w.process()
    store.join(f, lambda: w.at)
    with pytest.raises(Blocked):
        f.get(PAGE)
    assert Store(w.path).host_rest("partner.example") is not None


def test_an_opt_out_given_during_a_run_counts_from_the_next_request(tmp_path):
    w = World(tmp_path)
    store, f = w.process()
    store.join(f, lambda: w.at)
    f.get(PAGE)
    w.seed.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', 'partner.example', '', 'x')")
    w.seed.db.commit()
    with pytest.raises(Blocked, match="opted out"):
        f.get("https://partner.example/events/next")
    assert len([u for u, _ in w.asked if "/events/" in u]) == 1


def test_what_was_read_before_the_opt_out_came_is_not_saved(tmp_path):
    """The no arrives while a later source is read: the first source's items are left out all the same."""
    city, pages = feed_city("ics", tmp_path)
    first = city.sources[0]
    second = replace(first, id="ics:second", options={**YES, "urls": ["https://second.example/feed.ics"]})
    w = World(tmp_path, {u: (200, b) for u, b in pages.items()})
    store, f = w.process()  # not joined: the pipeline itself reads the list again

    def before(src):
        if src.id == "ics:second":
            for d in ("partner.example", "second.example"):
                store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', ?, '', 'x')", (d,))
        return True

    rep = run(replace(city, sources=[first, second]), "all", store=store, fetcher=f, optout=f.optout, now=w.at, data_dir=tmp_path,
              dry_run=False, before_source=before)
    assert not [u for u, _ in w.asked if "second.example" in u]
    assert rep.dropped and store.db.execute("select count(*) from discovery_items").fetchone()[0] == 0


@pytest.fixture
def no_database(monkeypatch):
    monkeypatch.setenv("DISCOVERY_DATABASE_URL", "")
    asked = []
    monkeypatch.setattr(cli, "urllib_transport", lambda u, h, t: asked.append(u) or Response(url=u, status=404, text=""))
    import discovery.fetch as fetch

    monkeypatch.setattr(fetch, "urllib_transport", cli.urllib_transport)
    return asked


@pytest.mark.parametrize("argv", [
    ["run"], ["run", "--dry-run"], ["recheck"], ["charts"], ["charts", "--dry-run"], ["search-trends"], ["search-trends", "--dry-run"],
    ["seed-probe", "--site", "partner.example", "--out", "OUT"], ["run", "--dry-run", "--db", "NEW"],
])
def test_a_run_by_hand_with_no_database_to_share_does_not_start(tmp_path, no_database, argv):
    argv = [{"OUT": str(tmp_path / "o.json"), "NEW": str(tmp_path / "new.db")}.get(a, a) for a in argv]
    with pytest.raises(SystemExit) as e:
        cli.main(argv)
    assert "not started" in str(e.value) and "one read an hour" in str(e.value)
    assert no_database == [] and list(tmp_path.iterdir()) == []


@pytest.mark.parametrize("job", ["charts", "search-trends"])
def test_charts_and_search_trends_share_the_limit_the_rests_and_the_opt_outs(tmp_path, monkeypatch, no_database, job):
    import discovery.charts as charts
    import discovery.search_trends as trends

    db = tmp_path / "d.sqlite"
    Store(db).db.commit()
    seen = {}
    if job == "charts":
        monkeypatch.setattr(charts, "run_charts", lambda cfg, store, fetcher, now, **kw: seen.update(f=fetcher) or [])
    else:
        real = trends.run_once
        city_with_source = load_city("nairobi")
        for s in city_with_source.sources:
            if s.adapter == "search_trends":
                s.enabled = True
        monkeypatch.setattr("discovery.config.load_city", lambda *a, **k: city_with_source)
        monkeypatch.setattr(trends, "run_once", lambda city, store, fetcher, optout, now, **kw: seen.update(f=fetcher) or real(
            city, store, fetcher, optout, now, **kw))
    cli.main([job, "--db", str(db), "--optout", str(tmp_path / "none.json"), *(["--var-dir", str(tmp_path)] if job != "charts" else [])])
    f = seen["f"]
    f.transport = lambda u, h, t: Response(url=u, status=404 if u.endswith("robots.txt") else 200, text="x", final_url=u)
    f.sleep = lambda s: None
    f._blocked_hosts.clear()
    store = Store(db)
    assert store.page_reads().claim("https://one.example/a") is None
    with pytest.raises(ReadRecently):
        f.get("https://one.example/a")
    store.block_host("rests.example", "HTTP 429", datetime.now(timezone.utc) + HOUR)
    assert "resting" in f.may_fetch("https://rests.example/a")
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', 'no.example', '', 'x')")
    store.db.commit()
    assert "opted out" in f.may_fetch("https://no.example/a")


def test_the_site_finder_keeps_the_databases_limit_rests_and_opt_outs(tmp_path, monkeypatch):
    db = tmp_path / "d.sqlite"
    store = Store(db)
    store.block_host("rests.example", "HTTP 429", datetime.now(timezone.utc) + HOUR)
    store.db.execute("insert into discovery_optouts (kind, value, reason, requested_at) values ('domains', 'no.example', '', 'x')")
    store.page_reads().claim("https://read.example")
    store.db.commit()
    monkeypatch.setenv("DISCOVERY_DATABASE_URL", "postgresql://fixture.invalid/none")
    monkeypatch.setattr(cli, "connect_postgres", lambda url: None)
    monkeypatch.setattr(cli, "Store", lambda *a, **k: Store(db))
    asked = []
    monkeypatch.setattr(cli, "urllib_transport", lambda u, h, t: asked.append(u) or Response(
        url=u, status=404 if u.endswith("robots.txt") else 200, text=HTML, final_url=u, content_type="text/html"))
    args = [x for s in ("rests.example", "no.example", "read.example", "free.example") for x in ("--site", s)]
    assert cli.main(["seed-probe", *args, "--out", str(tmp_path / "o.json"), "--optout", str(tmp_path / "none.json"), "--min-interval", "0"]) == 0
    pages = [u for u in asked if not u.endswith("robots.txt")]
    assert [u for u in pages if "free.example" not in u] == [] and pages
    assert not [u for u in asked if "rests.example" in u or "no.example" in u]  # not even their robots.txt


def test_an_hourly_job_that_starts_some_seconds_early_waits_for_the_hour(tmp_path):
    import discovery.search_trends as trends
    from test_search_trends import Recorder, city, fetcher, store_with_known
    from test_search_trends import NOW as AT

    s, at, waited = store_with_known(), [AT], []

    def go(when, **kw):
        at[0] = when
        rec = Recorder()
        f = fetcher(rec, OptOutList())
        f.sleep = lambda sec: (waited.append(sec), at.__setitem__(0, at[0] + timedelta(seconds=sec)))
        return trends.run_once(city(), s, f, OptOutList(), when, state=trends.RunState(None), clock=lambda: at[0], force=True), rec.feed_calls

    assert go(AT)[1] == 1
    assert go(AT + timedelta(minutes=59, seconds=30))[1] == 1 and 30 in [round(x - 1) for x in waited]
    res, calls = go(AT + timedelta(minutes=90))
    assert res.status == "already" and calls == 0


# ------------------------------------------------------------------ minor 1: a pasted link


@pytest.mark.parametrize("url,address,key", SHARED["pasted"])
def test_a_pasted_link_is_counted_by_its_path_and_what_names_a_page(url, address, key):
    assert (pasted_address(url), path_key(url)) == (address, key)
    assert key != page_key(url)


@pytest.mark.parametrize("url,host", SHARED["hosts"])
def test_a_resting_host_has_one_name(url, host):
    assert host_of(url) == host


def test_every_read_leaves_the_mark_that_a_pasted_link_looks_for(make_store):
    store = make_store()
    at = [datetime(2026, 12, 3, 9, 0, tzinfo=timezone.utc)]
    reads = PageReads(store, lambda: at[0])
    until = lambda u: store.db.execute("select until from discovery_host_blocks where host = ?", (path_key(u),)).fetchone()[0]  # noqa: E731
    as_dt = lambda v: v if isinstance(v, datetime) else datetime.fromisoformat(str(v))  # noqa: E731
    assert reads.claim(f"{PAGE}?page=2") is None
    assert as_dt(until(PAGE)) == at[0] + HOUR
    assert reads.claim(f"{PAGE}?page=3") is None  # for our own jobs another page is another page
    at[0] += timedelta(minutes=30)
    assert reads.claim(f"{PAGE}?page=2") is not None
    assert as_dt(until(PAGE)) == at[0] + timedelta(minutes=30)  # a read that was refused moves nothing
    assert reads.claim(PAGE) is None and as_dt(until(PAGE)) == at[0] + HOUR


# ------------------------------------------------------------------ low: the browser's look at a page


def test_the_browser_is_given_the_answer_we_have_and_asks_nothing_twice(tmp_path):
    from discovery.render import PlaywrightRenderer

    w = World(tmp_path)
    w.pages["https://partner.example/app.js"] = (200, "1")
    _, f = w.process()
    f.cache = False  # a job that keeps no answers for the run

    class Req:
        def __init__(self, url, nav):
            self.url, self.method, self.resource_type, self.frame, self._nav = url, "GET", "document" if nav else "script", "main", nav

        def is_navigation_request(self):
            return self._nav

    class Route:
        def __init__(self, url, nav=False):
            self.request, self.got = Req(url, nav), None

        def fulfill(self, **kw):
            self.got = kw["body"]

        def abort(self):
            self.got = "aborted"

    routes = [Route(PAGE, nav=True), Route("https://partner.example/app.js")]

    class Page:
        main_frame, url = "main", PAGE

        def goto(self, *a, **k):
            for r in routes:
                self.handle(r)

        def content(self):
            return HTML

    class Ctx:
        def route(self, _, h):
            Page.handle = staticmethod(h)

        def route_web_socket(self, *a):
            pass

        def new_page(self):
            return Page()

    class Browser:
        def new_context(self, **k):
            return Ctx()

        def close(self):
            pass

    class P:
        chromium = type("C", (), {"launch": staticmethod(lambda **k: Browser())})

        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    first = f.get(PAGE)
    assert PlaywrightRenderer(f, sync_playwright=P).render(PAGE, fetcher=f, first=first) == HTML
    assert routes[0].got == HTML and routes[1].got == "1" and len(w.reads_of()) == 1


def test_a_merged_event_is_as_old_as_the_facts_it_shows(tmp_path):
    """The better source did not answer tonight: its price is still shown, so another source's read tonight is no check of it."""
    from discovery.dedupe import merge_items

    def one(id_, at, **facts):
        return Event(id=id_, title="Rooftop night", start=NOW + timedelta(days=3), end=None, timezone="Africa/Nairobi",
                     category="music", last_checked=at,
                     sources=[SourceLink(source=id_, source_type=facts.pop("kind"), url=f"https://{id_}.example/e", licence="x", fetched_at=at)], **facts)

    old, new = NOW - timedelta(days=5), NOW
    partner = one("partner", old, kind=SourceType.PARTNER_FEED, price_min=1000, venue_name="Rooftop")
    listing = one("listing", new, kind=SourceType.STRUCTURED_MARKUP, price_min=2500, venue_name="Rooftop", performers=["A band"])
    shown = merge_items([listing, partner], "x", NOW, 1.0, []).item
    assert (shown.price_min, shown.last_checked) == (1000, old)
    # The older record gives nothing a person goes by: the fresh one says how old the facts are.
    bare = replace(listing, id="bare", last_checked=old, start=None, venue_name=None, price_min=None, performers=[])
    assert merge_items([replace(partner, last_checked=new), bare], "x", NOW, 1.0, []).item.last_checked == new


def test_a_place_page_with_nothing_on_it_is_no_check_either(tmp_path):
    w = World(tmp_path, {PAGE: (200, " ")})
    w.place()
    before = w.seed.get("plc_a")["last_checked"]
    store, f = w.process()
    rep = run_top_recheck(store, f, PageStates(store), w.optout, w.at, [store.item("plc_a")])
    assert [r.action.startswith("error") for r in rep.results] == [True] and store.get("plc_a")["last_checked"] == before
