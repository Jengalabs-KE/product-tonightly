"""The purge drill (plan/03 11.5, plan/06 readiness item 6): run on a copy before the beta and
again before public launch. Imports a vendor file, proves the review-text switch hides and deletes
every excerpt, then purges the vendor and proves nothing from it is left and no page broke.

Never on the live database: the drill switches review text on and off for the market and leaves
the vendor source paused and purged. `--on-a-copy` is required.
"""

from __future__ import annotations

import re
import time
from pathlib import Path

from . import db, importer, purge, switches


def run(url: str, file: Path, *, market: str = "KE", source_key: str = "vendor.apify", on_a_copy: bool = False) -> dict:
    name = url.rstrip("/").rsplit("/", 1)[-1].split("?")[0]
    if not on_a_copy or not re.match(r"^(tonightly_b27\w*|\w*_(copy|drill)\w*)$", name):
        raise SystemExit(
            "The drill switches vendor data on, flips the review-text switch and purges the vendor. Run it on a copy: "
            "--on-a-copy, on a database named tonightly_b27*, *_copy* or *_drill*."
        )
    t0 = time.monotonic()
    out: dict = {"file": file.name, "market": market}
    switches.on(url, source_key, "drill on a copy (no founder decision needed for a copy)", reopen_purged=True)
    switches.text_switch(url, market, True)
    rep = importer.run(url, file, "apify-google-maps", market=market, source_key=source_key)
    out["import"] = rep.as_dict()
    with db.connect(url) as conn:
        src = db.get_source(conn, source_key)
        served = conn.execute(
            """select count(*), coalesce(sum(jsonb_array_length(r -> 0 -> 'excerpts')), 0)
               from (select private.place_vendor_ratings(p.id) as r from public.places p
                     where p.source_ids ? %s and p.listing_status = 'live') x where r <> '[]'::jsonb""",
            (src.key,),
        ).fetchone()
        out["served_before_switch"] = {"places_with_google_tile": served[0], "excerpts": int(served[1])}
    off = switches.text_switch(url, market, False)
    with db.connect(url) as conn:
        after = conn.execute(
            """select coalesce(sum(jsonb_array_length(r -> 0 -> 'excerpts')), 0)
               from (select private.place_vendor_ratings(p.id) as r from public.places p
                     where p.source_ids ? %s) x where r <> '[]'::jsonb""",
            (src.key,),
        ).fetchone()[0]
    out["text_switch_off"] = {**off, "excerpts_served_by_api_after": int(after)}
    p = purge.purge(url, source_key, confirm=source_key)
    out["purge"] = p
    text_ok = off["served_right_after"] == 0 and off["stored_after_delete"] == 0 and int(after) == 0
    out["passed"] = bool(rep.state == "done" and text_ok and p["verify"]["passed"] and served[1] > 0)
    out["seconds"] = round(time.monotonic() - t0, 2)
    with db.connect(url) as conn:
        src = db.get_source(conn, source_key)
    log = db.RunLog(url, src, "drill", file_name=file.name)
    log.finish("done" if out["passed"] else "failed", {"passed": out["passed"], "seconds": out["seconds"]})
    return out
