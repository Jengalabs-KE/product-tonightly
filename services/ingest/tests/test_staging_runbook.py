"""The OpenStreetMap section of docs/ops/STAGING.md: what its steps say, and how its shell blocks behave with a
stub `docker` (no Docker, no database). Skipped when the doc is not mounted (`bin/run.sh --pytest` mounts only
services/ingest)."""

import re
import shutil
import subprocess
from pathlib import Path

import pytest

INGEST = Path(__file__).resolve().parent.parent
DOC = INGEST.parent.parent / "docs" / "ops" / "STAGING.md"

pytestmark = pytest.mark.skipif(not DOC.exists(), reason="docs/ops/STAGING.md not mounted")

BACKUP = "tonightly_staging-before-osm.dump"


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


def test_undo_restores_the_named_file_not_deploy_rollback():
    sec = section()
    undo = sec[sec.index("**To undo step D") :]
    code = "\n".join(blocks(undo))
    assert BACKUP in code
    assert "pg_restore" in code and "--clean" in code and "< \"$BK\"" in code
    assert "stop api worker" in code and "up -d --no-build api worker" in code
    assert "--env-file infra/staging/.env.staging" in code
    assert "deploy.sh" not in code and "rollback" not in code
    # the restore error must not stop the restart
    assert "|| echo" in code
    for words in ("loses everything", "cannot drop", "started again even if the restore"):
        assert words in undo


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
    code = block_with(d, "pg_dump")
    # one chain: guard, existing-file refusal, dump, rename, non-empty check, then the load
    needles = (
        "staging_guard &&", '[ ! -e "$BK" ]', 'rm -f "$BK.partial"', "pg_dump",
        'mv "$BK.partial" "$BK"', '[ -s "$BK" ]',
    )
    for needle in needles:
        assert needle in code, needle
    assert code.index("pg_dump") < code.index("run.sh osm")
    assert "&& bash services/ingest/bin/run.sh osm" in code.replace("\\\n", "")
    # the rm -f must never touch the final backup
    assert 'rm -f "$BK"' not in code
    assert "7 newest" in d


def test_overture_dry_run_names_the_release():
    c = step("C")
    assert "overture --area nairobi --release 2026-11-18.0 --dry-run" in c
    assert c.count("2026-11-18.0") >= 2


# ---- stub trial of the guard and the backup chain ----

STUB_DOCKER = """#!/bin/sh
echo "docker $*" >> "$STUB_LOG"
case "$*" in
  *pg_dump*) if [ "$STUB_DUMP" = fail ]; then exit 1; else printf 'DUMP'; fi ;;
esac
"""
STUB_RUN = """#!/bin/sh
echo "run.sh $*" >> "$STUB_LOG"
"""


def run_block(tmp_path, code, env_url, dump="ok", prep=None):
    (tmp_path / "bin").mkdir(exist_ok=True)
    d = tmp_path / "bin" / "docker"
    d.write_text(STUB_DOCKER)
    d.chmod(0o755)
    ru = tmp_path / "services" / "ingest" / "bin"
    ru.mkdir(parents=True, exist_ok=True)
    (ru / "run.sh").write_text(STUB_RUN)
    (tmp_path / "infra" / "staging").mkdir(parents=True, exist_ok=True)
    if prep:
        prep()
    log = tmp_path / "log"
    log.write_text("")
    guard = block_with(step("A"), "staging_guard()").split("\n")
    guard_fn = next(line for line in guard if line.startswith("staging_guard()"))
    script = f'{guard_fn}\nINGEST_DATABASE_URL="{env_url}"\n{code}\n'
    r = sh(
        script, cwd=tmp_path,
        env={"PATH": f"{tmp_path / 'bin'}:/usr/bin:/bin", "STUB_LOG": str(log), "STUB_DUMP": dump},
    )
    return r, log.read_text()


STAGING = "postgresql://postgres:p%40ss@supabase_db_tonightly:5432/tonightly_staging"


def test_stub_backup_then_load(tmp_path):
    r, log = run_block(tmp_path, block_with(step("D"), "pg_dump"), STAGING)
    assert (tmp_path / "infra/staging/backups" / BACKUP).read_text() == "DUMP"
    assert not list((tmp_path / "infra/staging/backups").glob("*.partial"))
    assert "run.sh osm" in log


def test_stub_failed_dump_stops_the_load(tmp_path):
    r, log = run_block(tmp_path, block_with(step("D"), "pg_dump"), STAGING, dump="fail")
    assert "run.sh osm" not in log
    assert not (tmp_path / "infra/staging/backups" / BACKUP).exists()


def test_stub_old_backup_is_kept_and_load_is_refused(tmp_path):
    def prep():
        b = tmp_path / "infra/staging/backups"
        b.mkdir(parents=True)
        (b / BACKUP).write_text("GOOD")

    r, log = run_block(tmp_path, block_with(step("D"), "pg_dump"), STAGING, prep=prep)
    assert (tmp_path / "infra/staging/backups" / BACKUP).read_text() == "GOOD"
    assert "pg_dump" not in log and "run.sh osm" not in log


@pytest.mark.parametrize("url", [
    "postgresql://postgres:x@supabase_db_tonightly:5432/postgres",
    "postgresql://postgres:x@supabase_db_tonightly:5432/tonightly_staging_other",
    "",
])
def test_stub_guard_blocks_when_not_staging(tmp_path, url):
    r, log = run_block(tmp_path, block_with(step("D"), "pg_dump"), url)
    assert "STOP: not staging" in r.stdout
    assert log == ""


def test_stub_guard_accepts_a_query_suffix(tmp_path):
    r, log = run_block(tmp_path, block_with(step("D"), "pg_dump"), STAGING + "?sslmode=disable")
    assert "run.sh osm" in log


def test_stub_undo_restarts_even_when_restore_fails(tmp_path):
    undo = section()
    undo = undo[undo.index("**To undo step D") :]
    code = block_with(undo, "pg_restore")

    def prep():
        b = tmp_path / "infra/staging/backups"
        b.mkdir(parents=True)
        (b / BACKUP).write_text("GOOD")

    (tmp_path / "bin").mkdir(exist_ok=True)
    d = tmp_path / "bin" / "docker"
    d.write_text('#!/bin/sh\necho "docker $*" >> "$STUB_LOG"\ncase "$*" in *pg_restore*) exit 1;; esac\n')
    d.chmod(0o755)
    prep()
    log = tmp_path / "log"
    r = sh(
        code, cwd=tmp_path,
        env={"PATH": f"{tmp_path / 'bin'}:/usr/bin:/bin", "STUB_LOG": str(log)},
    )
    lines = log.read_text().splitlines()
    stop = next(i for i, ln in enumerate(lines) if " stop api worker" in ln)
    restore = next(i for i, ln in enumerate(lines) if "pg_restore" in ln)
    up = next(i for i, ln in enumerate(lines) if "up -d --no-build api worker" in ln)
    assert stop < restore < up
    assert "pg_restore reported errors" in r.stdout


def test_stub_undo_without_a_file_changes_nothing(tmp_path):
    undo = section()
    undo = undo[undo.index("**To undo step D") :]
    code = block_with(undo, "pg_restore")
    (tmp_path / "bin").mkdir()
    d = tmp_path / "bin" / "docker"
    d.write_text('#!/bin/sh\necho "docker $*" >> "$STUB_LOG"\n')
    d.chmod(0o755)
    log = tmp_path / "log"
    log.write_text("")
    r = sh(
        code, cwd=tmp_path,
        env={"PATH": f"{tmp_path / 'bin'}:/usr/bin:/bin", "STUB_LOG": str(log)},
    )
    assert "STOP: no backup" in r.stdout
    assert log.read_text() == ""


def test_bash_is_available():
    assert shutil.which("bash")
