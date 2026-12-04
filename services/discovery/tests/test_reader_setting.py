"""pex83: the committed setting for the reader on our own server (config/reader.toml). Off by default,
this machine only, no key. No test here calls a model."""

from __future__ import annotations

import shutil
import tomllib
from urllib.parse import urlsplit

import pytest

from discovery.config import CONFIG_DIR, LocalReaderConfig, load_city, local_reader_from
from discovery.extract import check_local_endpoint, local_provider, provider_from_env

from conftest import FIXTURES

SHARED = CONFIG_DIR / "reader.toml"


def committed() -> dict:
    return tomllib.loads(SHARED.read_text())["reader"]["local"]


def switched_on(**changes) -> LocalReaderConfig:
    return local_reader_from({"local": {**committed(), "enabled": True, **changes}})


def config_copy(tmp_path, cities_from=CONFIG_DIR, **replace):
    """A config folder with the city file and a reader.toml whose lines are swapped as asked."""
    (tmp_path / "cities").mkdir(parents=True)
    shutil.copy(cities_from / "cities" / "nairobi.toml", tmp_path / "cities" / "nairobi.toml")
    text = SHARED.read_text()
    for old, new in replace.values():
        assert old in text
        text = text.replace(old, new)
    (tmp_path / "reader.toml").write_text(text)
    return tmp_path


def test_the_committed_setting_is_off():
    assert committed()["enabled"] is False
    city = load_city("nairobi")
    assert city.local_reader == LocalReaderConfig()
    assert local_provider(city.local_reader)[0] is None
    assert provider_from_env({}, city.zero_spend, city.local_reader)[0] is None


def test_switched_on_it_names_our_own_server_only():
    table = committed()
    assert set(table) == {"enabled", "endpoint", "model", "nightly_page_cap", "page_timeout_seconds", "own_hosts"}
    assert table["own_hosts"] == [] and urlsplit(table["endpoint"]).hostname == "127.0.0.1"
    provider, why = local_provider(switched_on())
    assert provider is not None, why
    assert provider.zero_cost and provider.own_server and provider.page_cap == 60
    assert provider.model == "qwen3.5-4b-q4_k_m"


@pytest.mark.parametrize("endpoint, own_hosts", [
    ("https://api.openai.com/v1/chat/completions", []),
    ("https://api.openai.com/v1/chat/completions", ["api.openai.com"]),
    ("https://openrouter.ai/api/v1/chat/completions", ["openrouter.ai"]),
    ("https://models.example.com/v1/chat/completions", []),
    ("http://10.0.0.7:8089/v1/chat/completions", []),
])
def test_any_host_outside_our_own_server_is_refused(endpoint, own_hosts):
    provider, why = local_provider(switched_on(endpoint=endpoint, own_hosts=own_hosts))
    assert provider is None and "off" in why
    assert check_local_endpoint(endpoint, own_hosts)[0] is False


def test_one_word_switches_it_on_for_a_city(tmp_path):
    folder = config_copy(tmp_path, on=("enabled = false", "enabled = true"))
    city = load_city("nairobi", folder)
    assert city.local_reader == switched_on()
    assert city.zero_spend and provider_from_env({}, city.zero_spend, city.local_reader)[0] is not None


@pytest.mark.parametrize("line", ['enabled = "true"', "enabled = 1", 'enabled = "false"', "other = true"])
def test_anything_but_true_leaves_it_off(tmp_path, line):
    folder = config_copy(tmp_path, on=("enabled = false", line))
    assert load_city("nairobi", folder).local_reader == LocalReaderConfig()


def test_a_city_files_own_table_wins(tmp_path):
    city_with_table = FIXTURES / "local_reader" / "config"
    folder = config_copy(tmp_path, cities_from=city_with_table, on=("enabled = false", "enabled = true"))
    assert load_city("nairobi", folder).local_reader.model == "small-open-model"


def test_a_city_table_can_be_switched_off():
    table = {"endpoint": "http://127.0.0.1:8089/v1/chat/completions", "model": "m"}
    assert local_reader_from({"local": table}).endpoint  # no `enabled` line: as before
    assert local_reader_from({"local": {**table, "enabled": False}}) == LocalReaderConfig()
