"""The takedown drill (plan/20 section 7.4), for plan/19 row 2.13. On a copy of the database only.

Imports a delivery, takes down one excerpt, one place, one trend item and one event, purges the
whole source, checks every table it wrote is empty of it, reopens the source and imports the same
delivery again: nothing taken down may come back. Prints the time from start to last check.
"""

from __future__ import annotations

import shutil
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit

from . import delivery as dlv
from . import importer, ops
from .pgstore import PgStore, connect, load_source

CHECKS = {
    "place_field_values": "select count(*) from public.place_field_values where source_id = %(id)s",
    "place_sources": "select count(*) from public.place_sources where source = %(key)s",
    "place_external_ids": "select count(*) from public.place_external_ids where system = %(key)s",
    "place_ratings_external": "select count(*) from public.place_ratings_external where source_id = %(id)s",
    "place_review_excerpts": "select count(*) from public.place_review_excerpts where source_id = %(id)s",
    "vendor_rating_holds": "select count(*) from public.vendor_rating_holds where source_id = %(id)s",
    "candidates": "select count(*) from public.candidates where source_id = %(id)s",
    "event_sources": "select count(*) from public.event_sources where source_id = %(id)s",
    "discovery_item_sources": "select count(*) from public.discovery_item_sources where source_id = 'own:' || %(key)s",
    "buzz_observations": "select count(*) from ranking.buzz_observations where source_id = %(id)s",
}


def _db_name(url: str) -> str:
    return urlsplit(url).path.rsplit("/", 1)[-1]


def run(url: str, folder: Path, by: str) -> dict:
    name = _db_name(url)
    if not ("copy" in name or name.startswith(("tonightly_b27", "tonightly_own"))):
        raise ops.OpError("The drill runs only on a copy (a database whose name holds 'copy', or a test database).")
    t0 = time.monotonic()
    man = dlv.read_manifest(folder)
    key = man.source_key
    work = Path(tempfile.mkdtemp(prefix="own-drill-"))
    try:
        inbox = work / "inbox"
        inbox.mkdir()
        first = inbox / folder.name
        shutil.copytree(folder, first)
        store = PgStore(url)
        try:
            rep = importer.run(store, first)
        finally:
            store.close()
        out: dict = {"import": rep.as_dict()}
        with connect(url) as conn:
            src = load_source(conn, key)
            if src is None:
                raise ops.OpError(f"No source {key!r} after the import.")
            pick = {
                "excerpt": "select id::text from public.place_review_excerpts where source_id = %(id)s limit 1",
                "place": "select place_id::text from public.place_field_values where source_id = %(id)s limit 1",
                "trend": "select item_id::text from ranking.buzz_observations where source_id = %(id)s limit 1",
                "event": "select event_id::text from public.event_sources where source_id = %(id)s limit 1",
            }
            targets = {k: (conn.execute(q, {"id": src.id}).fetchone() or [None])[0] for k, q in pick.items()}
        out["takedowns"] = {}
        for kind, target in targets.items():
            if target:
                out["takedowns"][kind] = ops.takedown(url, key, kind, target, by)
        out["purge"] = ops.purge(url, key, key, by, "takedown drill on a database copy", inbox=inbox)
        with connect(url) as conn:
            left = {t: conn.execute(q, {"id": src.id, "key": key}).fetchone()[0] for t, q in CHECKS.items()}
        out["left_after_purge"] = left
        out["inbox_empty"] = not any(inbox.iterdir())
        ops.switch_on(url, key, by, "takedown drill: reopen to re-import", reopen_purged=True)
        second = inbox / (folder.name + "-again")
        shutil.copytree(folder, second)
        store = PgStore(url)
        try:
            again = importer.run(store, second)
        finally:
            store.close()
        out["reimport"] = again.as_dict()
        with connect(url) as conn:
            back = {}
            for kind, target in targets.items():
                if not target or kind == "excerpt":
                    continue
                col = {
                    "place": ("place_field_values", "place_id"),
                    "event": ("event_sources", "event_id"),
                    "trend": ("ranking.buzz_observations", "item_id"),
                }[kind]
                tbl = col[0] if "." in col[0] else "public." + col[0]
                back[kind] = conn.execute(
                    f"select count(*) from {tbl} where source_id = %s and {col[1]} = %s", (src.id, target)
                ).fetchone()[0]
        out["taken_down_back_after_reimport"] = back
        out["passed"] = all(v == 0 for v in left.values()) and all(v == 0 for v in back.values())
        ops.switch_off(url, key, by, "takedown drill finished")
    finally:
        shutil.rmtree(work, ignore_errors=True)
    out["seconds"] = round(time.monotonic() - t0, 1)
    return out
