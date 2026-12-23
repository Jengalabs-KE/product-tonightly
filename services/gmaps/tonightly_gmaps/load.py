"""What one record becomes in the database, and the store that writes it.

Everything stays in this source's own layer, and no value from here can become a shown value:
  * NO place_field_values row is ever written. Those rows feed private.recompute_place_fields, which
    copies the winner into public.places; Google content must never be shown on our own map (plan/18).
  * place_sources.raw_facts holds every fact read (name, address, category, hours, price, phone,
    website, status) with its provenance. Staff and service read it; visitors and app users do not.
  * place_ratings_external (rating and count) and place_external_ids (system `google_maps_web`). The
    migration hides this source's ratings and IDs from visitors and app users (plan/18).
The job never creates a place: a Google place that does not match one of ours is skipped, so it
cannot add a place to our map or bring back one that was removed. A "closed" status stays in the
facts for a person (a rival marking a place closed is a known trick).
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from datetime import date
from typing import Protocol

from ._reuse import match as loader
from ._reuse import pii
from .match import Target
from .record import GmapsPlace
from .takedown import Block

# The places a run reads: where people go out. The order breaks ties between places viewed as often.
GOING_OUT = ["drinks", "nightlife", "food", "events", "culture"]
VIEW_DAYS = 30


@dataclass
class LoadRow:
    table: str
    values: dict = field(default_factory=dict)


def load_rows(rec: GmapsPlace, place_id: str, source_id: str) -> list[LoadRow]:
    prov = rec.provenance
    rows: list[LoadRow] = []
    if rec.rating is not None:
        rows.append(LoadRow("place_ratings_external", {
            "place_id": place_id, "source_id": source_id, "source": prov.source, "rating": rec.rating,
            "rating_count": rec.rating_count, "as_of": date.fromisoformat(prov.fetched_at[:10]).isoformat(),
        }))
    rows.append(LoadRow("place_sources", {
        "place_id": place_id, "source": prov.source, "source_id": prov.external_id,
        "licence": "Google Maps public page (Google's terms forbid this; DECISIONS #46)", "attribution": prov.credit,
        "fetched_at": prov.fetched_at, "release": prov.extract_version,
        "raw_facts": {**rec.facts(), "phone": rec.phone, "url": prov.url, "licence_class": prov.licence_class,
                      "credit": prov.credit, "extract_version": prov.extract_version},
    }))
    rows.append(LoadRow("place_external_ids", {
        "place_id": place_id, "system": prov.source, "external_id": prov.external_id,
    }))
    return rows


def scan_rows(rows: list[LoadRow]) -> list[dict[str, str]]:
    """discovery's personal-data scan over every value about to be written (the business phone in
    raw_facts was already normalised by the privacy rules, so it is skipped; every other value is
    scanned, so a planted email or personal number is still caught)."""
    rep = pii.ScanReport()
    for i, r in enumerate(rows):
        values = r.values
        if r.table == "place_sources" and isinstance(values.get("raw_facts"), dict):
            values = {**values, "raw_facts": {k: v for k, v in values["raw_facts"].items() if k != "phone"}}
        for k, v in values.items():
            pii.scan_value(r.table, str(i), k, v, rep, kind="place")
    return rep.findings


@dataclass(frozen=True)
class Source:
    id: str
    paused: bool
    opted_out: bool


class Store(Protocol):
    def source(self) -> Source | None: ...
    def blocks(self) -> list[Block]: ...
    def optouts(self) -> list[tuple[str, str]]: ...
    def targets(self) -> list[Target]: ...
    def with_handles(self, targets: list[Target]) -> list[Target]: ...
    def nearby(self, target: Target) -> list[Target]: ...
    def find_place(self, google_place_id: str) -> str | None: ...
    def write(self, place_id: str, rows: list[LoadRow]) -> None: ...
    def close(self) -> None: ...


class StoppedByDatabase(Exception):
    """Error 55000: the source was paused or the place taken down while we ran. Nothing was written."""


class PgStore:
    """The real database. psycopg is imported only here, so the gate and the dry run need no driver."""

    def __init__(self, url: str) -> None:
        import psycopg

        if not url:
            raise SystemExit("No database: set DATABASE_URL.")
        self._psycopg = psycopg
        self.conn = psycopg.connect(url, connect_timeout=5)

    def source(self) -> Source | None:
        row = self.conn.execute(
            "select id::text, paused, opted_out from public.sources where key = 'google_maps_web'"
        ).fetchone()
        self.conn.commit()
        return Source(*row) if row else None

    def blocks(self) -> list[Block]:
        rows = self.conn.execute(
            "select place_id::text, google_place_id, name_key, lat, lng from public.gmaps_web_takedowns"
        ).fetchall()
        self.conn.commit()
        return [Block(*r) for r in rows]

    def optouts(self) -> list[tuple[str, str]]:
        rows = self.conn.execute("select lower(pattern), scope from public.source_optouts").fetchall()
        self.conn.commit()
        return [(p, s) for p, s in rows]

    def targets(self) -> list[Target]:
        """Our live going-out places with no takedown hold, most viewed first."""
        rows = self.conn.execute(
            """with views as (
                 select place_id, count(*) as n from public.events_raw
                  where name = 'place_viewed' and place_id is not null
                    and occurred_at > now() - make_interval(days => %(days)s)
                  group by place_id)
               select p.id::text, p.name, extensions.st_y(p.location::extensions.geometry),
                      extensions.st_x(p.location::extensions.geometry), p.category, a.name, c.name, p.phone,
                      p.website,
                      (select s.raw_facts ->> 'url' from public.place_sources s
                        where s.place_id = p.id and s.source = 'google_maps_web'
                        order by s.fetched_at desc limit 1),
                      coalesce(v.n, 0)::int
                 from public.places p
                 left join public.areas a on a.id = p.area_id
                 left join public.cities c on c.id = p.city_id
                 left join views v on v.place_id = p.id
                where p.listing_status = 'live' and p.status <> 'closed_permanently'
                  and p.category = any(%(categories)s)
                  and private.admin_takedown_hold('places', p.id) is null
                order by coalesce(v.n, 0) desc, array_position(%(categories)s, p.category),
                         (p.phone is null and p.website is null), p.name, p.id""",
            {"days": VIEW_DAYS, "categories": GOING_OUT},
        ).fetchall()
        self.conn.commit()
        return [Target(i, n, lat, lng, cat, area, city, phone, web, url, views)
                for i, n, lat, lng, cat, area, city, phone, web, url, views in rows]

    def with_handles(self, targets: list[Target]) -> list[Target]:
        """The same places with what an opt-out may name and a targets file does not carry: the
        Instagram and outside IDs we hold, and our website when the file gives none."""
        rows = self.conn.execute(
            """select p.id::text, p.website, p.instagram,
                      coalesce((select array_agg(e.external_id) from public.place_external_ids e
                                 where e.place_id = p.id), '{}')
                 from public.places p where p.id = any(%s::uuid[])""",
            ([t.place_id for t in targets],),
        ).fetchall()
        self.conn.commit()
        held = {i: (web, insta, tuple(ids)) for i, web, insta, ids in rows}
        out = []
        for t in targets:
            web, insta, ids = held.get(t.place_id.lower(), (None, None, ()))
            out.append(replace(t, website=t.website or web, instagram=insta or t.instagram,
                               external_ids=ids or t.external_ids))
        return out

    def nearby(self, target: Target) -> list[Target]:
        """Our other places close by, of any category: a page may fit one of them better."""
        rows = self.conn.execute(
            """select p.id::text, p.name, extensions.st_y(p.location::extensions.geometry),
                      extensions.st_x(p.location::extensions.geometry), p.category, p.phone, p.website
                 from public.places p
                where p.listing_status in ('live', 'candidate') and p.id <> %(id)s::uuid
                  and extensions.st_dwithin(p.location,
                        extensions.st_setsrid(extensions.st_makepoint(%(lng)s, %(lat)s), 4326)::extensions.geography,
                        %(radius)s)""",
            {"id": target.place_id, "lat": target.lat, "lng": target.lng, "radius": loader.NEAR_LARGE_M},
        ).fetchall()
        self.conn.commit()
        return [Target(i, n, lat, lng, cat, phone=phone, website=web) for i, n, lat, lng, cat, phone, web in rows]

    def find_place(self, google_place_id: str) -> str | None:
        row = self.conn.execute(
            """select x.place_id::text from public.place_external_ids x join public.places p on p.id = x.place_id
               where x.system in ('google', 'google_maps_web') and x.external_id = %s
                 and p.listing_status in ('live', 'candidate') limit 1""",
            (google_place_id,),
        ).fetchone()
        self.conn.commit()
        return row[0] if row else None

    def write(self, place_id: str, rows: list[LoadRow]) -> None:
        from psycopg.types.json import Jsonb

        try:
            with self.conn.transaction(), self.conn.cursor() as cur:
                cur.execute("select set_config('tonightly.source', 'google_maps_web', true)")
                # No place_field_values insert and no recompute_place_fields: nothing from this
                # source may become a shown value in public.places.
                for r in rows:
                    v = r.values
                    if r.table == "place_ratings_external":
                        cur.execute(
                            """insert into public.place_ratings_external (place_id, source_id, rating, rating_count, as_of)
                               values (%(place_id)s, %(source_id)s, %(rating)s, %(rating_count)s, %(as_of)s)
                               on conflict (place_id, source_id) do update set rating = excluded.rating,
                                 rating_count = excluded.rating_count, as_of = excluded.as_of""",
                            v,
                        )
                    elif r.table == "place_sources":
                        cur.execute(
                            """insert into public.place_sources (place_id, source, source_id, licence, attribution, fetched_at, release, raw_facts)
                               values (%(place_id)s, %(source)s, %(source_id)s, %(licence)s, %(attribution)s, %(fetched_at)s, %(release)s, %(raw_facts)s)
                               on conflict (source, source_id) do update set place_id = excluded.place_id,
                                 fetched_at = excluded.fetched_at, release = excluded.release, raw_facts = excluded.raw_facts""",
                            {**v, "raw_facts": Jsonb(v["raw_facts"])},
                        )
                    elif r.table == "place_external_ids":
                        cur.execute(
                            """insert into public.place_external_ids (place_id, system, external_id)
                               values (%(place_id)s, %(system)s, %(external_id)s)
                               on conflict (system, external_id) do nothing""",
                            v,
                        )
        except self._psycopg.errors.ObjectNotInPrerequisiteState as e:
            raise StoppedByDatabase(str(e).splitlines()[0]) from e

    def close(self) -> None:
        self.conn.close()
