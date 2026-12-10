"""The lock file holds no crawler or browser package."""

import tomllib

from conftest import PROJECT

BANNED = ("crawlee", "crawl4ai", "playwright", "pyppeteer", "selenium", "scrapy", "undetected-chromedriver",
          "browserforge", "camoufox", "patchright", "instaloader", "cloudscraper", "2captcha", "anticaptcha")


def test_lock_file_has_no_crawler_or_browser():
    lock = tomllib.loads((PROJECT / "uv.lock").read_text(encoding="utf-8"))
    names = {p["name"].lower() for p in lock["package"]}
    assert "scrape-allevents" in names and "tonightly-discovery" in names
    found = sorted(n for n in names if any(b in n for b in BANNED))
    assert found == [], f"crawler or browser packages in uv.lock: {found}"


def test_project_depends_only_on_discovery():
    project = tomllib.loads((PROJECT / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    assert project["dependencies"] == ["tonightly-discovery"]
