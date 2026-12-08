"""The Postgres side of the import route: one transaction per run, under a per-source lock.

Writer contract (B08, as B27's db.py): every value carries its source, licence class
(`own_collected`) and the record's own `fetched_at`; the loader names itself with
`tonightly.source`; a paused source gets 55000 on any write, which stops the run and keeps nothing.
"""

from __future__ import annotations

import hashlib
import json
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import asdict
from typing import Any

import psycopg
from psycopg import errors
from psycopg.types.json import Jsonb

from .model import OwnEvent, OwnPlace
from .shared import clean, match
from .store import Blocks, PlaceInfo, SourceInfo, Stopped

QUEUE_HOURS = 72
SEARCH_RADIUS_M = match.NEAR_LARGE_M
PLATFORM_HOME = {
    "google_maps": "https://www.google.com/maps",
    "instagram": "https://www.instagram.com",
    "tiktok": "https://www.tiktok.com",
    "facebook": "https://www.facebook.com",
    "web": "https://example.invalid/web",
    "other": "https://example.invalid/other",
}
LICENCE = "own_collected (collected by the founder with his own tools, at his own risk; plan/20)"


def dumps(value: Any) -> str:
    return json.dumps(value, default=str, ensure_ascii=False)


def connect(url: str) -> psycopg.Connection:
    if not url:
        raise SystemExit("No database: set DATABASE_URL (bin/run.sh points at the test database by default).")
    return psycopg.connect(url, connect_timeout=5)


def discovery_source_id(src: SourceInfo) -> str:
    return "own:" + src.key


def event_item_id(src: SourceInfo, external_id: str) -> str:
    return "evt_own_" + hashlib.sha256(f"{src.key}|{external_id}".encode()).hexdigest()[:20]


SOURCE_SQL = """
select s.id::text, s.key, s.type, s.licence_class, s.paused, s.opted_out, s.market_switches, s.reliability,
       o.platform, coalesce(o.kinds, '{}'), coalesce(o.onboarded, false), o.credit_label,
       coalesce((select max(r.started_at) from public.purge_runs r where r.source_id = s.id)
                > coalesce((select max(d.decided_at) from public.source_decisions d
                            where d.source_id = s.id and d.action = 'reopen_purged'), '-infinity'), false)
from public.sources s left join public.own_sources o on o.source_id = s.id
where s.key = %s
"""


def load_source(conn: psycopg.Connection, key: str) -> SourceInfo | None:
    row = conn.execute(SOURCE_SQL, (key,)).fetchone()
    if not row:
        return None
    return SourceInfo(
        id=row[0],
        key=row[1],
        type=row[2],
        licence_class=row[3],
        paused=row[4],
        opted_out=row[5],
        market_switches=row[6] or {},
        reliability=float(row[7]),
        platform=row[8],
        kinds=tuple(row[9]),
        onboarded=row[10],
        credit_label=row[11],
        purged=bool(row[12]),
    )


class PgRunLog:
    """One vendor_import_runs row, on its own connection, so a failed run is still logged."""

    def __init__(self, url: str, src: SourceInfo, mode: str, *, fmt, file_name, sha256, dry_run) -> None:
        self.conn = psycopg.connect(url, autocommit=True, connect_timeout=5)
        self.id = self.conn.execute(
            """insert into public.vendor_import_runs (source_id, mode, format, file_name, file_sha256, dry_run)
               values (%s, %s, %s, %s, %s, %s) returning id::text""",
            (src.id, mode, fmt, file_name, sha256, dry_run),
        ).fetchone()[0]

    def finish(self, state: str, counts: dict, errors_: list[str]) -> None:
        self.conn.execute(
            """update public.vendor_import_runs set state = %s, counts = %s, errors = %s, finished_at = now()
               where id = %s""",
            (state, Jsonb(counts), Jsonb(errors_), self.id),
        )
        self.conn.close()


class PgStore:
    def __init__(self, url: str) -> None:
        self.url = url
        self.conn = connect(url)
        self.conn.autocommit = True

    def close(self) -> None:
        self.conn.close()

    def source(self, key: str) -> SourceInfo | None:
        return load_source(self.conn, key)

    def run_log(self, src: SourceInfo, mode: str, **kw: Any) -> PgRunLog:
        return PgRunLog(self.url, src, mode, **kw)

    @contextmanager
    def transaction(self, src: SourceInfo, *, dry_run: bool) -> Iterator[PgTx]:
        try:
            with self.conn.transaction() as t, self.conn.cursor() as cur:
                cur.execute("set local lock_timeout = '60s'")
                cur.execute("select pg_advisory_xact_lock(hashtext('ps209:' || %s))", (src.key,))
                cur.execute("select set_config('tonightly.source', %s, true)", (src.key,))
                # Re-read under the lock: a switch flipped since the checks stops the run here.
                now = load_source(self.conn, src.key)
                if now is None or ((now.paused or now.opted_out) and not dry_run):
                    raise Stopped(f"source {src.key} was switched off; nothing was imported")
                yield PgTx(cur)
                if dry_run:
                    raise psycopg.Rollback(t)
        except errors.ObjectNotInPrerequisiteState as e:
            raise Stopped(str(e).splitlines()[0]) from None


class PgTx:
    def __init__(self, cur: psycopg.Cursor) -> None:
        self.cur = cur
        self._cities: list[tuple] | None = None

    # Reads ---------------------------------------------------------------------------------------

    def city_of(self, lat: float, lng: float) -> tuple[str, str] | None:
        self.cur.execute(
            """select slug, country from public.cities
               where bbox is not null
                 and extensions.st_covers(bbox, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography)
               order by slug limit 1""",
            (lng, lat),
        )
        row = self.cur.fetchone()
        return (row[0], row[1].strip()) if row else None

    def optouts(self) -> list[tuple[str, str]]:
        self.cur.execute("select lower(pattern), scope from public.source_optouts")
        return [(p, s) for p, s in self.cur.fetchall()]

    def blocks(self, platform: str) -> Blocks:
        self.cur.execute(
            """select scope, external_id, place_id::text, event_id::text, item_kind from public.own_import_blocks
               where platform = %s""",
            (platform,),
        )
        rows = self.cur.fetchall()
        facts = [r for r in rows if r[4] != "trend"]
        return Blocks(
            platform=any(r[0] == "platform" for r in rows),
            external_ids=frozenset(r[1] for r in facts if r[1]),
            place_ids=frozenset(r[2] for r in facts if r[2]),
            event_ids=frozenset(r[3] for r in facts if r[3]),
            trend_ids=frozenset(x for r in rows if r[4] == "trend" for x in (r[2], r[3]) if x),
        )

    def candidates(self, src: SourceInfo, places: list[OwnPlace]) -> dict[str, list[match.Candidate]]:
        out: dict[str, dict[str, match.Candidate]] = {p.external_id: {} for p in places}
        for p in places:
            found = out[p.external_id]
            self.cur.execute(
                """select p.id::text, p.name, p.category, p.listing_status,
                          extensions.st_distance(p.location, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography)
                   from public.place_external_ids e join public.places p on p.id = e.place_id
                   where e.system = %s and e.external_id = %s and p.listing_status <> 'candidate'""",
                (p.lng, p.lat, src.key, p.external_id),
            )
            for pid, name, cat, ls, dist in self.cur.fetchall():
                found[pid] = match.Candidate(pid, name, cat, float(dist or 0), same_vendor_id=True, listing_status=ls)
            self.cur.execute(
                """select p.id::text, p.name, p.category, p.listing_status, p.website,
                          extensions.st_distance(p.location, g.g)
                   from (select extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography as g) g
                   join public.places p on extensions.st_dwithin(p.location, g.g, %s)
                   where p.listing_status <> 'candidate'
                   order by p.location operator(extensions.<->) g.g limit 8""",
                (p.lng, p.lat, match.SAME_CONTACT_MAX_M),
            )
            mine = clean.domain(p.website)
            for pid, name, cat, ls, web, dist in self.cur.fetchall():
                same_web = mine is not None and mine == clean.domain(web)
                if float(dist) > SEARCH_RADIUS_M and not same_web:
                    continue
                if pid in found:
                    continue
                found[pid] = match.Candidate(pid, name, cat, float(dist), same_website=same_web, listing_status=ls)
        return {k: list(v.values()) for k, v in out.items()}

    def places_info(self, ids: list[str]) -> dict[str, PlaceInfo]:
        if not ids:
            return {}
        self.cur.execute(
            """select p.id::text, p.listing_status, p.status, p.name, p.website, p.instagram,
                      coalesce((select array_agg(e.external_id) from public.place_external_ids e where e.place_id = p.id), '{}'),
                      private.admin_takedown_hold('places', p.id) is not null,
                      c.slug, coalesce(c.country, p.country)
               from public.places p left join public.cities c on c.id = p.city_id
               where p.id = any(%s::uuid[])""",
            (ids,),
        )
        return {
            r[0]: PlaceInfo(r[0], r[1], r[2], r[3], r[4], r[5], list(r[6]), r[7], r[8], (r[9] or "").strip() or None)
            for r in self.cur.fetchall()
        }

    def known(self, src: SourceInfo, kind: str, external_ids: list[str]) -> dict[str, str]:
        if not external_ids:
            return {}
        if kind == "place":
            self.cur.execute(
                """select e.external_id, e.place_id::text from public.place_external_ids e
                   where e.system = %s and e.external_id = any(%s)""",
                (src.key, external_ids),
            )
        else:
            self.cur.execute(
                """select s.member_id, i.listing_id::text from public.discovery_item_sources s
                   join public.discovery_items i on i.id = s.item_id
                   where s.source_id = %s and s.member_id = any(%s) and i.listing_table = 'events'""",
                (discovery_source_id(src), external_ids),
            )
        return dict(self.cur.fetchall())

    def exists(self, kind: str, ids: list[str]) -> set[str]:
        table = "places" if kind == "place" else "events"
        self.cur.execute(f"select id::text from public.{table} where id = any(%s::uuid[])", (ids,))
        return {r[0] for r in self.cur.fetchall()}

    def item_market(self, kind: str, item_id: str) -> tuple[str | None, str | None]:
        if kind == "place":
            self.cur.execute(
                """select c.slug, coalesce(c.country, p.country) from public.places p
                   left join public.cities c on c.id = p.city_id where p.id = %s""",
                (item_id,),
            )
        else:
            self.cur.execute(
                """select c.slug, c.country from public.events e left join public.cities c on c.id = e.city_id
                   where e.id = %s""",
                (item_id,),
            )
        row = self.cur.fetchone()
        return (row[0], (row[1] or "").strip() or None) if row else (None, None)

    def jump_config(self) -> dict:
        self.cur.execute("select private.config_value('vendor.refresh_jump', null)")
        row = self.cur.fetchone()
        return row[0] if row and isinstance(row[0], dict) else {}

    def review_text_on(self, src: SourceInfo, place_id: str, market: str) -> bool:
        self.cur.execute("select private.source_review_text_on(%s, %s, %s::char(2))", (src.id, place_id, market))
        return bool(self.cur.fetchone()[0])

    # Writes --------------------------------------------------------------------------------------

    def write_values(self, src: SourceInfo, place_id: str, p: OwnPlace, confidence: float, hold_status: bool) -> int:
        cols = p.columns()
        if hold_status:
            cols.pop("status", None)  # a closure goes to a person; the old value stays (plan/20 4.1)
        self.cur.execute(
            """create temp table if not exists ps209_vals (field text, value jsonb) on commit drop;
               truncate ps209_vals"""
        )
        self.cur.execute(
            """insert into ps209_vals (field, value)
               select f.key, f.value
               from jsonb_each(to_jsonb(jsonb_populate_record(null::public.places,
                      %s::jsonb || jsonb_build_object('location',
                        extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography)))) f
               where f.key = any (private.place_field_columns()) and f.value <> 'null'::jsonb""",
            (dumps(cols), p.lng, p.lat),
        )
        keep_status = "and v.field <> 'status'" if hold_status else ""
        self.cur.execute(
            f"""with gone as (
                  delete from public.place_field_values v
                  where v.place_id = %s and v.source_id = %s {keep_status}
                    and not exists (select 1 from ps209_vals n where n.field = v.field)
                  returning v.field)
                select coalesce(array_agg(distinct field), '{{}}') from gone""",
            (place_id, src.id),
        )
        lost = list(self.cur.fetchone()[0])
        self.cur.execute(
            """insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at, confidence)
               select %(p)s, n.field, n.value, %(s)s, 'own_collected', %(t)s, %(c)s from ps209_vals n
               where n.value is distinct from (
                 select v.value from public.place_field_values v
                 where v.place_id = %(p)s and v.field = n.field and v.source_id = %(s)s
                 order by v.fetched_at desc, v.created_at desc limit 1)""",
            {"p": place_id, "s": src.id, "t": p.fetched_at, "c": max(0.0, min(1.0, confidence))},
        )
        written = self.cur.rowcount
        self.cur.execute("select private.recompute_place_fields(%s, %s, false)", (place_id, lost))
        return written

    def link(self, src: SourceInfo, place_id: str, p: OwnPlace, release: str) -> None:
        credit = src.credit_label or src.platform or "own data"
        self.cur.execute(
            """insert into public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
               values (%s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (source, source_id) do update set
                 place_id = excluded.place_id, licence = excluded.licence, attribution = excluded.attribution,
                 fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts""",
            (
                place_id,
                src.key,
                p.external_id,
                LICENCE,
                credit,
                p.fetched_at,
                release,
                Jsonb({**p.facts(), "page_url": p.page_url}, dumps=dumps),
            ),
        )
        self.cur.execute(
            """insert into public.place_external_ids (place_id, system, external_id) values (%s, %s, %s)
               on conflict (system, external_id) do update set place_id = excluded.place_id""",
            (place_id, src.key, p.external_id),
        )
        self.cur.execute(
            """update public.places set source_ids = source_ids || jsonb_build_object(%s::text, %s::text)
               where id = %s and (source_ids ->> %s) is distinct from %s""",
            (src.key, p.external_id, place_id, src.key, p.external_id),
        )

    def new_place(self, src: SourceInfo, p: OwnPlace) -> str:
        c = p.columns()
        self.cur.execute(
            """insert into public.places (name, category, subcategory, location, address, locality, country, website, instagram,
                                          hours, status, price_band, source_ids, confidence, listing_status, first_seen, last_seen)
               values (%s, %s, %s, extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography,
                       %s, %s, %s, %s, %s, %s, %s, %s, jsonb_build_object(%s::text, %s::text), %s, 'live', now(), now())
               returning id::text""",
            (
                c["name"],
                c["category"],
                c.get("subcategory"),
                p.lng,
                p.lat,
                c.get("address"),
                c.get("locality"),
                c.get("country"),
                c.get("website"),
                c.get("instagram"),
                Jsonb(c["hours"]) if c.get("hours") else None,
                c.get("status", "open"),
                c.get("price_band"),
                src.key,
                p.external_id,
                src.reliability,
            ),
        )
        pid = self.cur.fetchone()[0]
        # The capture trigger stamps the import time; provenance is when the record was collected.
        self.cur.execute(
            "update public.place_field_values set fetched_at = %s where place_id = %s and source_id = %s",
            (p.fetched_at, pid, src.id),
        )
        return pid

    def queue(self, src: SourceInfo, p: OwnPlace, signal: str, reason: str, decision: match.Decision | None) -> bool:
        self.cur.execute(
            """select c.id from public.candidates c
               where c.source_id = %s and c.decision = 'queued' and c.fields ->> 'external_id' = %s
                 and c.fields ->> 'signal' = %s
                 and not exists (select 1 from public.verification_queue q where q.candidate_id = c.id and q.state = 'decided')""",
            (src.id, p.external_id, signal),
        )
        row = self.cur.fetchone()
        place_id = decision.place_id if decision else None
        if signal == "closure":
            fields = {
                "signal": "closure",
                "external_id": p.external_id,
                "name": p.name,
                "type": "closure_permanent" if p.status == "closed_permanently" else "closure_temporary",
            }
        else:
            fields = {**asdict(p), "signal": signal}
        score = decision.score if decision else None
        parts = decision.parts if decision else {}
        if row:
            self.cur.execute(
                "update public.candidates set fields = %s, match_id = %s, match_score = %s, confidence_parts = %s where id = %s",
                (Jsonb(fields, dumps=dumps), place_id, score, Jsonb(parts), row[0]),
            )
            return False
        self.cur.execute(
            """insert into public.candidates (kind, fields, evidence, source_id, fetched_at, confidence, confidence_parts,
                                              match_id, match_score, decision)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'queued') returning id""",
            (
                "venue_change" if signal == "closure" else "place",
                Jsonb(fields, dumps=dumps),
                Jsonb({"why": reason}),
                src.id,
                p.fetched_at,
                src.reliability,
                Jsonb(parts),
                place_id,
                score,
            ),
        )
        cid = self.cur.fetchone()[0]
        code = {"closure": "closure", "new": "new_source"}.get(signal, "mid_confidence")
        self.cur.execute(
            """insert into public.verification_queue (candidate_id, reason_codes, due_by)
               values (%s, array[%s], now() + make_interval(hours => %s))""",
            (cid, code, QUEUE_HOURS),
        )
        return True

    def old_ratings(self, src: SourceInfo, place_ids: list[str]) -> dict[str, tuple]:
        if not place_ids:
            return {}
        self.cur.execute(
            """select place_id::text, rating, rating_count from public.place_ratings_external
               where source_id = %s and place_id = any(%s::uuid[])""",
            (src.id, place_ids),
        )
        return {pid: (r, c) for pid, r, c in self.cur.fetchall()}

    def write_rating(self, src: SourceInfo, place_id: str, p: OwnPlace) -> None:
        self.cur.execute(
            """update public.vendor_rating_holds set state = 'superseded', decided_at = now()
               where source_id = %s and place_id = %s and state = 'open'""",
            (src.id, place_id),
        )
        self.cur.execute(
            """insert into public.place_ratings_external (place_id, source_id, rating, rating_count, spread, as_of)
               values (%s, %s, %s, %s, %s, %s)
               on conflict (place_id, source_id) do update set rating = excluded.rating,
                 rating_count = excluded.rating_count, spread = excluded.spread, as_of = excluded.as_of""",
            (place_id, src.id, p.rating, p.rating_count, Jsonb(p.spread) if p.spread else None, p.fetched_at.date()),
        )

    def hold_rating(self, src, place_id, old, p, reasons, run_id) -> None:
        self.cur.execute(
            """insert into public.vendor_rating_holds (place_id, source_id, run_id, old_rating, old_count, new_rating,
                                                       new_count, new_spread, new_as_of, reasons)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               on conflict (place_id, source_id) where state = 'open' do update set
                 run_id = excluded.run_id, new_rating = excluded.new_rating, new_count = excluded.new_count,
                 new_spread = excluded.new_spread, new_as_of = excluded.new_as_of, reasons = excluded.reasons""",
            (
                place_id,
                src.id,
                run_id,
                old[0],
                old[1],
                p.rating,
                p.rating_count,
                Jsonb(p.spread) if p.spread else None,
                p.fetched_at.date(),
                reasons,
            ),
        )

    def replace_excerpts(self, src: SourceInfo, place_id: str, excerpts: list, market: str) -> int:
        self.cur.execute(
            "delete from public.place_review_excerpts where source_id = %s and place_id = %s", (src.id, place_id)
        )
        n = 0
        for e in excerpts[:5]:
            self.cur.execute(
                """insert into public.place_review_excerpts (place_id, source_id, body, rating, review_date, market)
                   values (%s, %s, %s, %s, %s, %s)""",
                (place_id, src.id, e.text, e.rating, e.review_date, market),
            )
            n += self.cur.rowcount  # 0 when the text's hash is blocked (B27's trigger)
        return n

    def forget(self, src: SourceInfo, place_ids: list[str]) -> int:
        """An opt-out landed since the last import: what this source holds about the place goes."""
        for pid in place_ids:
            self.cur.execute("select private.own_forget_place(%s, %s)", (src.id, pid))
        return len(place_ids)

    def write_event(self, src: SourceInfo, e: OwnEvent, venue_place_id: str | None, publish: bool) -> str:
        item = event_item_id(src, e.external_id)
        url = e.page_url or e.ticket_url or PLATFORM_HOME.get(src.platform or "other", PLATFORM_HOME["other"])
        payload = {
            "kind": "event",
            "id": item,
            "title": e.title,
            "start": e.starts_at.isoformat(),
            "end": e.ends_at.isoformat() if e.ends_at else None,
            "timezone": "Africa/Nairobi",
            "category": e.category,
            "venue_name": e.venue_name,
            "venue_place_id": venue_place_id,
            "lat": e.venue_lat,
            "lng": e.venue_lng,
            "price_min": e.price_from,
            "currency": e.currency or "KES",
            "ticket_url": e.ticket_url,
            "sources": [
                {
                    "source": discovery_source_id(src),
                    "source_type": "web_search",
                    "url": url,
                    "licence": "own_collected",
                    "fetched_at": e.fetched_at.isoformat(),
                    "external_id": e.external_id,
                }
            ],
            "first_seen": e.fetched_at.isoformat(),
            "last_checked": e.fetched_at.isoformat(),
        }
        facts = {k: v for k, v in payload.items() if k not in ("sources", "id", "kind")}
        decision, visibility = ("publish", "live") if publish else ("queue", "pending")
        loc = (e.venue_lng, e.venue_lat) if e.venue_lat is not None and e.venue_lng is not None else (None, None)
        self.cur.execute(
            """insert into public.discovery_items (id, kind, title, category, start_at, end_at, venue_name, location, status,
                                                   confidence, decision, visibility, payload, first_seen, last_checked)
               values (%s, 'event', %s, %s, %s, %s, %s,
                       case when %s::float8 is null then null
                            else extensions.st_setsrid(extensions.st_makepoint(%s, %s), 4326)::extensions.geography end,
                       'scheduled', %s, %s, %s, %s, %s, %s)
               on conflict (id) do update set
                 title = excluded.title, category = excluded.category, start_at = excluded.start_at,
                 end_at = excluded.end_at, venue_name = excluded.venue_name, payload = excluded.payload,
                 last_checked = excluded.last_checked
               where not public.discovery_items.human_resolved
                 and public.discovery_items.visibility not in ('taken_down', 'off')
               returning (xmax = 0)""",
            (
                item,
                e.title,
                e.category,
                e.starts_at,
                e.ends_at,
                e.venue_name,
                loc[0],
                loc[0],
                loc[1],
                min(0.999, src.reliability),
                decision,
                visibility,
                Jsonb(payload, dumps=dumps),
                e.fetched_at,
                e.fetched_at,
            ),
        )
        row = self.cur.fetchone()
        if row is None:
            return "kept_as_decided"
        self.cur.execute(
            """insert into public.discovery_item_sources (item_id, source_id, member_id, url, licence, fetched_at, facts)
               values (%s, %s, %s, %s, 'own_collected', %s, %s)
               on conflict (item_id, source_id, member_id) do update set url = excluded.url,
                 fetched_at = excluded.fetched_at, facts = excluded.facts""",
            (item, discovery_source_id(src), e.external_id, url, e.fetched_at, Jsonb(facts, dumps=dumps)),
        )
        if not publish and row[0]:
            self.cur.execute(
                """insert into public.discovery_queue (item_id, reasons, confidence, due_by)
                   values (%s, %s, %s, now() + make_interval(hours => %s))
                   on conflict (item_id) where resolved_at is null do nothing""",
                (item, Jsonb(["new source (own data, not yet onboarded)"]), min(0.999, src.reliability), QUEUE_HOURS),
            )
        return ("published" if publish else "queued") if row[0] else "updated"

    def write_trends(self, src: SourceInfo, rows: list[dict]) -> dict[str, int]:
        if not rows:
            return {"written": 0, "skipped": 0}
        self.cur.execute("select ranking.record_buzz(%s)", (Jsonb(rows, dumps=dumps),))
        res = self.cur.fetchone()[0] or {}
        return {"written": int(res.get("written", 0)), "skipped": int(res.get("skipped", 0))}
