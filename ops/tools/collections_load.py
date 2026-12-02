#!/usr/bin/env python3
"""B38: load the 12 curated-collection definitions into a LOCAL or TEST database, unpublished.

Standard library only (Python 3.11+) plus the `psql` program. Run it like this:

    python3 ops/tools/collections_load.py postgresql://localhost:54322/postgres --dry-run
    python3 ops/tools/collections_load.py postgresql://localhost:54322/postgres
    python3 ops/tools/collections_load.py postgresql://staging.example.test/db --staging

What it writes (and nothing else):
  * `public.curated_collections`: one row per collection with the same id on every run, the city, the
    occasion and the title, `items = []` and `published = false`.
  * `ops.collection_definitions`: kind, size, re-check days, publish date, promise and the rules
    (must, prefer, never, spread). `curated_collections` has no columns for these, so they live in this
    side table. It is created only when you pass --create-definitions-table (the SQL is printed in
    --dry-run); a migration should adopt it later.

What it never does:
  * It never writes a venue. `items` is always `[]` on insert and is never touched on update. The curator
    picks venues after a person has checked them (ops/collections/README.md).
  * It never publishes, never touches a collection that is already published, never deletes.
  * It refuses a database that is not on this computer unless --staging is given. There is no production
    option, and a host name that looks like production is refused even with --staging.

Run it twice and the second run changes nothing: it reads first and writes only what differs.
Exit codes: 0 ok, 1 database error, 2 refused (bad arguments, bad URL, bad collections.toml).
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import io
import json
import os
import re
import subprocess
import sys
import tomllib
import uuid
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
from opscheck import OPS  # noqa: E402  (same folder; gives the default collections.toml path)

DEFAULT_TOML = OPS / "collections/collections.toml"
EXPECTED_COUNT = 12
# Fixed namespace so a collection id maps to the same uuid in every database and on every run.
NAMESPACE = uuid.UUID("5b4d0c38-0000-4b38-8000-706c616e7379")

KINDS = {"places", "events"}
SLUG = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
# Fields every entry must carry. `prefer` and `spread` are optional (a collection may have none).
REQUIRED = ("id", "title", "occasion", "promise", "kind", "min_items", "max_items", "must", "never",
            "recheck_days", "publish_by")
OPTIONAL = ("prefer", "spread")


class Refused(Exception):
    """The run is refused before anything is written. The message is plain English."""


# ---------------------------------------------------------------------------------------------
# collections.toml -> definitions
# ---------------------------------------------------------------------------------------------

@dataclass(frozen=True)
class Definition:
    slug: str
    uuid: str
    title: str
    occasion: str
    promise: str
    kind: str
    min_items: int
    max_items: int
    recheck_days: int
    publish_by: str  # YYYY-MM-DD
    rules: dict      # {"must": [...], "prefer": [...], "never": [...], "spread": "..."}


def _is_int(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _str_list(v) -> bool:
    return isinstance(v, list) and all(isinstance(x, str) and x.strip() for x in v)


def parse_definitions(path: Path, expect: int | None = EXPECTED_COUNT) -> list[Definition]:
    """Read and check every entry. Raises Refused naming each bad entry by id. Touches no database."""
    try:
        data = tomllib.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise Refused(f"{path}: file not found")
    except tomllib.TOMLDecodeError as e:
        raise Refused(f"{path}: not valid TOML ({e})")
    entries = data.get("collection")
    if not isinstance(entries, list) or not entries:
        raise Refused(f"{path}: no [[collection]] entries")

    errs: list[str] = []
    out: list[Definition] = []
    seen: set[str] = set()
    for n, c in enumerate(entries, 1):
        raw_id = c.get("id") if isinstance(c, dict) else None
        label = f"collection '{raw_id}'" if isinstance(raw_id, str) and raw_id else f"collection #{n} (no id)"
        if not isinstance(c, dict):
            errs.append(f"{label}: not a table")
            continue
        before = len(errs)
        for k in REQUIRED:
            if k not in c:
                errs.append(f"{label}: missing field '{k}'")
        for k in c:
            if k not in REQUIRED and k not in OPTIONAL:
                errs.append(f"{label}: unknown field '{k}'")
        if len(errs) > before:
            continue  # do not type-check an entry that is already missing fields
        if not isinstance(c["id"], str) or not SLUG.match(c["id"]):
            errs.append(f"{label}: id must be a lowercase slug like 'friday-westlands'")
        elif c["id"] in seen:
            errs.append(f"{label}: duplicate id")
        if isinstance(c["id"], str):
            seen.add(c["id"])
        for k in ("title", "occasion", "promise"):
            if not isinstance(c[k], str) or not c[k].strip():
                errs.append(f"{label}: '{k}' must be non-empty text")
        if isinstance(c["title"], str) and len(c["title"]) > 80:
            errs.append(f"{label}: title is over 80 characters")
        if c["kind"] not in KINDS:
            errs.append(f"{label}: kind must be one of {sorted(KINDS)}, got {c['kind']!r}")
        for k in ("min_items", "max_items", "recheck_days"):
            if not _is_int(c[k]) or c[k] < 1:
                errs.append(f"{label}: '{k}' must be a whole number, 1 or more")
        if _is_int(c["min_items"]) and _is_int(c["max_items"]) and c["min_items"] > c["max_items"]:
            errs.append(f"{label}: min_items is more than max_items")
        pb = c["publish_by"]
        if isinstance(pb, dt.date):  # an unquoted TOML date
            pb = pb.isoformat()
        try:
            if not isinstance(pb, str):
                raise ValueError
            dt.date.fromisoformat(pb)
        except ValueError:
            errs.append(f"{label}: publish_by must be a date like 2027-02-22")
        for k in ("must", "never", "prefer"):
            if k in c and not _str_list(c[k]):
                errs.append(f"{label}: '{k}' must be a list of non-empty text")
        if "spread" in c and not isinstance(c["spread"], str):
            errs.append(f"{label}: 'spread' must be text")
        if len(errs) > before:
            continue
        out.append(Definition(
            slug=c["id"], uuid=str(uuid.uuid5(NAMESPACE, "plansy-collection:" + c["id"])),
            title=c["title"].strip(), occasion=c["occasion"].strip(), promise=c["promise"].strip(),
            kind=c["kind"], min_items=c["min_items"], max_items=c["max_items"],
            recheck_days=c["recheck_days"], publish_by=pb,
            rules={"must": list(c["must"]), "prefer": list(c.get("prefer", [])),
                   "never": list(c["never"]), "spread": c.get("spread", "")}))
    if errs:
        raise Refused("collections.toml has problems, nothing was loaded:\n  " + "\n  ".join(errs))
    if expect is not None and len(out) != expect:
        raise Refused(f"collections.toml has {len(out)} collections, the beta needs {expect}; nothing was loaded")
    return out


# ---------------------------------------------------------------------------------------------
# The database guard: local only, unless --staging. No production option.
# ---------------------------------------------------------------------------------------------

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
ALLOWED_PARAMS = {"host", "hostaddr", "port", "sslmode", "connect_timeout", "application_name"}
PRODUCTION_NAME = re.compile(r"(^|[.-])prod(uction)?([.-]|$)", re.I)


def _netloc_hosts(netloc: str) -> list[str]:
    hostpart = netloc.rsplit("@", 1)[-1]
    hosts = []
    for h in hostpart.split(","):
        h = h.strip()
        if h.startswith("["):                      # [::1]:5432
            h = h[1:].split("]", 1)[0]
        elif h.count(":") == 1:                    # name:5432
            h = h.split(":", 1)[0]
        hosts.append(h.lower())
    return [h for h in hosts if h]


def check_url(url: str, staging: bool) -> str:
    """Return a safe one-line description of the target (no password) or raise Refused."""
    p = urlsplit(url)
    if p.scheme not in ("postgres", "postgresql"):
        raise Refused("the database must be given as a URL: postgresql://localhost:PORT/DBNAME")
    query = parse_qs(p.query, keep_blank_values=True)
    bad = sorted(set(query) - ALLOWED_PARAMS)
    if bad:
        raise Refused(f"URL option not allowed: {', '.join(bad)} (only {', '.join(sorted(ALLOWED_PARAMS))})")
    # libpq lets ?host= and ?hostaddr= override the host in the URL, so check what it would really use.
    hosts = [h.lower() for v in query.get("host", []) for h in v.split(",") if h] or _netloc_hosts(p.netloc)
    addrs = [a.lower() for v in query.get("hostaddr", []) for a in v.split(",") if a]
    if not hosts:
        raise Refused("the URL names no host; use postgresql://localhost:PORT/DBNAME")
    non_local = [h for h in hosts if h not in LOCAL_HOSTS and not h.startswith("/")]
    non_local += [a for a in addrs if a not in LOCAL_HOSTS]
    if non_local:
        if not staging:
            raise Refused(f"refusing {', '.join(non_local)}: not a local database. This tool runs only on "
                          "localhost; a staging database needs --staging. There is no production option.")
        for h in non_local:
            if PRODUCTION_NAME.search(h):
                raise Refused(f"refusing {h}: the name looks like production. There is no production option.")
    db = p.path.lstrip("/") or "(default)"
    return f"{', '.join(hosts)} / {db}" + (" [STAGING]" if non_local else "")


# ---------------------------------------------------------------------------------------------
# The plan: read what is there, decide what differs.
# ---------------------------------------------------------------------------------------------

DEFINITIONS_DDL = """\
create schema if not exists ops;
create table if not exists ops.collection_definitions (
  collection_id uuid primary key references public.curated_collections (id) on delete cascade,
  slug          text not null unique,
  kind          text not null check (kind in ('places', 'events')),
  min_items     integer not null check (min_items > 0),
  max_items     integer not null check (max_items >= min_items),
  recheck_days  integer not null check (recheck_days > 0),
  publish_by    date not null,
  promise       text not null,
  rules         jsonb not null,
  updated_at    timestamptz not null default now()
);
alter table ops.collection_definitions enable row level security;
"""


@dataclass
class Existing:
    published: bool
    title: str
    occasion: str
    items: str                 # the jsonb as text, never changed by this tool
    definition: dict | None    # None = no row in ops.collection_definitions


@dataclass
class Item:
    d: Definition
    action: str   # create | update | unchanged | skip_published
    why: str = ""


def _definition_dict(d: Definition) -> dict:
    return {"slug": d.slug, "kind": d.kind, "min_items": d.min_items, "max_items": d.max_items,
            "recheck_days": d.recheck_days, "publish_by": d.publish_by, "promise": d.promise, "rules": d.rules}


def make_plan(defs: list[Definition], existing: dict[str, Existing]) -> list[Item]:
    plan = []
    for d in defs:
        e = existing.get(d.uuid)
        if e is None:
            plan.append(Item(d, "create"))
        elif e.published:
            plan.append(Item(d, "skip_published", "already published; left alone"))
        else:
            why = []
            if e.title != d.title:
                why.append("title")
            if e.occasion != d.occasion:
                why.append("occasion")
            if e.definition is None:
                why.append("definition missing")
            elif e.definition != _definition_dict(d):
                why.append("definition")
            plan.append(Item(d, "update", ", ".join(why)) if why else Item(d, "unchanged"))
    return plan


def changes(plan: list[Item]) -> list[Item]:
    return [i for i in plan if i.action in ("create", "update")]


def build_write_script(todo: list[Item], city_id: str, create_table: bool) -> tuple[str, dict[str, str]]:
    """The one transaction this tool runs. Values go in as psql variables, never pasted into the SQL.

    Rows are inserted with items = [] and published = false. On update only occasion and title change
    (and only while published is false); items and published are never in the SET list.
    """
    sql = ["begin;"]
    if create_table:
        sql.append(DEFINITIONS_DDL)
    v = {"city": city_id}
    for n, i in enumerate(todo):
        d = i.d
        v.update({f"id{n}": d.uuid, f"occ{n}": d.occasion, f"title{n}": d.title, f"slug{n}": d.slug,
                  f"kind{n}": d.kind, f"min{n}": str(d.min_items), f"max{n}": str(d.max_items),
                  f"re{n}": str(d.recheck_days), f"pub{n}": d.publish_by, f"promise{n}": d.promise,
                  f"rules{n}": json.dumps(d.rules, ensure_ascii=False, sort_keys=True)})
        sql.append(f"""\
insert into public.curated_collections (id, city_id, occasion, title, items, published)
values (:'id{n}'::uuid, :'city'::uuid, :'occ{n}', :'title{n}', '[]'::jsonb, false)
on conflict (id) do update set occasion = excluded.occasion, title = excluded.title, updated_at = now()
  where public.curated_collections.published = false;
insert into ops.collection_definitions (collection_id, slug, kind, min_items, max_items, recheck_days, publish_by, promise, rules)
values (:'id{n}'::uuid, :'slug{n}', :'kind{n}', (:'min{n}')::int, (:'max{n}')::int, (:'re{n}')::int, (:'pub{n}')::date, :'promise{n}', :'rules{n}'::jsonb)
on conflict (collection_id) do update set slug = excluded.slug, kind = excluded.kind, min_items = excluded.min_items,
  max_items = excluded.max_items, recheck_days = excluded.recheck_days, publish_by = excluded.publish_by,
  promise = excluded.promise, rules = excluded.rules, updated_at = now()
  where exists (select 1 from public.curated_collections c where c.id = excluded.collection_id and c.published = false);""")
    sql.append("commit;")
    return "\n".join(sql), v


# ---------------------------------------------------------------------------------------------
# The connection: the `psql` program (no Python database driver is installed).
# ---------------------------------------------------------------------------------------------

# psql would use these to pick a different server than the URL says; the URL alone decides.
_DROP_ENV = ("PGHOST", "PGHOSTADDR", "PGPORT", "PGSERVICE", "PGSERVICEFILE", "PGSYSCONFDIR", "PGOPTIONS")


class PsqlStore:
    def __init__(self, url: str, runner=subprocess.run):
        self.url = url
        self._run = runner

    def _psql(self, sql: str, variables: dict[str, str] | None = None) -> str:
        args = ["psql", "-X", "-q", "--csv", "-t", "-v", "ON_ERROR_STOP=1"]
        for k, val in (variables or {}).items():
            args += ["-v", f"{k}={val}"]
        args.append(self.url)
        env = {k: val for k, val in os.environ.items() if k not in _DROP_ENV}
        try:
            r = self._run(args, input=sql, capture_output=True, text=True, timeout=120, env=env)
        except FileNotFoundError:
            raise RuntimeError("the `psql` program is not installed")
        except subprocess.TimeoutExpired:
            raise RuntimeError("the database did not answer in 120 seconds")
        if r.returncode != 0:
            msg = (r.stderr or "").strip().replace(self.url, "<url>")
            raise RuntimeError(f"database error: {msg or 'psql exited ' + str(r.returncode)}")
        return r.stdout

    def _rows(self, sql: str, variables: dict[str, str] | None = None) -> list[list[str]]:
        return list(csv.reader(io.StringIO(self._psql(sql, variables))))

    def city_id(self, slug: str) -> str | None:
        rows = self._rows("select id::text from public.cities where slug = :'slug';", {"slug": slug})
        return rows[0][0] if rows else None

    def has_definitions_table(self) -> bool:
        return self._rows("select to_regclass('ops.collection_definitions') is not null;")[0][0] == "t"

    def existing(self, ids: list[str], with_definitions: bool) -> dict[str, Existing]:
        arr = "{" + ",".join(ids) + "}"
        out: dict[str, Existing] = {}
        for r in self._rows("select id::text, published::text, title, coalesce(occasion, ''), items::text "
                            "from public.curated_collections where id = any (:'ids'::uuid[]);", {"ids": arr}):
            out[r[0]] = Existing(r[1] == "true", r[2], r[3], r[4], None)
        if with_definitions:
            for r in self._rows(
                    "select collection_id::text, slug, kind, min_items, max_items, recheck_days, publish_by::text, "
                    "promise, rules::text from ops.collection_definitions where collection_id = any (:'ids'::uuid[]);",
                    {"ids": arr}):
                if r[0] in out:
                    out[r[0]].definition = {"slug": r[1], "kind": r[2], "min_items": int(r[3]), "max_items": int(r[4]),
                                            "recheck_days": int(r[5]), "publish_by": r[6], "promise": r[7],
                                            "rules": json.loads(r[8])}
        return out

    def write(self, sql: str, variables: dict[str, str]) -> None:
        self._psql(sql, variables)


# ---------------------------------------------------------------------------------------------
# The run
# ---------------------------------------------------------------------------------------------

def run(store, defs: list[Definition], city: str, dry_run: bool, create_table: bool, out=print) -> int:
    city_id = store.city_id(city)
    if city_id is None:
        raise Refused(f"no city with slug '{city}' in this database; this tool never creates a city")
    table_ok = store.has_definitions_table()
    if not table_ok and not create_table:
        raise Refused("ops.collection_definitions does not exist here. The rules need it. Run again with "
                      "--create-definitions-table (use --dry-run to see the SQL first).")
    plan = make_plan(defs, store.existing([d.uuid for d in defs], table_ok))
    todo = changes(plan)
    for i in plan:
        out(f"  {i.d.slug:<20} {i.action:<15} {i.why}".rstrip())
    skipped = [i for i in plan if i.action == "skip_published"]
    summary = ", ".join(f"{n} {a}" for a in ("create", "update", "unchanged", "skip_published")
                        if (n := sum(1 for i in plan if i.action == a)))
    need_table = create_table and not table_ok
    if not todo and not need_table:
        out(f"Nothing to change ({summary}).")
        return 0
    if dry_run:
        out(f"Dry run: would write {len(todo)} collection(s) as unpublished with items = [] ({summary}). Nothing was written.")
        if need_table:
            out("It would also create the definitions table:\n" + DEFINITIONS_DDL)
        return 0
    sql, variables = build_write_script(todo, city_id, need_table)
    store.write(sql, variables)
    out(f"Wrote {len(todo)} collection(s) as unpublished with items = [] ({summary}).")
    if skipped:
        out("Published collections were not touched.")
    return 0


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Load the curated-collection definitions into a local or test "
                                             "database, unpublished and empty. Never picks a venue.")
    ap.add_argument("database_url", help="postgresql://localhost:PORT/DBNAME (local only)")
    ap.add_argument("--toml", type=Path, default=DEFAULT_TOML, help="default: ops/collections/collections.toml")
    ap.add_argument("--city", default="nairobi", help="city slug the collections belong to (must exist)")
    ap.add_argument("--dry-run", action="store_true", help="read the database, print what would be written, write nothing")
    ap.add_argument("--staging", action="store_true", help="allow a non-local STAGING database (never production)")
    ap.add_argument("--create-definitions-table", action="store_true",
                    help="create ops.collection_definitions if it is missing")
    ap.add_argument("--any-count", action="store_true", help=f"allow a number of collections other than {EXPECTED_COUNT}")
    a = ap.parse_args(argv)
    try:
        target = check_url(a.database_url, a.staging)
        defs = parse_definitions(a.toml, None if a.any_count else EXPECTED_COUNT)
        print(f"{'Dry run' if a.dry_run else 'Loading'}: {len(defs)} collections into {target}, city {a.city}")
        return run(PsqlStore(a.database_url), defs, a.city, a.dry_run, a.create_definitions_table)
    except Refused as e:
        print(f"Refused: {e}", file=sys.stderr)
        return 2
    except RuntimeError as e:
        print(f"Failed: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
