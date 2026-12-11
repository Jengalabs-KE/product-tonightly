"""Nothing is fetched (plan/20 section 1, test 45): the service reads delivered files only."""

from __future__ import annotations

import ast
import socket
from pathlib import Path

from conftest import FakeStore, deliver, place_rec

from tonightly_own import importer

PACKAGE = Path(__file__).resolve().parents[1] / "tonightly_own"
HTTP_CLIENTS = {
    "requests",
    "httpx",
    "aiohttp",
    "urllib3",
    "urllib.request",
    "http.client",
    "httplib2",
    "pycurl",
    "playwright",
    "selenium",
    "crawlee",
    "crawl4ai",
    "instaloader",
    "scrapy",
    "socket",
}


def _imports(path: Path) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
        if isinstance(node, ast.Import):
            names |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
            names.add(node.module)
            names |= {f"{node.module}.{a.name}" for a in node.names}
    return names


def test_no_network_calls(tmp_path, monkeypatch):
    for f in sorted(PACKAGE.rglob("*.py")):
        bad = {n for n in _imports(f) if n in HTTP_CLIENTS or n.split(".")[0] in HTTP_CLIENTS - {"urllib", "http"}}
        assert not bad, f"{f.name} imports {sorted(bad)}"

    def refuse(*a, **kw):
        raise AssertionError("the import tried to open a network connection")

    monkeypatch.setattr(socket, "socket", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    rep = importer.run(FakeStore(), deliver(tmp_path, [place_rec(1), place_rec(2)]))
    assert rep.state == "done"
