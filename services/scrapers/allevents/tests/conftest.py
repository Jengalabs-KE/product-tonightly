import socket
from pathlib import Path

import pytest

PROJECT = Path(__file__).resolve().parents[1]
CONFIG = PROJECT / "allevents.toml"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    """Any socket connection fails the test: this job must never make a request."""

    def refuse(*args, **kwargs):
        raise AssertionError(f"network use attempted: {args!r}")

    monkeypatch.setattr(socket.socket, "connect", refuse)
    monkeypatch.setattr(socket.socket, "connect_ex", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)
    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    monkeypatch.delenv("DISCOVERY_DATABASE_URL", raising=False)


@pytest.fixture
def config_text() -> str:
    return CONFIG.read_text(encoding="utf-8")


@pytest.fixture
def write_config(tmp_path, config_text):
    """Write a copy of the real config, with each (old, new) text replacement applied."""

    def write(*replace: tuple[str, str], text: str | None = None) -> Path:
        body = config_text if text is None else text
        for old, new in replace:
            assert old in body, old
            body = body.replace(old, new)
        p = tmp_path / "allevents.toml"
        p.write_text(body, encoding="utf-8")
        return p

    return write
