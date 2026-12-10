"""bin/run.sh and run-nairobi.sh: the `docker run` they would start. A stub `docker` first on PATH records
each call, so there is no real Docker, network or database here."""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

INGEST = Path(__file__).resolve().parent.parent
STAGING_URL = "postgresql://postgres:not-a-real-password@supabase_db_tonightly:5432/tonightly_staging"
LOCAL_URL = "postgresql://postgres:postgres@supabase_db_tonightly:5432/postgres"
IMAGE = "tonightly-ingest:dev"
CLI = ["--entrypoint", "python", IMAGE, "-m", "tonightly_ingest.cli"]

STUB = """#!{python}
import json, os, sys
if sys.argv[1] == "ps":
    print("supabase_db_tonightly")
elif sys.argv[1] == "run":
    with open(os.environ["DOCKER_LOG"], "a") as log:
        log.write(json.dumps([sys.argv[1:], os.environ.get("DATABASE_URL")]) + "\\n")
"""


class Call(list):
    """The arguments of one `docker run`, and the DATABASE_URL in its environment."""

    def __init__(self, argv: list[str], database_url: str | None):
        super().__init__(argv)
        self.database_url = database_url


@pytest.fixture()
def script(tmp_path):
    """Run a script from a copy of the service folder (run.sh makes data/ there); return its `docker run` calls."""
    home = tmp_path / "ingest"
    (home / "bin").mkdir(parents=True)
    for name in ("bin/run.sh", "run-nairobi.sh", "requirements.txt", "requirements-dev.txt", "Dockerfile"):
        shutil.copy(INGEST / name, home / name)
    stub = tmp_path / "stub" / "docker"
    stub.parent.mkdir()
    stub.write_text(STUB.format(python=sys.executable))
    stub.chmod(0o700)
    log = tmp_path / "docker.log"

    def run(name: str, *args: str, db_url: str | None = STAGING_URL) -> list[list[str]]:
        env = {"PATH": f"{stub.parent}{os.pathsep}{os.environ['PATH']}", "DOCKER_LOG": str(log)}
        if db_url:
            env["INGEST_DATABASE_URL"] = db_url
        subprocess.run(["bash", str(home / name), *args], env=env, check=True, timeout=60)  # noqa: S603, S607
        return [Call(*json.loads(line)) for line in log.read_text().splitlines()]

    return run


def values_of(call: list[str], flag: str) -> list[str]:
    return [call[i + 1] for i, arg in enumerate(call[:-1]) if arg == flag]


def assert_container(call: Call, db_url: str = STAGING_URL) -> None:
    """The same container, network, data folder and database for every command."""
    # Docker takes the URL from the environment, so the password is never on the command line.
    assert "DATABASE_URL" in values_of(call, "-e")
    assert call.database_url == db_url
    assert not any(db_url in arg for arg in call)
    assert "INGEST_DATA_DIR=/app/data" in values_of(call, "-e")
    assert values_of(call, "--network") == ["supabase_network_tonightly"]
    assert values_of(call, "-v")[0].endswith("/ingest:/app")


@pytest.mark.parametrize("command", ["osm", "hours", "refresh"])
def test_cli_commands_reach_cli_py(script, command):
    [call] = script("bin/run.sh", command, "--area", "nairobi")
    assert_container(call)
    assert call[-8:] == [*CLI, command, "--area", "nairobi"]
    # The module and subcommand in that line exist: --help stops before any network or database.
    help_run = subprocess.run(  # noqa: S603
        [sys.executable, "-m", "tonightly_ingest.cli", command, "--help"],
        cwd=INGEST, capture_output=True, text=True, timeout=60, check=False,
    )
    assert help_run.returncode == 0, help_run.stderr


def test_overture_still_uses_the_image_entry_point(script):
    [call] = script("bin/run.sh", "overture", "--area", "nairobi")
    assert_container(call)
    assert call[-4:] == [IMAGE, "overture", "--area", "nairobi"]
    assert "--entrypoint" not in call


def test_without_ingest_database_url_the_local_database_is_used(script):
    [call] = script("bin/run.sh", "osm", "--area", "nairobi", db_url=None)
    assert_container(call, LOCAL_URL)


def test_pytest_and_lint_are_unchanged(script):
    script("bin/run.sh", "--pytest", "tests/test_hours.py")
    pytest_call, lint_call = script("bin/run.sh", "--lint")
    assert pytest_call[-9:] == [
        "--entrypoint", "python", IMAGE, "-m", "pytest", "-q", "-p", "no:cacheprovider", "tests/test_hours.py",
    ]
    assert lint_call[-7:] == ["--entrypoint", "ruff", IMAGE, "check", "--no-cache", "tonightly_ingest", "tests"]


def test_run_nairobi_runs_overture_then_osm(script):
    overture, osm = script("run-nairobi.sh")
    assert_container(overture)
    assert_container(osm)
    assert overture[-4:] == [IMAGE, "overture", "--area", "nairobi"]
    assert osm[-10:] ==[*CLI, "osm", "--area", "nairobi", "--review-file", "data/osm-review-nairobi.jsonl"]


def test_run_nairobi_passes_dry_run_and_refresh_to_both(script):
    overture, osm = script("run-nairobi.sh", "--dry-run", "--release", "2026-11-18.0", "--refresh")
    assert overture[overture.index(IMAGE) + 1:] == [
        "overture", "--area", "nairobi", "--dry-run", "--release", "2026-11-18.0", "--refresh",
    ]
    assert osm[osm.index(IMAGE) + 1:] == [
        "-m", "tonightly_ingest.cli", "osm", "--area", "nairobi",
        "--review-file", "data/osm-review-nairobi.jsonl", "--dry-run", "--refresh",
    ]
