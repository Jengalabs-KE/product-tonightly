"""No stealth, impersonation or model package is in the lock file or installed (repo rule 1)."""

from __future__ import annotations

import importlib.util
import re
import tomllib
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
FORBIDDEN = ("patchright", "playwright-stealth", "browserforge", "impit", "curl-cffi", "camoufox",
             "unclecode-litellm", "litellm", "undetected-chromedriver", "cloudscraper")


def locked() -> set[str]:
    return {p["name"] for p in tomllib.loads((ROOT / "uv.lock").read_text())["package"]}


@pytest.mark.parametrize("name", FORBIDDEN)
def test_not_in_the_lock_file(name):
    assert name not in locked()


@pytest.mark.parametrize("module", ["patchright", "playwright_stealth", "browserforge", "impit", "curl_cffi",
                                    "camoufox", "litellm"])
def test_not_installed(module):
    assert importlib.util.find_spec(module) is None


def test_the_overrides_that_keep_them_out_are_in_place():
    py = tomllib.loads((ROOT / "pyproject.toml").read_text())
    overrides = py["tool"]["uv"]["override-dependencies"]
    for name in ("patchright", "playwright-stealth", "unclecode-litellm"):
        assert any(re.match(rf"{name}\s*;\s*sys_platform == 'never'", o) for o in overrides), name
    assert "crawl4ai==0.9.6" in py["project"]["dependencies"]
