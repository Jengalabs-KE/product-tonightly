"""Crawl4AI turns the HTML our fetcher got into clean text. It makes no request of its own.

Only two Crawl4AI pieces are used, both offline: the lxml scraping strategy (drops scripts, styles,
navigation and the like) and the Markdown generator (tables stay tables, so menu rows keep their
prices). No crawler, browser, model, proxy or telemetry code is called. Crawl4AI makes empty cache
folders on import; `CRAWL4_AI_BASE_DIRECTORY` points them at the job's data folder, not the home folder.

Crawl4AI's licence (Apache-2.0 with an added attribution requirement) asks apps to credit it in an
About or Credits section: CREDIT below, and the README names the app change that shows it.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

CREDIT = "This product includes software developed by UncleCode (https://x.com/unclecode) as part of the Crawl4AI project (https://github.com/unclecode/crawl4ai)."
EXTRACT_VERSION = "venue-crawl/1 (crawl4ai 0.9.6 lxml + markdown)"

_ready = False


def _setup(data_dir: Path | None) -> None:
    global _ready
    if not _ready:
        base = Path(data_dir) if data_dir else Path(os.environ.get("VENUE_CRAWL_DATA", "data/venue-crawl"))
        base.mkdir(parents=True, exist_ok=True)
        os.environ.setdefault("CRAWL4_AI_BASE_DIRECTORY", str(base.resolve()))
        _ready = True


@dataclass(frozen=True)
class PageText:
    cleaned_html: str
    markdown: str


def page_text(html: str, url: str, data_dir: Path | None = None) -> PageText:
    _setup(data_dir)
    from crawl4ai.content_scraping_strategy import LXMLWebScrapingStrategy
    from crawl4ai.markdown_generation_strategy import DefaultMarkdownGenerator

    scraped = LXMLWebScrapingStrategy().scrap(url, html)
    cleaned = scraped.cleaned_html or ""
    md = DefaultMarkdownGenerator().generate_markdown(cleaned, base_url=url)
    return PageText(cleaned, md.raw_markdown or "")
