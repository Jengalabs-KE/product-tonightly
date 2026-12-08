"""Google place IDs: the ID only, exactly one result or nothing, no key no calls, the caps, 429/403,
and the key never printed. A fake transport stands in for Google: no network, no key, no cost.
The last tests need the database and skip without DATABASE_URL."""

from datetime import UTC, datetime

import pytest

from tonightly_ingest import cli, google_ids
from tonightly_ingest.google_ids import Target, Usage

KEY = "fake-key-for-tests-0000"
NOW = datetime(2026, 12, 9, 10, 0, tzinfo=UTC)


def targets(n: int) -> list[Target]:
    return [Target(f"place-{i}", f"Fixture Venue {i}", -1.28 + i / 1000, 36.82) for i in range(n)]


class FakeGoogle:
    """Answers by place name: a list of IDs, or an HTTP status."""

    def __init__(self, answers=None, default=("gid-x",)):
        self.answers = answers or {}
        self.default = default
        self.calls: list[tuple[str, dict, dict]] = []

    def __call__(self, url, body, headers):
        self.calls.append((url, body, headers))
        answer = self.answers.get(body["textQuery"], self.default)
        if isinstance(answer, int):
            return answer, {"error": {"message": f"echo {headers['X-Goog-Api-Key']}"}}
        return 200, {"places": [{"id": gid} for gid in answer]}


def test_one_result_keeps_the_id_only_and_none_or_several_are_left():
    fake = FakeGoogle({"Fixture Venue 0": ("gid-0",), "Fixture Venue 1": (), "Fixture Venue 2": ("a", "b")})
    report = google_ids.find_ids(targets(3), key=KEY, transport=fake, limit=10, calls_left=10)
    assert report.ids == {"place-0": "gid-0"}
    assert (report.found, report.none, report.several, report.calls) == (1, 1, 1, 3)


def test_the_request_asks_for_the_id_only_biased_to_the_point():
    fake = FakeGoogle()
    google_ids.find_ids(targets(1), key=KEY, transport=fake, limit=10, calls_left=10)
    url, body, headers = fake.calls[0]
    assert url == "https://places.googleapis.com/v1/places:searchText"
    assert headers["X-Goog-FieldMask"] == "places.id"
    circle = body["locationBias"]["circle"]
    assert circle["center"] == {"latitude": -1.28, "longitude": 36.82}
    assert circle["radius"] <= 100
    assert body["textQuery"] == "Fixture Venue 0"


@pytest.mark.parametrize("status", [429, 403])
def test_429_and_403_stop_the_run(status):
    fake = FakeGoogle({"Fixture Venue 1": status})
    report = google_ids.find_ids(targets(5), key=KEY, transport=fake, limit=10, calls_left=10)
    assert len(fake.calls) == 2 and report.found == 1
    assert str(status) in report.stopped
    assert KEY not in report.stopped
    assert report.answered == ["place-0"]  # the refused place is not marked as tried


def test_the_run_limit_and_the_daily_cap_stop_the_calls():
    fake = FakeGoogle()
    report = google_ids.find_ids(targets(10), key=KEY, transport=fake, limit=3, calls_left=10)
    assert len(fake.calls) == 3 and "run limit" in report.stopped
    fake = FakeGoogle()
    report = google_ids.find_ids(targets(10), key=KEY, transport=fake, limit=10, calls_left=2)
    assert len(fake.calls) == 2 and "daily cap" in report.stopped


def test_a_network_error_stops_without_printing_the_key():
    def broken(url, body, headers):
        raise OSError(f"could not reach the server with {headers['X-Goog-Api-Key']}")

    report = google_ids.find_ids(targets(3), key=KEY, transport=broken, limit=10, calls_left=10)
    assert report.calls == 0 and report.stopped and KEY not in report.stopped


class FakeDb:
    """Stands in for the three database steps of `run`."""

    def __init__(self, monkeypatch, places, off=False):
        self.stored: dict[str, str] = {}
        self.asked_limit = None
        self.skip: set[str] = set()
        monkeypatch.setattr(google_ids, "source_off", lambda conn: off)

        def fake_targets(conn, limit, skip=()):
            self.asked_limit, self.skip = limit, set(skip)
            return [t for t in places if t.place_id not in self.skip][:limit]

        def fake_store(conn, ids):
            self.stored.update(ids)
            return len(ids)

        monkeypatch.setattr(google_ids, "targets", fake_targets)
        monkeypatch.setattr(google_ids, "store_ids", fake_store)


def test_no_key_does_nothing_and_says_so(monkeypatch, tmp_path):
    db = FakeDb(monkeypatch, targets(3))
    fake = FakeGoogle()
    result = google_ids.run(object(), key=None, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert result.message == google_ids.NO_KEY
    assert fake.calls == [] and db.stored == {}


def test_paused_google_source_does_nothing(monkeypatch, tmp_path):
    db = FakeDb(monkeypatch, targets(3), off=True)
    fake = FakeGoogle()
    result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert "paused" in result.message and fake.calls == [] and db.stored == {}


def test_run_stores_ids_counts_the_day_and_stops_at_the_cap(monkeypatch, tmp_path):
    places = targets(6)
    db = FakeDb(monkeypatch, places)
    fake = FakeGoogle({"Fixture Venue 1": ()})  # no result for place-1
    path = tmp_path / "usage.json"
    first = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=3, daily_cap=4, now=NOW)
    assert first.stored == 2 and db.stored == {"place-0": "gid-x", "place-2": "gid-x"}
    assert Usage(path).calls_on(NOW.date()) == 3
    assert KEY not in path.read_text()

    second = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=3, daily_cap=4, now=NOW)
    assert db.asked_limit == 1  # one call left today
    assert "place-1" in db.skip  # tried with no answer: not asked again for a while
    assert second.report.calls == 1
    third = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=3, daily_cap=4, now=NOW)
    assert "daily cap" in third.message and len(fake.calls) == 4


def test_command_without_a_key_says_so_and_needs_no_database(capsys, monkeypatch):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["google-ids", "--limit", "5"]) == 0
    assert "Nilay" in capsys.readouterr().out


def test_command_never_prints_the_key(capsys, monkeypatch, tmp_path):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", KEY)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    assert cli.main(["google-ids"]) == 2  # no database: stops before any call
    out = capsys.readouterr()
    assert KEY not in out.out and KEY not in out.err


# Database (server gate) ----------------------------------------------------------------------------


def test_db_targets_are_live_going_out_places_without_a_google_id(db_conn):
    with db_conn.cursor() as cur:
        cur.execute("SELECT set_config('tonightly.source', 'staff', true)")
        cur.execute(
            "INSERT INTO places (name, category, location, status, source_ids) VALUES "
            "('Fixture G Bar', 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.71, -1.40), 4326)"
            "::extensions.geography, 'open', '{}'), "
            "('Fixture G Shop', 'other', extensions.st_setsrid(extensions.st_makepoint(36.71, -1.40), 4326)"
            "::extensions.geography, 'open', '{}') RETURNING id::text")
        bar, shop = (r[0] for r in cur.fetchall())
    found = {t.place_id for t in google_ids.targets(db_conn, 100000)}
    assert bar in found and shop not in found
    assert google_ids.store_ids(db_conn, {bar: "gid-fixture-1"}) == 1
    assert bar not in {t.place_id for t in google_ids.targets(db_conn, 100000)}
    with db_conn.cursor() as cur:
        cur.execute("SELECT system, external_id FROM place_external_ids WHERE place_id = %s", (bar,))
        assert ("google", "gid-fixture-1") in cur.fetchall()
        cur.execute("SELECT name, address, phone, website FROM places WHERE id = %s", (bar,))
        assert cur.fetchone() == ("Fixture G Bar", None, None, None)  # nothing else from Google
    # The same Google ID on a second place is left where it is.
    assert google_ids.store_ids(db_conn, {shop: "gid-fixture-1"}) == 0


def test_db_paused_google_source_is_off(db_conn):
    assert not google_ids.source_off(db_conn)
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = true WHERE key = 'google'")
    assert google_ids.source_off(db_conn)
