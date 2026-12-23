"""Partner feeds (ps2010, plan/19 row 2.10): a partner's own iCal or RSS feed is filed as the `partner`
source, credited by the partner's name, and is read only once a written agreement is recorded.
Pause and opt-out stop it like any source. Offline: saved fixture feeds, a SQLite store, no network.
The partner here is made up; the real city file configures none.
"""

from __future__ import annotations

import json
from datetime import date, datetime
from pathlib import Path

import pytest
from conftest import NAIROBI, PG_URL
from helpers import FIXTURES

from discovery.config import PartnerSourceRefused, check_partner_source, load_city
from discovery.fetch import PoliteFetcher, fixture_transport
from discovery.models import SourceType
from discovery.optout import OptOutList
from discovery.pipeline import run
from discovery.store import Store
from discovery.writer import SOURCE_KIND, source_kind

NOW = datetime(2026, 12, 3, 21, 0, tzinfo=NAIROBI)
PID = "partner:mtaa-social"

CITY = """
[city]
id = "nairobi"
name = "Nairobi"
country = "KE"
timezone = "Africa/Nairobi"
currency = "KES"
bbox = [-1.45, 36.65, -1.16, 37.10]
"""


def partner_toml(**over: str) -> str:
    lines = {
        "id": f'"{PID}"',
        "adapter": '"ical"',
        "source_type": '"partner_feed"',
        "licence": '"partner-agreement"',
        "risk_tier": '"low"',
        "cadence": '"nightly"',
        "name": '"Mtaa Social Club (example)"',
        "agreement": '{ ref = "PF-2026-001", signed = 2026-11-30 }',
        "url": '"https://mtaasocial.example/events.ics"',
    }
    lines.update(over)
    body = "\n".join(f"{k} = {v}" for k, v in lines.items() if v is not None)
    return CITY + "\n[[sources]]\n" + body + "\n"


def load(tmp_path: Path, text: str):
    (tmp_path / "cities").mkdir(exist_ok=True)
    (tmp_path / "cities" / "nairobi.toml").write_text(text)
    return load_city("nairobi", tmp_path)


def fetcher(optout: OptOutList) -> PoliteFetcher:
    return PoliteFetcher(transport=fixture_transport(FIXTURES), optout=optout, min_interval=0, sleep=lambda s: None)


# ---------------------------------------------------------------- the config refuses a partner without an agreement


def test_a_partner_feed_with_name_and_agreement_loads_and_is_filed_as_partner(tmp_path):
    city = load(tmp_path, partner_toml())
    src = city.source(PID)
    assert src is not None and src.enabled and src.source_type == SourceType.PARTNER_FEED
    assert src.options["agreement"] == {"ref": "PF-2026-001", "signed": date(2026, 11, 30)}
    assert source_kind(src) == ("partner", "partner", "Mtaa Social Club (example)")


@pytest.mark.parametrize("missing", ["name", "agreement"])
def test_an_enabled_partner_feed_without_name_or_agreement_is_refused(tmp_path, missing):
    with pytest.raises(PartnerSourceRefused, match="stays off"):
        load(tmp_path, partner_toml(**{missing: None}))


def test_a_partner_feed_that_is_off_may_wait_for_its_agreement(tmp_path):
    city = load(tmp_path, partner_toml(name=None, agreement=None, enabled="false"))
    assert city.source(PID) is not None and not city.select("all")


@pytest.mark.parametrize(
    "agreement, why",
    [
        ('{ ref = "Jane Wanjiku", signed = 2026-11-30 }', "short reference"),  # a person's name has a space
        ('{ ref = "0712345678", signed = 2026-11-30 }', "short reference"),  # a phone number
        ('{ ref = "jane@example.com", signed = 2026-11-30 }', "short reference"),
        ('{ ref = "PF-1", signed = 2999-01-01 }', "future"),
        ('{ ref = "PF-1", signed = "last week" }', "date"),
        ('{ ref = "PF-1" }', "nothing else"),
        ('{ ref = "PF-1", signed = 2026-11-30, contact = "Jane" }', "nothing else"),
        ('"PF-1 2026-11-30"', "nothing else"),
    ],
)
def test_the_agreement_is_a_reference_and_a_date_never_a_person(tmp_path, agreement, why):
    with pytest.raises(PartnerSourceRefused, match=why):
        load(tmp_path, partner_toml(agreement=agreement))


@pytest.mark.parametrize("name", ['"x"', '"bookings@mtaa.example"', '"Mtaa 0712 345 678"', "42"])
def test_the_credit_name_is_a_business_name(tmp_path, name):
    with pytest.raises(PartnerSourceRefused, match="name"):
        load(tmp_path, partner_toml(name=name))


def test_a_partner_feed_is_read_as_ical_or_rss_only(tmp_path):
    with pytest.raises(PartnerSourceRefused, match="iCal or RSS"):
        load(tmp_path, partner_toml(adapter='"jsonld"'))


def test_the_check_takes_today_into_account():
    s = {"id": PID, "adapter": "rss", "name": "Example Partner", "agreement": {"ref": "PF-9", "signed": date(2026, 12, 9)}}
    with pytest.raises(PartnerSourceRefused, match="future"):
        check_partner_source(s, today=date(2026, 12, 8))
    check_partner_source(s, today=date(2026, 12, 9))


# ---------------------------------------------------------------- the real city file


def test_the_real_city_file_configures_no_partner_and_files_every_source_as_before():
    city = load_city("nairobi")
    assert [s.id for s in city.sources if s.source_type == SourceType.PARTNER_FEED] == []
    for s in city.sources:
        stype, licence = SOURCE_KIND.get(s.adapter, ("site", "public_page"))
        assert source_kind(s) == (stype, licence, s.options.get("name") or f"Discovery: {s.id}"), s.id
        assert licence != "partner"
    # The example in the file is commented out, and has no real partner in it.
    text = (Path(__file__).parents[1] / "config" / "cities" / "nairobi.toml").read_text()
    assert '# source_type = "partner_feed"' in text


# ---------------------------------------------------------------- pause and opt-out stop it like any source


def test_a_partner_feed_is_read_when_on(tmp_path):
    city = load(tmp_path, partner_toml())
    report = run(city, "all", store=Store(), fetcher=fetcher(OptOutList()), optout=OptOutList(), now=NOW,
                 data_dir=FIXTURES, dry_run=True)
    assert report.sources == [PID]
    assert report.raw_count > 0


def test_a_paused_partner_feed_is_not_read(tmp_path):
    city = load(tmp_path, partner_toml())
    seen: list[str] = []
    f = fetcher(OptOutList())
    inner = f.transport
    f.transport = lambda url, headers, timeout: (seen.append(url), inner(url, headers, timeout))[1]
    report = run(city, "all", store=Store(), fetcher=f, optout=OptOutList(), now=NOW, data_dir=FIXTURES,
                 dry_run=True, stopped={PID})
    assert report.sources == [] and report.raw_count == 0
    assert any("paused or opted out" in e for e in report.errors)
    assert seen == []


def test_an_opted_out_partner_domain_is_not_read(tmp_path):
    city = load(tmp_path, partner_toml())
    optout = OptOutList()
    optout.add("domains", "mtaasocial.example")
    report = run(city, "all", store=Store(), fetcher=fetcher(optout), optout=optout, now=NOW, data_dir=FIXTURES,
                 dry_run=True)
    assert report.rows == []


# ---------------------------------------------------------------- the settings-file importer (adapter "partner")

SETTINGS_DIR = FIXTURES / "partner"
IMPORTER = {
    "adapter": '"partner"',
    "url": None,
    "name": '"Brewhouse Example"',
    "settings": '"partner/brewhouse.settings.json"',
}


def test_a_city_config_with_an_importer_partner_source_loads_and_is_read(tmp_path):
    city = load(tmp_path, partner_toml(**IMPORTER))
    src = city.source(PID)
    assert src is not None and src.adapter == "partner" and src.source_type == SourceType.PARTNER_FEED
    assert source_kind(src) == ("partner", "partner", "Brewhouse Example")
    report = run(city, "all", store=Store(), fetcher=fetcher(OptOutList()), optout=OptOutList(), now=NOW,
                 data_dir=FIXTURES, dry_run=False, link_check=False)
    assert report.sources == [PID] and report.raw_count == 3 and len(report.rows) == 3
    assert SETTINGS_DIR.joinpath("brewhouse.settings.json").exists()


@pytest.mark.parametrize("missing", ["name", "agreement"])
def test_an_enabled_importer_source_without_name_or_agreement_is_refused(tmp_path, missing):
    with pytest.raises(PartnerSourceRefused, match="stays off"):
        load(tmp_path, partner_toml(**{**IMPORTER, missing: None}))


def test_the_importer_is_held_to_the_same_agreement_and_name_rules(tmp_path):
    with pytest.raises(PartnerSourceRefused, match="short reference"):
        load(tmp_path, partner_toml(**IMPORTER, agreement='{ ref = "Jane Wanjiku", signed = 2026-11-30 }'))
    with pytest.raises(PartnerSourceRefused, match="name"):
        load(tmp_path, partner_toml(**{**IMPORTER, "name": '"bookings@mtaa.example"'}))


def test_a_switched_off_importer_source_without_a_name_can_still_be_filed(tmp_path):
    city = load(tmp_path, partner_toml(**{**IMPORTER, "name": None}, agreement=None, enabled="false"))
    assert not city.select("all")
    assert source_kind(city.source(PID)) == ("partner", "partner", f"Discovery: {PID}")


def test_the_importer_reads_nothing_when_the_two_partner_names_differ(tmp_path):
    city = load(tmp_path, partner_toml(**{**IMPORTER, "name": '"Another Business"'}))
    report = run(city, "all", store=Store(), fetcher=fetcher(OptOutList()), optout=OptOutList(), now=NOW,
                 data_dir=FIXTURES, dry_run=True)
    assert report.raw_count == 0
    assert any("is not the city config's name" in e for e in report.errors)


# ---------------------------------------------------------------- the writer files it (Postgres; owed to the server gate)


@pytest.mark.postgres
@pytest.mark.skipif(not PG_URL, reason="needs DISCOVERY_TEST_DATABASE_URL")
def test_the_writer_files_a_partner_feed_as_partner_and_never_relabels_another_source(tmp_path):
    from discovery.db import connect_postgres
    from discovery.writer import LiveWriter

    city = load(tmp_path, partner_toml())
    conn = connect_postgres(PG_URL)
    conn.no_commit = True
    try:
        store = Store(conn=conn)
        writer = LiveWriter(store, city)
        writer.ensure_sources(NOW)
        row = conn.execute("select type, licence_class, name from sources where key = ?", (PID,)).fetchone()
        assert (row["type"], row["licence_class"], row["name"]) == ("partner", "partner", "Mtaa Social Club (example)")
        assert PID not in writer.stopped()
        # Staff pause it: not read.
        conn.execute("reset role")
        conn.execute("update sources set paused = true where key = ?", (PID,))
        conn.execute("set role tonightly_discovery")
        writer.load_controls()
        assert PID in writer.stopped()

        # A key filed before as a public page is not relabelled by the writer, and is not read.
        other = load(tmp_path, partner_toml(id='"rss:was-public"', adapter='"rss"'))
        conn.execute("reset role")
        conn.execute("""insert into sources (key, type, name, url_or_handle, licence_class)
                        values ('rss:was-public', 'feed', 'Discovery: rss:was-public', 'discovery:rss:was-public', 'public_page')""")
        conn.execute("set role tonightly_discovery")
        w2 = LiveWriter(store, other)
        w2.ensure_sources(NOW)
        row = conn.execute("select type, licence_class from sources where key = 'rss:was-public'").fetchone()
        assert (row["type"], row["licence_class"]) == ("feed", "public_page")
        assert "rss:was-public" in w2.stopped()

        # The credit name set in the config reaches a row made before it was set; one the config does not name keeps its own.
        conn.execute("reset role")
        for key in ("luma:nairobi", "ical:venues"):
            conn.execute("""insert into sources (key, type, name, url_or_handle, licence_class)
                            values (?, 'feed', ?, ?, 'public_page')
                            on conflict (key) do update set name = excluded.name""", (key, f"Old: {key}", f"discovery:{key}"))
        conn.execute("set role tonightly_discovery")
        LiveWriter(store, load_city("nairobi")).ensure_sources(NOW)
        names = {r["key"]: r["name"] for r in conn.execute(
            "select key, name from sources where key in ('luma:nairobi', 'ical:venues')").fetchall()}
        assert names == {"luma:nairobi": "Luma", "ical:venues": "Old: ical:venues"}
    finally:
        conn.raw.rollback()
        conn.close()


# ---------------------------------------------------------------- a shared booking link is not proof (pl3 fix4)


def _run_feed(tmp_path: Path, store: Store, rows: list[dict]):
    """One run of the importer on a made-up JSON feed with no id column and one shared booking link."""
    city = load(tmp_path, partner_toml(**IMPORTER))
    (tmp_path / "partner").mkdir(exist_ok=True)
    (tmp_path / "partner" / "brewhouse.settings.json").write_text(
        '{"partner": "Brewhouse Example", "format": "json", "feed": "f.json"}')
    base = {"title": "Quiz Night", "venue": "Brewhouse Example", "ticket_url": "https://tickets.example/e/quiz-night"}
    (tmp_path / "partner" / "f.json").write_text(json.dumps([{**base, **r} for r in rows]))
    return run(city, "all", store=store, fetcher=fetcher(OptOutList()), optout=OptOutList(), now=NOW,
               data_dir=tmp_path, dry_run=False, link_check=False)


def _stored(store: Store) -> list[tuple[str, str]]:
    return sorted((r["start_at"], r["visibility"]) for r in
                  store.db.execute("select start_at, visibility from discovery_items").fetchall())


def test_two_addresses_on_one_booking_link_are_two_items_and_a_person_is_asked(tmp_path):
    store = Store()
    start = "2026-12-09T19:00:00+03:00"
    report = _run_feed(tmp_path, store, [{"start": start, "address": "Westlands Road"},
                                         {"start": start, "address": "Ngong Road"}])
    assert report.errors == [] and len(_stored(store)) == 2
    assert all(any("possible duplicate" in why for why in r.reasons) for r in report.rows)


@pytest.mark.parametrize("moved", ["18:00", "19:30", "20:30"])
def test_a_moved_time_in_a_feed_with_no_ids_is_put_to_a_person(tmp_path, moved):
    store = Store()
    _run_feed(tmp_path, store, [{"start": "2026-12-09T19:00:00+03:00"}])
    report = _run_feed(tmp_path, store, [{"start": f"2026-12-09T{moved}:00+03:00"}])
    assert len(_stored(store)) == 2  # the new time is kept, not swallowed by the old one
    assert [r.decision for r in report.rows] == ["queue"]
    assert any("possible duplicate" in why for why in report.rows[0].reasons)
