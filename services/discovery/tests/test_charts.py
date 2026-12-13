"""Music charts (pdmus): config switches, parsing, idempotence, stopped sources, pushback, purge, command.

Made-up fixtures only (tests/fixtures/charts); no network."""

from __future__ import annotations

import json
from datetime import date, datetime
from zoneinfo import ZoneInfo

import pytest

from discovery.charts import (GENRES, ChartConfigError, ChartRejected, ChartStore, load_charts, map_genre,
                              parse_apple_rss, run_charts)
from discovery.cli import main
from discovery.config import CONFIG_DIR
from discovery.fetch import PoliteFetcher, Response
from discovery.store import Store

from helpers import FIXTURES

CHARTS = FIXTURES / "charts"
FEED_URL = "https://rss.marketingtools.apple.com/api/v2/ke/music/most-played/100/songs.json"
ROBOTS_URL = "https://rss.marketingtools.apple.com/robots.txt"
TZ = ZoneInfo("Africa/Nairobi")
NOW = datetime(2026, 12, 7, 9, 0, tzinfo=TZ)
FEED = (CHARTS / "web" / "apple_ke_songs.json").read_text()
ARTISTS = ("Fictional Band Alpha", "Fictional Singer Beta", "Fictional Choir Gamma", "Fictional DJ Delta",
           "Fictional Trio Epsilon", "Made Up Song", "made-up-song", "mzstatic", "artist")


def cfg():
    return load_charts("nairobi", CHARTS / "config")


def apple(c=None):
    return (c or cfg()).sources[0]


class FakeWeb:
    """A transport serving a dict of URL -> (status, text, headers); records every call."""

    def __init__(self, pages: dict[str, tuple[int, str, dict]] | None = None):
        self.pages = pages if pages is not None else {ROBOTS_URL: (200, "User-agent: *\nAllow: /\n", {}),
                                                      FEED_URL: (200, FEED, {"etag": '"v1"'})}
        self.calls: list[str] = []

    def __call__(self, url, headers, timeout):
        self.calls.append(url)
        status, text, h = self.pages.get(url, (404, "", {}))
        if h.get("etag") and headers.get("If-None-Match") == h["etag"]:
            return Response(url=url, status=304, text="", final_url=url, headers={"etag": h["etag"]})
        return Response(url=url, status=status, text=text, content_type="application/json", final_url=url, headers=dict(h))


def fetcher(web):
    return PoliteFetcher(transport=web, min_interval=0, sleep=lambda s: None, cache=False)


class NoFetch:
    """A fetcher that fails the test if it is ever called."""

    def get(self, *a, **k):
        raise AssertionError("a stopped or switched-off source made a request")


def store():
    return ChartStore(Store(":memory:").db)


def with_feed(**changes) -> str:
    d = json.loads(FEED)
    d["feed"].update(changes)
    return json.dumps(d)


# ------------------------------------------------------------------ config


def test_real_config_has_both_sources_off_with_dated_linked_verdicts():
    c = load_charts("nairobi", CONFIG_DIR)
    by = {s.id: s for s in c.sources}
    assert set(by) == {"music:apple:ke", "music:spotify:ke"}
    for s in by.values():
        assert s.verdict_date == "2026-12-08" and s.verdict_links and all(u.startswith("https://") for u in s.verdict_links)
        assert s.verdict != "allowed" and not s.enabled and not s.active
    assert by["music:spotify:ke"].verdict == "forbidden" and by["music:spotify:ke"].reader == ""


@pytest.mark.parametrize("verdict", ["unclear", "forbidden", "not_checked"])
def test_a_source_without_an_allowed_verdict_cannot_be_enabled(tmp_path, verdict):
    text = (CHARTS / "config" / "cities" / "nairobi.toml").read_text().replace('verdict = "allowed"', f'verdict = "{verdict}"', 1)
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(text)
    with pytest.raises(ChartConfigError, match="verdict"):
        load_charts("nairobi", tmp_path)


def test_a_source_with_no_reader_cannot_be_enabled(tmp_path):
    text = (CHARTS / "config" / "cities" / "nairobi.toml").read_text()
    text = text.replace('enabled = false\nverdict = "forbidden"', 'enabled = true\nverdict = "allowed"')
    (tmp_path / "cities").mkdir()
    (tmp_path / "cities" / "nairobi.toml").write_text(text)
    with pytest.raises(ChartConfigError, match="no reader"):
        load_charts("nairobi", tmp_path)


def test_the_real_city_file_still_loads_for_the_other_jobs():
    from discovery.config import load_city

    assert load_city("nairobi").id == "nairobi"


# ------------------------------------------------------------------ parsing and row shape


def test_parse_gives_genre_counts_and_ranked_entries_with_provenance_and_no_names():
    chart = parse_apple_rss(FEED, apple(), NOW, TZ)
    assert chart.chart_date == date(2026, 12, 7)  # 05:00 UTC is 08:00 in Nairobi
    assert chart.genre_counts == {"afro": 2, "other": 2, "gospel": 1, "hip_hop": 1}
    assert set(chart.genre_counts) <= set(GENRES)
    row = chart.row()
    assert set(row) == {"source_id", "chart_date", "chart_url", "country", "licence", "credit", "fetched_at",
                        "entry_count", "genre_counts", "content_hash"}
    assert row["source_id"] == "music:apple:ke" and row["chart_url"] == FEED_URL and row["country"] == "ke"
    assert row["licence"] and row["credit"] and row["fetched_at"] == NOW.isoformat() and row["entry_count"] == 6
    entries = chart.entry_rows()
    assert [e["rank"] for e in entries] == [1, 2, 3, 4, 5, 6]
    assert set(entries[0]) == {"source_id", "chart_date", "rank", "track_id", "track_url", "genre"}
    assert entries[0]["track_id"] == "1000000001"
    assert entries[0]["track_url"] == "https://music.apple.com/ke/song/1000000001"
    dump = json.dumps([row, entries])
    for needle in ARTISTS:
        assert needle not in dump


def test_generic_and_unknown_genres_are_other():
    assert map_genre("Polka Fusion") == "other" and map_genre(None) == "other" and map_genre("Amapiano") == "afro"


@pytest.mark.parametrize("text", ["not json", "{}", '{"feed": {"results": []}}', with_feed(results="x"),
                                  with_feed(country="ug"), with_feed(updated="yesterday"), with_feed(results=[])])
def test_malformed_or_empty_feed_is_rejected(text):
    with pytest.raises(ChartRejected):
        parse_apple_rss(text, apple(), NOW, TZ)


def test_entry_without_a_store_link_is_rejected():
    d = json.loads(FEED)
    d["feed"]["results"][2]["url"] = "https://elsewhere.example/x"
    with pytest.raises(ChartRejected):
        parse_apple_rss(json.dumps(d), apple(), NOW, TZ)


# ------------------------------------------------------------------ the job: write, idempotence, rejects


def test_a_run_writes_one_chart_and_a_second_read_changes_nothing():
    st, web = store(), FakeWeb()
    r1 = run_charts(cfg(), st, fetcher(web), NOW)
    assert [(r.source_id, r.outcome) for r in r1] == [("music:apple:ke", "written"), ("music:spotify:ke", "off")]
    assert st.counts("music:apple:ke") == {"charts": 1, "entries": 6, "feed_state": 1}
    row = st.db.execute("select * from discovery_music_charts").fetchone()
    assert json.loads(row["genre_counts"])["afro"] == 2 and row["credit"] and row["licence"]
    before = [tuple(r) for r in st.db.execute("select * from discovery_music_chart_entries order by rank").fetchall()]
    # Same feed again (ETag): 304, not parsed.
    r2 = run_charts(cfg(), st, fetcher(web), NOW)
    assert r2[0].outcome == "unchanged"
    # Same bytes without an ETag: not parsed either.
    web.pages[FEED_URL] = (200, FEED, {})
    assert run_charts(cfg(), st, fetcher(web), NOW)[0].outcome == "unchanged"
    # Same chart date, different bytes: already stored, nothing changes.
    web.pages[FEED_URL] = (200, FEED.replace("Made Up Song One", "Made Up Song Uno"), {})
    assert run_charts(cfg(), st, fetcher(web), NOW)[0].outcome == "already_stored"
    after = [tuple(r) for r in st.db.execute("select * from discovery_music_chart_entries order by rank").fetchall()]
    assert before == after and st.counts("music:apple:ke")["charts"] == 1
    assert "Spotify" not in " ".join(web.calls) and not any("spotify" in u for u in web.calls)


def test_much_shorter_or_short_chart_writes_nothing_and_alerts():
    st, web = store(), FakeWeb()
    run_charts(cfg(), st, fetcher(web), NOW)
    d = json.loads(FEED)
    d["feed"]["updated"] = "Tue, 8 Dec 2026 05:00:00 +0000"
    d["feed"]["results"] = d["feed"]["results"][:3]   # half of yesterday's 6 is the line; 3 passes min_entries
    d["feed"]["results"] = d["feed"]["results"][:2]   # 2: below min_entries (3) and much shorter
    web.pages[FEED_URL] = (200, json.dumps(d), {})
    alerts = []
    r = run_charts(cfg(), st, fetcher(web), NOW, alert=lambda *a: alerts.append(a))
    assert r[0].outcome == "rejected" and alerts and alerts[0][0] == "music_chart:music:apple:ke:rejected"
    assert st.counts("music:apple:ke")["charts"] == 1
    # Above min_entries but under half of the last chart: also rejected.
    c = cfg()
    c.sources[0].min_entries = 1
    d["feed"]["results"] = json.loads(FEED)["feed"]["results"][:2]
    web.pages[FEED_URL] = (200, json.dumps(d), {})
    r = run_charts(c, st, fetcher(web), NOW, alert=lambda *a: alerts.append(a))
    assert r[0].outcome == "rejected" and "much shorter" in r[0].detail
    assert st.counts("music:apple:ke")["charts"] == 1


def test_malformed_feed_writes_nothing_and_alerts():
    st = store()
    web = FakeWeb({ROBOTS_URL: (404, "", {}), FEED_URL: (200, "<html>oops</html>", {})})
    alerts = []
    r = run_charts(cfg(), st, fetcher(web), NOW, alert=lambda *a: alerts.append(a))
    assert r[0].outcome == "rejected" and len(alerts) == 1
    assert st.counts("music:apple:ke")["charts"] == 0 and st.counts("music:apple:ke")["feed_state"] == 0


def test_dry_run_writes_nothing():
    st = store()
    r = run_charts(cfg(), st, fetcher(FakeWeb()), NOW, dry_run=True)
    assert r[0].outcome == "would_write" and r[0].genre_counts["afro"] == 2
    assert st.counts("music:apple:ke") == {"charts": 0, "entries": 0, "feed_state": 0}


# ------------------------------------------------------------------ kill switches


def test_switched_off_source_makes_no_request():
    c = load_charts("nairobi", CONFIG_DIR)  # the real config: both off
    r = run_charts(c, store(), NoFetch(), NOW)
    assert {x.outcome for x in r} == {"off"}


def test_opted_out_source_makes_no_request_and_no_write():
    st = store()
    st.db.execute("""insert into discovery_sources (id, adapter, source_type, licence, opted_out, created_at, updated_at)
                     values ('music:apple:ke', 'music_chart', 'music_chart', 'x', true, 'now', 'now')""")
    r = run_charts(cfg(), st, NoFetch(), NOW)
    assert r[0].outcome == "stopped"
    assert st.counts("music:apple:ke")["charts"] == 0


def test_stop_during_the_run_writes_nothing():
    st = store()

    class StopsMidway(PoliteFetcher):
        def get(self, url, headers=None):
            resp = super().get(url, headers)
            st.db.execute("update discovery_sources set opted_out = true where id = 'music:apple:ke'")
            return resp

    r = run_charts(cfg(), st, StopsMidway(transport=FakeWeb(), min_interval=0, sleep=lambda s: None), NOW)
    assert r[0].outcome == "stopped" and st.counts("music:apple:ke")["charts"] == 0


# ------------------------------------------------------------------ pushback


@pytest.mark.parametrize("pages", [
    {ROBOTS_URL: (200, "User-agent: PlansyDiscoveryBot\nDisallow: /api/\n", {}), FEED_URL: (200, FEED, {})},
    {ROBOTS_URL: (200, "", {}), FEED_URL: (403, "forbidden", {})},
    {ROBOTS_URL: (200, "", {}), FEED_URL: (429, "slow down", {"retry-after": "3600"})},
])
def test_robots_refusal_403_or_429_stops_the_source(pages):
    st, web = store(), FakeWeb(pages)
    alerts = []
    f = fetcher(web)
    r = run_charts(cfg(), st, f, NOW, alert=lambda *a: alerts.append(a))
    assert r[0].outcome == "blocked" and alerts[0][0] == "source_blocked:music:apple:ke"
    assert st.counts("music:apple:ke")["charts"] == 0
    # The same fetcher asks the host nothing more this run (robots stays refused; 403/429 rest the host).
    n = len(web.calls)
    assert run_charts(cfg(), st, f, NOW)[0].outcome == "blocked" and len(web.calls) == n


# ------------------------------------------------------------------ purge


def test_purge_removes_every_row_and_a_later_run_cannot_bring_it_back():
    st = store()
    run_charts(cfg(), st, fetcher(FakeWeb()), NOW)
    assert st.counts("music:apple:ke")["charts"] == 1
    assert st.purge("music:apple:ke", NOW) == 1
    assert st.counts("music:apple:ke") == {"charts": 0, "entries": 0, "feed_state": 0}
    r = run_charts(cfg(), st, NoFetch(), NOW)
    assert r[0].outcome == "stopped" and st.counts("music:apple:ke")["charts"] == 0


def test_purge_source_command_removes_chart_rows(tmp_path, capsys, monkeypatch):
    db = str(tmp_path / "d.db")
    assert main(["charts", "--fixtures", str(CHARTS), "--db", db, "--now", NOW.isoformat()]) == 0
    s = Store(db)
    assert ChartStore(s.db).counts("music:apple:ke")["charts"] == 1
    s.close()
    capsys.readouterr()
    assert main(["purge-source", "--source", "music:apple:ke", "--reason", "takedown asked", "--db", db]) == 0
    assert "Purged 1 stored charts of music:apple:ke" in capsys.readouterr().out
    s = Store(db)
    assert ChartStore(s.db).counts("music:apple:ke") == {"charts": 0, "entries": 0, "feed_state": 0}
    assert ChartStore(s.db).stopped("music:apple:ke") == "opted out"
    s.close()
    # Running again cannot bring it back.
    assert main(["charts", "--fixtures", str(CHARTS), "--db", db, "--now", NOW.isoformat()]) == 0
    assert "stopped" in capsys.readouterr().out
    s = Store(db)
    assert ChartStore(s.db).counts("music:apple:ke")["charts"] == 0


# ------------------------------------------------------------------ the scheduler command


def test_scheduler_command_dry_run_on_fixtures(capsys):
    assert main(["charts", "--city", "nairobi", "--dry-run", "--fixtures", str(CHARTS), "--now", NOW.isoformat()]) == 0
    out = capsys.readouterr().out
    assert "DRY RUN, nothing saved" in out
    assert "music:apple:ke" in out and "would_write" in out and "afro 2" in out
    assert "music:spotify:ke" in out and "off" in out
    for needle in ARTISTS:
        assert needle not in out


def test_scheduler_command_json(capsys):
    main(["charts", "--dry-run", "--fixtures", str(CHARTS), "--now", NOW.isoformat(), "--json", "--source", "music:apple:ke"])
    data = json.loads(capsys.readouterr().out)
    assert data["dry_run"] is True and [r["source_id"] for r in data["results"]] == ["music:apple:ke"]
    assert data["results"][0]["chart_date"] == "2026-12-07"


def test_migration_gives_the_job_role_a_policy_on_every_chart_table():
    """The job runs as tonightly_discovery with row-level security on: no policy means it sees and writes nothing."""
    from pathlib import Path
    sql = (Path(__file__).resolve().parents[3] / "supabase" / "migrations"
           / "20261209112000_pdmus_music_charts.sql").read_text()
    tables = ("discovery_music_charts", "discovery_music_chart_entries", "discovery_music_feed_state")
    assert all(f"'{t}'" in sql for t in tables)
    assert "enable row level security" in sql
    # one loop creates the policy for every table in the array: for all commands, to the job role
    assert "for all to tonightly_discovery using (true) with check (true)" in sql
    assert "t || '_discovery_writer'" in sql
