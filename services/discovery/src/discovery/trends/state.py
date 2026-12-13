"""The job's state folder (default `var/trends/<city>/`, outside git).

    halt.json      written at the first challenge; every later run refuses while it is there.
                   Only `discovery trends resume --reviewer <id>` removes it. No timer does.
    kill           a kill file: while it exists the job makes no request (`discovery trends kill`).
    alert.json     the last challenge alert, small, for the Mac orchestrator to pick up.
    pace.json      requests counted today (local day) and the time of the last request. It survives
                   restarts: the daily cap holds across runs.
    run.lock       one run at a time.
    trends.log     what each run did (counts and our own target names; no poster data).
    halts.log      who cleared each halt and when.
"""

from __future__ import annotations

import fcntl
import json
import os
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import Any, Iterator


def _write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w") as f:
        json.dump(data, f, indent=2, sort_keys=True)
        f.write("\n")
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


@dataclass
class StateDir:
    root: Path

    @property
    def halt_path(self) -> Path:
        return self.root / "halt.json"

    @property
    def kill_path(self) -> Path:
        return self.root / "kill"

    @property
    def alert_path(self) -> Path:
        return self.root / "alert.json"

    @property
    def pace_path(self) -> Path:
        return self.root / "pace.json"

    @property
    def lock_path(self) -> Path:
        return self.root / "run.lock"

    @property
    def log_path(self) -> Path:
        return self.root / "trends.log"

    @property
    def alert_log_path(self) -> Path:
        return self.root / "alerts.log"

    # ------------------------------------------------------------ halt and kill

    def halted(self) -> dict[str, Any] | None:
        """The halt record, or None. A halt file that cannot be read still counts as a halt."""
        if not self.halt_path.exists():
            return None
        try:
            return json.loads(self.halt_path.read_text())
        except (OSError, ValueError):
            return {"kind": "unreadable halt file"}

    def write_halt(self, record: dict[str, Any]) -> None:
        _write_json(self.halt_path, record)

    def clear_halt(self, reviewer: str, now: datetime) -> dict[str, Any] | None:
        rec = self.halted()
        if rec is None:
            return None
        self.root.mkdir(parents=True, exist_ok=True)
        with open(self.root / "halts.log", "a") as f:
            f.write(json.dumps({"cleared_at": now.isoformat(), "reviewer": reviewer, "halt": rec}, sort_keys=True) + "\n")
        self.halt_path.unlink()
        return rec

    def killed(self) -> bool:
        return self.kill_path.exists()

    def set_kill(self, on: bool, now: datetime, by: str = "ops") -> None:
        if on:
            self.root.mkdir(parents=True, exist_ok=True)
            self.kill_path.write_text(json.dumps({"at": now.isoformat(), "by": by}) + "\n")
        elif self.kill_path.exists():
            self.kill_path.unlink()

    def write_alert(self, record: dict[str, Any]) -> None:
        _write_json(self.alert_path, record)

    # ------------------------------------------------------------ the daily count

    def pace(self, today: date) -> dict[str, Any]:
        """{"day", "requests", "last_request_at"}; a new local day starts at 0 requests."""
        try:
            data = json.loads(self.pace_path.read_text())
        except (OSError, ValueError):
            data = {}
        if data.get("day") != today.isoformat():
            return {"day": today.isoformat(), "requests": 0, "last_request_at": data.get("last_request_at")}
        return {"day": data["day"], "requests": int(data.get("requests", 0)), "last_request_at": data.get("last_request_at")}

    def count_request(self, today: date, at: datetime) -> int:
        """Count one request before it is sent (a crash still counts it). Returns today's count."""
        p = self.pace(today)
        p["requests"] += 1
        p["last_request_at"] = at.isoformat()
        _write_json(self.pace_path, p)
        return p["requests"]

    # ------------------------------------------------------------ log

    def log(self, now: datetime, line: str) -> None:
        self.root.mkdir(parents=True, exist_ok=True)
        with open(self.log_path, "a") as f:
            f.write(f"{now.isoformat()} {line}\n")

    @contextmanager
    def run_lock(self) -> Iterator[bool]:
        """True when this run holds the lock; False when another run is going."""
        self.root.mkdir(parents=True, exist_ok=True)
        fd = os.open(self.lock_path, os.O_RDWR | os.O_CREAT, 0o600)
        try:
            try:
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError:
                yield False
                return
            try:
                yield True
            finally:
                fcntl.flock(fd, fcntl.LOCK_UN)
        finally:
            os.close(fd)
