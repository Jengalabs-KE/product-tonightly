"""Crawl4AI works on saved HTML with the network blocked, and is never asked to fetch."""

from __future__ import annotations

import io
from contextlib import redirect_stderr, redirect_stdout

from conftest import FIXTURES

from venue_crawl.text import CREDIT, page_text


def test_crawl4ai_turns_saved_html_into_text_with_sockets_disabled(no_network, tmp_path):
    html = (FIXTURES / "web" / "rooftop-drinks.html").read_text()
    out = io.StringIO()
    with redirect_stdout(out), redirect_stderr(out):
        text = page_text(html, "https://rooftop.example/drinks", tmp_path)
    assert "| Dawa | KES 650 |" in text.markdown.replace("  ", " ")
    assert out.getvalue() == ""  # no advert, banner or warning printed


def test_scripts_and_navigation_do_not_reach_the_text(no_network, tmp_path):
    html = "<html><body><nav>Home | Book now</nav><script>track()</script><h1>Hours</h1><p>Mon 10:00-22:00</p></body></html>"
    text = page_text(html, "https://jiko.example/hours", tmp_path)
    assert "track()" not in text.markdown and "Mon 10:00-22:00" in text.markdown


def test_the_credit_crawl4ai_asks_for():
    assert "Crawl4AI project (https://github.com/unclecode/crawl4ai)" in CREDIT
