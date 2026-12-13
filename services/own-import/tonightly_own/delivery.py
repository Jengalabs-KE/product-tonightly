"""Reading one delivery: a folder with `manifest.json` and `data.jsonl` (plan/20 sections 2.1, 4.1, 4.2).

Steps 1, 3 and 4 of a run happen here, before any database is touched:
  * the manifest is checked (fields, kind and format agree, hash and line count match);
  * each line goes through the format's plug-in (allow-listed keys only);
  * each record is validated; a broken record is skipped and counted by record number and reason,
    never by content.
A whole file is refused (`Refused`) when the manifest is wrong, more than 5% of records are broken,
or a trend line carries a personal-data key with a value in it.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from datetime import UTC, date, datetime
from pathlib import Path

from . import formats
from .model import KINDS, PLATFORMS, Batch, OwnEvent, OwnPlace, OwnReview, OwnTrend
from .shared import clean

MANIFEST = "manifest.json"
DATA = "data.jsonl"
MAX_BROKEN_SHARE = 0.05
MANIFEST_FIELDS = (
    "source_key",
    "kind",
    "format",
    "platform",
    "market",
    "collected_from",
    "collected_to",
    "records",
    "data_sha256",
    "tool",
)
REQUIRED = MANIFEST_FIELDS[:-1]


class Refused(Exception):
    """The whole delivery is refused; nothing from it is kept. `code` is a short reason for the log."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class Manifest:
    source_key: str
    kind: str
    format: str
    platform: str
    market: str
    collected_from: date
    collected_to: date
    records: int
    data_sha256: str
    tool: str | None = None


@dataclass
class Delivery:
    folder: Path
    manifest: Manifest
    sha256: str
    batch: Batch
    records: int = 0
    skipped: Counter = field(default_factory=Counter)
    errors: list[str] = field(default_factory=list)


def _date(m: dict, key: str) -> date:
    v = m.get(key)
    if not isinstance(v, str):
        raise Refused("manifest", f"manifest {key} is not a date")
    try:
        return date.fromisoformat(v[:10])
    except ValueError:
        raise Refused("manifest", f"manifest {key} is not a date") from None


def read_manifest(folder: Path) -> Manifest:
    path = folder / MANIFEST
    if not path.is_file():
        raise Refused("manifest", "no manifest.json in the delivery")
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError):
        raise Refused("manifest", "manifest.json is not JSON") from None
    if not isinstance(raw, dict):
        raise Refused("manifest", "manifest.json is not an object")
    m = {k: raw[k] for k in MANIFEST_FIELDS if k in raw}  # the allow-list applies here too
    missing = [k for k in REQUIRED if k not in m]
    if missing:
        raise Refused("manifest", f"manifest lacks {', '.join(missing)}")
    if m["kind"] not in KINDS:
        raise Refused("manifest", "manifest kind is not places, reviews, events or trends")
    if m["platform"] not in PLATFORMS:
        raise Refused("manifest", "manifest platform is not a known platform")
    try:
        plugin = formats.get(m["format"])
    except ValueError as e:
        raise Refused("manifest", f"manifest format: {e}") from None
    if plugin.kind != m["kind"]:
        raise Refused("manifest", "manifest format does not match its kind")
    if not isinstance(m["source_key"], str) or not re.fullmatch(r"own\.[a-z0-9_]+\.[a-z0-9_.-]+", m["source_key"]):
        raise Refused("manifest", "manifest source_key is not own.<platform>.<tool>")
    if m["source_key"].split(".")[1] != m["platform"]:
        raise Refused("manifest", "manifest source_key names another platform")
    if not isinstance(m["market"], str) or not re.fullmatch(r"[A-Z]{2}", m["market"]):
        raise Refused("manifest", "manifest market is not a country code")
    n = m["records"]
    if isinstance(n, bool) or not isinstance(n, int) or n < 0:
        raise Refused("manifest", "manifest records is not a count")
    if not isinstance(m["data_sha256"], str) or not re.fullmatch(r"[0-9a-f]{64}", m["data_sha256"]):
        raise Refused("manifest", "manifest data_sha256 is not a SHA-256")
    start, end = _date(m, "collected_from"), _date(m, "collected_to")
    if end < start:
        raise Refused("manifest", "manifest collected_to is before collected_from")
    tool = m.get("tool")
    return Manifest(
        source_key=m["source_key"],
        kind=m["kind"],
        format=m["format"],
        platform=m["platform"],
        market=m["market"],
        collected_from=start,
        collected_to=end,
        records=n,
        data_sha256=m["data_sha256"],
        tool=clean.text(tool, 100) if isinstance(tool, str) else None,
    )


def read(folder: Path, *, now: datetime | None = None) -> Delivery:
    """Reads and checks one delivery folder. Raises `Refused` for a whole-file failure."""
    folder = Path(folder)
    man = read_manifest(folder)
    data_path = folder / DATA
    if not data_path.is_file():
        raise Refused("manifest", "no data.jsonl in the delivery")
    data = data_path.read_bytes()
    sha = hashlib.sha256(data).hexdigest()
    if sha != man.data_sha256:
        raise Refused("hash", "data.jsonl does not match the manifest's data_sha256")
    lines = data.decode("utf-8", errors="replace").splitlines()
    while lines and not lines[-1].strip():
        lines.pop()
    if len(lines) != man.records:
        raise Refused("count", "data.jsonl line count does not match the manifest's records")

    plugin = formats.get(man.format)
    out = Delivery(folder=folder, manifest=man, sha256=sha, batch=Batch(), records=len(lines))
    seen: set[tuple] = set()
    reviews: dict[str, list] = {}
    earliest = datetime.combine(man.collected_from, datetime.min.time(), tzinfo=UTC)
    for i, line in enumerate(lines, start=1):
        try:
            rec = json.loads(line)
        except ValueError:
            _broken(out, i, "not JSON")
            continue
        if not isinstance(rec, dict):
            _broken(out, i, "not an object")
            continue
        try:
            item = plugin.read(rec)
        except formats.TripwireError as e:
            raise Refused("personal_data", f"record {i}: {e}; the whole file is refused") from None
        except formats.RecordError as e:
            _broken(out, i, str(e))
            continue
        if hasattr(item, "fetched_at") and item.fetched_at < earliest:
            _broken(out, i, "fetched_at is before collected_from")
            continue
        if isinstance(item, OwnTrend) and item.family != man.platform:
            _broken(out, i, "family is not the delivery's platform")
            continue
        key = _key(item)
        if key in seen and not isinstance(item, OwnReview):
            _broken(out, i, "duplicate key")
            continue
        seen.add(key)
        if isinstance(item, OwnPlace):
            out.batch.places.append(item)
        elif isinstance(item, OwnReview):
            reviews.setdefault(item.external_id, []).append(item.excerpt)
            t = out.batch.review_times.get(item.external_id)
            out.batch.review_times[item.external_id] = max(t, item.fetched_at) if t else item.fetched_at
        elif isinstance(item, OwnEvent):
            out.batch.events.append(item)
        elif isinstance(item, OwnTrend):
            out.batch.trends.append(item)
    out.batch.reviews = {k: clean.pick_excerpts(v) for k, v in reviews.items()}
    broken = sum(out.skipped.values())
    if lines and broken / len(lines) > MAX_BROKEN_SHARE:
        raise Refused(
            "broken_share",
            f"{broken} of {len(lines)} records are broken (over 5%): likely the wrong format; nothing kept",
        )
    return out


def _broken(out: Delivery, n: int, reason: str) -> None:
    out.skipped[reason] += 1
    if len(out.errors) < 200:
        out.errors.append(f"record {n}: {reason}")


def _key(item: object) -> tuple:
    if isinstance(item, OwnTrend):
        return ("trend", item.item_kind, item.item_external_id, item.item_id, item.channel, item.day)
    return (type(item).__name__, getattr(item, "external_id", None))
