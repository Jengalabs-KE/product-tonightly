"""The lake: Parquet files in one folder (object storage in staging and production, mounted or synced).

    landing/<table>/<time>-<kind>.parquet  every exported version, as it left the database (names sort by time)
    state/watermarks.json             per table: where the next export starts, and the newest `_changed_at` taken
    state/tombstones.parquet          every deletion the warehouse has applied (pseudonymous IDs only)
    state/agg_interaction_daily.parquet  daily totals of tracked events older than 24 months
    model/<name>.parquet              dimensions, facts and marts, rebuilt from landing every night
    audit/checkpoints/<run>.parquet   daily copies of the audit chain heads
    audit/anchors/<run>.parquet       copies of the audit anchors
    runs/<run>.json                   what each run did, its row counts and its checks
    scorecard/index.html              the Monday page
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path


@dataclass
class Lake:
    root: Path

    @classmethod
    def from_env(cls) -> Lake:
        return cls(Path(os.environ.get("WAREHOUSE_LAKE", Path(__file__).resolve().parents[1] / "lake")))

    def path(self, *parts: str) -> Path:
        p = self.root.joinpath(*parts)
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    def landing_dir(self, table: str) -> Path:
        d = self.root / "landing" / table
        d.mkdir(parents=True, exist_ok=True)
        return d

    def landing_files(self, table: str) -> list[Path]:
        d = self.root / "landing" / table
        return sorted(d.glob("*.parquet")) if d.exists() else []

    def landing_glob(self, table: str) -> str:
        return str(self.root / "landing" / table / "*.parquet")

    def model_file(self, name: str) -> Path:
        return self.path("model", f"{name}.parquet")

    def model_files(self) -> list[Path]:
        d = self.root / "model"
        return sorted(d.glob("*.parquet")) if d.exists() else []

    def all_parquet(self) -> list[Path]:
        return sorted(self.root.rglob("*.parquet")) if self.root.exists() else []

    # Watermarks ----------------------------------------------------------------------------------------
    def watermarks(self) -> dict[str, str]:
        p = self.root / "state" / "watermarks.json"
        return json.loads(p.read_text()) if p.exists() else {}

    def save_watermarks(self, wm: dict[str, str]) -> None:
        p = self.path("state", "watermarks.json")
        tmp = p.with_suffix(".tmp")
        tmp.write_text(json.dumps(wm, indent=2, sort_keys=True))
        tmp.replace(p)

    # Run reports -------------------------------------------------------------------------------------
    def save_run(self, run_id: str, report: dict) -> Path:
        p = self.path("runs", f"{run_id}.json")
        p.write_text(json.dumps(report, indent=2, default=str))
        return p


def new_run_id(kind: str, now: datetime | None = None) -> str:
    t = (now or datetime.now(UTC)).astimezone(UTC)
    return f"{kind}-{t.strftime('%Y%m%dT%H%M%S')}-{os.getpid()}"
