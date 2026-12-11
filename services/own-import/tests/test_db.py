"""Database tests (marked `db`): tests 10 and 40 of plan/20 section 7.3, against a test copy.

Run on the server where Docker is: OWN_TEST_DB_URL=postgresql://…/tonightly_own_test python3 -m pytest -m db
They skip themselves without that database.
"""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

pytest.importorskip("psycopg")

from tonightly_own import delivery as dlv  # noqa: E402
from tonightly_own import drill, importer, ops  # noqa: E402
from tonightly_own.pgstore import PgStore, PgTx, connect, load_source  # noqa: E402

pytestmark = pytest.mark.db

SAMPLES = Path(__file__).resolve().parents[1] / "samples"
KEY = "own.web.example"


def _founder(url: str) -> str:
    with connect(url) as conn:
        row = conn.execute(
            """select s.user_id::text from public.staff_roles s join public.users u on u.id = s.user_id
               where s.role = 'founder' and u.status = 'active' limit 1"""
        ).fetchone()
    if not row:
        pytest.skip("the test database has no active founder")
    return row[0]


@pytest.fixture
def own_on(db_url):
    """A fresh own web source, switched on in Kenya, onboarded so new places are written."""
    who = _founder(db_url)
    with connect(db_url) as conn:
        if load_source(conn, KEY):
            pytest.skip(f"{KEY} already exists in the test database; use a fresh copy")
    ops.add(db_url, KEY, "web", ["places", "reviews", "events", "trends"], "Made-up web pages")
    ops.market(db_url, KEY, "KE", True, who, "test: switch Kenya on for the made-up source")
    ops.switch_on(db_url, KEY, who, "test: switch the made-up source on")
    with connect(db_url) as conn:
        conn.execute(
            "update public.own_sources set onboarded = true where source_id = (select id from public.sources where key = %s)",
            (KEY,),
        )
    return who


def _counts(url: str) -> dict:
    with connect(url) as conn:
        src = load_source(conn, KEY)
        return {t: conn.execute(q, {"id": src.id, "key": KEY}).fetchone()[0] for t, q in drill.CHECKS.items()}


def test_error_midway_keeps_nothing(db_url, own_on, tmp_path, monkeypatch):
    folder = tmp_path / "inbox" / "places"
    shutil.copytree(SAMPLES / "places-example", folder)

    def broken(self, *a, **kw):
        raise RuntimeError("made-up failure after the values were written")

    monkeypatch.setattr(PgTx, "write_rating", broken)
    store = PgStore(db_url)
    try:
        with pytest.raises(RuntimeError):
            importer.run(store, folder)
    finally:
        store.close()
    assert all(v == 0 for v in _counts(db_url).values())
    assert folder.exists()


def test_purge_proof_own_source(db_url, own_on, tmp_path):
    inbox = tmp_path / "inbox"
    for kind in ("places", "reviews", "events"):
        shutil.copytree(SAMPLES / f"{kind}-example", inbox / kind)
        store = PgStore(db_url)
        try:
            importer.run(store, inbox / kind)
        finally:
            store.close()
    assert _counts(db_url)["place_field_values"] > 0
    waiting = inbox / "waiting"
    shutil.copytree(SAMPLES / "places-example", waiting)
    ops.purge(db_url, KEY, KEY, own_on, "test: purge proof for the made-up source", inbox=inbox)
    assert all(v == 0 for v in _counts(db_url).values()), _counts(db_url)
    assert not waiting.exists()
    with connect(db_url) as conn:
        assert load_source(conn, KEY).paused


def test_dry_run_on_paused_source_finishes_with_counts_and_writes_nothing(db_url, tmp_path):
    """Review round 1, major 1: B08's triggers refuse every write to a paused source, so a dry run
    must not write at all. The source is added (paused), given Kenya, and never switched on."""
    who = _founder(db_url)
    with connect(db_url) as conn:
        if load_source(conn, KEY):
            pytest.skip(f"{KEY} already exists in the test database; use a fresh copy")
    ops.add(db_url, KEY, "web", ["places", "reviews", "events", "trends"], "Made-up web pages")
    ops.market(db_url, KEY, "KE", True, who, "test: Kenya on for a paused made-up source")
    folder = tmp_path / "inbox" / "places"
    shutil.copytree(SAMPLES / "places-example", folder)
    store = PgStore(db_url)
    try:
        rep = importer.run(store, folder, dry_run=True)
        assert rep.state == "done", rep.message
        assert rep.counts["new_held_for_a_person"] + rep.counts["new_places"] > 0
        with pytest.raises(dlv.Refused):
            importer.run(store, folder)
    finally:
        store.close()
    assert all(v == 0 for v in _counts(db_url).values())
    assert folder.exists()
    with connect(db_url) as conn:
        runs = conn.execute(
            """select state, dry_run from public.vendor_import_runs r join public.sources s on s.id = r.source_id
               where s.key = %s and dry_run""",
            (KEY,),
        ).fetchall()
    assert runs and all(state == "done" for state, _ in runs)
