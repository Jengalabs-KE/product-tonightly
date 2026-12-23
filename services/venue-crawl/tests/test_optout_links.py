"""An opt-out given as a link, written a little differently from the page on the site list. Made-up hosts only."""

from __future__ import annotations

import pytest
from conftest import FakeWeb
from test_cli import Conn, _live_run

PAGE = "https://rooftop.example/drinks"


@pytest.mark.parametrize("pattern", [
    "https://rooftop.example/drinks/", "http://www.rooftop.example/drinks", "https://ROOFTOP.example/drinks",
    "https://m.rooftop.example/drinks", "https://rooftop.example/drinks?utm_source=qr",
])
@pytest.mark.parametrize("store", ["source", "discovery"])
def test_every_form_of_the_page_is_not_fetched(tmp_path, monkeypatch, pattern, store):
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    conn = Conn(**{store: [("url" if store == "source" else "urls", pattern)]})
    _live_run(tmp_path, monkeypatch, conn, web)
    assert PAGE not in web.asked


@pytest.mark.parametrize("pattern", ["https://rooftop.example/drink", "https://rooftop.example/drinks-2", "https://rooftop.example/food"])
def test_another_page_of_the_host_does_not_stop_it(tmp_path, monkeypatch, pattern):
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(source=[("url", pattern)]), web)
    assert PAGE in web.asked


def test_a_domain_typed_with_the_mobile_host(tmp_path, monkeypatch):
    web = FakeWeb({PAGE: "<p>x</p>"}, strict=False)
    _live_run(tmp_path, monkeypatch, Conn(source=[("domain", "https://m.rooftop.example/")]), web)
    assert PAGE not in web.asked
