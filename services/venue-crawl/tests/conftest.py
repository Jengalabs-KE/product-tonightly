from __future__ import annotations

import socket
from pathlib import Path

import pytest
from discovery.fetch import Response

FIXTURES = Path(__file__).parent / "fixtures"
SITES = FIXTURES / "sites.toml"


class FakeWeb:
    """A transport serving made-up pages by URL. Anything not listed is a failure of the test:
    `strict` makes an unlisted URL raise, so a test proves the job never asked for it."""

    def __init__(self, pages: dict[str, Response | str], strict: bool = True):
        self.pages = pages
        self.strict = strict
        self.asked: list[str] = []

    def __call__(self, url: str, headers: dict[str, str], timeout: float) -> Response:
        self.asked.append(url)
        page = self.pages.get(url)
        if page is None:
            if url.endswith("/robots.txt"):
                return Response(url=url, status=200, text="User-agent: *\nAllow: /\n", content_type="text/plain",
                                final_url=url)
            if self.strict:
                raise AssertionError(f"the job asked for {url}, which it must never fetch")
            return Response(url=url, status=404, text="", final_url=url)
        if isinstance(page, str):
            return Response(url=url, status=200, text=page, content_type="text/html", final_url=url)
        return page


class NoWeb:
    """A transport that fails the test if it is called at all."""

    def __call__(self, url, headers, timeout):
        raise AssertionError(f"no request may be made, but {url} was asked for")


@pytest.fixture()
def no_network(monkeypatch):
    def deny(*a, **k):
        raise RuntimeError("network is blocked in this test")

    monkeypatch.setattr(socket.socket, "connect", deny)
    monkeypatch.setattr(socket, "create_connection", deny)
    monkeypatch.setattr(socket, "getaddrinfo", deny)


@pytest.fixture(autouse=True)
def crawl4ai_home(tmp_path_factory, monkeypatch):
    """Crawl4AI's empty cache folders go to a temporary folder, never the home folder."""
    monkeypatch.setenv("CRAWL4_AI_BASE_DIRECTORY", str(tmp_path_factory.getbasetemp() / "c4a"))
