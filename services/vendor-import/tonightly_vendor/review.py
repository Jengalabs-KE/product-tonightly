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
            """select h.place_id, h.source_id, h.new_rating, h.new_count, h.new_spread, h.new_as_of, h.state, s.key,
                      (select r.as_of from public.place_ratings_external r
                        where r.place_id = h.place_id and r.source_id = h.source_id)
               from public.vendor_rating_holds h join public.sources s on s.id = h.source_id
               where h.id = %s for update of h""",
            (hold_id,),
        ).fetchone()
        if not row:
            raise SystemExit(f"No hold {hold_id}.")
        place_id, source_id, rating, count, spread, as_of, state, key, current_as_of = row
        if state != "open":
            raise SystemExit(f"Hold {hold_id} is already {state}.")
        if accept:
            # Writing a vendor rating: the same checks as an import (switches, Google key, opt-outs,
            # takedowns, the market switch), one run per source at a time.
            src = db.get_source(conn, key)
            db.check_can_write(conn, src)
            with conn.cursor() as cur:
                db.lock_source(cur, src)
                n: Counter = Counter()
                if not importer.screen_known(cur, src, {"hold": str(place_id)}, {}, n):
                    raise SystemExit(f"Hold {hold_id} cannot be accepted: {', '.join(sorted(n))}. Reject it.")
            if current_as_of and as_of < current_as_of:
                raise SystemExit(
                    f"Hold {hold_id} is older ({as_of}) than the rating shown ({current_as_of}); reject it."
                )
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
    """After the admin console (B21) decided a vendor match: B21 published the place or merged the
    vendor's values into the chosen place. This adds what only the importer has: the vendor's place
    ID (so the next file matches it and a purge reaches it), the credit, and the rating."""
    rep = importer.Report(mode="decisions")
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.get_source(conn, source_key)
        log = db.RunLog(url, src, "decisions")
        rep.run_id = log.id
        try:
            db.check_can_write(conn, src)
            with conn.transaction(), conn.cursor() as cur:
                db.lock_source(cur, src)
                cur.execute("select set_config('tonightly.source', %s, true)", (src.key,))
                cur.execute(
                    """select c.id, c.fields, c.match_id::text, q.decision,
                              (select a.detail -> 'published' ->> 'id' from public.audit_log a
                                where a.action = 'admin.queue.decide' and a.target_table = 'verification_queue'
                                  and a.target_id = q.id::text order by a.seq desc limit 1)
                       from public.candidates c join public.verification_queue q on q.candidate_id = c.id
                       where c.source_id = %s and c.kind = 'place' and q.state = 'decided'
                         and not (c.evidence ? 'b27_attached')
                       for update of c""",
                    (src.id,),
                )
                rep.counts.update(_attach(cur, src, cur.fetchall(), market, log.id))
        except (db.Stopped, errors.ObjectNotInPrerequisiteState) as e:
            rep.state = "stopped"
            rep.message = str(e).splitlines()[0]
        except BaseException as e:
            log.finish("failed", dict(rep.counts), [type(e).__name__])
            raise
        log.finish(rep.state, dict(rep.counts), [rep.message] if rep.message else [])
    return rep


def _attach(cur: psycopg.Cursor, src: db.Source, rows: list, market: str, run_id: str) -> Counter:
    n: Counter = Counter()
    targets: dict[str, str] = {}
    places: dict[str, VendorPlace] = {}
    done: list = []
    for cid, fields, match_id, decision, published in rows:
        done.append(cid)
        place_id = published if decision in ("publish", "edit_publish") else match_id if decision == "merge" else None
        if decision == "hold":
            done.pop()
            continue
        if not place_id or fields.get("signal") != "match":
            n[f"decided_{decision}"] += 1
            continue
        p = _place_from_fields(fields)
        targets[p.vendor_id] = place_id
        places[p.vendor_id] = p
    if targets:
        importer._stage(cur, list(places.values()), market)
        known = importer.screen_known(cur, src, targets, places, n)
        ok = {vid: info["id"] for vid, info in known.items()}
        cur.execute(
            """update public.places p set source_ids = p.source_ids || jsonb_build_object(%s::text, x.vendor_id)
               from unnest(%s::text[], %s::uuid[]) as x(vendor_id, place_id)
               where p.id = x.place_id and (p.source_ids ->> %s) is distinct from x.vendor_id""",
            (src.key, list(ok), list(ok.values()), src.key),
        )
        importer._write_place_sources(cur, src, ok, f"decided:{date.today().isoformat()}")
        cfg = db.config(cur.connection, "vendor.refresh_jump", {})
        n.update(importer.write_ratings(cur, src, [(pid, places[v]) for v, pid in ok.items()], run_id, cfg))
        n["attached"] = len(ok)
    for cid in done:
        cur.execute(
            "update public.candidates set evidence = evidence || jsonb_build_object('b27_attached', now()) where id = %s",
            (cid,),
        )
    n["candidates_closed"] = len(done)
    return n
