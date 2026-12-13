"""ps112: the night batch takes the model server from a flag or the environment (deploy/night-batch.sh), with
every guard kept. Fake transport and fake clock only; the network guard in conftest.py is on."""

from __future__ import annotations

import json
from datetime import datetime, timedelta

import discovery.night_batch as nb
from discovery.config import LocalReaderConfig, local_reader_override
from discovery.fetch import Response
from discovery.store import Store

from conftest import FIXTURES, NAIROBI

ENDPOINT = "http://127.0.0.1:8090/v1/chat/completions"
EVENING = datetime(2026, 12, 3, 22, 32, tzinfo=NAIROBI)


class Clock:
    def __init__(self, t):
        self.t = t

    def __call__(self):
        return self.t

    def sleep(self, s):
        self.t += timedelta(seconds=s)


class Model:
    def __init__(self):
        self.urls = []

    def __call__(self, url, headers, body, timeout):
        self.urls.append(url)
        answer = {"events": [{"title": "Made-up night", "start": "2026-12-11T19:00:00+03:00",
                              "venue_name": "Made-up Venue", "confidence": 0.9}]}
        return Response(url=url, status=200, text=json.dumps(
            {"choices": [{"message": {"role": "assistant", "content": json.dumps(answer)}}]}))


def queue(db_path, n):
    s = Store(db_path)
    for i in range(n):
        text = f"Made-up night {i}: Friday 11 December 2026, doors 7pm."
        s.db.execute("""insert into discovery_extractions (key, source_id, url, tier, status, input, created_at, updated_at)
                        values (?, 'web:venues', ?, 'S', 'pending', ?, ?, ?)""",
                     (f"k{i}", f"https://made-up.example/{i}", text, EVENING.isoformat(), EVENING.isoformat()))
    s.db.commit()
    s.close()


def test_override_keeps_the_city_file_when_nothing_is_given():
    base = LocalReaderConfig(endpoint="http://127.0.0.1:1/x", model="m", own_hosts=["a"])
    assert local_reader_override(base, {}) is base


def test_override_takes_flags_over_environment_and_empties_own_hosts():
    base = LocalReaderConfig(own_hosts=["models.internal"])
    env = {"DISCOVERY_LOCAL_ENDPOINT": "http://127.0.0.1:1/env", "DISCOVERY_LOCAL_MODEL": "env-model",
           "DISCOVERY_LOCAL_PAGE_CAP": "7", "DISCOVERY_LOCAL_PAGE_TIMEOUT": "45"}
    r = local_reader_override(base, env, endpoint="http://127.0.0.1:2/flag")
    assert (r.endpoint, r.model, r.nightly_page_cap, r.page_timeout_seconds, r.own_hosts) == \
        ("http://127.0.0.1:2/flag", "env-model", 7, 45.0, [])
    assert local_reader_override(base, {"DISCOVERY_LOCAL_PAGE_CAP": "lots"}).nightly_page_cap == 0


def test_with_no_endpoint_anywhere_nothing_is_sent_and_the_store_is_not_opened(tmp_path, capsys):
    db = tmp_path / "x.db"
    model = Model()
    assert nb.main(["--db", str(db), "--var-dir", str(tmp_path)], env={}, post=model) == 0   # the real city file
    assert "off" in capsys.readouterr().out and not db.exists() and model.urls == []


def test_an_endpoint_from_the_environment_runs_the_night(tmp_path, capsys):
    db = tmp_path / "night.db"
    queue(db, 2)
    model, clock = Model(), Clock(EVENING)
    cities = tmp_path / "config" / "cities"
    cities.mkdir(parents=True)
    text = (FIXTURES / "local_reader" / "config" / "cities" / "nairobi.toml").read_text()
    (cities / "nairobi.toml").write_text(text.replace('endpoint = "http://127.0.0.1:8089/v1/chat/completions"',
                                                      'endpoint = ""'))   # Nairobi time; no reader in the file
    code = nb.main(["--db", str(db), "--var-dir", str(tmp_path), "--rest-seconds", "5",
                    "--config-dir", str(tmp_path / "config")],
                   env={"DISCOVERY_LOCAL_ENDPOINT": ENDPOINT, "DISCOVERY_LOCAL_MODEL": "small-open-model"},
                   clock=clock, sleep=clock.sleep, read_load=lambda: 0.1, post=model)
    assert code == 0 and model.urls == [ENDPOINT, ENDPOINT] and "2 pages sent" in capsys.readouterr().out


def test_the_flag_overrides_the_city_file(tmp_path, capsys):
    db = tmp_path / "night.db"
    queue(db, 1)
    model, clock = Model(), Clock(EVENING)
    nb.main(["--config-dir", str(FIXTURES / "local_reader" / "config"), "--db", str(db), "--var-dir", str(tmp_path),
             "--endpoint", ENDPOINT], env={}, clock=clock, sleep=clock.sleep, read_load=lambda: 0.1, post=model)
    assert model.urls == [ENDPOINT]


def _refused(tmp_path, capsys, endpoint, config_dir=None):
    db = tmp_path / "x.db"
    model, clock = Model(), Clock(EVENING)
    argv = ["--db", str(db), "--var-dir", str(tmp_path)] + (["--config-dir", str(config_dir)] if config_dir else [])
    code = nb.main(argv, env={"DISCOVERY_LOCAL_ENDPOINT": endpoint, "DISCOVERY_LOCAL_MODEL": "m"},
                   clock=clock, sleep=clock.sleep, read_load=lambda: 0.1, post=model)
    return code, capsys.readouterr().out, db.exists(), model.urls


def test_a_non_local_endpoint_is_still_refused(tmp_path, capsys):
    for ep in ("http://10.0.0.5:8080/v1/chat/completions", "https://openrouter.ai/api/v1/chat/completions",
               "https://api.cloudflare.com/client/v4/accounts/x/ai/v1/chat/completions"):
        code, printed, opened, urls = _refused(tmp_path, capsys, ep)
        assert code == 0 and "off" in printed and not opened and urls == []


def test_own_hosts_in_the_city_file_do_not_widen_an_endpoint_from_the_environment(tmp_path, capsys):
    cities = tmp_path / "config" / "cities"
    cities.mkdir(parents=True)
    text = (FIXTURES / "local_reader" / "config" / "cities" / "nairobi.toml").read_text()
    (cities / "nairobi.toml").write_text(text.replace("own_hosts = []", 'own_hosts = ["models.internal"]'))
    code, printed, opened, urls = _refused(tmp_path, capsys, "http://models.internal:8080/v1/chat/completions",
                                           tmp_path / "config")
    assert code == 0 and "this machine" in printed and not opened and urls == []
