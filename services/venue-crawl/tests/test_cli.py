"""The command: the dry run on fixtures, the shipped list reads nothing, takedown adds the opt-out."""

from __future__ import annotations

import json

from conftest import FIXTURES, SITES, FakeWeb, NoWeb

from discovery.store import Store

from venue_crawl import cli
from venue_crawl.fetching import make_fetcher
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


def test_a_dry_run_of_real_pages_needs_the_shared_limit_too(capsys, tmp_path, monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(cli, "make_fetcher", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("no fetcher")))
    assert cli.main(["--data", str(tmp_path), "run", "--dry-run", "--sites", str(SITES)]) == 2
    err = capsys.readouterr().err
    assert "Not started" in err and "one read an hour per page" in err


def test_no_request_when_the_shared_limit_can_not_be_opened(capsys, tmp_path, monkeypatch):
    def away(url):
        raise RuntimeError("no right")

    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: Conn()))
    monkeypatch.setattr(cli, "make_fetcher", lambda s, **kw: make_fetcher(s, transport=NoWeb(), optout=kw["optout"]))
    monkeypatch.setattr(cli, "_shared_store", away)
    argv = ["--data", str(tmp_path), "run", "--dry-run", "--sites", str(SITES), "--database-url", "postgresql://x.invalid/n"]
    assert cli.main(argv) == 3
    assert "Not started" in capsys.readouterr().err


class Cur:
    def __init__(self, conn):
        self.conn = conn
        self.rows: list = []

    def __enter__(self):
        return self

    def __exit__(self, *e):
        return False

    def execute(self, sql, params=None):
        s = " ".join(sql.split())
        self.conn.sql.append((s, params))
        if self.conn.fail_read and s.startswith("SELECT kind, value FROM public.discovery_optouts"):
            raise RuntimeError("cannot read")
        self.rows = []
        if s.startswith("SELECT kind, value FROM public.discovery_optouts"):
            self.rows = self.conn.discovery
        elif s.startswith("SELECT scope, pattern FROM public.source_optouts"):
            self.rows = self.conn.source
        elif s.startswith("SELECT id::text, paused, opted_out FROM public.sources"):
            self.rows = [("s", False, False)]  # the source is on

    def fetchall(self):
        return list(self.rows)

    def fetchone(self):
        return self.rows[0] if self.rows else None


class Conn:
    def __init__(self, discovery=(), source=(), fail_read=False):
        self.discovery, self.source, self.fail_read = list(discovery), list(source), fail_read
        self.sql: list = []
        self.commits = 0

    def __enter__(self):
        return self

    def __exit__(self, *e):
        return False

    def cursor(self):
        return Cur(self)

    def commit(self):
        self.commits += 1


def test_takedown_of_a_host_writes_the_opt_out_first(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://fixture.invalid/none")
    calls = []
    conn = Conn()
    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: conn))
    monkeypatch.setattr(cli.load, "takedown_host", lambda c, host: calls.append(host) or {"places": 0})
    (tmp_path / "page-memory.json").write_text(json.dumps({"https://jiko.example/menu": {"hash": "x"},
                                                           "https://rooftop.example/drinks": {"hash": "y"}}))
    assert cli.main(["--data", str(tmp_path), "takedown", "--host", "jiko.example"]) == 0
    assert json.loads((tmp_path / "optout.json").read_text())["domains"] == ["jiko.example"]
    assert list(json.loads((tmp_path / "page-memory.json").read_text())) == ["https://rooftop.example/drinks"]
    assert calls == ["jiko.example"] and conn.commits == 1
    assert ("SELECT private.admin_add_optout(%s, 'domain', NULL)", ("jiko.example",)) in conn.sql  # kept in the database


def test_takedown_all_clears_the_page_memory(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://fixture.invalid/none")
    conn = Conn()
    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: conn))
    monkeypatch.setattr(cli.load, "takedown_all", lambda c: {"menus": 0})
    (tmp_path / "page-memory.json").write_text(json.dumps({"https://jiko.example/menu": {"hash": "x"}}))
    assert cli.main(["--data", str(tmp_path), "takedown", "--all"]) == 0
    assert json.loads((tmp_path / "page-memory.json").read_text()) == {}
    assert not any("admin_add_optout" in s for s, _ in conn.sql)


def _live_run(tmp_path, monkeypatch, conn, web, sites=SITES, shared=None):
    monkeypatch.setattr(cli, "_shared_store", lambda url: shared or Store(":memory:"))
    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: conn))
    monkeypatch.setattr(cli, "make_fetcher", lambda s, **kw: __import__("venue_crawl.fetching", fromlist=["x"]).make_fetcher(
        s, transport=web, sleep=lambda x: None, optout=kw.get("optout")))
    return cli.main(["--data", str(tmp_path / "empty-data"), "run", "--sites", str(sites),
                     "--database-url", "postgresql://fixture.invalid/none", "--dry-run"])


def test_a_host_opted_out_only_in_the_database_is_not_fetched(tmp_path, monkeypatch, capsys):
    web = FakeWeb({"https://rooftop.example/drinks": "<p>x</p>"}, strict=False)
    conn = Conn(discovery=[("domains", "jiko.example"), ("urls", "rooftop.example/drinks")])  # empty --data folder
    assert _live_run(tmp_path, monkeypatch, conn, web) == 0
    out = capsys.readouterr().out
    assert "https://jiko.example/menu: blocked" in out and "opted out" in out
    assert "https://rooftop.example/drinks: blocked" in out
    assert not [u for u in web.asked if "jiko.example" in u or "rooftop.example/drinks" in u]


def test_a_url_opt_out_stored_in_lower_case_blocks_a_page_with_capitals_and_a_redirect_to_one(
        tmp_path, monkeypatch, capsys):
    from conftest import FIXTURES
    from discovery.fetch import Response

    mixed = FIXTURES / "sites_mixedcase.toml"
    web = FakeWeb({
        "https://jiko.example/Menu-Page": "<p>x</p>",
        "https://jiko.example/Redirect-Me": Response(url="https://jiko.example/Redirect-Me", status=301, text="",
                                                     location="https://jiko.example/Old-Menu.pdf"),
        "https://jiko.example/Old-Menu.pdf": "<p>x</p>",
    }, strict=False)
    # The admin console stores `lower(btrim(pattern))`, so these are what the database holds.
    conn = Conn(discovery=[("urls", "jiko.example/menu-page"), ("urls", "jiko.example/old-menu.pdf")])
    assert _live_run(tmp_path, monkeypatch, conn, web, sites=mixed) == 0
    assert "https://jiko.example/Menu-Page" not in web.asked  # the page itself: no request at all
    assert "https://jiko.example/Redirect-Me" in web.asked  # the redirecting page is fetched, the hop is not followed
    assert "https://jiko.example/Old-Menu.pdf" not in web.asked  # the redirect target: no request
    assert "https://jiko.example/Menu-Page: blocked" in capsys.readouterr().out


def test_source_optouts_scope_names_map_to_kinds(tmp_path, monkeypatch, capsys):
    web = FakeWeb({}, strict=False)
    conn = Conn(source=[("domain", "jiko.example")])
    _live_run(tmp_path, monkeypatch, conn, web)
    assert not [u for u in web.asked if "jiko.example" in u]


def test_a_live_run_stops_when_the_database_optouts_cannot_be_read(tmp_path, monkeypatch, capsys):
    web = NoWeb()
    conn = Conn(fail_read=True)
    monkeypatch.setattr(cli, "_connect", lambda url: (lambda: conn))
    monkeypatch.setattr(cli, "make_fetcher", lambda s, **kw: (_ for _ in ()).throw(AssertionError("no fetcher")))
    code = cli.main(["--data", str(tmp_path), "run", "--sites", str(SITES), "--database-url", "postgresql://x.invalid/n"])
    assert code == 3 and "could not be read" in capsys.readouterr().err
    assert not any(s.split()[0] in ("INSERT", "UPDATE", "DELETE") for s, _ in conn.sql)
    del web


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
