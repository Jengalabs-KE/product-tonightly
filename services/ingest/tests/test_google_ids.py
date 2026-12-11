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
    assert report.calls == 1 and report.stopped and KEY not in report.stopped  # counted before it was sent


# Never a charge (task pdgpl) ----------------------------------------------------------------------


@pytest.mark.parametrize("mask", ["places.id,places.displayName", "places.*", "*", ""])
def test_a_field_mask_beyond_the_id_is_refused_before_any_call(mask):
    fake = FakeGoogle()
    report = google_ids.find_ids(targets(3), key=KEY, transport=fake, limit=10, calls_left=10, field_mask=mask)
    assert fake.calls == [] and report.calls == 0
    assert "field mask" in report.stopped and report.alert


def test_another_url_is_refused_before_any_call():
    fake = FakeGoogle()
    report = google_ids.find_ids(targets(2), key=KEY, transport=fake, limit=10, calls_left=10,
                                 url="https://places.googleapis.com/v1/places/abc")
    assert fake.calls == [] and "Text Search URL" in report.stopped and report.alert


def test_check_free_request_passes_only_the_ids_only_call():
    google_ids.check_free_request(google_ids.SEARCH_URL, {"X-Goog-FieldMask": "places.id"})
    with pytest.raises(google_ids.PaidCallRefused):
        google_ids.check_free_request(google_ids.SEARCH_URL, {"X-Goog-FieldMask": "places.id,places.rating"})


def test_a_reply_with_more_than_the_id_stops_and_keeps_nothing_from_it():
    def chatty(url, body, headers):
        if body["textQuery"] == "Fixture Venue 1":
            return 200, {"places": [{"id": "gid-1", "displayName": {"text": "Somewhere"}}]}
        return 200, {"places": [{"id": "gid-" + body["textQuery"][-1]}]}

    report = google_ids.find_ids(targets(4), key=KEY, transport=chatty, limit=10, calls_left=10)
    assert report.ids == {"place-0": "gid-0"}  # place-1's reply kept nothing; place-2 and 3 never asked
    assert report.calls == 2 and "displayName" in report.stopped and report.alert
    assert report.answered == ["place-0"]


def test_quota_429_is_not_an_alert_but_403_is():
    r429 = google_ids.find_ids(targets(2), key=KEY, transport=FakeGoogle(default=429), limit=5, calls_left=5)
    r403 = google_ids.find_ids(targets(2), key=KEY, transport=FakeGoogle(default=403), limit=5, calls_left=5)
    assert not r429.alert and r403.alert


def test_usage_keeps_only_this_months_count(tmp_path):
    path = tmp_path / "usage.json"
    u = Usage(path)
    u.add_calls(datetime(2026, 11, 30, tzinfo=UTC).date(), 40)
    u.add_calls(datetime(2026, 12, 1, tzinfo=UTC).date(), 3)
    u.add_calls(datetime(2026, 12, 2, tzinfo=UTC).date(), 2)
    u.save()
    u = Usage(path)
    assert u.calls_in_month(datetime(2026, 12, 2, tzinfo=UTC).date()) == 5
    assert u.calls_in_month(datetime(2026, 11, 30, tzinfo=UTC).date()) == 0  # last month's is dropped


def test_an_old_usage_file_without_months_still_reads(tmp_path):
    path = tmp_path / "usage.json"
    path.write_text('{"calls": {"2026-12-09": 4}, "tried": {}}')
    u = Usage(path)
    assert u.calls_on(NOW.date()) == 4 and u.calls_in_month(NOW.date()) == 0


class FakeDb:
    """Stands in for the three database steps of `run`."""

    def __init__(self, monkeypatch, places, off=False, opted_out=False, held=0):
        self.stored: dict[str, str] = {}
        self.asked_limit = None
        self.skip: set[str] = set()
        self.forgot = 0
        monkeypatch.setattr(google_ids, "source_off", lambda conn: off or opted_out)
        monkeypatch.setattr(google_ids, "source_opted_out", lambda conn: opted_out)
        monkeypatch.setattr(google_ids, "purge_held", lambda conn: held)

        def fake_forget(conn, place_id=None):
            self.forgot += 1
            return 7

        monkeypatch.setattr(google_ids, "forget", fake_forget)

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


@pytest.mark.parametrize("switch", [None, "", "off", "1"])
def test_a_key_alone_does_not_switch_the_job_on(monkeypatch, switch):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", KEY)
    if switch is None:
        monkeypatch.delenv("INGEST_GOOGLE_IDS", raising=False)
    else:
        monkeypatch.setenv("INGEST_GOOGLE_IDS", switch)
    assert google_ids.key_from_env() is None
    monkeypatch.setenv("INGEST_GOOGLE_IDS", "on")
    assert google_ids.key_from_env() == KEY


def test_command_never_prints_the_key(capsys, monkeypatch, tmp_path):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", KEY)
    monkeypatch.setenv("INGEST_GOOGLE_IDS", "on")
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    assert cli.main(["google-ids"]) == 2  # no database: stops before any call
    out = capsys.readouterr()
    assert KEY not in out.out and KEY not in out.err


def test_the_monthly_cap_stops_the_run(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(10))
    fake = FakeGoogle()
    path = tmp_path / "usage.json"
    first = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=10, daily_cap=100,
                           monthly_cap=3, now=NOW)
    assert first.report.calls == 3 and len(fake.calls) == 3
    second = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=10, daily_cap=100,
                            monthly_cap=3, now=NOW.replace(day=20))
    assert "monthly cap" in second.message and len(fake.calls) == 3
    next_month = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=1, daily_cap=100,
                                monthly_cap=3, now=NOW.replace(year=2027, month=1, day=1))
    assert next_month.report.calls == 1


def test_the_monthly_cap_names_itself_when_it_binds_first(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(10))
    report = google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"), limit=10,
                            daily_cap=100, monthly_cap=2, now=NOW).report
    assert "monthly cap" in report.stopped


def test_opted_out_source_forgets_and_makes_no_call(monkeypatch, tmp_path):
    db = FakeDb(monkeypatch, targets(3), opted_out=True)
    fake = FakeGoogle()
    result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert fake.calls == [] and db.forgot == 1 and result.removed == 7 and "opted out" in result.message


def test_paused_source_forgets_nothing(monkeypatch, tmp_path):
    db = FakeDb(monkeypatch, targets(3), off=True)
    result = google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"), now=NOW)
    assert db.forgot == 0 and result.message == google_ids.OFF


def test_held_places_are_purged_at_the_start_of_a_run(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(1), held=2)
    result = google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"), now=NOW)
    assert result.removed == 2 and "takedown hold" in result.message


def test_a_billed_looking_reply_makes_the_run_an_alert(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(2))

    def chatty(url, body, headers):
        return 200, {"places": [{"id": "g", "rating": 4.5}]}

    result = google_ids.run(object(), key=KEY, transport=chatty, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert result.alert and result.stored == 0


def test_scheduled_without_a_key_is_waiting_not_a_failure(capsys, monkeypatch):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["google-ids", "--scheduled"]) == 0
    assert capsys.readouterr().out.startswith("google-ids: No Google key")


class FakeConn:
    def __init__(self):
        self.commits = 0
        self.rollbacks = 0

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def commit(self):
        self.commits += 1

    def rollback(self):
        self.rollbacks += 1


# Part fix1: removals first, the lock, counting before the call -------------------------------------


def test_a_held_place_loses_its_google_id_when_the_source_is_paused(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(2), off=True, held=3)
    fake = FakeGoogle()
    result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert result.removed == 3 and fake.calls == [] and "paused" in result.message and not result.alert


def test_held_place_removal_and_opt_out_removal_need_no_key(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(2), held=2)
    fake = FakeGoogle()
    result = google_ids.run(object(), key=None, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert result.removed == 2 and fake.calls == [] and "No Google key" in result.message
    db = FakeDb(monkeypatch, targets(2), opted_out=True)
    result = google_ids.run(object(), key=None, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert db.forgot == 1 and result.removed == 7 and fake.calls == []


def test_a_dry_run_removes_nothing(monkeypatch, tmp_path):
    for kw in ({"held": 4}, {"opted_out": True}):
        db = FakeDb(monkeypatch, targets(2), **kw)
        purged = []
        monkeypatch.setattr(google_ids, "purge_held", lambda conn, seen=purged: seen.append(1) or 4)
        result = google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"),
                                now=NOW, dry_run=True)
        assert db.forgot == 0 and purged == [] and result.removed == 0


@pytest.mark.parametrize("scheduled", [False, True])
@pytest.mark.parametrize("opted_out", [False, True])
def test_command_without_a_key_still_removes_and_commits(capsys, monkeypatch, tmp_path, scheduled, opted_out):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    conn = FakeConn()
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: conn)
    db = FakeDb(monkeypatch, targets(2), opted_out=opted_out, held=0 if opted_out else 5)
    argv = ["google-ids", "--db-url", "postgres://fixture"] + (["--scheduled"] if scheduled else [])
    assert cli.main(argv) == 0
    out = capsys.readouterr().out
    # once for the removals at once, once at the end
    assert conn.commits == 2 and ("7" if opted_out else "5") in out and db.stored == {}
    assert "Removed" in out or "removed" in out


def test_command_with_no_key_and_no_database_says_removals_could_not_run(capsys, monkeypatch):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert cli.main(["google-ids", "--scheduled"]) == 0
    out = capsys.readouterr().out
    assert "No Google key" in out and "removals could not run" in out


def test_two_overlapping_runs_cannot_both_spend_the_cap(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(5))
    path = tmp_path / "usage.json"
    holder = Usage(path)
    holder.acquire()  # another run is in progress
    try:
        fake = FakeGoogle()
        result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), now=NOW)
    finally:
        holder.release()
    assert fake.calls == [] and "in progress" in result.message and not result.alert
    again = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), limit=2, now=NOW)
    assert again.report.calls == 2  # the lock was let go


def test_a_run_that_is_locked_out_still_removes_held_ids(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(2), held=2)
    path = tmp_path / "usage.json"
    holder = Usage(path)
    holder.acquire()
    try:
        result = google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(path), now=NOW)
    finally:
        holder.release()
    assert result.removed == 2 and "in progress" in result.message


def test_each_call_is_on_disk_before_it_is_sent(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(3))
    path = tmp_path / "usage.json"
    seen = []

    def spy(url, body, headers):
        seen.append(Usage(path).calls_on(NOW.date()))  # what a crash right now would leave behind
        return 200, {"places": [{"id": "g"}]}

    google_ids.run(object(), key=KEY, transport=spy, usage=Usage(path), limit=3, now=NOW)
    assert seen == [1, 2, 3]


def test_a_failing_store_leaves_the_calls_counted(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(3))

    def broken_store(conn, ids):
        raise RuntimeError("database went away")

    monkeypatch.setattr(google_ids, "store_ids", broken_store)
    path = tmp_path / "usage.json"
    with pytest.raises(RuntimeError):
        google_ids.run(object(), key=KEY, transport=FakeGoogle(), usage=Usage(path), limit=3, now=NOW)
    assert Usage(path).calls_on(NOW.date()) == 3 and Usage(path).calls_in_month(NOW.date()) == 3
    # and the lock was let go
    other = Usage(path)
    other.acquire()
    other.release()


def test_removals_are_committed_before_anything_that_can_fail(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(3), held=2)
    conn = FakeConn()

    def broken_store(conn, ids):
        raise RuntimeError("database went away")

    monkeypatch.setattr(google_ids, "store_ids", broken_store)
    with pytest.raises(RuntimeError):
        google_ids.run(conn, key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"), now=NOW,
                       commit=conn.commit)
    assert conn.commits == 1


@pytest.mark.parametrize("content", ['{"calls": {"2026-01-01": "many"}}', '{"months": {"2026-01": null}}',
                                     '{"tried": {"p": 5}}'])
def test_a_wrong_value_in_the_usage_file_makes_it_damaged(monkeypatch, tmp_path, content):
    FakeDb(monkeypatch, targets(3))
    path = tmp_path / "u.json"
    path.write_text(content)
    fake = FakeGoogle()
    result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(path), now=NOW)
    assert result.alert and fake.calls == [] and path.read_text() == content


def test_a_usage_folder_that_cannot_be_used_stops_the_run(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(3))
    (tmp_path / "taken").write_text("a file where the folder should be")
    fake = FakeGoogle()
    result = google_ids.run(object(), key=KEY, transport=fake, usage=Usage(tmp_path / "taken" / "u.json"), now=NOW)
    assert result.alert and fake.calls == [] and "cannot be locked" in result.message


def test_a_failing_transport_still_counts_the_call(monkeypatch, tmp_path):
    FakeDb(monkeypatch, targets(3))

    def broken(url, body, headers):
        raise OSError("down")

    path = tmp_path / "usage.json"
    result = google_ids.run(object(), key=KEY, transport=broken, usage=Usage(path), now=NOW)
    assert result.alert and Usage(path).calls_on(NOW.date()) == 1


def test_a_corrupt_usage_file_stops_the_run_and_is_left_alone(capsys, monkeypatch, tmp_path):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", KEY)
    monkeypatch.setenv("INGEST_GOOGLE_IDS", "on")
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    path = tmp_path / "google-ids" / "usage.json"
    path.parent.mkdir()
    path.write_text("{not json")
    conn = FakeConn()
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: conn)
    FakeDb(monkeypatch, targets(3), held=2)
    fake = FakeGoogle()
    monkeypatch.setattr(google_ids, "urllib_transport", fake)
    assert cli.main(["google-ids", "--db-url", "postgres://fixture"]) == 3
    out = capsys.readouterr().out
    assert str(path) in out and KEY not in out
    assert fake.calls == [] and path.read_text() == "{not json"
    assert conn.commits == 2  # the held IDs were still removed and committed
    # a file of the wrong shape is corrupt too
    path.write_text('{"calls": []}')
    assert cli.main(["google-ids", "--db-url", "postgres://fixture"]) == 3
    assert path.read_text() == '{"calls": []}'


def test_scheduled_source_off_exits_zero_and_alert_exits_three(capsys, monkeypatch, tmp_path):
    monkeypatch.setenv("GOOGLE_PLACES_API_KEY", KEY)
    monkeypatch.setenv("INGEST_GOOGLE_IDS", "on")
    monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: FakeConn())
    seen = {}

    def fake_run(conn, **kw):
        seen.update(kw)
        return google_ids.RunResult(google_ids.OFF)

    monkeypatch.setattr(google_ids, "run", fake_run)
    assert cli.main(["google-ids", "--scheduled", "--db-url", "postgres://fixture"]) == 0
    assert seen["limit"] == google_ids.DEFAULT_DAILY_CAP and seen["monthly_cap"] == google_ids.DEFAULT_MONTHLY_CAP
    monkeypatch.setattr(google_ids, "run", lambda conn, **kw: google_ids.RunResult("stopped", alert=True))
    assert cli.main(["google-ids", "--scheduled", "--db-url", "postgres://fixture"]) == 3
    out = capsys.readouterr()
    assert KEY not in out.out and KEY not in out.err


def test_forget_needs_no_key_and_place_needs_forget(capsys, monkeypatch):
    monkeypatch.delenv("GOOGLE_PLACES_API_KEY", raising=False)
    monkeypatch.setattr(cli.psycopg, "connect", lambda url: FakeConn())
    asked = []
    monkeypatch.setattr(google_ids, "forget", lambda conn, place_id=None: asked.append(place_id) or 1)
    assert cli.main(["google-ids", "--forget", "--place", "p-1", "--db-url", "postgres://fixture"]) == 0
    assert asked == ["p-1"] and "Removed 1 Google IDs" in capsys.readouterr().out
    assert cli.main(["google-ids", "--place", "p-1", "--db-url", "postgres://fixture"]) == 2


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
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = false, opted_out = false WHERE key = 'google'")
    assert not google_ids.source_off(db_conn)
    with db_conn.cursor() as cur:
        cur.execute("UPDATE sources SET paused = true WHERE key = 'google'")
    assert google_ids.source_off(db_conn) and not google_ids.source_opted_out(db_conn)


def _fixture_bar(cur, name: str) -> str:
    cur.execute("SELECT set_config('tonightly.source', 'staff', true)")
    cur.execute(
        "INSERT INTO places (name, category, location, status, source_ids) VALUES "
        "(%s, 'drinks', extensions.st_setsrid(extensions.st_makepoint(36.71, -1.40), 4326)"
        "::extensions.geography, 'open', '{}') RETURNING id::text", (name,))
    return cur.fetchone()[0]


def _google_ids_of(cur, place_id: str) -> list[str]:
    cur.execute("SELECT external_id FROM place_external_ids WHERE system = 'google' AND place_id = %s", (place_id,))
    return [r[0] for r in cur.fetchall()]


def test_db_forget_one_place_or_all(db_conn):
    with db_conn.cursor() as cur:
        a, b = _fixture_bar(cur, "Fixture G Forget A"), _fixture_bar(cur, "Fixture G Forget B")
    google_ids.store_ids(db_conn, {a: "gid-forget-a", b: "gid-forget-b"})
    assert google_ids.forget(db_conn, a) == 1
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, a) == [] and _google_ids_of(cur, b) == ["gid-forget-b"]
    assert google_ids.forget(db_conn) >= 1
    with db_conn.cursor() as cur:
        cur.execute("SELECT count(*) FROM place_external_ids WHERE system = 'google'")
        assert cur.fetchone()[0] == 0


def test_db_a_place_under_a_takedown_hold_loses_its_google_id(db_conn):
    with db_conn.cursor() as cur:
        held, free = _fixture_bar(cur, "Fixture G Held"), _fixture_bar(cur, "Fixture G Free")
    google_ids.store_ids(db_conn, {held: "gid-held", free: "gid-free"})
    with db_conn.cursor() as cur:
        cur.execute("SELECT private.admin_takedown_hold('places', %s::uuid)", (held,))
        assert cur.fetchone()[0] is None
    with db_conn.cursor() as cur:
        cur.execute("INSERT INTO takedown_requests (channel, scope, targets, due_at, state) "
                    "VALUES ('email', 'item', %s::jsonb, now() + interval '1 day', 'received')",
                    (f'[{{"table": "places", "id": "{held}"}}]',))
    assert google_ids.purge_held(db_conn) >= 1
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, held) == [] and _google_ids_of(cur, free) == ["gid-free"]


def test_db_opted_out_source_removes_every_google_id_and_makes_no_call(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        bar = _fixture_bar(cur, "Fixture G Opted Out")
        cur.execute("UPDATE sources SET paused = false, opted_out = true WHERE key = 'google'")
    google_ids.store_ids(db_conn, {bar: "gid-opted-out"})
    fake = FakeGoogle()
    result = google_ids.run(db_conn, key=KEY, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert fake.calls == [] and result.removed >= 1 and "opted out" in result.message
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, bar) == []


def _hold(cur, place_id: str) -> None:
    cur.execute("INSERT INTO takedown_requests (channel, scope, targets, due_at, state) "
                "VALUES ('email', 'item', %s::jsonb, now() + interval '1 day', 'received')",
                (f'[{{"table": "places", "id": "{place_id}"}}]',))


def test_db_a_held_place_loses_its_google_id_when_the_source_is_paused(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        held, free = _fixture_bar(cur, "Fixture G Paused Held"), _fixture_bar(cur, "Fixture G Paused Free")
        cur.execute("UPDATE sources SET paused = true, opted_out = false WHERE key = 'google'")
        _hold(cur, held)
    google_ids.store_ids(db_conn, {held: "gid-paused-held", free: "gid-paused-free"})
    fake = FakeGoogle()
    for key in (KEY, None):  # with a key and without one
        result = google_ids.run(db_conn, key=key, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
        assert fake.calls == []
    assert result.message  # the second run had nothing left to remove
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, held) == [] and _google_ids_of(cur, free) == ["gid-paused-free"]


def test_db_opted_out_source_with_no_key_removes_every_google_id(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        bar = _fixture_bar(cur, "Fixture G Opted Out No Key")
        cur.execute("UPDATE sources SET paused = true, opted_out = true WHERE key = 'google'")
    google_ids.store_ids(db_conn, {bar: "gid-opted-nokey"})
    fake = FakeGoogle()
    result = google_ids.run(db_conn, key=None, transport=fake, usage=Usage(tmp_path / "u.json"), now=NOW)
    assert fake.calls == [] and result.removed >= 1
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, bar) == []


def test_db_a_dry_run_removes_nothing(db_conn, tmp_path):
    with db_conn.cursor() as cur:
        bar = _fixture_bar(cur, "Fixture G Dry Run")
        cur.execute("UPDATE sources SET paused = true, opted_out = true WHERE key = 'google'")
    google_ids.store_ids(db_conn, {bar: "gid-dry"})
    result = google_ids.run(db_conn, key=KEY, transport=FakeGoogle(), usage=Usage(tmp_path / "u.json"), now=NOW,
                            dry_run=True)
    assert result.removed == 0
    with db_conn.cursor() as cur:
        assert _google_ids_of(cur, bar) == ["gid-dry"]
