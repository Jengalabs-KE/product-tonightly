import json
import time as _time
from datetime import timedelta
from pathlib import Path

import pytest
import test_extract_local as tel
from discovery.cli import main
from discovery.extract import ExtractionRequest, LocalModelProvider, check_local_endpoint
from discovery.fetch import Response

from helpers import FIXTURES

# Fixtures of the extract tests below (they use test_extract_local's helpers). Plain names, so a test
# argument does not redefine an import.
city = tel.city
src = tel.src

NOW = "2026-12-03T09:00:00+03:00"


class StandInScheduler:
    """What `cmd_tick` needs of the scheduler: the tick's answer and the alert book."""

    def __init__(self, raised=(), still_open=()):
        self.raised = list(raised)
        self.alerts = self
        self.still_open = [{"key": k} for k in [*raised, *still_open]]

    def tick(self):
        return {"city": "nairobi", "sources": [], "alerts": self.raised}

    def open_alerts(self):
        return self.still_open

    def gap_check(self):
        return False


def tick_exit(monkeypatch, tmp_path, sched):
    monkeypatch.setattr("discovery.cli._scheduler", lambda args: (sched, tmp_path))
    return main(["tick", "--city", "nairobi"])


@pytest.mark.parametrize("raised", [
    ["night_failed:nairobi", "tick_step_failed:nairobi:night"],  # the review's input
    ["tick_step_failed:nairobi:start"],
    ["night_unfinished:nairobi:2026-12-03"],
])
def test_a_tick_with_a_failed_night_or_step_exits_3(monkeypatch, tmp_path, capsys, raised):
    assert tick_exit(monkeypatch, tmp_path, StandInScheduler(raised)) == 3


def test_a_later_tick_still_exits_3_while_that_alert_is_open(monkeypatch, tmp_path, capsys):
    # The sources have used their three tries: this tick raises nothing, and must not count as a good run.
    assert tick_exit(monkeypatch, tmp_path, StandInScheduler(still_open=["night_failed:nairobi"])) == 3


def test_one_failing_source_or_a_warning_is_not_a_failed_night(monkeypatch, tmp_path, capsys):
    sched = StandInScheduler(["source_failed:luma:nairobi", "tick_gap:nairobi"],
                             still_open=["source_blocked:rss:organisers", "night_failed:mombasa"])
    assert tick_exit(monkeypatch, tmp_path, sched) == 0


def test_dry_run_cli_on_fixtures(capsys):
    assert main(["run", "--source", "luma", "--city", "nairobi", "--dry-run", "--fixtures", str(FIXTURES), "--now", NOW]) == 0
    out = capsys.readouterr().out
    assert "DRY RUN, nothing saved" in out
    assert "HUMAN CHECK" in out and "REJECT / HOLD" in out
    assert "online only" in out


def test_dry_run_all_sources_json(capsys):
    main(["run", "--source", "all", "--dry-run", "--fixtures", str(FIXTURES), "--now", NOW, "--json"])
    data = json.loads(capsys.readouterr().out)
    assert data["dry_run"] is True
    assert data["counts"]["publish"] >= 1 and data["counts"]["queue"] >= 1 and data["counts"]["reject"] >= 1
    titles = {i["title"]: i for i in data["items"]}
    assert titles["Amapiano Rooftop Party"]["decision"] == "queue"  # its only ticket page is on Luma, never read: link not checked
    assert len(titles["Amapiano Rooftop Party"]["sources"]) == 3
    # no personal data anywhere in the output
    dump = json.dumps(data)
    for needle in ("0712", "0722", "0733", "0711", "0700 000", "Test Reviewer", "A Private Person", "@example.com"):
        assert needle not in dump


def test_saved_run_then_queue_takedown_and_purge(tmp_path, capsys):
    db = str(tmp_path / "d.db")
    optout = tmp_path / "optout.json"
    optout.write_text(json.dumps({"domains": [], "urls": [], "venues": [], "organisers": [], "place_ids": []}))
    main(["run", "--source", "all", "--fixtures", str(FIXTURES), "--now", NOW, "--db", db])
    capsys.readouterr()
    main(["queue", "--db", db])
    assert "items waiting for a person" in capsys.readouterr().out
    main(["takedown", "--domain", "tickets.example-ke.test", "--reason", "ticketer asked", "--requested-by", "organiser",
          "--db", db, "--optout", str(optout), "--now", NOW])
    out = capsys.readouterr().out
    assert "Taken down domain tickets.example-ke.test" in out
    assert "tickets.example-ke.test" in json.loads(optout.read_text())["domains"]
    main(["purge-source", "--source", "vendor:apify", "--reason", "switch off", "--db", db, "--now", NOW])
    assert "Purged vendor:apify" in capsys.readouterr().out


def test_sources_command(capsys):
    main(["sources", "--city", "nairobi"])
    out = capsys.readouterr().out
    assert "luma:nairobi" in out and "vendor:apify" in out


SEED_FIXTURES = Path(__file__).parent / "fixtures" / "seedprobe"


def test_seed_probe_cli_prints_the_counts_and_writes_only_the_proposal(tmp_path, capsys):
    sites = tmp_path / "sites.txt"
    hosts = json.loads((SEED_FIXTURES / "expected.json").read_text())
    sites.write_text("\n".join(list(hosts["proposed"]) + list(hosts["skipped"])
                               + ["https://www.instagram.com/kilimanibistro/", "https://maps.google.co.ke/?cid=1"]))
    seed_list = tmp_path / "event-feeds.csv"
    seed_list.write_bytes((SEED_FIXTURES / "seed-list.csv").read_bytes())
    before = seed_list.read_bytes()
    out = tmp_path / "proposal.json"
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--sites-file", str(seed_list), "--sites-file", str(sites),
                 "--out", str(out), "--now", NOW]) == 0
    text = capsys.readouterr().out
    assert ("Seed finder: 22 sites, 14 read, 8 skipped (2 social hosts refused, 1 Google hosts refused, "
            "3 robots.txt unreadable).") in text
    assert "Proposed:" in text and "feeds" in text and "event blocks" in text and "event sitemaps" in text and "social handles" in text
    assert "skipped https://garden-grill.example/: robots.txt could not be read" in text
    assert "all switched off). Nothing was enabled." in text
    data = json.loads(out.read_text())
    assert data["enabled_sources"] == [] and all(s["enabled"] is False for s in data["sites"])
    assert data["rows"] and all(r["switch"] == "off" and r["approved"] is False for r in data["rows"])
    assert seed_list.read_bytes() == before
    assert sorted(p.name for p in tmp_path.iterdir()) == ["event-feeds.csv", "proposal.json", "sites.txt"]


def test_seed_probe_cli_json_counts(tmp_path, capsys):
    out = tmp_path / "p.json"
    main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--site", "kilimani-bistro.example", "--out", str(out), "--json"])
    counts = json.loads(capsys.readouterr().out)
    assert counts["sites"] == 1 and counts["probed"] == 1 and counts["feeds"] == 2 and counts["social_handles"] == 2


def test_seed_probe_cli_needs_a_site_list_and_reads_no_fixed_file(tmp_path, capsys):
    out = tmp_path / "p.json"
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--out", str(out)]) == 2
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--sites-file", str(tmp_path / "missing.csv"), "--out", str(out)]) == 2
    assert not out.exists() and "no sites" in capsys.readouterr().err


def test_seed_probe_cli_source_list_guard_ignores_letter_case(tmp_path, capsys):
    target = tmp_path / "OPS" / "Sources" / "p.json"
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--site", "kilimani-bistro.example", "--out", str(target)]) == 2
    assert not target.exists() and not target.parent.exists()


def test_seed_probe_cli_never_writes_inside_the_source_lists_and_reports_rows_left_out(tmp_path, capsys):
    target = tmp_path / "ops" / "sources" / "seed-proposals.json"
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--site", "kilimani-bistro.example", "--out", str(target)]) == 2
    assert not target.exists() and not target.parent.exists() and "ops/sources" in capsys.readouterr().err
    listing = tmp_path / "list.csv"
    listing.write_text("source_name,site_url\nA,kilimani-bistro.example\nB,ask at the desk\nC,https://[venue\n")
    out = tmp_path / "p.json"
    assert main(["seed-probe", "--fixtures", str(SEED_FIXTURES), "--sites-file", str(listing), "--out", str(out), "--now", NOW]) == 0
    text = capsys.readouterr().out
    assert "Seed finder: 1 sites, 1 read, 0 skipped" in text
    assert "Left out of the list (not a web address): 2." in text and "'ask at the desk'" in text and "[venue" in text
    assert json.loads(out.read_text())["counts"]["probed"] == 1


# ---------------------------------------------------------------- the reader on our own server: review sweep (plmin4)
# These sit here because the sweep may not change test_extract_local.py; they use its helpers.

@pytest.mark.parametrize("endpoint,own", [
    ("https://models.example/v1/chat/completions?api_key=abc", ["models.example"]),
    ("https://models.example/v1/chat/completions#frag", ["models.example"]),
    ("http://127.0.0.1:8080/v1/chat/completions?x=1", []),
    ("https://api.ｏｐｅｎａｉ.ｃｏｍ/v1/chat/completions", ["api.ｏｐｅｎａｉ.ｃｏｍ"]),
    ("https://api。openai。com/v1/chat/completions", ["api。openai。com"]),
    ("https://api.ollama.com/v1/chat/completions", ["api.ollama.com"]),
    ("https://x.runpod.io/v1", ["x.runpod.io"]),
    ("https://x.modal.run/v1", ["x.modal.run"]),
    ("https://api.ai21.com/v1", ["api.ai21.com"]),
    ("https://api.sambanova.ai/v1", ["api.sambanova.ai"]),
    ("https://api.novita.ai/v1", ["api.novita.ai"]),
])
def test_endpoint_with_a_query_a_lookalike_host_or_a_newly_listed_paid_host_is_refused(endpoint, own):
    ok, why = check_local_endpoint(endpoint, own)
    assert ok is False and why


def test_408_and_429_are_no_answer_like_503():
    for status in (408, 429, 503):
        provider = LocalModelProvider(tel.ENDPOINT, "m", post=lambda *a, status=status: Response(url=tel.ENDPOINT, status=status, text=""))
        res = provider.read_one(ExtractionRequest("k", "S", "s", "https://a.example/1", "x"))
        assert res.ok is False and res.no_answer is True, status
    provider = LocalModelProvider(tel.ENDPOINT, "m", post=lambda *a: Response(url=tel.ENDPOINT, status=400, text=""))
    assert provider.read_one(ExtractionRequest("k", "S", "s", "https://a.example/1", "x")).no_answer is False


def test_a_server_that_trickles_its_headers_is_cut_off_at_the_time_limit():
    def behave(h, n, body):
        h.wfile.write(b"HTTP/1.1 200 OK\r\n")
        h.wfile.flush()
        for _ in range(60):  # one byte every 0.1 s: each read is quick, the whole would take 6 s
            h.wfile.write(b"X")
            h.wfile.flush()
            _time.sleep(0.1)

    with tel._Server(behave) as server:
        provider = LocalModelProvider(server.url, "m", timeout=0.5)
        t0 = _time.monotonic()
        res = provider.read_one(ExtractionRequest("k", "S", "s", "https://a.example/1", "x"))
        took = _time.monotonic() - t0
    assert res.ok is False and res.no_answer is True
    assert took < 2.5, took


def test_a_page_the_tick_stopped_on_is_put_back_not_failed(monkeypatch, tmp_path, city, src):
    endpoint = tel.FakeEndpoint()
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, tel.many_pages(1), tel.NOW)
    s.db.execute("update discovery_extractions set status = 'submitted', batch_id = ?", (tel.LOCAL_BATCH_PREFIX + "abc",))
    s.db.commit()
    tel.tick(s, clock, tel.NOW + timedelta(minutes=15))
    assert tel.count(s.store, "failed") == 0 and tel.count(s.store, "done") == 1 and len(endpoint.calls) == 1


def test_a_page_the_server_never_finishes_fails_after_five_no_answers_and_stops_being_sent(monkeypatch, tmp_path, city, src):
    # Set-up changed from the first version: the server is up and answers a new page every tick; only two
    # pages time out. (A server that is down no longer counts against a page.)
    bad = tel.many_pages(2)
    endpoint = tel.FakeEndpoint({tel.data_of(p[2]): tel._raise(TimeoutError()) for p in bad})
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, bad, tel.NOW)
    for i in range(8):
        at = tel.NOW + timedelta(minutes=15 * i)
        tel.queue_pages(s, src, [("", f"https://g.example/{i}", f"Open mic every Thursday 9pm, entry KES {900 + i}", None)], at)
        tel.tick(s, clock, at)
    sent_bad = [m for m in tel.asked(endpoint) if any(f"KES {500 + k}" in m for k in range(2))]
    assert len(sent_bad) == 10  # 2 pages, 5 sends each, then none
    assert tel.count(s.store, "failed") == 2 and tel.count(s.store, "pending") == 0


def test_a_server_that_is_down_for_ten_ticks_fails_no_page_and_reads_all_when_it_returns(monkeypatch, tmp_path, city, src):
    endpoint = tel.Down()
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, tel.many_pages(5), tel.NOW)
    for i in range(10):
        tel.tick(s, clock, tel.NOW + timedelta(minutes=15 * i))
    assert tel.count(s.store, "failed") == 0 and tel.count(s.store, "pending") == 5
    endpoint.down = False
    for i in range(10, 14):
        tel.tick(s, clock, tel.NOW + timedelta(minutes=15 * i))
    assert tel.count(s.store, "failed") == 0 and tel.count(s.store, "done") == 5


def test_a_page_killed_mid_read_keeps_its_no_answer_count(monkeypatch, tmp_path, city, src):
    pages = tel.many_pages(2)
    endpoint = tel.FakeEndpoint({tel.data_of(pages[0][2]): tel._raise(TimeoutError())})
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, pages, tel.NOW)
    # page 0 had four no-answers, then the tick was stopped while it was being read
    s.db.execute("update discovery_extractions set status = 'submitted', batch_id = ?, error = ? where url = ?",
                 (tel.LOCAL_BATCH_PREFIX + "abc", "local reader: no answer (no answer in 4 ticks)", pages[0][1]))
    s.db.commit()
    tel.tick(s, clock, tel.NOW + timedelta(minutes=15))  # page 1 is answered, page 0 gets its fifth no-answer
    row = s.db.execute("select status, error from discovery_extractions where url = ?", (pages[0][1],)).fetchone()
    assert row["status"] == "failed" and "5 ticks" in row["error"], tuple(row)


def test_no_alert_when_the_server_answered_other_pages_in_the_tick(monkeypatch, tmp_path, city, src):
    pages = tel.many_pages(6)
    answers = {tel.data_of(pages[i][2]): tel._raise(TimeoutError()) for i in range(3, 6)}
    endpoint = tel.FakeEndpoint(answers)
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=20)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, pages, tel.NOW)
    out = tel.tick(s, clock, tel.NOW)
    assert out["answered"] == 3 and out["no_answer"] == 3
    assert tel.alerts(s) == []


def test_pages_put_back_on_an_earlier_night_are_not_starved_by_new_pages(monkeypatch, tmp_path, city, src):
    endpoint = tel.Down()
    s, clock = tel.night_scheduler(monkeypatch, tmp_path, city, endpoint, cap=5)
    s.extractor = s._make_extractor(tel.CompanyBudget(tel.NOW.date(), 0))
    tel.queue_pages(s, src, tel.many_pages(5), tel.NOW)
    tel.tick(s, clock, tel.NOW)
    tel.tick(s, clock, tel.NOW + timedelta(minutes=15))
    endpoint.down = False
    night2 = tel.NOW + timedelta(days=1)
    new = [("", f"https://b.example/{i}", f"Open mic every Thursday 9pm, entry KES {900 + i}", None) for i in range(6)]
    tel.queue_pages(s, src, new, night2)
    before = len(endpoint.calls)
    tel.tick(s, clock, night2)
    sent = " ".join(tel.asked(endpoint)[before:])
    assert all(f"entry KES {500 + i}" in sent for i in range(5)), sent
