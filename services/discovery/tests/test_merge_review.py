"""Merge review (server orchestrator, data rules): regression tests for what that review fixed."""

from __future__ import annotations

import os
import stat
import subprocess
from pathlib import Path

import pytest

from discovery.fetch import Blocked, HostResting, PoliteFetcher, Response
from discovery.normalise import normalise
from discovery.pipeline import PageLinkChecker

from conftest import PG_URL
from test_cheap import collect, city  # noqa: F401 (the city fixture)

DEPLOY = Path(__file__).resolve().parents[1] / "deploy"


class Transport:
    """Pages as Response objects; records every request."""

    def __init__(self, pages: dict[str, Response]):
        self.pages = pages
        self.calls: list[str] = []

    def __call__(self, url, headers, timeout):
        self.calls.append(url)
        assert "Cookie" not in headers and "Authorization" not in headers
        return self.pages.get(url) or Response(url=url, status=404, text="", final_url=url)


def fetcher(pages):
    t = Transport(pages)
    return PoliteFetcher(transport=t, min_interval=0, sleep=lambda s: None), t


# ------------------------------------------------------------------ social platforms are never fetched


@pytest.mark.parametrize("url", [
    "https://www.instagram.com/somevenue/",
    "https://m.facebook.com/events/123",
    "https://www.tiktok.com/@somevenue",
    "https://x.com/somevenue",
    "https://wa.me/254700000000",
])
def test_social_platform_pages_are_never_fetched(url):
    f, t = fetcher({})
    with pytest.raises(Blocked):
        f.get(url)
    assert t.calls == []  # not even robots.txt


def test_link_check_does_not_follow_a_ticket_link_to_a_social_platform():
    f, t = fetcher({})

    class Item:
        display_name = "Rooftop Jazz"

    assert PageLinkChecker(f)("https://www.instagram.com/p/abc/", Item()) is None  # "could not check", not fetched
    assert t.calls == []


def test_a_redirect_to_a_social_platform_is_not_followed():
    f, t = fetcher({
        "https://venue.test/robots.txt": Response("https://venue.test/robots.txt", 200, "User-agent: *\nAllow: /",
                                                  "text/plain"),
        "https://venue.test/events": Response("https://venue.test/events", 302, "", location="https://www.facebook.com/venue/events"),
    })
    with pytest.raises(Blocked):
        f.get("https://venue.test/events")
    assert not any("facebook" in c for c in t.calls)


# ------------------------------------------------------------------ robots.txt behind a login wall


def test_robots_txt_redirected_to_a_login_page_means_fetch_nothing():
    login = "https://wall.test/accounts/login/?next=/robots.txt"
    f, t = fetcher({
        "https://wall.test/robots.txt": Response("https://wall.test/robots.txt", 302, "", location=login),
        login: Response(login, 200, "<html><form>Log in</form></html>", "text/html"),
        "https://wall.test/somevenue/": Response("https://wall.test/somevenue/", 200, "<html>page</html>", "text/html"),
    })
    with pytest.raises(Blocked):
        f.get("https://wall.test/somevenue/")
    assert "https://wall.test/somevenue/" not in t.calls
    assert login not in t.calls  # the login page itself is not asked for either


def test_robots_txt_redirected_to_a_web_page_or_a_bot_check_means_fetch_nothing():
    f, t = fetcher({
        "https://a.test/robots.txt": Response("https://a.test/robots.txt", 301, "", location="https://a.test/"),
        "https://a.test/": Response("https://a.test/", 200, "<!doctype html><html><body>Home</body></html>", "text/html"),
        "https://b.test/robots.txt": Response("https://b.test/robots.txt", 200,
                                              "<html><title>Just a moment...</title></html>", "text/html"),
    })
    with pytest.raises(Blocked):
        f.get("https://a.test/events")
    with pytest.raises(Blocked):
        f.get("https://b.test/events")
    assert "https://a.test/events" not in t.calls and "https://b.test/events" not in t.calls


def test_a_plain_robots_txt_still_reads():
    f, t = fetcher({
        "https://ok.test/robots.txt": Response("https://ok.test/robots.txt", 200, "User-agent: *\nDisallow: /private",
                                               "text/plain"),
        "https://ok.test/events": Response("https://ok.test/events", 200, "<html>ok</html>", "text/html"),
    })
    assert f.get("https://ok.test/events").status == 200


# ------------------------------------------------------------------ back off from a struggling host


def test_repeated_server_errors_stop_the_host_for_the_run():
    pages = {f"https://down.test/{i}": Response(f"https://down.test/{i}", 503, "busy", "text/html") for i in range(10)}
    f, t = fetcher(pages)
    for i in range(3):
        with pytest.raises(Exception) as e:
            f.get(f"https://down.test/{i}")
        assert not isinstance(e.value, HostResting)
    with pytest.raises(HostResting):
        f.get("https://down.test/3")
    assert "https://down.test/3" not in t.calls


# ------------------------------------------------------------------ ticketing sellers who are people


def test_a_ticketing_seller_marked_organization_is_withheld_when_the_name_may_be_a_person(city):  # noqa: F811
    res, ctx = collect(city, "ticketing:mookh")
    src = city.source("ticketing:mookh")
    from discovery.adapters import REGISTRY

    adapter = REGISTRY[src.adapter](src, ctx)
    html = ('<script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"Amapiano Night",'
            '"startDate":"2026-12-19T20:00:00+03:00","location":{"@type":"Place","name":"Ngoma Lounge",'
            '"address":"Westlands, Nairobi"},"organizer":{"@type":"Organization","name":"Jane Wanjiru"}}</script>')
    person = adapter.parse_page("https://mookh.example/amapiano-night/", html)[0]
    ev = normalise(person, city)
    assert ev.organiser is None and "organiser_withheld" in ev.flags
    business = adapter.parse_page("https://mookh.example/amapiano-night/", html.replace("Jane Wanjiru", "Ngoma Entertainment"))[0]
    assert normalise(business, city).organiser == "Ngoma Entertainment"


# ------------------------------------------------------------------ the cron installer


@pytest.fixture
def fake_crontab(tmp_path):
    """A `crontab` stand-in on PATH that keeps its table in a file; the real crontab is never touched."""
    store = tmp_path / "table"
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    shim = bin_dir / "crontab"
    shim.write_text(f"""#!/usr/bin/env bash
if [[ "$1" == "-l" ]]; then
  [[ -f "{store}" ]] || {{ echo "no crontab for tester" >&2; exit 1; }}
  cat "{store}"
elif [[ "$1" == "-" ]]; then
  cat > "{store}"
else
  exit 9
fi
""")
    shim.chmod(shim.stat().st_mode | stat.S_IEXEC)
    # A copy of the service folder shape, so the installer finds an installed command without uv sync.
    svc = tmp_path / "svc"
    (svc / "deploy").mkdir(parents=True)
    (svc / "deploy" / "install-cron.sh").write_text((DEPLOY / "install-cron.sh").read_text())
    (svc / ".venv" / "bin").mkdir(parents=True)
    cmd = svc / ".venv" / "bin" / "discovery"
    cmd.write_text("#!/bin/sh\n")
    cmd.chmod(0o755)
    env = {**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"}

    def run(*args):
        return subprocess.run(["bash", str(svc / "deploy" / "install-cron.sh"), *args], env=env, capture_output=True,
                              text=True)

    return store, run


def test_cron_installer_touches_only_its_own_lines_and_removes_cleanly(fake_crontab):
    store, run = fake_crontab
    other = "# someone else's jobs\n\n\n0 3 * * * /usr/bin/backup\n\n@reboot /usr/bin/thing\n"
    store.write_text(other)
    assert run("nairobi", "--print").returncode == 0
    assert store.read_text() == other  # --print changes nothing
    assert run("nairobi").returncode == 0
    assert run("nairobi").returncode == 0  # idempotent
    table = store.read_text()
    assert table.startswith(other.rstrip("\n")) and table.count(">>> plansy-discovery-nairobi >>>") == 1
    assert run("nairobi", "--remove").returncode == 0
    assert store.read_text().rstrip("\n") == other.rstrip("\n")  # every other line exactly as it was


def test_cron_installer_refuses_a_broken_block_and_odd_city_names(fake_crontab):
    store, run = fake_crontab
    broken = "# >>> plansy-discovery-nairobi >>>\n*/15 * * * * old\n0 3 * * * /usr/bin/backup\n"
    store.write_text(broken)
    r = run("nairobi", "--remove")
    assert r.returncode != 0 and store.read_text() == broken  # the backup line is not swallowed
    assert run("nairobi; rm -rf ~", "--print").returncode == 2


def test_cron_installer_never_overwrites_a_crontab_it_could_not_read(tmp_path):
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    shim = bin_dir / "crontab"
    shim.write_text('#!/usr/bin/env bash\nif [[ "$1" == "-l" ]]; then echo "permission denied" >&2; exit 1; fi\n'
                    f'cat > "{tmp_path}/written"\n')
    shim.chmod(shim.stat().st_mode | stat.S_IEXEC)
    env = {**os.environ, "PATH": f"{bin_dir}:{os.environ['PATH']}"}
    r = subprocess.run(["bash", str(DEPLOY / "install-cron.sh"), "nairobi", "--remove"], env=env, capture_output=True,
                       text=True)
    assert r.returncode == 1 and not (tmp_path / "written").exists()


# ------------------------------------------------------------------ the writer's role on places


@pytest.mark.postgres
@pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")
def test_writer_role_cannot_change_a_venues_owner_or_phone():
    import psycopg

    from discovery.db import connect_postgres

    conn = connect_postgres(PG_URL)
    try:
        raw = conn.raw
        assert raw.execute("select current_user").fetchone()[0] == "tonightly_discovery"
        for col in ("claimed_by", "phone", "name", "website"):
            raw.execute("savepoint s")
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                raw.execute(f"update places set {col} = {col} where false")
            raw.execute("rollback to savepoint s")
        raw.execute("update places set listing_status = listing_status, last_seen = last_seen where false")
    finally:
        conn.raw.rollback()
        conn.close()
