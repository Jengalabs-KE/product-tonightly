"""Reads a delivered vendor file and runs every record through its plug-in.

Accepts what Apify's dataset export gives: a JSON array, JSON lines (one item per line), or an
object with an `items` array. Errors are kept as record numbers and reasons only, never the
record's content (it may hold a reviewer's name).
"""

from __future__ import annotations

import hashlib
import json
from collections import Counter
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from . import clean
from .formats import Plugin, RecordError
from .model import MAX_EXCERPTS, VendorPlace, VendorReviews

MAX_ERRORS_KEPT = 50


@dataclass
class ReadResult:
    file_name: str
    sha256: str
    records: int = 0
    places: list[VendorPlace] = field(default_factory=list)
    reviews: dict[str, VendorReviews] = field(default_factory=dict)
    skipped: Counter = field(default_factory=Counter)
    errors: list[str] = field(default_factory=list)

    def error(self, n: int, reason: str) -> None:
        self.skipped["broken"] += 1
        if len(self.errors) < MAX_ERRORS_KEPT:
            self.errors.append(f"record {n}: {reason}")


def _items(path: Path) -> Iterator[Any]:
    with path.open("rb") as f:
        head = f.read(4096).lstrip()
    if head.startswith(b"{") and not _looks_like_lines(path):
        # One object: either {"items": [...]} or a JSON-lines file holding a single record.
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict) and isinstance(data.get("items"), list):
            yield from data["items"]
        else:
            yield data
        return
    if head.startswith(b"["):
        data = json.loads(path.read_text(encoding="utf-8"))
        if isinstance(data, dict):
            data = data.get("items")
        if not isinstance(data, list):
            raise SystemExit(f'{path.name}: not a list of records (a JSON array, JSON lines or {{"items": [...]}})')
        yield from data
        return
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                try:
                    yield json.loads(line)
                except ValueError:
                    yield ValueError("not valid JSON")


def _looks_like_lines(path: Path) -> bool:
    with path.open(encoding="utf-8") as f:
        first = f.readline().strip()
        second = f.readline().strip()
    if not second:
        return False
    try:
        json.loads(first)
        return True
    except ValueError:
        return False


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def read(path: Path, plugin: Plugin) -> ReadResult:
    if not path.is_file():
        raise SystemExit(
            f"No file at {path}. The founder delivers the vendor file; nothing is fetched from the vendor here."
        )
    res = ReadResult(file_name=path.name, sha256=sha256(path))
    seen: dict[str, int] = {}
    for n, rec in enumerate(_items(path)):
        res.records += 1
        if isinstance(rec, ValueError):
            res.error(n, str(rec))
            continue
        if not isinstance(rec, dict):
            res.error(n, "not an object")
            continue
        try:
            item = plugin.parse(rec)
        except RecordError as e:
            res.error(n, str(e))
            continue
        except (TypeError, ValueError, AttributeError, KeyError) as e:
            res.error(n, f"unreadable ({type(e).__name__})")
            continue
        if item is None:
            res.skipped["empty"] += 1
        elif isinstance(item, VendorPlace):
            if item.vendor_id in seen:
                # Vendors repeat a place when it shows up in two searches: keep the newest copy.
                i = seen[item.vendor_id]
                old = res.places[i]
                if item.fetched_at and (old.fetched_at is None or item.fetched_at > old.fetched_at):
                    res.places[i] = item
                res.skipped["repeated"] += 1
                continue
            seen[item.vendor_id] = len(res.places)
            res.places.append(item)
        else:
            group = res.reviews.setdefault(item.vendor_id, VendorReviews(vendor_id=item.vendor_id))
            group.excerpts.extend(item.excerpts)
            if item.fetched_at and (group.fetched_at is None or item.fetched_at > group.fetched_at):
                group.fetched_at = item.fetched_at
    for group in res.reviews.values():
        group.excerpts = clean.pick_excerpts(group.excerpts)[:MAX_EXCERPTS]
    return res
