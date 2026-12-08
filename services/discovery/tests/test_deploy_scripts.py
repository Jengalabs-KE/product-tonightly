"""ps112: deploy/model-server.sh and deploy/night-batch.sh, run as a person would, with a fake PATH.

No model server, model file or download is involved: the "programs" are small fake scripts in a temporary
folder, and any attempt to fetch something (curl, wget, a pull) would leave a marker file that the tests look
for. Nothing is installed, scheduled or switched on."""

from __future__ import annotations

import os
import re
import signal
import subprocess
import sys
import time
from pathlib import Path

import pytest

PKG = Path(__file__).resolve().parents[1]
DEPLOY = PKG / "deploy"
MODEL_SERVER = DEPLOY / "model-server.sh"
NIGHT_BATCH = DEPLOY / "night-batch.sh"


def fake(bin_dir: Path, name: str, body: str) -> Path:
    p = bin_dir / name
    p.write_text("#!/usr/bin/env bash\n" + body + "\n")
    p.chmod(0o755)
    return p


@pytest.fixture
def box(tmp_path):
    """A fake home and PATH. curl, wget and git leave a marker if anything calls them."""
    home, bin_dir = tmp_path / "home", tmp_path / "bin"
    home.mkdir()
    bin_dir.mkdir()
    marker = tmp_path / "FETCHED"
    for tool in ("curl", "wget", "git", "huggingface-cli", "pip"):
        fake(bin_dir, tool, f'echo "$0 $*" >> "{marker}"')
    env = {"HOME": str(home), "PATH": f"{bin_dir}:/usr/bin:/bin", "MODEL_SERVER_VAR_DIR": str(tmp_path / "var"),
           "LANG": "C.UTF-8"}
    return {"tmp": tmp_path, "bin": bin_dir, "env": env, "marker": marker}


def run(script: Path, args: list[str], env: dict, timeout: float = 30) -> subprocess.CompletedProcess:
    return subprocess.run(["bash", str(script), *args], env=env, capture_output=True, text=True, timeout=timeout)


@pytest.mark.parametrize("script", [MODEL_SERVER, NIGHT_BATCH])
def test_the_scripts_parse(script):
    assert subprocess.run(["bash", "-n", str(script)], capture_output=True).returncode == 0


# ------------------------------------------------------------------ model-server.sh


def model_file(box, size: int = 1024) -> Path:
    p = box["tmp"] / "models" / "small.gguf"
    p.parent.mkdir(exist_ok=True)
    p.write_bytes(b"\0" * size)
    return p


def test_dry_run_shows_a_127_0_0_1_only_command_with_bounds_and_starts_nothing(box):
    fake(box["bin"], "llama-server", f'echo started >> "{box["tmp"]}/STARTED"')
    env = {**box["env"], "MODEL_FILE": str(model_file(box)), "MODEL_THREADS": "2", "MODEL_CTX": "4096"}
    r = run(MODEL_SERVER, ["--dry-run"], env)
    assert r.returncode == 0, r.stderr
    cmd = r.stdout
    assert "--host 127.0.0.1" in cmd and "0.0.0.0" not in cmd and "--port 8080" in cmd
    assert "--threads 2" in cmd and "--ctx-size 4096" in cmd and "--parallel 1" in cmd
    assert "nice -n 19" in cmd and "small.gguf" in cmd
    assert not re.search(r"(^|\s)(-hf|--hf-repo|--model-url|-mu)\s", cmd)   # never a flag that downloads
    assert not (box["tmp"] / "STARTED").exists() and not box["marker"].exists()
    assert not (box["tmp"] / "var").exists()


def test_the_address_cannot_be_changed_by_a_setting(box):
    fake(box["bin"], "llama-server", "exit 0")
    env = {**box["env"], "MODEL_FILE": str(model_file(box)), "MODEL_HOST": "0.0.0.0", "HOST": "0.0.0.0"}
    r = run(MODEL_SERVER, ["--dry-run"], env)
    assert r.returncode == 0 and "--host 127.0.0.1" in r.stdout and "0.0.0.0" not in r.stdout


def test_a_missing_program_exits_non_zero_says_what_to_do_and_fetches_nothing(box):
    env = {**box["env"], "MODEL_FILE": str(model_file(box)), "LLAMA_SERVER_BIN": str(box["tmp"] / "no-such-server")}
    for args in (["--dry-run"], ["start"]):
        r = run(MODEL_SERVER, args, env)
        assert r.returncode == 1 and "not installed" in r.stderr and "A person would have to" in r.stderr
    assert not box["marker"].exists() and not (box["tmp"] / "var").exists()


def test_a_missing_model_file_exits_non_zero_and_downloads_nothing(box):
    fake(box["bin"], "llama-server", f'echo started >> "{box["tmp"]}/STARTED"')
    for model in ("", str(box["tmp"] / "nowhere.gguf")):
        r = run(MODEL_SERVER, ["start"], {**box["env"], "MODEL_FILE": model})
        assert r.returncode == 1 and "model file is missing" in r.stderr and "Nothing was downloaded" in r.stderr
    assert not box["marker"].exists() and not (box["tmp"] / "STARTED").exists()


def test_a_model_bigger_than_the_memory_limit_is_not_started(box):
    fake(box["bin"], "llama-server", "exit 0")
    env = {**box["env"], "MODEL_FILE": str(model_file(box, size=2 * 1024 * 1024)), "MODEL_MEMORY_MAX_MB": "512"}
    r = run(MODEL_SERVER, ["--dry-run"], env)
    assert r.returncode == 1 and "does not fit" in r.stderr


@pytest.mark.parametrize("key, value", [("MODEL_PORT", "80"), ("MODEL_THREADS", "0"), ("MODEL_CTX", "lots"),
                                        ("MODEL_NAME", "x; rm -rf /"), ("MODEL_SERVER_KIND", "vllm")])
def test_bad_settings_are_refused(box, key, value):
    fake(box["bin"], "llama-server", "exit 0")
    r = run(MODEL_SERVER, ["--dry-run"], {**box["env"], "MODEL_FILE": str(model_file(box)), key: value})
    assert r.returncode == 2


def test_ollama_with_no_model_on_disk_exits_and_pulls_nothing(box):
    fake(box["bin"], "ollama", f'echo "ollama $*" >> "{box["marker"]}"')
    env = {**box["env"], "MODEL_SERVER_KIND": "ollama", "MODEL_NAME": "qwen-small:4b",
           "OLLAMA_MODELS": str(box["tmp"] / "ollama")}
    r = run(MODEL_SERVER, ["start"], env)
    assert r.returncode == 1 and "Nothing was pulled" in r.stderr and not box["marker"].exists()


def test_ollama_dry_run_binds_127_0_0_1_with_one_model_and_one_request(box):
    fake(box["bin"], "ollama", f'echo "ollama $*" >> "{box["marker"]}"')
    models = box["tmp"] / "ollama"
    manifest = models / "manifests" / "registry.ollama.ai" / "library" / "qwen-small" / "4b"
    manifest.parent.mkdir(parents=True)
    manifest.write_text("{}")
    env = {**box["env"], "MODEL_SERVER_KIND": "ollama", "MODEL_NAME": "qwen-small:4b", "OLLAMA_MODELS": str(models)}
    r = run(MODEL_SERVER, ["--dry-run"], env)
    assert r.returncode == 0, r.stderr
    assert "OLLAMA_HOST=127.0.0.1:8080" in r.stdout and "OLLAMA_NUM_PARALLEL=1" in r.stdout
    assert "OLLAMA_MAX_LOADED_MODELS=1" in r.stdout and " serve" in r.stdout and "pull" not in r.stdout
    assert not box["marker"].exists()


def test_start_and_stop_touch_only_the_process_this_script_started(box):
    fake(box["bin"], "llama-server", "trap 'exit 0' TERM\nwhile true; do sleep 0.2; done")
    env = {**box["env"], "MODEL_FILE": str(model_file(box)), "MODEL_PORT": "5189"}
    stranger = subprocess.Popen(["sleep", "300"])
    try:
        # a pid file that names some other process: stop leaves it alone
        (box["tmp"] / "var").mkdir()
        (box["tmp"] / "var" / "model-server.pid").write_text(str(stranger.pid))
        r = run(MODEL_SERVER, ["stop"], env)
        assert "nothing to stop" in r.stdout and stranger.poll() is None

        r = run(MODEL_SERVER, ["start"], env)
        assert r.returncode == 0 and "started pid" in r.stdout, r.stderr
        pid = int((box["tmp"] / "var" / "model-server.pid").read_text())
        time.sleep(0.5)
        cmd = Path(f"/proc/{pid}/cmdline").read_bytes().replace(b"\0", b" ").decode()
        assert "--host 127.0.0.1" in cmd and "--port 5189" in cmd
        assert "running" in run(MODEL_SERVER, ["status"], env).stdout
        assert "already running" in run(MODEL_SERVER, ["start"], env).stdout

        r = run(MODEL_SERVER, ["stop"], env)
        assert f"stopped pid {pid}" in r.stdout
        assert not Path(f"/proc/{pid}").exists() or "zombie" in Path(f"/proc/{pid}/status").read_text().lower() \
            or " Z" in Path(f"/proc/{pid}/stat").read_text()
        assert stranger.poll() is None
        assert not box["marker"].exists()
    finally:
        stranger.send_signal(signal.SIGTERM)
        stranger.wait(5)


# ------------------------------------------------------------------ night-batch.sh


def night_env(box, lines: list[str]) -> dict:
    env_file = box["tmp"] / "night.env"
    env_file.write_text("\n".join(lines) + "\n")
    return {**box["env"], "NIGHT_BATCH_ENV_FILE": str(env_file), "DISCOVERY_PYTHON": sys.executable,
            "NIGHT_BATCH_VAR_DIR": str(box["tmp"] / "var"), "NIGHT_BATCH_DB": str(box["tmp"] / "night.db")}


def log_text(box) -> str:
    return "".join(p.read_text() for p in (box["tmp"] / "var" / "log").glob("night-batch-*.log"))


def test_a_missing_settings_file_sends_nothing(box):
    env = {**box["env"], "NIGHT_BATCH_ENV_FILE": str(box["tmp"] / "none.env"), "DISCOVERY_PYTHON": sys.executable}
    r = run(NIGHT_BATCH, ["nairobi"], env)
    assert r.returncode == 1 and "nothing is sent" in r.stderr


def test_with_no_endpoint_the_pages_job_does_nothing(box):
    r = run(NIGHT_BATCH, ["nairobi", "pages"], night_env(box, ["NIGHT_BATCH_MAX_LOAD=0.7"]), timeout=120)
    assert r.returncode == 0, log_text(box)
    log = log_text(box)
    assert "off" in log and "pages sent" not in log
    assert not (box["tmp"] / "night.db").exists()      # the store was not even opened


@pytest.mark.parametrize("endpoint", ["http://10.0.0.5:8080/v1/chat/completions",
                                      "https://openrouter.ai/api/v1/chat/completions"])
def test_a_non_local_endpoint_is_refused_by_the_pages_job(box, endpoint):
    env = night_env(box, [f"DISCOVERY_LOCAL_ENDPOINT={endpoint}", "DISCOVERY_LOCAL_MODEL=m"])
    r = run(NIGHT_BATCH, ["nairobi", "pages"], env, timeout=120)
    assert r.returncode == 0
    log = log_text(box)
    assert "off" in log and ("not this machine" in log or "paid model host" in log or "this machine" in log)
    assert not (box["tmp"] / "night.db").exists()


def test_the_categories_job_needs_its_files_and_with_no_endpoint_sends_nothing(box):
    r = run(NIGHT_BATCH, ["nairobi", "categories"], night_env(box, []))
    assert r.returncode == 1 and "CATEGORY_INPUT" in r.stderr
    places = box["tmp"] / "places.jsonl"
    places.write_text('{"id": "p1", "name": "Made-up Grill"}\n')
    env = night_env(box, [f"CATEGORY_INPUT={places}", f"CATEGORY_OUTPUT={box['tmp'] / 'cats.jsonl'}",
                          "OPENROUTER_API_KEY=made-up-key-never-used"])   # a key, but no CATEGORY_SPARE=1
    r = run(NIGHT_BATCH, ["nairobi", "categories"], env, timeout=120)
    assert r.returncode == 0, log_text(box)
    log = log_text(box)
    assert "off" in log and "made-up-key-never-used" not in log
    assert not (box["tmp"] / "cats.jsonl").exists()


def test_a_bad_job_or_city_name_is_refused(box):
    env = night_env(box, [])
    assert run(NIGHT_BATCH, ["nairobi", "everything"], env).returncode == 2
    assert run(NIGHT_BATCH, ["../etc", "pages"], env).returncode == 2


# ------------------------------------------------------------------ nothing is installed, scheduled or switched on


def test_the_city_file_still_has_no_local_reader_and_no_script_schedules_or_fetches():
    city = (PKG / "config" / "cities" / "nairobi.toml").read_text()
    assert not re.search(r"^\s*\[reader\.local\]", city, re.M)
    for script in (MODEL_SERVER, NIGHT_BATCH):
        code = [ln for ln in script.read_text().splitlines() if not ln.lstrip().startswith("#")]
        body = "\n".join(code)
        assert not re.search(r"(^|[\s;(])(crontab|systemctl|curl|wget|apt|apt-get|brew|pip|git)\s", body.replace(
            "A person would have to", ""), re.M), script.name
        assert not re.search(r'"\$BIN_PATH"\s+pull|ollama pull"?\s*$', body, re.M)
    install = (DEPLOY / "install-cron.sh").read_text()
    assert "night-batch" not in install and "model-server" not in install
