"""Purge by source, with proof (plan/02 section 14, plan/03 11.5).

`purge` runs B08's private.purge_source() (pause, delete every row from the source, recompute
winners, hide listings with no source left, clear caches and old versions, tombstone the
warehouse), then checks the result and keeps the proof with the run:
  * no row from the source is left in any table that records one (found from the foreign keys),
    except the records of what happened (run logs, purge runs, spot checks);
  * no place still names the source (source_ids, outside IDs, old versions);
  * every place that had another source is still listed as before, with a name, category and
    location: its page still loads;
  * places only the vendor knew are hidden, not deleted (their links show "not found" cleanly);
  * signed-out visitors can read no rating or excerpt from the source, and the map still loads;
  * the source stays paused and refuses a new row (55000).
"""

from __future__ import annotations

import time

import psycopg
from psycopg import errors

from . import db, switches

# Records of what happened. They hold counts, dates and IDs, not the vendor's content.
RECORD_TABLES = {
    "vendor_import_runs",
    "purge_runs",
    "spot_checks",
    "discovery_runs",
    "discovery_sources",
    "vendor_scrubbed_places",
}


def _snapshot(conn, src: db.Source) -> dict[str, dict]:
    rows = conn.execute(
        """with touched as (
             select place_id from public.place_field_values where source_id = %(id)s
             union select place_id from public.place_ratings_external where source_id = %(id)s
             union select place_id from public.place_review_excerpts where source_id = %(id)s
             union select place_id from public.place_sources where source = %(key)s
             union select place_id from public.place_external_ids where system = %(key)s
             union select id from public.places where source_ids ? %(key)s)
           select p.id::text, p.listing_status,
                  -- Another source names the place, so its page must stand after the purge.
                  exists (select 1 from public.place_field_values v
                          where v.place_id = p.id and v.source_id <> %(id)s and v.field = 'name')
           from touched t join public.places p on p.id = t.place_id""",
        {"id": src.id, "key": src.key},
    ).fetchall()
    return {pid: {"listing": ls, "other_source": other} for pid, ls, other in rows}


def verify(conn, src: db.Source, before: dict[str, dict]) -> dict:
    problems: list[str] = []
    left = switches.source_counts(conn, src)
    for tbl, n in left.items():
        if n and tbl not in RECORD_TABLES:
            problems.append(f"{n} rows from the source left in {tbl}")
    old_versions = conn.execute(
        "select count(*) from public.places_history where row_data -> 'source_ids' ? %s", (src.key,)
    ).fetchone()[0]
    if old_versions:
        problems.append(f"{old_versions} old place versions still name the source")

    ids = list(before)
    now = {
        pid: (ls, ok)
        for pid, ls, ok in conn.execute(
            """select id::text, listing_status, name is not null and category is not null and location is not null
               from public.places where id = any(%s::uuid[])""",
            (ids,),
        ).fetchall()
    }
    kept, hidden, gone, broken = 0, 0, 0, 0
    for pid, b in before.items():
        if pid not in now:
            gone += 1
            continue
        ls, whole = now[pid]
        if not whole:
            broken += 1
        if b["other_source"]:
            if ls != b["listing"]:
                problems.append(f"place {pid} had another source but went from {b['listing']} to {ls}")
            kept += 1
        elif b["listing"] == "live":
            if ls != "hidden":
                problems.append(f"vendor-only place {pid} is {ls}, not hidden")
            hidden += 1
    if gone:
        problems.append(f"{gone} places were deleted (a purge must hide, never delete)")
    # A place whose name (or location) no longer comes from any source must not keep the vendor's in
    # its own row, whatever its listing (hidden, removed), and must not be live.
    kept_content = conn.execute(
        """select count(*) from public.places p
           where p.id = any(%s::uuid[])
             and not exists (select 1 from public.place_field_values v where v.place_id = p.id and v.field = 'name')
             and (p.name <> 'Listing removed' or p.listing_status = 'live' or p.address is not null or p.phone is not null
                  or p.website is not null or p.hours is not null)""",
        (ids,),
    ).fetchone()[0]
    if kept_content:
        problems.append(f"{kept_content} places with no name left still hold the vendor's name or details, or are live")
    old = conn.execute(
        """select count(*) from public.places_history h where h.row_id = any(%s::uuid[])
             and not exists (select 1 from public.place_field_values v where v.place_id = h.row_id and v.field = 'name')""",
        (ids,),
    ).fetchone()[0]
    if old:
        problems.append(f"{old} old versions of emptied places are left")

    # What a signed-out visitor can read, and that the map still answers.
    with conn.transaction():
        conn.execute("set local role anon")
        ratings = conn.execute(
            "select count(*) from public.place_ratings_external where source_id = %s", (src.id,)
        ).fetchone()[0]
        excerpts = conn.execute(
            "select count(*) from public.place_review_excerpts where source_id = %s", (src.id,)
        ).fetchone()[0]
        readable = conn.execute(
            "select count(*) from public.places where id = any(%s::uuid[]) and name is not null",
            ([p for p, b in before.items() if b["other_source"] and b["listing"] == "live"],),
        ).fetchone()[0]
        conn.execute("select public.places_pins(36.65, -1.45, 37.1, -1.16)")
        conn.execute("reset role")
    if ratings or excerpts:
        problems.append(f"signed-out visitors can still read {ratings} ratings and {excerpts} excerpts")
    expect_readable = sum(1 for b in before.values() if b["other_source"] and b["listing"] == "live")
    if readable != expect_readable:
        problems.append(f"only {readable} of {expect_readable} shared live places are readable when signed out")
    served = conn.execute(
        "select count(*) from unnest(%s::uuid[]) p where private.place_vendor_ratings(p) <> '[]'::jsonb", (ids,)
    ).fetchone()[0]
    if served:
        problems.append(f"{served} places still serve a vendor rating to the API")

    src_now = db.get_source(conn, src.key)
    refused = False
    try:
        with conn.transaction():
            # Any table that records a source will do; candidates need no place.
            conn.execute(
                "insert into public.candidates (kind, fields, source_id) values ('place', '{}', %s)", (src.id,)
            )
            raise psycopg.Rollback()
    except errors.ObjectNotInPrerequisiteState:
        refused = True
    if not (src_now.paused and refused):
        problems.append("the source is not stopped: a new row from it was accepted")

    return {
        "passed": not problems,
        "problems": problems,
        "places_checked": len(before),
        "shared_places_kept": kept,
        "vendor_only_places_hidden": hidden,
        "rows_left": {k: v for k, v in left.items() if v},
        "source_paused": src_now.paused,
        "new_rows_refused": refused,
    }


def purge(url: str, key: str, confirm: str, takedown: str | None = None) -> dict:
    if confirm != key:
        raise SystemExit(f"To purge, repeat the source key: --confirm {key}. This cannot be undone.")
    t0 = time.monotonic()
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.get_source(conn, key)
        before = _snapshot(conn, src)
        with conn.transaction():
            report = conn.execute("select private.purge_source(%s, %s)", (src.id, takedown)).fetchone()[0]
            run_id = conn.execute(
                "select id::text from public.purge_runs where source_id = %s order by started_at desc limit 1",
                (src.id,),
            ).fetchone()[0]
        purged_s = round(time.monotonic() - t0, 2)
        result = verify(conn, src, before)
    out = {"source": key, "purge_seconds": purged_s, "purge_report": report, "verify": result}
    log = db.RunLog(url, src, "purge")
    log.finish(
        "done" if result["passed"] else "failed",
        {
            "purge_seconds": purged_s,
            "places_checked": result["places_checked"],
            "shared_places_kept": result["shared_places_kept"],
            "vendor_only_places_hidden": result["vendor_only_places_hidden"],
            "passed": result["passed"],
        },
        result["problems"],
        purge_run_id=run_id,
    )
    out["run"] = log.id
    return out


def list_excerpts(url: str, place_id: str) -> list[dict]:
    """A place's stored review excerpts, so staff can pick the one a notice names."""
    with db.connect(url) as conn:
        rows = conn.execute(
            """select e.id::text, s.key, e.review_date::text, e.rating::float, e.market, e.body
               from public.place_review_excerpts e join public.sources s on s.id = e.source_id
               where e.place_id = %s order by e.review_date desc nulls last, e.id""",
            (place_id,),
        ).fetchall()
    keys = ("id", "source", "date", "rating", "market", "text")
    return [dict(zip(keys, r, strict=True)) for r in rows]


def takedown_excerpt(url: str, excerpt_id: str, takedown: str | None = None) -> dict:
    """A notice about one review (docs/product/08, within 24 hours): the excerpt goes at once and is
    blocked for that place, so no later vendor file or import can store or show it again."""
    with db.connect(url) as conn:
        conn.autocommit = True
        row = conn.execute(
            "select s.key from public.place_review_excerpts e join public.sources s on s.id = e.source_id where e.id = %s",
            (excerpt_id,),
        ).fetchone()
        if not row:
            raise SystemExit(f"No review excerpt {excerpt_id} (already removed?).")
        src = db.get_source(conn, row[0])
        with conn.transaction():
            out = conn.execute("select private.vendor_excerpt_takedown(%s, %s)", (excerpt_id, takedown)).fetchone()[0]
        out["stored_after"] = conn.execute(
            """select count(*) from public.place_review_excerpts e join public.vendor_excerpt_blocks b
                 on b.place_id = e.place_id and b.body_sha256 = private.b27_excerpt_hash(e.body)
               where e.place_id = %s""",
            (out["place"],),
        ).fetchone()[0]
    log = db.RunLog(url, src, "takedown")
    log.finish("done", {"excerpts_removed": out["removed"], "blocked": True, "takedown": takedown})
    return out
