"""The command: the dry run on fixtures, the shipped list reads nothing, takedown adds the opt-out."""

from __future__ import annotations

import json

from conftest import FIXTURES, SITES

from venue_crawl import cli
from venue_crawl.text import CREDIT


def test_dry_run_on_fixtures(capsys, tmp_path):
    code = cli.main(["--data", str(tmp_path), "run", "--dry-run", "--fixtures", str(FIXTURES), "--sites", str(SITES)])
    out = capsys.readouterr().out
    assert code == 0
    assert "DRY RUN, nothing saved" in out
    assert "https://jiko.example/menu: read (hours for 2 days, 2 menu items, 2 left out" in out
    assert "https://rooftop.example/drinks: read (3 menu items, 3 left out" in out
    assert "https://guarded.example/menu: blocked" in out and "captcha or bot check" in out
    assert "unknown.example: terms unknown" in out
    assert not (tmp_path / "page-memory.json").exists()  # a dry run keeps nothing


def test_the_shipped_list_loads_and_reads_nothing_today(capsys, tmp_path):
    code = cli.main(["--data", str(tmp_path), "run", "--dry-run", "--fixtures", str(FIXTURES)])
    out = capsys.readouterr().out
    assert code == 0
    assert "Site list not usable" not in out
    assert "- " not in out.split("NOT CLEARED")[0].split("\n", 1)[1]  # no page read
    assert "mookh.com: Terms bar copying" in out


def test_a_broken_list_exits_non_zero(capsys, tmp_path):
    bad = tmp_path / "s.toml"
    bad.write_text("[[site]]\n")
    assert cli.main(["--data", str(tmp_path), "run", "--dry-run", "--sites", str(bad)]) == 3


def test_a_real_run_needs_a_database(capsys, tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["--data", str(tmp_path), "run", "--sites", str(SITES)]) == 2


def test_takedown_of_a_host_writes_the_opt_out_first(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://fixture.invalid/none")
    calls = []

    class Conn:
        def __enter__(self):
            return self

        def __exit__(self, *e):
            return False

        def commit(self):
            calls.append("commit")

    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: Conn()))
    monkeypatch.setattr(cli.load, "takedown_host", lambda conn, host: calls.append(host) or {"places": 0})
    (tmp_path / "page-memory.json").write_text(json.dumps({"https://jiko.example/menu": {"hash": "x"},
                                                           "https://rooftop.example/drinks": {"hash": "y"}}))
    assert cli.main(["--data", str(tmp_path), "takedown", "--host", "jiko.example"]) == 0
    assert json.loads((tmp_path / "optout.json").read_text())["domains"] == ["jiko.example"]
    assert list(json.loads((tmp_path / "page-memory.json").read_text())) == ["https://rooftop.example/drinks"]
    assert calls == ["jiko.example", "commit"]


def test_an_opted_out_host_is_never_fetched_again(capsys, tmp_path):
    (tmp_path / "optout.json").write_text(json.dumps({"domains": ["jiko.example"]}))
    cli.main(["--data", str(tmp_path), "run", "--dry-run", "--fixtures", str(FIXTURES), "--sites", str(SITES)])
    out = capsys.readouterr().out
    assert "https://jiko.example/menu: blocked" in out and "opted out" in out


def test_help_shows_the_crawl4ai_credit(capsys):
    try:
        cli.main(["--help"])
    except SystemExit:
        pass
    assert CREDIT.split(" (")[0] in capsys.readouterr().out
