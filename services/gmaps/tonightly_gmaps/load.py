"""What one record becomes in the database, and the store that writes it.

Everything stays in this source's own layer:
  * place_field_values rows with licence class `public_page`. B08's private.recompute_place_fields
    ranks by licence class first (venue 1, ours 2, open 3, partner 4, public_page 5, vendor 6), so a
    value from here never replaces one from a venue, our checks, Overture or OSM; it can only fill a
    field no better source has, or beat a vendor value.
  * place_ratings_external (rating and count), place_sources (the provenance and the facts),
    place_external_ids (system `google_maps_web`). The migration hides this source's ratings and IDs
    from visitors and app users (plan/18).
The job never creates a place: a Google place that does not match one of ours is skipped, so it
cannot add a place to our map or bring back one that was removed. A "closed" status is never written
as a field value (a rival marking a place closed is a known trick); it stays in the facts for a person.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date
from typing import Protocol

from ._reuse import pii
from .record import GmapsPlace
from .takedown import Block

FIELDS = ("name", "address", "category", "subcategory", "hours", "price_band", "phone", "website")


@dataclass
class LoadRow:
    table: str
    values: dict = field(default_factory=dict)


def load_rows(rec: GmapsPlace, place_id: str, source_id: str) -> list[LoadRow]:
    prov = rec.provenance
    rows: list[LoadRow] = []
    for f in FIELDS:
        v = getattr(rec, f)
        if v is None:
            continue
        rows.append(LoadRow("place_field_values", {
            "place_id": place_id, "field": f, "value": v, "source_id": source_id,
            "source": prov.source, "licence_class": prov.licence_class, "fetched_at": prov.fetched_at,
        }))
    if rec.status == "open":
        rows.append(LoadRow("place_field_values", {
            "place_id": place_id, "field": "status", "value": "open", "source_id": source_id,
            "source": prov.source, "licence_class": prov.licence_class, "fetched_at": prov.fetched_at,
        }))
    if rec.rating is not None:
        rows.append(LoadRow("place_ratings_external", {
            "place_id": place_id, "source_id": source_id, "source": prov.source, "rating": rec.rating,
            "rating_count": rec.rating_count, "as_of": date.fromisoformat(prov.fetched_at[:10]).isoformat(),
        }))
    rows.append(LoadRow("place_sources", {
        "place_id": place_id, "source": prov.source, "source_id": prov.external_id,
        "licence": "Google Maps public page (terms not cleared)", "attribution": prov.credit,
        "fetched_at": prov.fetched_at, "release": prov.extract_version,
        "raw_facts": {**rec.facts(), "url": prov.url, "licence_class": prov.licence_class,
                      "credit": prov.credit, "extract_version": prov.extract_version},
    }))
    rows.append(LoadRow("place_external_ids", {
        "place_id": place_id, "system": prov.source, "external_id": prov.external_id,
    }))
    return rows


def scan_rows(rows: list[LoadRow]) -> list[dict[str, str]]:
    """discovery's personal-data scan over every value about to be written (the business phone field
    is kept by the privacy rules and skipped, as discovery's own scan does)."""
    rep = pii.ScanReport()
    for i, r in enumerate(rows):
        if r.table == "place_field_values" and r.values.get("field") == "phone":
            continue
        for k, v in r.values.items():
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
                fields: list[str] = []
                for r in rows:
                    v = r.values
                    if r.table == "place_field_values":
                        cur.execute(
                            """insert into public.place_field_values (place_id, field, value, source_id, licence_class, fetched_at)
                               select %(place_id)s::uuid, %(field)s::text, %(value)s::jsonb, %(source_id)s::uuid,
                                      %(licence_class)s::text, %(fetched_at)s::timestamptz
                               where %(value)s::jsonb is distinct from (
                                 select x.value from public.place_field_values x
                                 where x.place_id = %(place_id)s::uuid and x.field = %(field)s::text and x.source_id = %(source_id)s::uuid
                                 order by x.fetched_at desc limit 1)""",
                            {**v, "value": Jsonb(v["value"])},
                        )
                        fields.append(v["field"])
                    elif r.table == "place_ratings_external":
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
                cur.execute("select private.recompute_place_fields(%s::uuid, %s::text[], false)", (place_id, fields))
        except self._psycopg.errors.ObjectNotInPrerequisiteState as e:
            raise StoppedByDatabase(str(e).splitlines()[0]) from e

    def close(self) -> None:
        self.conn.close()
