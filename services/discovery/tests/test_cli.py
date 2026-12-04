import json
from pathlib import Path

from discovery.cli import main

from helpers import FIXTURES

NOW = "2026-12-03T09:00:00+03:00"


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
    assert titles["Amapiano Rooftop Party"]["decision"] == "publish"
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
