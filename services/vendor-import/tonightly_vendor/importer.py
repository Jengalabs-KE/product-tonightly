"""The import: a delivered vendor file into places, field values, ratings and excerpts.

All in one transaction: a failed or stopped run leaves nothing behind. In order:
  1. Read the file through its plug-in (stripped at the door, see formats/).
  2. Keep places inside the city's box.
  3. Match each place to ours (match.py): same vendor ID, or nearby / same phone / same website.
  4. Skip opted-out and taken-down listings.
  5. New places are published as bulk data (like the Overture load) with licence class `vendor`;
     matched places get the vendor's values as `place_field_values` rows, and the winning value
     is recomputed, so a vendor value never beats a venue's, ours or open data.
  6. Ratings: new or unchanged ones are written; a big jump is held for a person (ratings.py).
  7. Excerpts: replaced only where the market's review-text switch is on; never stored otherwise.
  8. Mid-confidence matches and closure signals go to the verification queue.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from pathlib import Path

import psycopg
from psycopg import errors
from psycopg.types.json import Jsonb

from . import clean, db, formats, match, reader
from ._optout_link import link_hits
from .model import VendorPlace
from .ratings import jump_reasons

LICENCE = "vendor (bought data, founder's risk; purchase record in the company files)"
ATTRIBUTION = "Google Maps data via a third-party vendor"
QUEUE_HOURS = 72
SEARCH_RADIUS_M = match.NEAR_LARGE_M


@dataclass
class Report:
    mode: str
    file_name: str = ""
    counts: Counter = field(default_factory=Counter)
    errors: list[str] = field(default_factory=list)
    run_id: str | None = None
    state: str = "done"
    message: str = ""

    def as_dict(self) -> dict:
        return {
            "mode": self.mode,
            "file": self.file_name,
            "state": self.state,
            "run": self.run_id,
            "counts": dict(sorted(self.counts.items())),
            "errors": self.errors[:10],
            "message": self.message,
        }


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


# Staging ----------------------------------------------------------------------------------------

STAGE = """
create temp table b27_stage (
  vendor_id text primary key, lat float8 not null, lng float8 not null, g extensions.geography,
  name text not null, category text not null, subcategory text, address text, locality text, country text,
  phone text, website text, hours jsonb, status text not null, price_band smallint, fetched_at timestamptz,
  facts jsonb not null
) on commit drop
"""
STAGE_COLS = (
    "vendor_id",
    "lat",
    "lng",
    "name",
    "category",
    "subcategory",
    "address",
    "locality",
    "country",
    "phone",
    "website",
    "hours",
    "status",
    "price_band",
    "fetched_at",
    "facts",
)


def _stage(cur: psycopg.Cursor, places: list[VendorPlace], market: str) -> None:
    cur.execute("drop table if exists b27_stage")
    cur.execute(STAGE)
    with cur.copy(f"copy b27_stage ({', '.join(STAGE_COLS)}) from stdin") as cp:
        for p in places:
            cp.write_row(
                (
                    p.vendor_id,
                    p.lat,
                    p.lng,
                    p.name,
                    p.category,
                    p.subcategory,
                    p.address,
                    p.locality,
                    p.country or market,
                    p.phone,
                    p.website,
                    db.dumps(p.hours) if p.hours is not None else None,
                    p.status,
                    p.price_band,
                    p.fetched_at,
                    db.dumps(p.facts()),
                )
            )
    cur.execute(
        "update b27_stage set g = extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography"
    )
    cur.execute("analyze b27_stage")


def _city_box(cur: psycopg.Cursor, city: str | None):
    if not city:
        return None
    cur.execute(
        """select extensions.st_xmin(bbox::extensions.geometry), extensions.st_ymin(bbox::extensions.geometry),
                  extensions.st_xmax(bbox::extensions.geometry), extensions.st_ymax(bbox::extensions.geometry)
           from public.cities where slug = %s and bbox is not null""",
        (city,),
    )
    row = cur.fetchone()
    if not row:
        raise SystemExit(f"No city {city!r} with a bounding box in this database (use --city all to skip the check).")
    return row


# Matching against the database ----------------------------------------------------------------


def _candidates(
    cur: psycopg.Cursor, src: db.Source, places: list[VendorPlace]
) -> dict[str, dict[str, match.Candidate]]:
    by_vendor: dict[str, dict[str, match.Candidate]] = {p.vendor_id: {} for p in places}

    def add(vid: str, c: match.Candidate) -> None:
        old = by_vendor[vid].get(c.place_id)
        if old:
            c = match.Candidate(
                c.place_id,
                c.name,
                c.category,
                min(c.distance_m, old.distance_m),
                same_phone=c.same_phone or old.same_phone,
                same_website=c.same_website or old.same_website,
                same_vendor_id=c.same_vendor_id or old.same_vendor_id,
                listing_status=c.listing_status,
            )
        by_vendor[vid][c.place_id] = c

    # Same vendor place ID (an earlier import), or the same Google place ID from a live match.
    cur.execute(
        """select s.vendor_id, p.id::text, p.name, p.category, p.listing_status,
                  extensions.st_distance(p.location, s.g)
           from b27_stage s
           join public.place_external_ids e on e.external_id = s.vendor_id and e.system in (%s, 'google')
           join public.places p on p.id = e.place_id
           where p.listing_status <> 'candidate'""",
        (src.key,),
    )
    for vid, pid, name, cat, ls, d in cur.fetchall():
        add(vid, match.Candidate(pid, name, cat, float(d or 0), same_vendor_id=True, listing_status=ls))

    # Nearby: the closest few within the large-venue radius.
    cur.execute(
        """select s.vendor_id, c.id::text, c.name, c.category, c.listing_status, c.d
           from b27_stage s
           cross join lateral (
             select p.id, p.name, p.category, p.listing_status, extensions.st_distance(p.location, s.g) as d
             from public.places p
             where extensions.st_dwithin(p.location, s.g, %s) and p.listing_status <> 'candidate'
             order by p.location operator(extensions.<->) s.g
             limit 8) c""",
        (SEARCH_RADIUS_M,),
    )
    for vid, pid, name, cat, ls, d in cur.fetchall():
        add(vid, match.Candidate(pid, name, cat, float(d), listing_status=ls))

    # Same phone or website anywhere (distance decides in match.score).
    phones = {clean.phone_key(p.phone): p for p in places if clean.phone_key(p.phone)}
    domains = {clean.domain(p.website): p for p in places if clean.domain(p.website)}
    if phones or domains:
        cur.execute(
            r"""select p.id::text, p.name, p.category, p.listing_status, p.phone, p.website,
                       extensions.st_y(p.location::extensions.geometry), extensions.st_x(p.location::extensions.geometry)
                from public.places p
                where p.listing_status <> 'candidate' and (
                  right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 9) = any(%s)
                  or regexp_replace(lower(coalesce(p.website, '')), '^(https?://)?(www\.)?([^/:?#]+).*$', '\3') = any(%s))""",
            (list(phones), list(domains)),
        )
        by_phone: dict[str, list[VendorPlace]] = {}
        by_domain: dict[str, list[VendorPlace]] = {}
        for p in places:
            if k := clean.phone_key(p.phone):
                by_phone.setdefault(k, []).append(p)
            if d := clean.domain(p.website):
                by_domain.setdefault(d, []).append(p)
        for pid, name, cat, ls, phone, web, lat, lng in cur.fetchall():
            pk, dm = clean.phone_key(phone), clean.domain(web)
            for vp in by_phone.get(pk or "", []):
                add(
                    vp.vendor_id,
                    match.Candidate(
                        pid,
                        name,
                        cat,
                        _haversine_m(vp.lat, vp.lng, lat, lng),
                        same_phone=True,
                        same_website=dm is not None and dm == clean.domain(vp.website),
                        listing_status=ls,
                    ),
                )
            for vp in by_domain.get(dm or "", []):
                add(
                    vp.vendor_id,
                    match.Candidate(
                        pid, name, cat, _haversine_m(vp.lat, vp.lng, lat, lng), same_website=True, listing_status=ls
                    ),
                )
    return by_vendor


def _optouts(cur: psycopg.Cursor) -> list[tuple[str, str]]:
    cur.execute("select lower(pattern), scope from public.source_optouts")
    return [(p, s) for p, s in cur.fetchall()]


def venue_key(name: str | None) -> str:
    """A venue name as the opt-out list keeps it (the same as services/discovery's norm_name)."""
    if not name:
        return ""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", s.lower()).split())


def _opted_out(p: VendorPlace | None, place: dict | None, optouts: list[tuple[str, str]]) -> bool:
    """An opt-out names a domain, URL, handle or venue (by name or ID). Checked against the vendor's
    record and against our own place it matched (its website, Instagram, name, ID and outside IDs).
    Links are compared by the one shared rule (discovery/optout_link.py)."""
    texts = [p.website if p else None]
    ids = {p.vendor_id.lower()} if p else set()
    names = {venue_key(p.name)} if p else set()
    if place:
        texts += [place.get("website"), place.get("instagram")]
        ids |= {place["id"].lower(), *[x.lower() for x in place.get("external_ids") or []]}
        names.add(venue_key(place.get("name")))
    names.discard("")
    for pattern, scope in optouts:
        if not pattern:
            continue
        if any(link_hits(scope, pattern, t) for t in texts):
            return True
        if scope == "venue" and (pattern in ids or venue_key(pattern) in names):
            return True
    return False


def places_info(cur: psycopg.Cursor, place_ids: list[str]) -> dict[str, dict]:
    """What the checks before a write need about our places: listing, status, contacts, outside IDs,
    whether a takedown holds it (B21), and whether vendor data is on for its city or country."""
    if not place_ids:
        return {}
    cur.execute(
        """select p.id::text, p.listing_status, p.status, p.website, p.instagram, p.name,
                  coalesce((select array_agg(e.external_id) from public.place_external_ids e where e.place_id = p.id), '{}'),
                  private.admin_takedown_hold('places', p.id) is not null,
                  private.flag_on('vendor_sources', p.city_id) and not private.b27_market_vendor_off(p.city_id, p.country)
           from public.places p where p.id = any(%s::uuid[])""",
        (place_ids,),
    )
    keys = ("id", "listing", "status", "website", "instagram", "name", "external_ids", "takedown_hold", "vendor_on")
    return {r[0]: dict(zip(keys, r, strict=True)) for r in cur.fetchall()}


def forget(cur: psycopg.Cursor, src: db.Source, place_ids: list[str]) -> int:
    """Removes everything this source holds about these places (an opt-out landed): its values (the
    winners are recomputed; a place with nothing left is hidden), rating, excerpts, holds, credit and
    outside ID."""
    if not place_ids:
        return 0
    cur.execute(
        """with gone as (delete from public.place_field_values where source_id = %s and place_id = any(%s::uuid[])
                         returning place_id, field)
           select place_id::text, array_agg(distinct field) from gone group by place_id""",
        (src.id, place_ids),
    )
    lost = cur.fetchall()
    for tbl in ("place_ratings_external", "place_review_excerpts", "vendor_rating_holds"):
        cur.execute(
            f"delete from public.{tbl} where source_id = %s and place_id = any(%s::uuid[])", (src.id, place_ids)
        )
    cur.execute(
        "delete from public.place_sources where source = %s and place_id = any(%s::uuid[])", (src.key, place_ids)
    )
    cur.execute(
        "delete from public.place_external_ids where system = %s and place_id = any(%s::uuid[])", (src.key, place_ids)
    )
    cur.execute("select set_config('tonightly.recompute', 'on', true)")
    cur.execute(
        "update public.places set source_ids = source_ids - %s::text where id = any(%s::uuid[]) and source_ids ? %s",
        (src.key, place_ids, src.key),
    )
    cur.execute("select set_config('tonightly.recompute', 'off', true)")
    for pid, fields in lost:
        cur.execute("select private.recompute_place_fields(%s, %s, true)", (pid, fields))
    cur.execute(
        """update public.places p set listing_status = 'hidden'
           where p.id = any(%s::uuid[]) and p.listing_status = 'live'
             and not exists (select 1 from public.place_field_values v where v.place_id = p.id)
             and not exists (select 1 from public.place_sources s where s.place_id = p.id)""",
        (place_ids,),
    )
    return len(place_ids)


# Writes ------------------------------------------------------------------------------------------


def _write_new(cur: psycopg.Cursor, src: db.Source, ids: list[str]) -> dict[str, str]:
    if not ids:
        return {}
    cur.execute(
        """insert into public.places (name, category, subcategory, location, address, locality, country, phone, website,
                                      hours, status, price_band, source_ids, confidence, listing_status, first_seen, last_seen)
           select name, category, subcategory, g, address, locality, country, phone, website, hours, status, price_band,
                  jsonb_build_object(%(key)s::text, vendor_id), %(rel)s, 'live', now(), now()
           from b27_stage where vendor_id = any(%(ids)s)
           returning source_ids ->> %(key)s, id::text""",
        {"key": src.key, "rel": src.reliability, "ids": ids},
    )
    return dict(cur.fetchall())


def _write_matched(cur: psycopg.Cursor, src: db.Source, pairs: dict[str, str]) -> Counter:
    """The vendor's values for places we already had, as field values; then the winners again."""
    n: Counter = Counter()
    if not pairs:
        return n
    cur.execute("drop table if exists b27_pairs")
    cur.execute("create temp table b27_pairs (vendor_id text primary key, place_id uuid not null) on commit drop")
    with cur.copy("copy b27_pairs (vendor_id, place_id) from stdin") as cp:
        for vid, pid in pairs.items():
            cp.write_row((vid, pid))
    # Our columns' JSON form, exactly as the capture trigger writes it (to_jsonb of a places row).
    cur.execute("drop table if exists b27_vals")
    # A vendor "closed" on a place we list as open is kept back (`hold`): a person checks it through
    # the queue (a rival marking a place closed on Google is a known trick). The vendor's earlier
    # status value stays as it was.
    cur.execute(
        """create temp table b27_vals on commit drop as
           select pr.place_id, f.key as field, f.value, s.fetched_at,
                  (f.key = 'status' and s.status <> 'open' and pl.status = 'open') as hold
           from b27_pairs pr join b27_stage s using (vendor_id) join public.places pl on pl.id = pr.place_id
           cross join lateral jsonb_each(to_jsonb(jsonb_populate_record(null::public.places, jsonb_build_object(
             'name', s.name, 'category', s.category, 'subcategory', s.subcategory, 'location', s.g,
             'address', s.address, 'locality', s.locality, 'country', s.country, 'phone', s.phone,
             'website', s.website, 'hours', s.hours, 'status', s.status, 'price_band', s.price_band)))) f
           where f.key = any (private.place_field_columns()) and f.value <> 'null'::jsonb"""
    )
    # Values this vendor gave before and no longer gives: gone.
    cur.execute(
        """create temp table b27_lost on commit drop as
           with gone as (
             delete from public.place_field_values v using b27_pairs pr
             where v.place_id = pr.place_id and v.source_id = %s
               and not exists (select 1 from b27_vals n where n.place_id = v.place_id and n.field = v.field)
             returning v.place_id, v.field)
           select place_id, array_agg(distinct field) as fields from gone group by place_id""",
        (src.id,),
    )
    cur.execute("select coalesce(sum(cardinality(fields)), 0) from b27_lost")
    n["field_values_dropped"] = int(cur.fetchone()[0])
    # New or changed values (unchanged ones are not written again).
    cur.execute(
        """with ins as (
             insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence)
             select n.place_id, n.field, n.value, %(src)s, 'vendor', coalesce(n.fetched_at, now()), %(rel)s
             from b27_vals n
             where not n.hold and n.value is distinct from (
               select v.value from public.place_field_values v
               where v.place_id = n.place_id and v.field = n.field and v.source_id = %(src)s
               order by v.fetched_at desc, v.created_at desc limit 1)
             returning place_id)
           select count(*), coalesce(array_agg(distinct place_id), '{}') from ins""",
        {"src": src.id, "rel": src.reliability},
    )
    written, touched = cur.fetchone()
    n["field_values_written"] = int(written)
    cur.execute(
        """select count(*) filter (where private.recompute_place_fields(t.place_id, coalesce(l.fields, '{}'), false))
           from (select unnest(%s::uuid[]) as place_id union select place_id from b27_lost) t
           left join b27_lost l using (place_id)""",
        (list(touched),),
    )
    # Attach the vendor's ID to each place (purged with the source, B08 purge_source).
    cur.execute(
        """update public.places p set source_ids = p.source_ids || jsonb_build_object(%(key)s::text, pr.vendor_id)
           from b27_pairs pr
           where p.id = pr.place_id and (p.source_ids ->> %(key)s) is distinct from pr.vendor_id""",
        {"key": src.key},
    )
    return n


def _write_place_sources(cur: psycopg.Cursor, src: db.Source, placed: dict[str, str], release: str) -> None:
    rows = [(vid, pid) for vid, pid in placed.items()]
    if not rows:
        return
    cur.execute(
        """insert into public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
           select x.place_id::uuid, %(key)s, s.vendor_id, %(lic)s, %(attr)s, coalesce(s.fetched_at, now()), %(rel)s, s.facts
           from unnest(%(vids)s::text[], %(pids)s::text[]) as x(vendor_id, place_id)
           join b27_stage s using (vendor_id)
           on conflict (source, source_id) do update set
             place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
             fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts""",
        {
            "key": src.key,
            "lic": LICENCE,
            "attr": ATTRIBUTION,
            "rel": release,
            "vids": [r[0] for r in rows],
            "pids": [r[1] for r in rows],
        },
    )


def write_ratings(
    cur: psycopg.Cursor, src: db.Source, rows: list[tuple[str, VendorPlace]], run_id: str | None, jump_cfg: dict
) -> Counter:
    """(place_id, vendor place) pairs. Unchanged or small changes are written; jumps are held."""
    n: Counter = Counter()
    rows = [(pid, p) for pid, p in rows if p.rating is not None]
    if not rows:
        return n
    cur.execute(
        "select place_id::text, rating, rating_count from public.place_ratings_external where source_id = %s and place_id = any(%s::uuid[])",
        (src.id, [pid for pid, _ in rows]),
    )
    old = {pid: (r, c) for pid, r, c in cur.fetchall()}
    write, hold = [], []
    for pid, p in rows:
        as_of = (p.fetched_at or datetime.now(UTC)).date()
        if pid in old:
            reasons = jump_reasons(old[pid][0], old[pid][1], p.rating, p.rating_count, jump_cfg)
            if reasons:
                hold.append((pid, old[pid][0], old[pid][1], p, as_of, reasons))
                continue
        write.append((pid, p, as_of))
    if write:
        cur.execute(
            """update public.vendor_rating_holds set state = 'superseded', decided_at = now()
               where source_id = %s and state = 'open' and place_id = any(%s::uuid[])""",
            (src.id, [pid for pid, _, _ in write]),
        )
        n["holds_superseded"] = cur.rowcount
    for pid, p, as_of in write:
        cur.execute(
            """insert into public.place_ratings_external (place_id, source_id, rating, rating_count, spread, as_of)
               values (%s, %s, %s, %s, %s, %s)
               on conflict (place_id, source_id) do update set rating = excluded.rating, rating_count = excluded.rating_count,
                 spread = excluded.spread, as_of = excluded.as_of""",
            (pid, src.id, p.rating, p.rating_count, Jsonb(p.spread) if p.spread else None, as_of),
        )
    for pid, o_rating, o_count, p, as_of, reasons in hold:
        cur.execute(
            """insert into public.vendor_rating_holds (place_id, source_id, run_id, old_rating, old_count, new_rating,
                                                       new_count, new_spread, new_as_of, reasons)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (place_id, source_id) where state = 'open' do update set
                 run_id = excluded.run_id, new_rating = excluded.new_rating, new_count = excluded.new_count,
                 new_spread = excluded.new_spread, new_as_of = excluded.new_as_of, reasons = excluded.reasons""",
            (
                pid,
                src.id,
                run_id,
                o_rating,
                o_count,
                p.rating,
                p.rating_count,
                Jsonb(p.spread) if p.spread else None,
                as_of,
                reasons,
            ),
        )
    n["ratings_written"] = len(write)
    n["ratings_held"] = len(hold)
    return n


def write_excerpts(cur: psycopg.Cursor, src: db.Source, rows: list[tuple[str, list, str]]) -> Counter:
    """(place_id, excerpts, market). Replaces the vendor's excerpts for each place; stores new ones only
    where the review-text switch is on for that place and market (B08 private.review_text_on)."""
    n: Counter = Counter()
    if not rows:
        return n
    cur.execute(
        "delete from public.place_review_excerpts where source_id = %s and place_id = any(%s::uuid[])",
        (src.id, [pid for pid, _, _ in rows]),
    )
    n["excerpts_replaced"] = cur.rowcount
    cur.execute(
        "select t.pid::text, private.review_text_on(t.pid, t.market::char(2)) from unnest(%s::uuid[], %s::text[]) as t(pid, market)",
        ([pid for pid, _, _ in rows], [m for _, _, m in rows]),
    )
    on = dict(cur.fetchall())
    for pid, excerpts, market in rows:
        if not on.get(pid):
            n["excerpts_withheld_text_off"] += len(excerpts)
            continue
        for e in excerpts[:5]:
            cur.execute(
                """insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
                   values (%s, %s, %s, %s, %s, %s)""",
                (pid, src.id, e.text, e.rating, e.review_date, market),
            )
            n["excerpts_written"] += 1
    return n


def _candidate_fields(p: VendorPlace, signal: str, place_id: str | None = None) -> dict:
    if signal == "closure":
        # B21 applies a checked closure as our own value (admin_publish_candidate, venue_change).
        return {
            "signal": "closure",
            "place_id": place_id,
            "vendor_id": p.vendor_id,
            "name": p.name,
            "type": "closure_permanent" if p.status == "closed_permanently" else "closure_temporary",
        }
    d = asdict(p)
    d.pop("excerpts", None)  # review text never waits in the queue: the switch could not reach it there
    d.pop("reviews_given", None)
    d["signal"] = signal
    return d


def _queue(
    cur: psycopg.Cursor,
    src: db.Source,
    p: VendorPlace,
    signal: str,
    reason: str,
    match_id: str | None,
    score: float | None,
    parts: dict,
) -> bool:
    """One queue item per vendor place and signal. Returns False if one is already waiting."""
    cur.execute(
        """select c.id from public.candidates c
           where c.source_id = %s and c.decision = 'queued' and c.fields ->> 'vendor_id' = %s and c.fields ->> 'signal' = %s
             and not exists (select 1 from public.verification_queue q where q.candidate_id = c.id and q.state = 'decided')""",
        (src.id, p.vendor_id, signal),
    )
    row = cur.fetchone()
    fields = Jsonb(_candidate_fields(p, signal, match_id), dumps=db.dumps)
    if row:
        cur.execute(
            "update public.candidates set fields = %s, match_id = %s, match_score = %s, confidence_parts = %s where id = %s",
            (fields, match_id, score, Jsonb(parts), row[0]),
        )
        return False
    cur.execute(
        """insert into public.candidates (kind, fields, evidence, source_id, fetched_at, confidence, confidence_parts,
                                          match_id, match_score, decision)
           values (%s, %s, %s, %s, coalesce(%s, now()), %s, %s, %s, %s, 'queued') returning id""",
        (
            "venue_change" if signal == "closure" else "place",
            fields,
            Jsonb({"why": reason}),
            src.id,
            p.fetched_at,
            src.reliability,
            Jsonb(parts),
            match_id,
            score,
        ),
    )
    cid = cur.fetchone()[0]
    code = "closure" if signal == "closure" else "mid_confidence"
    cur.execute(
        """insert into public.verification_queue (candidate_id, reason_codes, due_by)
           values (%s, array[%s], now() + make_interval(hours => %s))""",
        (cid, code, QUEUE_HOURS),
    )
    return True


# The command --------------------------------------------------------------------------------------


def run(
    url: str,
    path: Path,
    fmt: str,
    *,
    city: str | None = "nairobi",
    market: str = "KE",
    dry_run: bool = False,
    source_key: str | None = None,
) -> Report:
    plugin = formats.get(fmt)
    res = reader.read(path, plugin)
    rep = Report(mode="import" if plugin.kind == "places" else "reviews", file_name=res.file_name, errors=res.errors)
    rep.counts.update({"records": res.records, **{f"skipped_{k}": v for k, v in res.skipped.items()}})
    with db.connect(url) as conn:
        conn.autocommit = True
        src = db.ensure_source(conn, plugin, source_key)
        log = db.RunLog(url, src, rep.mode, fmt=fmt, file_name=res.file_name, sha256=res.sha256, dry_run=dry_run)
        rep.run_id = log.id
        try:
            db.check_can_write(conn, src)
            with conn.transaction() as tx, conn.cursor() as cur:
                cur.execute("set local lock_timeout = '60s'")
                db.lock_source(cur, src)
                cur.execute("select set_config('tonightly.source', %s, true)", (src.key,))
                if plugin.kind == "places":
                    rep.counts.update(_import_places(cur, src, res, city, market, log.id))
                else:
                    rep.counts.update(_import_reviews(cur, src, res, market))
                if dry_run:
                    rep.message = "Dry run: nothing was kept."
                    raise psycopg.Rollback(tx)
        except (db.Stopped, errors.ObjectNotInPrerequisiteState) as e:
            # 55000 from the database: the source was switched off while we ran. Stop, keep nothing.
            rep.state = "stopped"
            rep.message = str(e).splitlines()[0]
        except BaseException as e:
            rep.state = "failed"
            rep.message = f"{type(e).__name__}: {str(e).splitlines()[0] if str(e) else ''}"
            log.finish("failed", dict(rep.counts), rep.errors + [rep.message])
            raise
        log.finish(rep.state, dict(rep.counts), rep.errors + ([rep.message] if rep.state == "stopped" else []))
        if rep.state == "done" and not dry_run:
            # Fresh statistics after a bulk load: the switches' per-place checks plan badly without them.
            for tbl in ("places", "place_field_values", "place_external_ids"):
                conn.execute(f"analyze public.{tbl}")
    return rep


def _import_places(
    cur: psycopg.Cursor, src: db.Source, res: reader.ReadResult, city: str | None, market: str, run_id: str
) -> Counter:
    n: Counter = Counter()
    box = _city_box(cur, city)
    places = res.places
    if box:
        inside = [p for p in places if box[0] <= p.lng <= box[2] and box[1] <= p.lat <= box[3]]
        n["outside_city"] = len(places) - len(inside)
        places = inside
    n["places_in_file"] = len(places)
    _stage(cur, places, market)
    # Where a city or country has vendor data switched off, nothing of the vendor's goes in there.
    cur.execute(
        """select s.vendor_id from b27_stage s
           cross join lateral (select (select c.id from public.cities c
                                       where c.bbox is not null and extensions.st_covers(c.bbox, s.g) limit 1) as city) x
           where not private.flag_on('vendor_sources', x.city) or private.b27_market_vendor_off(x.city, s.country)"""
    )
    off_here = {r[0] for r in cur.fetchall()}
    if off_here:
        n["skipped_vendor_off_here"] = len(off_here)
        places = [p for p in places if p.vendor_id not in off_here]
    cands = _candidates(cur, src, places)
    optouts = _optouts(cur)
    info = places_info(cur, sorted({c for v in cands.values() for c in v}))

    new_ids: list[str] = []
    pairs: dict[str, str] = {}
    claimed: dict[str, str] = {}
    to_queue: list[tuple[VendorPlace, match.Decision, str]] = []
    to_forget: set[str] = set()
    # Same vendor ID first, then the strongest matches, so a place is claimed by its best match.
    decided = [(p, match.decide(p.name, p.category, list(cands[p.vendor_id].values()))) for p in places]
    decided.sort(key=lambda x: (x[1].reason != "vendor_id", -x[1].score))
    for p, d in decided:
        place = info.get(d.place_id) if d.place_id and d.action != "new" else None
        if _opted_out(p, place, optouts):
            n["skipped_opted_out"] += 1
            if place and d.action == "same":
                to_forget.add(place["id"])
            continue
        if place and (place["listing"] == "removed" or place["takedown_hold"]):
            n["skipped_taken_down"] += 1
            continue
        if place and not place["vendor_on"]:
            n["skipped_vendor_off_here"] += 1
            continue
        if d.action == "same":
            if d.place_id in claimed and claimed[d.place_id] != p.vendor_id:
                to_queue.append((p, d, "two_vendor_rows_one_place"))
                continue
            claimed[d.place_id] = p.vendor_id
            pairs[p.vendor_id] = d.place_id
            n["matched_by_vendor_id" if d.reason == "vendor_id" else "matched_auto"] += 1
            if place and place["listing"] == "hidden":
                n["matched_hidden_kept_hidden"] += 1
        elif d.action == "queue":
            to_queue.append((p, d, d.reason))
        else:
            if p.status == "closed_permanently":
                n["skipped_closed_not_added"] += 1
                continue
            new_ids.append(p.vendor_id)

    # An opt-out that landed since the last import: what this vendor holds about the place goes.
    n["opted_out_cleared"] = forget(cur, src, sorted(to_forget))
    created = _write_new(cur, src, new_ids)
    n["new_places"] = len(created)
    if created:
        # The capture trigger stamps the import time; provenance is when the vendor collected it.
        cur.execute(
            """update public.place_field_values v set fetched_at = s.fetched_at
               from b27_stage s, unnest(%s::text[], %s::uuid[]) as x(vendor_id, place_id)
               where s.vendor_id = x.vendor_id and v.place_id = x.place_id and v.source_id = %s
                 and s.fetched_at is not null and v.fetched_at is distinct from s.fetched_at""",
            (list(created), list(created.values()), src.id),
        )
    n.update(_write_matched(cur, src, pairs))
    placed = {**pairs, **created}
    _write_place_sources(cur, src, placed, res.sha256[:12] + ":" + res.file_name[:80])

    by_id = {p.vendor_id: p for p in places}
    jump_cfg = db.config(cur.connection, "vendor.refresh_jump", {})
    n.update(write_ratings(cur, src, [(pid, by_id[vid]) for vid, pid in placed.items()], run_id, jump_cfg))
    n.update(
        write_excerpts(
            cur,
            src,
            [
                (pid, by_id[vid].excerpts, (by_id[vid].country or market))
                for vid, pid in placed.items()
                if by_id[vid].reviews_given
            ],
        )
    )
    for p, d, why in to_queue:
        if _queue(cur, src, p, "match", why, d.place_id, d.score, d.parts):
            n["queued_for_a_person"] += 1
        else:
            n["queued_already_waiting"] += 1
    # Closure signals on places we list as open: a person checks (vendor values never change them).
    for vid, pid in pairs.items():
        p = by_id[vid]
        if p.status != "open" and info.get(pid, {}).get("status") == "open":
            if _queue(cur, src, p, "closure", p.status, pid, None, {"vendor_status": p.status}):
                n["closure_flags"] += 1
    return n


def known_places(cur: psycopg.Cursor, src: db.Source, vendor_ids: list[str]) -> dict[str, str]:
    """Vendor place ID to our place, for places this source already supplied."""
    cur.execute(
        "select external_id, place_id::text from public.place_external_ids where system = %s and external_id = any(%s)",
        (src.key, vendor_ids),
    )
    return dict(cur.fetchall())


def screen_known(
    cur: psycopg.Cursor, src: db.Source, known: dict[str, str], vendor: dict, n: Counter
) -> dict[str, dict]:
    """The checks before writing to places we already hold from this vendor (refresh, reviews):
    opt-outs (and forgetting what we hold), takedowns, removed listings, vendor data off there."""
    optouts = _optouts(cur)
    info = places_info(cur, sorted(set(known.values())))
    ok, gone = {}, []
    for vid, pid in known.items():
        place = info.get(pid)
        if not place:
            continue
        if _opted_out(vendor.get(vid), place, optouts):
            n["skipped_opted_out"] += 1
            gone.append(pid)
        elif place["listing"] == "removed" or place["takedown_hold"]:
            n["skipped_taken_down"] += 1
        elif not place["vendor_on"]:
            n["skipped_vendor_off_here"] += 1
        else:
            ok[vid] = place
    n["opted_out_cleared"] = forget(cur, src, gone)
    return ok


def _import_reviews(cur: psycopg.Cursor, src: db.Source, res: reader.ReadResult, market: str) -> Counter:
    n: Counter = Counter()
    ids = list(res.reviews)
    known = known_places(cur, src, ids)
    n["places_in_file"] = len(ids)
    n["unknown_places"] = len([v for v in ids if v not in known])
    ok = screen_known(cur, src, known, {}, n)
    cur.execute(
        "select id::text, coalesce(country, %s) from public.places where id = any(%s::uuid[])",
        (market, [p["id"] for p in ok.values()]),
    )
    country = dict(cur.fetchall())
    rows = [(ok[v]["id"], res.reviews[v].excerpts, country.get(ok[v]["id"], market)) for v in ids if v in ok]
    n.update(write_excerpts(cur, src, rows))
    return n
