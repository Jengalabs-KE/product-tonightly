"""The OpenStreetMap section of docs/ops/STAGING.md: what its steps say, and how its shell blocks behave with a
stand-in scripts (no Docker, no database). Skipped when the doc is not mounted (`bin/run.sh --pytest` mounts only
services/ingest)."""

import re
import shutil
import subprocess
from pathlib import Path

import pytest

INGEST = Path(__file__).resolve().parent.parent
DOC = INGEST.parent.parent / "docs" / "ops" / "STAGING.md"

pytestmark = pytest.mark.skipif(not DOC.exists(), reason="docs/ops/STAGING.md not mounted")

RESTORE = INGEST.parent.parent / "docs" / "runbooks" / "restore.md"


def sh(script, cwd=None, env=None, flags=("-c",)):
    return subprocess.run(  # noqa: S603
        ["/bin/bash", *flags, script] if flags == ("-c",) else ["/bin/bash", *flags],
        input=None if flags == ("-c",) else script,
        cwd=cwd, env=env, text=True, capture_output=True, timeout=60,
    )


def section() -> str:
    text = DOC.read_text()
    start = text.index("### OpenStreetMap hours and phones")
    end = re.compile(r"\n##{1,2} ").search(text, start + 1)  # the next section; later ones have their own steps
    return text[start : end.start() if end else len(text)]


def blocks(text: str) -> list[str]:
    return re.findall(r"```bash\n(.*?)```", text, re.S)


def block_with(text: str, needle: str) -> str:
    found = [b for b in blocks(text) if needle in b]
    assert found, needle
    return found[0]


def step(letter: str) -> str:
    sec = section()
    m = re.search(rf"\*\*{letter}\. .*?(?=\n\*\*[A-E]\. |\n\*\*To undo|\Z)", sec, re.S)
    assert m, letter
    return m.group(0)


def test_every_shell_block_parses():
    for b in blocks(section()):
        r = sh(b, flags=("-n",))
        assert r.returncode == 0, (b, r.stderr)


def test_undo_goes_through_the_restore_runbook():
    sec = section()
    undo = sec[sec.index("**To undo step D") :]
    assert "(../runbooks/restore.md)" in undo and "`--from`" in undo
    assert "## Restore" in RESTORE.read_text().splitlines()
    # a restore over the live database brings deleted people back: no command here may do it
    assert "Never restore over `tonightly_staging` itself" in undo
    assert "pg_restore" not in sec and "--restore-db" not in sec
    assert not blocks(undo)
    assert "loses everything" in undo


def test_guard_is_real_and_no_password_is_typed():
    sec = section()
    a = step("A")
    assert "read -rs" not in sec and "PGPW" not in sec and "percent-encode" not in sec
    assert "sed" not in a or ".env.staging" in a
    assert ".env.staging" in a and "DATABASE_URL" in a
    for letter in "ADE":
        assert "staging_guard" in step(letter), letter
    assert "tonightly_staging" in block_with(a, "staging_guard()")


def test_backup_gates_the_load():
    d = step("D")
    code = block_with(d, "run.sh osm")
    # one chain, nothing else: guard, backup, its check, then the load
    chain = [part.strip() for part in code.replace("\\\n", " ").strip().split("&&")]
    assert chain[:3] == [
        "staging_guard",
        "bash infra/monitoring/nightly-backup.sh --apply",
        "bash infra/monitoring/verify-backup.sh",
    ]
    assert len(chain) == 4 and chain[3].startswith("bash services/ingest/bin/run.sh osm ")
    assert "newest 7" in d


def test_overture_dry_run_names_the_release():
    c = step("C")
    assert "overture --area nairobi --release 2026-11-18.0 --dry-run" in c
    assert c.count("2026-11-18.0") >= 2


# ---- stub trial of the guard and the backup chain ----

# Each stand-in writes down its call; the one named in STUB_FAIL then fails.
STUB = """#!/bin/sh
echo "$(basename "$0") $*" >> "$STUB_LOG"
[ "$STUB_FAIL" != "$(basename "$0")" ]
"""


def run_block(tmp_path, env_url, fail=""):
    """Runs step D as the runbook has it, with stand-ins. Returns the result and the scripts called, in order."""
    for name in (
        "infra/monitoring/nightly-backup.sh", "infra/monitoring/verify-backup.sh",
        "services/ingest/bin/run.sh", "bin/docker",
    ):
        f = tmp_path / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(STUB)
        f.chmod(0o755)
    log = tmp_path / "log"
    log.write_text("")
    guard = block_with(step("A"), "staging_guard()").split("\n")
    guard_fn = next(line for line in guard if line.startswith("staging_guard()"))
    script = f'{guard_fn}\nINGEST_DATABASE_URL="{env_url}"\n{block_with(step("D"), "run.sh osm")}\n'
    r = sh(
        script, cwd=tmp_path,
        env={"PATH": f"{tmp_path / 'bin'}:/usr/bin:/bin", "STUB_LOG": str(log), "STUB_FAIL": fail},
    )
    return r, [line.split()[0] for line in log.read_text().splitlines()]


STAGING = "postgresql://postgres:p%40ss@supabase_db_tonightly:5432/tonightly_staging"


def test_stub_backup_then_load(tmp_path):
    r, calls = run_block(tmp_path, STAGING)
    assert r.returncode == 0, r.stderr
    assert calls == ["nightly-backup.sh", "verify-backup.sh", "run.sh"]


def test_stub_failed_backup_stops_the_load(tmp_path):
    r, calls = run_block(tmp_path, STAGING, fail="nightly-backup.sh")
    assert r.returncode != 0
    assert calls == ["nightly-backup.sh"]


def test_stub_backup_that_fails_its_check_stops_the_load(tmp_path):
    r, calls = run_block(tmp_path, STAGING, fail="verify-backup.sh")
    assert r.returncode != 0
    assert calls == ["nightly-backup.sh", "verify-backup.sh"]


@pytest.mark.parametrize("url", [
    "postgresql://postgres:x@supabase_db_tonightly:5432/postgres",
    "postgresql://postgres:x@supabase_db_tonightly:5432/tonightly_staging_other",
    "",
])
def test_stub_guard_blocks_when_not_staging(tmp_path, url):
    r, calls = run_block(tmp_path, url)
    assert "STOP: not staging" in r.stdout
    assert calls == []


def test_stub_guard_accepts_a_query_suffix(tmp_path):
    r, calls = run_block(tmp_path, STAGING + "?sslmode=disable")
    assert r.returncode == 0, r.stderr
    assert calls[-1] == "run.sh"


def test_bash_is_available():
    assert shutil.which("bash")
