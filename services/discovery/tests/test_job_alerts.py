"""pf17: a source job broken on purpose raises one alert, not many, and the next run recovers.

The real chain: infra/jobs/run-job.sh, sources.conf, deploy/search-trends.sh, the `discovery search-trends` command and
alert.sh. Offline: a saved feed that is made to fail, a log file and a stand-in receiver on 127.0.0.1."""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import pytest

from discovery.monitor import Alert, Notifier

SERVICE = Path(__file__).resolve().parents[1]
REPO = SERVICE.parents[1]
FIX = Path(__file__).parent / "fixtures" / "search_trends"


@pytest.mark.parametrize("kind, sent", [("night_failed", False), ("source_blocked", True)])
def test_a_kind_the_job_runner_alerts_is_not_posted_again(tmp_path, monkeypatch, kind, sent):
    monkeypatch.setenv("PLANSY_JOB_ALERT_COVERS", "night_failed tick_step_failed night_unfinished")
    posted: list[dict] = []
    notifier = Notifier(log_path=tmp_path / "a.log", webhook="http://stand-in.invalid/", send=lambda u, b: posted.append(b))
    assert notifier.notify(Alert("k", "critical", kind, "made up"), datetime(2026, 12, 8, tzinfo=timezone.utc))
    assert bool(posted) is sent
    assert "made up" in (tmp_path / "a.log").read_text()  # the log line is written either way


@pytest.fixture
def receiver(tmp_path):
    port_file, out = tmp_path / "port", tmp_path / "received.jsonl"
    proc = subprocess.Popen([sys.executable, str(REPO / "infra/monitoring/standin-receiver.py"),
                             "--out", str(out), "--port-file", str(port_file)])
    try:
        for _ in range(200):
            if port_file.exists():
                break
            time.sleep(0.05)
        yield int(port_file.read_text()), lambda: [json.loads(x) for x in out.read_text().splitlines()] if out.exists() else []
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def test_broken_search_trends_job_alerts_once_and_recovers(tmp_path, receiver):
    port, received = receiver
    repo = tmp_path / "repo"
    for name in ("infra/jobs/run-job.sh", "infra/jobs/sources.conf", "infra/monitoring/alert.sh",
                 "services/discovery/deploy/search-trends.sh"):
        (repo / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(REPO / name, repo / name)
    cities = tmp_path / "cfg" / "cities"
    cities.mkdir(parents=True)
    head, block = (SERVICE / "config/cities/nairobi.toml").read_text().split('id = "gtrends:nairobi"', 1)
    (cities / "nairobi.toml").write_text(head + 'id = "gtrends:nairobi"' + block.replace("enabled = false", "enabled = true", 1))
    fix = tmp_path / "feed"
    shutil.copytree(FIX, fix)
    index = fix / "web/index.json"
    good = index.read_text()
    broken = json.loads(good)
    broken["https://trends.google.com/trending/rss?geo=KE"] = {"status": 500, "text": "broken on purpose"}
    var = tmp_path / "var"
    # In place of the service's own .venv: the real command, with a saved feed and its own store and state folder.
    starter = repo / "services/discovery/.venv/bin/discovery"
    starter.parent.mkdir(parents=True)
    starter.write_text(f'#!/usr/bin/env bash\nunset DISCOVERY_DATABASE_URL\nPYTHONPATH="{SERVICE / "src"}" exec "{sys.executable}" -m discovery.cli "$@" '
                       f'--db "{tmp_path / "d.db"}" --var-dir "{var}" --fixtures "{fix}" --optout "{tmp_path / "o.json"}" '
                       f'--config-dir "{tmp_path / "cfg"}" --now "$FAKE_NOW"\n')
    starter.chmod(0o755)
    settings = tmp_path / "discovery.env"
    settings.write_text("DISCOVERY_DATABASE_URL=postgresql://made-up.invalid/x\n")  # must be set; the starter above uses --db
    settings.chmod(0o600)
    webhook = f"http://127.0.0.1:{port}/discovery"  # discovery's own notices point at the stand-in too
    base = {k: v for k, v in os.environ.items() if not k.startswith(("JOB", "ALERT_", "PLANSY_", "DISCOVERY_"))}
    env = {**base, "JOBS_ENV_FILE": "/nonexistent", "MONITORING_ENV_FILE": "/nonexistent",
           "DISCOVERY_ENV_FILE": str(settings), "DISCOVERY_ALERT_WEBHOOK": webhook, "JOBS_SOURCES_ON": "searchtrends",
           "JOBS_STATE_DIR": str(tmp_path / "state"), "MONITORING_STATE_DIR": str(tmp_path / "mon"),
           "ALERT_LOG": str(tmp_path / "alerts.log"), "ALERT_ROUTES": "log,ntfy", "NTFY_TOPIC": "drill",
           "NTFY_URL": f"http://127.0.0.1:{port}", "no_proxy": "127.0.0.1", "NO_PROXY": "127.0.0.1"}

    def hourly_run(hour: int) -> int:
        done = subprocess.run(["bash", str(repo / "infra/jobs/run-job.sh"), "src-searchtrends"], capture_output=True,
                              text=True, timeout=300, env={**env, "FAKE_NOW": f"2026-12-08T{hour:02d}:47:00+00:00"})
        return done.returncode

    index.write_text(json.dumps(broken))
    # Four broken hours: past the three failures at which the job would post its own notice.
    assert [hourly_run(h) for h in (10, 11, 12, 13)] == [1, 1, 1, 1]
    assert [m["title"] for m in received()] == ["[FAIL] Plansy job src-searchtrends: failed after 1 try"]
    assert (tmp_path / "alerts.log").read_text().count(" FAIL Plansy job src-searchtrends") == 1
    assert "3 hourly runs in a row failed" in (var / "alerts.log").read_text()  # its own record still has the detail

    index.write_text(good)
    assert [hourly_run(h) for h in (14, 15)] == [0, 0]
    assert [m["title"] for m in received()][1:] == ["[RECOVERED] Plansy job src-searchtrends is working again"]
    assert (tmp_path / "alerts.log").read_text().count(" RECOVERED Plansy job src-searchtrends") == 1
