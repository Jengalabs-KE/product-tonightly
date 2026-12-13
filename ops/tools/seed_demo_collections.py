#!/usr/bin/env python3
"""Demo collections for staging: fill the 12 curated collections from our own open data.

Run by hand, through infra/staging/seed-demo-collections.sh. It is a DRY RUN unless --apply is given.

    bash infra/staging/seed-demo-collections.sh                 what it would do on staging
    bash infra/staging/seed-demo-collections.sh --apply         do it
    bash infra/staging/seed-demo-collections.sh --undo --apply  remove every demo collection

These venues are NOT checked by a person. That is why every title ends in "(demo)", why this is never
part of a deploy, and why running it is the founder's yes.

What it does
  * Picks each collection's venues or events by the `must` and `never` rules of
    ops/collections/collections.toml, as far as our columns can show them. A venue that cannot be
    shown to meet a rule is left out. The `prefer` and `spread` rules are not applied.
  * Publishes a collection only when it reaches its `min_items`.
  * Writes only rows that carry both its own fixed id and the slug `demo-<collection>`.
  * Leaves alone a collection a person built, and removes the demo that would sit beside it.
  * Leaves down a demo that someone took down.
  * Safe to run twice: the second run changes nothing unless the data changed.

Which databases: only one on this computer's own Docker, named `tonightly_staging` (which must also
carry the staging deploy's mark) or `tonightly_test...` / `tonightly_demo...`. Anything else is
refused before a connection is made.

Exit codes: 0 ok, 1 database error, 2 refused.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
import re
import subprocess
import sys
import uuid
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from collections_load import DEFAULT_TOML, NAMESPACE, Definition, Refused, parse_definitions  # noqa: E402

STAGING_DB = "tonightly_staging"
LOCAL_DB = re.compile(r"^tonightly_(test|demo)(_[a-z0-9]+)*$")
NOT_DEMO_NAMES = re.compile(r"prod|live", re.I)
CONTAINER = "supabase_db_tonightly"
TITLE_SUFFIX = " (demo)"


# ---------------------------------------------------------------------------------------------
# The guard
# ---------------------------------------------------------------------------------------------

def check_database_name(name: str) -> None:
    """Fail closed: only the names we know are staging or a local test."""
    if (name == STAGING_DB or LOCAL_DB.match(name)) and not NOT_DEMO_NAMES.search(name):
        return
    raise Refused(f"'{name}' is not clearly a staging or local test database. Only {STAGING_DB}, "
                  "tonightly_test... and tonightly_demo... are allowed.")


def check_docker_is_local(env: dict[str, str], runner=subprocess.run) -> None:
    """`docker exec` goes wherever the Docker client points, so it must point at this computer."""
    host = env.get("DOCKER_HOST", "")
    if host and not host.startswith("unix://"):
        raise Refused("DOCKER_HOST points somewhere other than this computer's Docker")
    context = env.get("DOCKER_CONTEXT", "")
    if not context:
        r = runner(["docker", "context", "show"], capture_output=True, text=True, timeout=30)
        context = r.stdout.strip() if r.returncode == 0 else "unknown"
    if context != "default":
        raise Refused(f"the Docker context is '{context}', not 'default' (this computer)")


# ---------------------------------------------------------------------------------------------
# The rules, as far as our columns can show them
# ---------------------------------------------------------------------------------------------

def _open_at(day: int, hour: int, minute: int = 0) -> str:
    """True when the venue's own hours say it is open then (0 = Monday). Unknown hours give null."""
    return f"ranking.week_ranges(p.hours) @> {day * 1440 + hour * 60 + minute}"


def _tag(slug: str, by_venue: bool = False) -> str:
    origin = " and pt.origin = 'venue'" if by_venue else ""
    return (f"exists (select 1 from public.place_tags pt join public.tags t on t.id = pt.tag_id "
            f"where pt.place_id = p.id and t.slug = '{slug}'{origin})")


def _near(points: list[tuple[float, float]], metres: int) -> str:
    return "(" + " or ".join(
        f"extensions.st_dwithin(p.location, extensions.st_setsrid(extensions.st_makepoint({lng}, {lat}), 4326)::extensions.geography, {metres})"
        for lat, lng in points) + ")"


# CBD, Upper Hill and Westlands. About 4 km is the "15 minutes' drive" of the after-work rule.
OFFICES = [(-1.2864, 36.8226), (-1.2990, 36.8150), (-1.2676, 36.8108)]
WEEKDAYS_17 = " and ".join(_open_at(d, 17) for d in range(5))
EVENINGS_17 = " + ".join(f"coalesce(({_open_at(d, 17)})::int, 0)" for d in range(7))
BARS = "('bar', 'pub', 'wine_bar', 'cocktail_bar', 'beer_garden', 'sports_bar', 'gastropub', 'bar_and_grill_restaurant')"
OPEN_SPACE = "('park', 'national_park', 'botanical_garden', 'garden', 'playground', 'amusement_park', 'zoo')"


@dataclass(frozen=True)
class Rule:
    where: str | None  # SQL on public.places p (or public.events e); None = nothing we hold can show it
    needs: str         # said when too few are found


RULES: dict[str, Rule] = {
    "friday-westlands": Rule(
        "exists (select 1 from public.areas a where a.id = p.area_id and a.slug = 'westlands') "
        f"and {_open_at(4, 22, 1)} and (p.group_capacity >= 6 or {_tag('big-groups', True)}) "
        "and p.category in ('food', 'drinks', 'nightlife')",
        "venues in Westlands with Friday late hours and a stated group of 6 (open data has no group size)"),
    "big-table": Rule(
        "p.group_capacity >= 8 and p.booking_method in ('whatsapp', 'call', 'partner')",
        "venues that say they seat 8 and take a booking (open data has neither)"),
    "sunday-brunch": Rule(
        f"({_tag('brunch')} or p.subcategory in ('brunch', 'breakfast_and_brunch_restaurant')) and {_open_at(6, 11)}",
        "brunch places whose hours show them open on Sunday morning"),
    "rooftops": Rule(
        f"{_tag('rooftop', True)} and ({EVENINGS_17}) >= 4",
        "a rooftop the venue itself confirmed, with evening hours (open data has no rooftop fact)"),
    "under-1500": Rule(
        "p.currency = 'KES' and p.price_per_head_minor <= 150000 and p.last_verified > now() - interval '90 days'",
        "a price per head checked in the last 90 days (open data has no prices)"),
    "after-work": Rule(
        f"(p.category = 'drinks' or p.subcategory in {BARS}) and coalesce(p.subcategory, '') <> 'dance_club' "
        f"and {WEEKDAYS_17} and {_near(OFFICES, 4000)}",
        "bars near the offices whose hours show them open at 17:00 every weekday"),
    "live-music-week": Rule(
        "e.label = 'verified' and e.starts_at > now() and e.starts_at <= now() + interval '7 days' "
        "and e.price_from_minor is not null and e.category in ('events', 'nightlife', 'culture') "
        "and e.subcategories && array['live-music', 'nightlife-live-music', 'jazz', 'concert', 'concerts']",
        "verified music events in the next 7 days with a price"),
    "day-pass": Rule(None, "a live hotel offer with a price, an end date and a booking link (none is live yet)"),
    "family-saturday": Rule(
        f"(p.subcategory in {OPEN_SPACE} or {_tag('kid-friendly', True)}) and {_open_at(5, 12)} "
        "and coalesce(p.age_limit, 0) < 18 and p.category not in ('drinks', 'nightlife')",
        "parks and gardens whose hours show them open on Saturday"),
    "birthday-night": Rule(None, "whether the venue allows a cake or sets up a celebration (we do not hold this)"),
    "new-this-month": Rule(
        "p.status = 'open' and exists (select 1 from public.venue_changes v where v.place_id = p.id and v.type = 'opening' "
        "and v.checked_by is not null and v.effective_date between current_date - 60 and current_date)",
        "openings of the last 60 days that a person checked"),
    "big-events-2027": Rule(None, "dates confirmed for 2027 (the recurring list has too few, and they are not loaded as events)"),
}


def candidates_sql(d: Definition) -> str | None:
    """The ids that meet the collection's rules, best-known first. Takedowns and opt-outs never."""
    rule = RULES[d.slug]
    if rule.where is None:
        return None
    if d.kind == "events":
        return f"""\
with c as materialized (
  select e.id, e.place_id, e.starts_at from public.events e
   where e.city_id = :'city'::uuid and e.listing_status = 'live' and e.status not in ('cancelled', 'postponed')
     and ({rule.where})
)
select c.id::text from c
 where private.admin_takedown_hold('events', c.id) is null
   and (c.place_id is null or (
         private.admin_takedown_hold('places', c.place_id) is null and not private.admin_venue_opted_out(c.place_id)
         and exists (select 1 from public.places p where p.id = c.place_id and p.listing_status = 'live')
         and not exists (select 1 from public.venue_messaging_optins o where o.place_id = c.place_id and (o.opted_out_at is not null or o.paused))))
 order by c.starts_at, c.id
 limit {int(d.max_items)};"""
    return f"""\
with c as materialized (
  select p.id, p.name, p.claimed_by, p.confidence from public.places p
   where p.city_id = :'city'::uuid and p.listing_status = 'live' and p.status in ('open', 'unverified')
     and ({rule.where})
), ok as (
  -- One row per name: open data often holds the same venue twice.
  select distinct on (lower(c.name)) c.* from c
   where private.admin_takedown_hold('places', c.id) is null and not private.admin_venue_opted_out(c.id)
     and not exists (select 1 from public.venue_messaging_optins o where o.place_id = c.id and (o.opted_out_at is not null or o.paused))
   order by lower(c.name), c.confidence desc nulls last, c.id
)
select ok.id::text from ok
 order by (ok.claimed_by is not null) desc, ok.confidence desc nulls last, lower(ok.name), ok.id
 limit {int(d.max_items)};"""


def demo_id(slug: str) -> str:
    return str(uuid.uuid5(NAMESPACE, "plansy-demo-collection:" + slug))


def demo_title(d: Definition) -> str:
    return d.title[: 80 - len(TITLE_SUFFIX)] + TITLE_SUFFIX


# A collection a person built: the same collection (by slug, by the loader's id or by title) that is
# not a demo and holds something or is published.
PERSON_BUILT = """\
exists (select 1 from public.curated_collections x
         where x.id <> :'id'::uuid and coalesce(x.slug, '') not like 'demo-%'
           and (x.slug = :'real' or x.id = :'loader'::uuid or lower(x.title) = lower(:'real_title'))
           and (x.published or (jsonb_typeof(x.items) = 'array' and x.items <> '[]'::jsonb)))"""


# ---------------------------------------------------------------------------------------------
# The database, through the container's own psql (the host has none)
# ---------------------------------------------------------------------------------------------

class Database:
    def __init__(self, name: str, container: str = CONTAINER, runner=subprocess.run):
        check_database_name(name)
        self.name = name
        self.container = container
        self._run = runner

    def rows(self, sql: str, variables: dict[str, str] | None = None) -> list[list[str]]:
        args = ["docker", "exec", "-i", self.container, "psql", "-X", "-q", "--csv", "-t", "-v", "ON_ERROR_STOP=1",
                "-U", "postgres", "-d", self.name]
        for k, v in (variables or {}).items():
            args += ["-v", f"{k}={v}"]
        try:
            r = self._run(args, input=sql, capture_output=True, text=True, timeout=600)
        except FileNotFoundError:
            raise RuntimeError("Docker is not installed here")
        except subprocess.TimeoutExpired:
            raise RuntimeError("the database did not answer in 10 minutes")
        if r.returncode != 0:
            raise RuntimeError(f"database error: {(r.stderr or '').strip() or 'psql exited ' + str(r.returncode)}")
        return list(csv.reader(io.StringIO(r.stdout)))

    def check_is_what_it_says(self) -> None:
        name, staging, ready = self.rows(
            "select current_database(), to_regclass('staging_ops.applied') is not null, "
            "exists (select 1 from information_schema.columns where table_schema = 'public' "
            "and table_name = 'curated_collections' and column_name = 'slug');")[0]
        if name != self.name:
            raise Refused(f"asked for {self.name} but reached {name}")
        if name == STAGING_DB and staging != "t":
            raise Refused(f"{name} does not carry the staging deploy's mark (staging_ops.applied)")
        if ready != "t":
            raise Refused("the collections migration is not applied here; deploy first")


# ---------------------------------------------------------------------------------------------
# The run
# ---------------------------------------------------------------------------------------------

def _values(d: Definition) -> dict[str, str]:
    return {"id": demo_id(d.slug), "slug": "demo-" + d.slug, "real": d.slug, "real_title": d.title, "loader": d.uuid}


def seed(db: Database, defs: list[Definition], apply: bool, out=print) -> int:
    city = db.rows("select id::text from public.cities where slug = 'nairobi';")
    if not city:
        raise Refused("there is no Nairobi city row here")
    city_id = city[0][0]
    script: list[tuple[str, dict[str, str]]] = []
    published = 0
    for d in defs:
        v = _values(d)
        person = db.rows(f"select {PERSON_BUILT};", v)[0][0] == "t"
        have = db.rows("select slug, published::text, title, items::text from public.curated_collections where id = :'id'::uuid;", v)
        mine = bool(have) and have[0][0] == v["slug"]
        taken = db.rows("select count(*) from public.curated_collections where slug = :'slug' and id <> :'id'::uuid;", v)[0][0] != "0"
        remove = ("delete from public.curated_collections where id = :'id'::uuid and slug = :'slug';", v)

        if (have and not mine) or taken:
            line = "left alone: a row this tool did not write uses its id or slug"
        elif person:
            line = "left alone: a person built it" + ("; its demo is removed" if mine else "")
            if mine:
                script.append(remove)
        else:
            sql = candidates_sql(d)
            ids = [r[0] for r in db.rows(sql, {"city": city_id})] if sql else []
            if len(ids) < d.min_items:
                line = f"not published: {len(ids)} of at least {d.min_items}; needs {RULES[d.slug].needs}"
                if mine:
                    line += "; the old demo is removed"
                    script.append(remove)
            elif mine and have[0][1] != "true":
                line = "left down: someone took this demo down"
            else:
                key = "event_id" if d.kind == "events" else "place_id"
                items = [{key: i} for i in ids]
                published += 1
                if mine and json.loads(have[0][3]) == items and have[0][2] == demo_title(d):
                    line = f"unchanged: {len(ids)} items, published"
                else:
                    line = f"publish: {len(ids)} items" + (" (updated)" if mine else "")
                    # The checks are repeated in the write, in case something changed since the read.
                    script.append((f"""\
insert into public.curated_collections (id, city_id, occasion, title, slug, items, published, published_at)
select :'id'::uuid, :'city'::uuid, :'occasion', :'title', :'slug', :'items'::jsonb, true, now()
 where not {PERSON_BUILT}
   and not exists (select 1 from public.curated_collections s where s.slug = :'slug' and s.id <> :'id'::uuid)
on conflict (id) do update set title = excluded.title, occasion = excluded.occasion, items = excluded.items, updated_at = now()
 where public.curated_collections.slug = excluded.slug and public.curated_collections.published;""",
                                   {**v, "city": city_id, "occasion": d.occasion, "title": demo_title(d), "items": json.dumps(items)}))
        out(f"  {d.slug:<18} {line}")

    out(f"{published} of {len(defs)} collections can be shown as demos.")
    if not script:
        out("Nothing to change.")
    elif not apply:
        out(f"Dry run: {len(script)} change(s) not made. Add --apply to make them.")
    else:
        for sql, variables in script:
            db.rows(sql, variables)
        out(f"Made {len(script)} change(s).")
    return 0


def undo(db: Database, defs: list[Definition], apply: bool, out=print) -> int:
    found = 0
    for d in defs:
        v = _values(d)
        if db.rows("select count(*) from public.curated_collections where id = :'id'::uuid and slug = :'slug';", v)[0][0] == "0":
            continue
        found += 1
        out(f"  {d.slug:<18} {'removed' if apply else 'would be removed'}")
        if apply:
            db.rows("delete from public.curated_collections where id = :'id'::uuid and slug = :'slug';", v)
    out(f"{found} demo collection(s) {'removed' if apply else 'to remove; add --apply'}." if found else "No demo collections here.")
    return 0


def main(argv: list[str] | None = None, env: dict[str, str] | None = None, runner=subprocess.run) -> int:
    ap = argparse.ArgumentParser(description="Fill demo collections on staging or a local test database.")
    ap.add_argument("--db", default=STAGING_DB, help=f"database name (default {STAGING_DB})")
    ap.add_argument("--apply", action="store_true", help="write; without it nothing changes")
    ap.add_argument("--undo", action="store_true", help="remove the demo collections")
    a = ap.parse_args(argv)
    env = dict(os.environ) if env is None else env
    try:
        db = Database(a.db, env.get("SUPABASE_DB_CONTAINER") or CONTAINER, runner)
        check_docker_is_local(env, runner)
        defs = parse_definitions(DEFAULT_TOML)
        missing = [d.slug for d in defs if d.slug not in RULES]
        if missing:
            raise Refused(f"no rules written here for: {', '.join(missing)}")
        db.check_is_what_it_says()
        print(f"{'Undo' if a.undo else 'Demo collections'} on {a.db}{'' if a.apply else ' (dry run)'}")
        return (undo if a.undo else seed)(db, defs, a.apply)
    except Refused as e:
        print(f"Refused: {e}", file=sys.stderr)
        return 2
    except RuntimeError as e:
        print(f"Failed: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
