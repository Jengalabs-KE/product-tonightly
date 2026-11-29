import json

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
