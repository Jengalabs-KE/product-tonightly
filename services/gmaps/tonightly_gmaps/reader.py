"""Who reads a place page. This build has no live reader on purpose.

The clearance check of 8 Dec 2026 found that Google's Maps terms forbid building a listings database
from Maps content, so no browser driver and no page selectors were written (brief step 2.3). The job
takes a `PlaceReader`; `live_reader()` returns None, and the job stops with a clear message when it
has no reader, whatever the clearance record says. Tests and `--dry-run --fixtures` use
`FixtureReader`, which reads saved JSON files and makes no network request.

A live reader, if one is ever allowed, must: use Playwright for Python with a plain launch (no stealth
or fingerprint package), our honest user agent, the sandbox on, no cookies kept and no login; read
robots.txt at run time and fetch nothing if it cannot; open only /maps/place/ pages, one at a time;
and raise `ReaderStopped` on 401, 403, 429, a CAPTCHA, a consent wall or a login wall.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Protocol

USER_AGENT = "PlansyPlacesBot/0.1 (public place pages only; honours robots.txt and takedowns)"
STOP_STATUSES = (401, 403, 429)


class ReaderStopped(Exception):
    """The site pushed back (401, 403, 429, CAPTCHA, consent or login wall): stop the whole run."""


class PlaceReader(Protocol):
    name: str

    def read(self, google_place_id: str, url: str) -> dict:
        """The facts on one place page as a plain dict (see record.shape for the keys)."""
        ...


def live_reader() -> PlaceReader | None:
    """No live reader exists in this build (the terms forbid it). Do not add one without Nilay's go and
    a clearance record whose robots and terms verdicts both say "allows"."""
    return None


class FixtureReader:
    """Reads `<dir>/<place id>.json`. No network. A file holding {"stop": "<why>"} acts like a
    pushback page and raises ReaderStopped, so the stop rule can be tested."""

    name = "fixtures"

    def __init__(self, folder: Path | str) -> None:
        self.folder = Path(folder)
        self.calls: list[str] = []

    def read(self, google_place_id: str, url: str) -> dict:
        self.calls.append(google_place_id)
        path = self.folder / f"{google_place_id}.json"
        if not path.is_file():
            raise LookupError(f"no saved page for {google_place_id}")
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and "stop" in data:
            raise ReaderStopped(str(data["stop"]))
        return data
