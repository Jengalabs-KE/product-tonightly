"""What a run must remember between nights, in one folder outside the repository (mode 700).

state.json   pages asked per day (the cap is per night, however many times the job is started), the
             day a wall was met (nothing more is asked that day), and when each of our places was last
             tried and how it ended, so a first pass moves on instead of asking the same places again.
unsure.jsonl one line per match a person should look at: our place, the page seen, why. Venue names
             and links only. Nothing from it is ever stored in the database.
lock         one run at a time: one page at a time means one reader.
"""

from __future__ import annotations

import fcntl
import json
import os
from datetime import date, timedelta
from pathlib import Path

from .record import personal

# Days before a place is tried again, by how it ended.
AGAIN_AFTER = {"matched": 7, "unsure": 90, "not_found": 90, "unreadable": 14, "refused": 90}


def default_dir() -> Path:
    return Path(os.environ.get("GMAPS_STATE_DIR") or Path.home() / ".local" / "state" / "plansy-gmaps")


class Locked(Exception):
    """Another run holds the lock."""


class State:
    """`folder=None` keeps everything in memory (fixtures and tests): nothing is written."""

    def __init__(self, folder: Path | str | None, today: date, unsure_path: Path | str | None = None) -> None:
        self.folder = Path(folder) if folder is not None else None
        self.today = today
        self.unsure_path = Path(unsure_path) if unsure_path else (self.folder / "unsure.jsonl" if self.folder else None)
        self.unsure: list[dict] = []
        self.data = {"pages": {}, "walled_on": None, "places": {}}
        self._lock = None
        if self.folder is None:
            return
        self.folder.mkdir(parents=True, exist_ok=True, mode=0o700)
        self._lock = open(self.folder / "lock", "w", encoding="utf-8")  # noqa: SIM115 - held for the run
        try:
            fcntl.flock(self._lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as e:
            self._lock.close()
            raise Locked(str(self.folder)) from e
        path = self.folder / "state.json"
        if path.is_file():
            # A damaged file stops the run (ValueError): guessing "nothing asked yet" would break the cap.
            loaded = json.loads(path.read_text(encoding="utf-8"))
            self.data.update(loaded)

    # Pages and walls -------------------------------------------------------------------------------

    @property
    def pages_today(self) -> int:
        return int(self.data["pages"].get(self.today.isoformat(), 0))

    @property
    def walled_today(self) -> bool:
        return self.data["walled_on"] == self.today.isoformat()

    def asked_one_page(self) -> None:
        """Counted and saved before the page is asked for, so a crash cannot forget it."""
        self.data["pages"] = {self.today.isoformat(): self.pages_today + 1}
        self.save()

    def met_a_wall(self) -> None:
        self.data["walled_on"] = self.today.isoformat()
        self.save()

    # Places ----------------------------------------------------------------------------------------

    def last_tried(self, place_id: str) -> tuple[date, str] | None:
        entry = self.data["places"].get(place_id)
        if not entry:
            return None
        try:
            return date.fromisoformat(entry["on"]), entry["outcome"]
        except (KeyError, TypeError, ValueError):
            return None

    def due(self, place_id: str) -> bool:
        tried = self.last_tried(place_id)
        if tried is None:
            return True
        on, outcome = tried
        return self.today >= on + timedelta(days=AGAIN_AFTER.get(outcome, 7))

    def tried(self, place_id: str, outcome: str) -> None:
        self.data["places"][place_id] = {"on": self.today.isoformat(), "outcome": outcome}
        self.save()

    def for_a_person(self, place_id: str, our_name: str, reason: str, *, seen_name: str | None = None,
                     url: str | None = None, score: float | None = None) -> None:
        line = {"on": self.today.isoformat(), "place_id": place_id, "our_name": our_name, "seen_name": seen_name,
                "url": url, "reason": reason, "score": score}
        for key in ("our_name", "seen_name", "url"):
            if line[key] and personal(line[key]):
                line[key] = None  # never a phone number or an email address, even here
        self.unsure.append(line)
        if self.unsure_path is None:
            return
        self.unsure_path.parent.mkdir(parents=True, exist_ok=True)
        with open(self.unsure_path, "a", encoding="utf-8") as f:
            f.write(json.dumps(line, ensure_ascii=False) + "\n")

    def save(self) -> None:
        if self.folder is None:
            return
        tmp = self.folder / "state.json.new"
        tmp.write_text(json.dumps(self.data), encoding="utf-8")
        tmp.replace(self.folder / "state.json")

    def close(self) -> None:
        if self._lock is not None:
            self._lock.close()
            self._lock = None
