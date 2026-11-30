"""What a person decides about vendor data: held rating jumps, and queued matches.

Holds: `holds` lists the open ones; `holds accept|reject <id>` settles one. Accepting writes the
held values; rejecting keeps the old ones (the next refresh may hold again).

Queue: the admin console (B21) decides verification_queue rows. `apply-decisions` then does what
the person decided for vendor match candidates: publish as a new place, merge into the place the
person chose (the candidate's match), or drop. Closure signals are only closed here: a person
changes a place's status through the admin console as our own check, never as vendor data.
"""

from __future__ import annotations

from collections import Counter
from datetime import date

import psycopg
from psycopg import errors
from psycopg.types.json import Jsonb

from . import clean, db, importer
from .model import VendorPlace


def list_holds(url: str, source_key: str = "vendor.apify") -> list[dict]:
    with db.connect(url) as conn:
        src = db.get_source(conn, source_key)
        rows = conn.execute(
            """select h.id::text, p.name, h.old_rating::float, h.old_count, h.new_rating::float, h.new_count,
                      h.reasons, h.new_as_of::text, h.created_at::date::text
               from public.vendor_rating_holds h join public.places p on p.id = h.place_id
               where h.source_id = %s and h.state = 'open' order by h.created_at""",
            (src.id,),
        ).fetchall()
    keys = ("id", "place", "old_rating", "old_count", "new_rating", "new_count", "reasons", "as_of", "held_on")
    return [dict(zip(keys, r, strict=True)) for r in rows]


def settle_hold(url: str, hold_id: str, accept: bool, by: str | None = None) -> dict:
    with db.connect(url) as conn, conn.transaction():
        row = conn.execute(
            """select h.place_id, h.source_id, h.new_rating, h.new_count, h.new_spread, h.new_as_of, h.state, s.key
               from public.vendor_rating_holds h join public.sources s on s.id = h.source_id
               where h.id = %s for update of h""",
            (hold_id,),
        ).fetchone()
        if not row:
            raise SystemExit(f"No hold {hold_id}.")
        place_id, source_id, rating, count, spread, as_of, state, key = row
        if state != "open":
            raise SystemExit(f"Hold {hold_id} is already {state}.")
        if accept:
            conn.execute(
                """insert into public.place_ratings_external (place_id, source_id, rating, rating_count, spread, as_of)
                   values (%s, %s, %s, %s, %s, %s)
                   on conflict (place_id, source_id) do update set rating = excluded.rating,
                     rating_count = excluded.rating_count, spread = excluded.spread, as_of = excluded.as_of""",
                (place_id, source_id, rating, count, Jsonb(spread) if spread else None, as_of),
            )
        conn.execute(
            """update public.vendor_rating_holds set state = %s, decided_by = %s, decided_at = now() where id = %s""",
            ("accepted" if accept else "rejected", by, hold_id),
        )
    return {"hold": hold_id, "source": key, "state": "accepted" if accept else "rejected"}


def _place_from_fields(f: dict) -> VendorPlace:
    keep = {k: f[k] for k in VendorPlace.__dataclass_fields__ if k in f and k not in ("excerpts", "reviews_given")}
    keep["fetched_at"] = clean.parse_time(keep.get("fetched_at"))
    return VendorPlace(**keep)


def apply_decisions(url: str, source_key: str = "vendor.apify", market: str = "KE") -> importer.Report:
    rep = importer.Report(mode="decisions")
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.get_source(conn, source_key)
        log = db.RunLog(url, src, "decisions")
        rep.run_id = log.id
        try:
            db.check_can_write(conn, src)
            with conn.transaction(), conn.cursor() as cur:
                cur.execute("select set_config('tonightly.source', %s, true)", (src.key,))
                cur.execute(
                    """select c.id, c.fields, c.match_id::text, q.decision, q.edit_diff
                       from public.candidates c join public.verification_queue q on q.candidate_id = c.id
                       where c.source_id = %s and c.decision = 'queued' and q.state = 'decided'
                       for update of c""",
                    (src.id,),
                )
                rep.counts.update(_apply(cur, src, cur.fetchall(), market, log.id))
        except (db.Stopped, errors.ObjectNotInPrerequisiteState) as e:
            rep.state = "stopped"
            rep.message = str(e).splitlines()[0]
        except Exception as e:
            log.finish("failed", dict(rep.counts), [type(e).__name__])
            raise
        log.finish(rep.state, dict(rep.counts), [rep.message] if rep.message else [])
    return rep


def _apply(cur: psycopg.Cursor, src: db.Source, rows: list, market: str, run_id: str) -> Counter:
    n: Counter = Counter()
    publish: list[VendorPlace] = []
    merging: list[VendorPlace] = []
    merge: dict[str, str] = {}
    outcome: dict[str, str] = {}
    optouts = importer._optouts(cur)
    targets = [r[2] for r in rows if r[2]]
    cur.execute("select id::text, listing_status from public.places where id = any(%s::uuid[])", (targets,))
    listing = dict(cur.fetchall())
    for cid, fields, match_id, decision, edit_diff in rows:
        signal = fields.get("signal")
        if decision == "hold":
            continue
        if signal != "match" or decision == "reject":
            outcome[cid] = "rejected" if decision == "reject" else "merged"
            n[f"{signal}_{decision}"] += 1
            continue
        edits = {k: v for k, v in (edit_diff or {}).items() if k in VendorPlace.__dataclass_fields__}
        p = _place_from_fields({**fields, **edits})
        # Opt-outs and takedowns are checked again before anything is published.
        if importer._opted_out(p, match_id, optouts) or (decision == "merge" and listing.get(match_id) == "removed"):
            outcome[cid] = "rejected"
            n["skipped_opted_out_or_taken_down"] += 1
        elif decision in ("publish", "edit_publish"):
            publish.append(p)
            outcome[cid] = "auto_published"
        elif decision == "merge" and match_id in listing:
            merging.append(p)
            merge[p.vendor_id] = match_id
            outcome[cid] = "merged"
        else:
            n["merge_without_a_place"] += 1
    if publish or merging:
        importer._stage(cur, publish + merging, market)
        created = importer._write_new(cur, src, [p.vendor_id for p in publish])
        n["published"] = len(created)
        n.update(importer._write_matched(cur, src, merge))
        n["merged"] = len(merge)
        placed = {**merge, **created}
        importer._write_place_sources(cur, src, placed, f"decided:{date.today().isoformat()}")
        by_id = {p.vendor_id: p for p in publish + merging}
        cfg = db.config(cur.connection, "vendor.refresh_jump", {})
        n.update(importer.write_ratings(cur, src, [(pid, by_id[v]) for v, pid in placed.items()], run_id, cfg))
    for cid, state in outcome.items():
        cur.execute(
            """update public.candidates set decision = %s,
                      evidence = evidence || jsonb_build_object('applied_at', now(), 'applied_by', 'person')
               where id = %s""",
            (state, cid),
        )
    n["candidates_closed"] = len(outcome)
    return n
