"""OpenStreetMap from a Geofabrik extract: download the Kenya file once, cut it to an area's box, and
hand the venues to the same `osm.shape` rules the Overpass reader uses.

Download (https://download.geofabrik.de/africa/kenya.html, no account, rebuilt daily, about 336 MB):
- robots.txt is read at run time first; a refusal stops the source before anything is fetched.
- the published `.md5` is read, and a file we already hold with that checksum is not fetched again;
  otherwise the request carries If-Modified-Since, so an unchanged file answers 304.
- a downloaded file whose checksum differs from the published one is thrown away and nothing loads.
- one download per run, back-off on 429 and 5xx (see polite.py).

As of 8 Dec 2026 Geofabrik's robots.txt disallows `*.osm.pbf` and `*.md5`, so the automatic download
is switched off in config/open-data.json and the robots check would refuse it anyway. The reader works
on a file a person saved (`--osm-input kenya-latest.osm.pbf`).

Reading uses pyosmium (BSD-2-Clause). Only the element type, ID, point and tags are kept: Geofabrik's
public files hold no user names, user IDs or changeset IDs, and we never read them if a file has them.
Nodes keep their point; ways get the centre of their bounding box (as Overpass `out center` gives).
Relations are not read (their centre needs every member's geometry).
"""

from __future__ import annotations

import hashlib
import json
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from . import polite
from .areas import BBox
from .osm import classify_tags

CONFIG_PATH = Path(__file__).resolve().parent.parent / "config" / "open-data.json"
KENYA_URL = "https://download.geofabrik.de/africa/kenya-latest.osm.pbf"
CHUNK = 1 << 20
_MD5_RE = re.compile(r"^[0-9a-f]{32}$")


def config(path: Path = CONFIG_PATH) -> dict[str, Any]:
    return json.loads(Path(path).read_text())


class ChecksumMismatch(ValueError):
    """The downloaded file does not match the published checksum. It was deleted; nothing loads."""


class DownloadOff(RuntimeError):
    """The automatic download is switched off in config/open-data.json. Nothing was requested."""


@dataclass(frozen=True)
class Extract:
    path: Path
    md5: str
    fetched_at: str  # when the file we hold was downloaded (UTC, ISO 8601)
    downloaded: bool  # False: the file we held was still current, nothing was fetched


def _meta_path(path: Path) -> Path:
    return path.with_name(path.name + ".meta.json")


def _read_meta(path: Path) -> dict[str, str]:
    meta = _meta_path(path)
    return json.loads(meta.read_text()) if meta.exists() and path.exists() else {}


def file_md5(path: Path) -> str:
    h = hashlib.md5()  # noqa: S324 (Geofabrik publishes MD5; this is an integrity check, not security)
    with Path(path).open("rb") as fh:
        for chunk in iter(lambda: fh.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def published_md5(url: str, *, http: polite.Http, sleep: polite.Sleep) -> str:
    with polite.fetch(url + ".md5", http=http, sleep=sleep) as res:
        text = res.read(4096).decode("ascii", "replace").strip()
    value = text.split()[0].lower() if text else ""
    if not _MD5_RE.match(value):
        raise ChecksumMismatch(f"{url}.md5 does not hold an MD5 checksum")
    return value


def download(url: str, folder: Path, *, http: polite.Http = urllib.request.urlopen,
             sleep: polite.Sleep = time.sleep, now: str | None = None) -> Extract:
    """Make sure `folder` holds the current file, downloading it only if it changed."""
    path = Path(folder) / url.rsplit("/", 1)[-1]
    polite.check_robots(url, http=http, sleep=sleep)
    polite.check_robots(url + ".md5", http=http, sleep=sleep)
    expected = published_md5(url, http=http, sleep=sleep)
    meta = _read_meta(path)
    if meta.get("md5") == expected:
        return Extract(path, expected, meta.get("fetched_at", ""), downloaded=False)

    headers = {"If-Modified-Since": meta["last_modified"]} if meta.get("last_modified") else {}
    try:
        res = polite.fetch(url, headers=headers, http=http, sleep=sleep)
    except urllib.error.HTTPError as exc:
        if exc.code == 304 and meta.get("md5"):
            # Not modified since our copy. Keep it only if it still matches the checksum we stored.
            if file_md5(path) != meta["md5"]:
                raise ChecksumMismatch(f"{path.name} on disk no longer matches its stored checksum") from exc
            return Extract(path, meta["md5"], meta.get("fetched_at", ""), downloaded=False)
        raise

    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    h = hashlib.md5()  # noqa: S324 (integrity check against the published MD5)
    with res, tmp.open("wb") as out:
        last_modified = res.headers.get("Last-Modified", "") if getattr(res, "headers", None) else ""
        for chunk in iter(lambda: res.read(CHUNK), b""):
            h.update(chunk)
            out.write(chunk)
    got = h.hexdigest()
    if got != expected:
        tmp.unlink(missing_ok=True)
        raise ChecksumMismatch(f"{path.name}: checksum {got} is not the published {expected}; nothing was loaded")
    tmp.replace(path)
    fetched_at = now or time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    _meta_path(path).write_text(json.dumps(
        {"url": url, "md5": got, "last_modified": last_modified, "fetched_at": fetched_at}))
    return Extract(path, got, fetched_at, downloaded=True)


# Reading ----------------------------------------------------------------------------------------


def _version(path: Path) -> str:
    import osmium

    header = osmium.io.Reader(str(path), osmium.osm.osm_entity_bits.NOTHING).header()
    stamp = header.get("osmosis_replication_timestamp") or header.get("timestamp")
    if stamp:
        return stamp
    meta = _read_meta(path)
    return f"md5:{meta['md5'][:12]}" if meta.get("md5") else "local-file"


def read_elements(path: Path, bbox: BBox) -> tuple[list[dict], str]:
    """Named going-out venues inside the box, as Overpass-style elements, and the extract's version.
    Only type, ID, point and tags are copied out of the file."""
    import osmium

    path = Path(path)
    elements: list[dict] = []
    fp = osmium.FileProcessor(str(path)).with_locations().with_filter(osmium.filter.KeyFilter("name"))
    for obj in fp:
        if obj.is_relation():
            continue
        tags = {t.k: t.v for t in obj.tags}
        if classify_tags(tags) is None:
            continue
        if obj.is_node():
            if not obj.location.valid():
                continue
            lng, lat = obj.location.lon, obj.location.lat
            if bbox.contains(lng, lat):
                elements.append({"type": "node", "id": obj.id, "lat": lat, "lon": lng, "tags": tags})
            continue
        pts = [(n.location.lon, n.location.lat) for n in obj.nodes if n.location.valid()]
        if not pts:
            continue  # no member node in the file: no centre, so it is dropped (as Overpass does)
        lngs, lats = [p[0] for p in pts], [p[1] for p in pts]
        centre = {"lat": round((min(lats) + max(lats)) / 2, 7), "lon": round((min(lngs) + max(lngs)) / 2, 7)}
        if bbox.contains(centre["lon"], centre["lat"]):
            elements.append({"type": "way", "id": obj.id, "center": centre, "tags": tags})
    return elements, _version(path)
