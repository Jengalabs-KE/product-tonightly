"""Tests for ops/tools/collections_load.py. Run: python3 -m unittest discover -s ops/tools/tests -v
All data here is made up (repo rule 2). The unit tests use an in-memory fake connection. The
integration tests start a throwaway Postgres on a unix socket (no network port) and are skipped
when no Postgres 14+ server program is installed.
"""

import contextlib
import io
import os
import pwd
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import collections_load as cl  # noqa: E402

REAL_TOML = cl.DEFAULT_TOML
CITY_ID = "11111111-1111-4111-8111-111111111111"


def toml_without(field, which="rooftops"):
    """The real collections.toml with one field removed from one entry."""
    out, in_entry, skip = [], None, False
    for line in REAL_TOML.read_text(encoding="utf-8").splitlines(keepends=True):
        m = re.match(r'id = "([^"]+)"', line)
        if m:
            in_entry = m.group(1)
        if in_entry == which and line.startswith(field + " ="):
            continue
        out.append(line)
    return "".join(out)


class Fake:
    """An in-memory stand-in for PsqlStore. Applies the written script's variables to its own tables."""

    def __init__(self, city=True, table=True):
        self.city = CITY_ID if city else None
        self.table = table
        self.rows = {}      # uuid -> Existing
        self.writes = []    # (sql, variables) for every write call
        self.reads = 0

    def city_id(self, slug):
        self.reads += 1
        return self.city

    def has_definitions_table(self):
        return self.table

    def existing(self, ids, with_definitions):
        self.reads += 1
        out = {}
        for i in ids:
            if i in self.rows:
                e = self.rows[i]
                out[i] = cl.Existing(e.published, e.title, e.occasion, e.items, e.definition if with_definitions else None)
        return out

    def write(self, sql, variables):
        self.writes.append((sql, variables))
        if "create table if not exists ops.collection_definitions" in sql:
            self.table = True
        by_slug = {d.slug: d for d in cl.parse_definitions(REAL_TOML)}
        for n in range(sum(1 for k in variables if re.fullmatch(r"id\d+", k))):
            d = by_slug[variables[f"slug{n}"]]
            old = self.rows.get(variables[f"id{n}"])
            if old and old.published:
                continue
            self.rows[variables[f"id{n}"]] = cl.Existing(
                False, variables[f"title{n}"], variables[f"occ{n}"], old.items if old else "[]",
                cl._definition_dict(d))


def load(store, **kw):
    kw.setdefault("dry_run", False)
    kw.setdefault("create_table", False)
    lines = []
    rc = cl.run(store, cl.parse_definitions(REAL_TOML), "nairobi", out=lines.append, **kw)
    return rc, "\n".join(lines)


class ReadTheFile(unittest.TestCase):
    def test_the_real_file_gives_12_complete_definitions(self):
        defs = cl.parse_definitions(REAL_TOML)
        self.assertEqual(len(defs), 12)
        self.assertEqual(len({d.uuid for d in defs}), 12)
        self.assertEqual(len({d.slug for d in defs}), 12)
        for d in defs:
            self.assertTrue(d.title and d.occasion and d.promise)
            self.assertIn(d.kind, {"places", "events"})
            self.assertTrue(0 < d.min_items <= d.max_items)
            self.assertGreater(d.recheck_days, 0)
            self.assertRegex(d.publish_by, r"^\d{4}-\d\d-\d\d$")
            self.assertTrue(d.rules["must"] and d.rules["never"])
        self.assertEqual({d.kind for d in defs if d.slug in ("live-music-week", "big-events-2027")}, {"events"})

    def test_ids_are_the_same_on_every_run(self):
        a = [d.uuid for d in cl.parse_definitions(REAL_TOML)]
        b = [d.uuid for d in cl.parse_definitions(REAL_TOML)]
        self.assertEqual(a, b)
        self.assertTrue(all(re.fullmatch(r"[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}", u) for u in a))

    def test_missing_field_is_refused_with_its_id(self):
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "c.toml"
            for field in ("recheck_days", "kind", "must", "publish_by", "title"):
                f.write_text(toml_without(field), encoding="utf-8")
                with self.assertRaises(cl.Refused) as cm:
                    cl.parse_definitions(f)
                self.assertIn("'rooftops'", str(cm.exception))
                self.assertIn(f"missing field '{field}'", str(cm.exception))

    def test_missing_id_is_named_by_position(self):
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "c.toml"
            f.write_text('[[collection]]\ntitle = "x"\n', encoding="utf-8")
            with self.assertRaises(cl.Refused) as cm:
                cl.parse_definitions(f, expect=None)
            self.assertIn("collection #1 (no id)", str(cm.exception))

    def test_bad_values_and_duplicates_are_refused(self):
        text = REAL_TOML.read_text(encoding="utf-8")
        cases = {
            "kind": text.replace('kind = "events"', 'kind = "parties"', 1),
            "title is over 80": text.replace('title = "Rooftops and views"', 'title = "' + "x" * 81 + '"'),
            "min_items is more": text.replace("min_items = 8\nmax_items = 12", "min_items = 13\nmax_items = 12"),
            "publish_by": text.replace('publish_by = "2027-02-26"', 'publish_by = "soon"', 1),
            "duplicate id": text.replace('id = "rooftops"', 'id = "big-table"'),
        }
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "c.toml"
            for needle, body in cases.items():
                f.write_text(body, encoding="utf-8")
                with self.assertRaises(cl.Refused, msg=needle) as cm:
                    cl.parse_definitions(f)
                self.assertIn(needle, str(cm.exception))

    def test_other_than_12_is_refused_unless_allowed(self):
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "c.toml"
            f.write_text('[[collection]]\n' + REAL_TOML.read_text(encoding="utf-8").split("[[collection]]\n")[1],
                         encoding="utf-8")
            with self.assertRaises(cl.Refused):
                cl.parse_definitions(f)
            self.assertEqual(len(cl.parse_definitions(f, expect=None)), 1)


class TheDatabaseGuard(unittest.TestCase):
    def test_local_urls_pass_without_staging(self):
        for url in ("postgresql://localhost:54322/postgres", "postgres://u:pw@127.0.0.1/db",
                    "postgresql://[::1]:5432/db", "postgresql://u@localhost/db?host=/tmp/sock",
                    "postgresql://localhost/db?sslmode=disable"):
            self.assertIn("/", cl.check_url(url, staging=False), url)

    def test_non_local_without_staging_is_refused(self):
        for url in ("postgresql://db.example.test/postgres",
                    "postgresql://u:pw@10.0.0.5:5432/db",
                    "postgresql://localhost/db?host=db.example.test",       # ?host= overrides the host
                    "postgresql://localhost/db?hostaddr=203.0.113.9",       # so does ?hostaddr=
                    "postgresql://localhost,db.example.test/db",            # second host in the list
                    "postgresql://localhost@db.example.test/db",            # localhost is only the user
                    "postgresql://localhost.example.test/db",
                    "postgresql://prod-db.example.test/db"):
            with self.assertRaises(cl.Refused, msg=url):
                cl.check_url(url, staging=False)

    def test_refusal_never_prints_the_password(self):
        with self.assertRaises(cl.Refused) as cm:
            cl.check_url("postgresql://u:hunter2@db.example.test/db", staging=False)
        self.assertNotIn("hunter2", str(cm.exception))

    def test_staging_allows_a_remote_test_host(self):
        self.assertIn("[STAGING]", cl.check_url("postgresql://db.staging.example.test/db", staging=True))

    def test_production_looking_names_are_refused_even_with_staging(self):
        for url in ("postgresql://prod.example.test/db", "postgresql://db.production.example.test/db",
                    "postgresql://plansy-prod.example.test/db"):
            with self.assertRaises(cl.Refused, msg=url):
                cl.check_url(url, staging=True)
        cl.check_url("postgresql://product-test.example.test/db", staging=True)  # "product" is fine

    def test_not_a_postgres_url_or_odd_options_are_refused(self):
        for url in ("host=localhost dbname=x", "mysql://localhost/db", "postgresql:///db",
                    "postgresql://localhost/db?service=prodservice", "postgresql://localhost/db?options=-c%20x=1"):
            with self.assertRaises(cl.Refused, msg=url):
                cl.check_url(url, staging=True)

    def test_main_refuses_before_any_database_call(self):
        err = io.StringIO()
        with mock.patch.object(cl, "PsqlStore", side_effect=AssertionError("must not connect")), \
                contextlib.redirect_stderr(err):
            rc = cl.main(["postgresql://db.example.test/db"])
        self.assertEqual(rc, 2)
        self.assertIn("not a local database", err.getvalue())

    def test_main_refuses_a_bad_toml_with_the_id_and_does_not_connect(self):
        err = io.StringIO()
        with tempfile.TemporaryDirectory() as t:
            f = Path(t) / "c.toml"
            f.write_text(toml_without("recheck_days", "day-pass"), encoding="utf-8")
            with mock.patch.object(cl, "PsqlStore", side_effect=AssertionError("must not connect")), \
                    contextlib.redirect_stderr(err):
                rc = cl.main(["postgresql://localhost/db", "--toml", str(f)])
        self.assertEqual(rc, 2)
        self.assertIn("'day-pass'", err.getvalue())
        self.assertIn("recheck_days", err.getvalue())


class TheLoad(unittest.TestCase):
    def test_all_12_load_unpublished_with_their_rules(self):
        s = Fake()
        rc, text = load(s)
        self.assertEqual(rc, 0)
        self.assertEqual(len(s.writes), 1)
        self.assertEqual(len(s.rows), 12)
        for d in cl.parse_definitions(REAL_TOML):
            row = s.rows[d.uuid]
            self.assertFalse(row.published)
            self.assertEqual(row.items, "[]")
            self.assertEqual((row.title, row.occasion), (d.title, d.occasion))
            self.assertEqual(row.definition["rules"], d.rules)
            self.assertEqual((row.definition["kind"], row.definition["min_items"], row.definition["max_items"],
                              row.definition["recheck_days"], row.definition["publish_by"]),
                             (d.kind, d.min_items, d.max_items, d.recheck_days, d.publish_by))
        self.assertIn("12 create", text)

    def test_a_second_run_changes_nothing(self):
        s = Fake()
        load(s)
        before = dict(s.rows)
        rc, text = load(s)
        self.assertEqual(rc, 0)
        self.assertEqual(len(s.writes), 1, "the second run must not write")
        self.assertEqual(s.rows, before)
        self.assertIn("Nothing to change", text)
        self.assertIn("12 unchanged", text)

    def test_a_changed_title_updates_one_unpublished_collection_only(self):
        s = Fake()
        load(s)
        target = cl.parse_definitions(REAL_TOML)[0]
        s.rows[target.uuid].title = "An old title"
        rc, text = load(s)
        self.assertEqual(len(s.writes), 2)
        self.assertEqual(s.rows[target.uuid].title, target.title)
        self.assertEqual(len(s.writes[1][1]) - 1, 11, "one collection written: city + 11 vars")
        self.assertIn("1 update", text)

    def test_a_published_collection_is_left_alone(self):
        s = Fake()
        load(s)
        d = cl.parse_definitions(REAL_TOML)[2]
        s.rows[d.uuid].published = True
        s.rows[d.uuid].title = "Edited by the curator"
        s.rows[d.uuid].items = '[{"place_id": "x"}]'
        rc, text = load(s)
        self.assertEqual(len(s.writes), 1)
        self.assertTrue(s.rows[d.uuid].published)
        self.assertEqual(s.rows[d.uuid].title, "Edited by the curator")
        self.assertIn("skip_published", text)

    def test_dry_run_writes_nothing_and_says_what_it_would_do(self):
        s = Fake(table=False)
        rc, text = load(s, dry_run=True, create_table=True)
        self.assertEqual(rc, 0)
        self.assertEqual(s.writes, [])
        self.assertEqual(s.rows, {})
        self.assertIn("would write 12", text)
        self.assertIn("create table if not exists ops.collection_definitions", text)

    def test_dry_run_on_a_loaded_database_says_nothing_to_change(self):
        s = Fake()
        load(s)
        rc, text = load(s, dry_run=True)
        self.assertIn("Nothing to change", text)
        self.assertEqual(len(s.writes), 1)

    def test_no_city_is_refused_and_no_city_is_created(self):
        s = Fake(city=False)
        with self.assertRaises(cl.Refused) as cm:
            load(s)
        self.assertIn("never creates a city", str(cm.exception))
        self.assertEqual(s.writes, [])

    def test_missing_definitions_table_is_refused_unless_asked(self):
        s = Fake(table=False)
        with self.assertRaises(cl.Refused) as cm:
            load(s)
        self.assertIn("--create-definitions-table", str(cm.exception))
        self.assertEqual(s.writes, [])
        load(s, create_table=True)
        self.assertEqual(len(s.rows), 12)
        self.assertIn("create schema if not exists ops", s.writes[0][0])


class NoVenueIsEverWritten(unittest.TestCase):
    def script(self, n=12, create_table=True):
        defs = cl.parse_definitions(REAL_TOML)[:n]
        todo = [cl.Item(d, "create") for d in defs]
        return cl.build_write_script(todo, CITY_ID, create_table)

    def test_the_sql_writes_only_empty_unpublished_collections(self):
        sql, variables = self.script()
        self.assertNotIn("place_id", sql)
        self.assertNotRegex(sql, r"(?i)\bpublished\s*=\s*true")
        no_ddl, _ = self.script(create_table=False)
        self.assertNotRegex(no_ddl, r"(?i)\b(delete|truncate|drop|alter|create)\b")
        self.assertEqual(sql.count("'[]'::jsonb, false)"), 12)
        for m in re.finditer(r"(?is)do update set (.*?)(?:\n\s*where|;)", sql):
            self.assertNotRegex(m.group(1), r"\b(items|published)\b")
        tables = set(re.findall(r"(?i)insert into ([\w.]+)", sql))
        self.assertEqual(tables, {"public.curated_collections", "ops.collection_definitions"})

    def test_no_value_carries_a_place_id(self):
        sql, variables = self.script()
        for k, v in variables.items():
            self.assertNotIn("place_id", v, k)
        self.assertNotRegex(sql, r"(?i)collection_items|\bplaces\b\s*\(")

    def test_values_are_psql_variables_not_pasted_into_the_sql(self):
        sql, variables = self.script()
        for d in cl.parse_definitions(REAL_TOML):
            self.assertNotIn(d.title, sql)
            self.assertNotIn(d.promise, sql)
        self.assertEqual(variables["city"], CITY_ID)

    def test_a_title_with_quotes_cannot_break_out(self):
        d = cl.parse_definitions(REAL_TOML)[0]
        evil = cl.Definition(**{**d.__dict__, "title": "x'); drop table public.cities; --"})
        sql, variables = cl.build_write_script([cl.Item(evil, "create")], CITY_ID, False)
        self.assertNotIn("drop table", sql)
        self.assertIn("drop table public.cities", variables["title0"])

    def test_the_loader_leaves_items_a_curator_added(self):
        s = Fake()
        load(s)
        d = cl.parse_definitions(REAL_TOML)[1]
        s.rows[d.uuid].items = '[{"place_id": "made-up"}]'
        s.rows[d.uuid].title = "Changed"
        load(s)
        self.assertEqual(s.rows[d.uuid].items, '[{"place_id": "made-up"}]')


class ThePsqlConnection(unittest.TestCase):
    def test_runs_psql_with_the_url_alone_and_variables_and_clean_env(self):
        calls = []

        def runner(args, **kw):
            calls.append((args, kw))
            return subprocess.CompletedProcess(args, 0, stdout="abc,def\n", stderr="")

        store = cl.PsqlStore("postgresql://localhost/db", runner=runner)
        with mock.patch.dict(os.environ, {"PGHOST": "db.example.test", "PGSERVICE": "x"}):
            rows = store._rows("select 1", {"k": "v w"})
        args, kw = calls[0]
        self.assertEqual(rows, [["abc", "def"]])
        self.assertEqual(args[0], "psql")
        self.assertIn("k=v w", args)
        self.assertIn("ON_ERROR_STOP=1", args)
        self.assertEqual(args[-1], "postgresql://localhost/db")
        self.assertNotIn("PGHOST", kw["env"])
        self.assertNotIn("PGSERVICE", kw["env"])
        self.assertEqual(kw["input"], "select 1")

    def test_a_database_error_hides_the_url(self):
        def runner(args, **kw):
            return subprocess.CompletedProcess(args, 3, stdout="", stderr="could not connect to postgresql://u:pw@localhost/db")

        with self.assertRaises(RuntimeError) as cm:
            cl.PsqlStore("postgresql://u:pw@localhost/db", runner=runner).city_id("x")
        self.assertNotIn("pw@", str(cm.exception))


# ---------------------------------------------------------------------------------------------
# Integration: a real throwaway Postgres on a unix socket. Skipped if there is none.
# ---------------------------------------------------------------------------------------------

def _pg_bin():
    for d in sorted(Path("/usr/lib/postgresql").glob("*/bin"), reverse=True):
        if (d / "initdb").exists() and (d / "pg_ctl").exists():
            return d
    which = shutil.which("initdb")
    return Path(which).parent if which and shutil.which("pg_ctl") else None


STUB_SCHEMA = """
create table public.cities (id uuid primary key default gen_random_uuid(), slug text not null unique, name text not null);
create table public.curated_collections (
  id uuid primary key default gen_random_uuid(),
  city_id uuid references public.cities (id) on delete restrict,
  occasion text, title text not null, items jsonb not null default '[]'::jsonb,
  published boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());
insert into public.cities (id, slug, name) values ('%s', 'nairobi', 'Made-up city');
""" % CITY_ID


@unittest.skipUnless(_pg_bin() and shutil.which("psql"), "no local Postgres server program installed")
class RealPostgres(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.bin = _pg_bin()
        cls.dir = Path(tempfile.mkdtemp(dir="/tmp", prefix="plfeeds"))
        cls.user = None
        if os.geteuid() == 0:  # a server will not run as root
            cls.user = "postgres"
            pw = pwd.getpwnam(cls.user)
            os.chown(cls.dir, pw.pw_uid, pw.pw_gid)
        cls.data = cls.dir / "data"
        cls.sock = cls.dir / "sock"
        cls.sock.mkdir()
        if cls.user:
            shutil.chown(cls.sock, cls.user)
        cls._sh(f"{cls.bin}/initdb -D {cls.data} -U postgres --auth=trust -E UTF8 >/dev/null")
        cls._sh(f"{cls.bin}/pg_ctl -D {cls.data} -w -l {cls.dir}/log "
                f"-o \"-c listen_addresses='' -c unix_socket_directories={cls.sock} -c fsync=off\" start >/dev/null")
        cls.url = f"postgresql://postgres@localhost/postgres?host={cls.sock}"
        cls.psql(STUB_SCHEMA)

    @classmethod
    def tearDownClass(cls):
        cls._sh(f"{cls.bin}/pg_ctl -D {cls.data} -m immediate stop >/dev/null || true")
        shutil.rmtree(cls.dir, ignore_errors=True)

    @classmethod
    def _sh(cls, cmd):
        if cls.user:
            cmd = f"su -s /bin/sh {cls.user} -c {shlex.quote(cmd)}"
        subprocess.run(cmd, shell=True, check=True)

    @classmethod
    def psql(cls, sql):
        r = subprocess.run(["psql", "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1", cls.url], input=sql,
                           capture_output=True, text=True)
        if r.returncode:
            raise AssertionError(r.stderr)
        return r.stdout.strip()

    def setUp(self):
        self.psql("drop schema if exists ops cascade; delete from public.curated_collections;")
        self.store = cl.PsqlStore(self.url)

    def go(self, *extra):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            rc = cl.main([self.url, *extra])
        return rc, out.getvalue(), err.getvalue()

    def test_loads_12_unpublished_empty_then_a_second_run_changes_nothing(self):
        rc, out, err = self.go("--create-definitions-table")
        self.assertEqual(rc, 0, err)
        self.assertEqual(self.psql("select count(*), count(*) filter (where published), "
                                   "count(*) filter (where items <> '[]'::jsonb) from public.curated_collections"), "12|0|0")
        self.assertEqual(self.psql("select count(*) from ops.collection_definitions"), "12")
        self.assertEqual(self.psql("select kind, min_items, max_items, recheck_days, publish_by, rules->'must'->>0 "
                                   "from ops.collection_definitions where slug = 'friday-westlands'"),
                         "places|10|15|14|2027-02-22|area is westlands")
        self.assertEqual(self.psql("select occasion, title from public.curated_collections c join ops.collection_definitions d "
                                   "on d.collection_id = c.id where slug = 'rooftops'"), "sundowners|Rooftops and views")
        snap = "select md5(string_agg(c::text || d::text, '' order by c.id)) from public.curated_collections c " \
               "join ops.collection_definitions d on d.collection_id = c.id"
        first = self.psql(snap)
        rc, out, err = self.go()
        self.assertEqual(rc, 0, err)
        self.assertIn("Nothing to change", out)
        self.assertEqual(self.psql(snap), first, "rows (including updated_at) are identical after a second run")

    def test_dry_run_changes_nothing_in_the_database(self):
        rc, out, err = self.go("--create-definitions-table", "--dry-run")
        self.assertEqual(rc, 0, err)
        self.assertIn("would write 12", out)
        self.assertEqual(self.psql("select count(*) from public.curated_collections"), "0")
        self.assertEqual(self.psql("select to_regclass('ops.collection_definitions') is null"), "t")

    def test_without_the_flag_the_missing_table_is_refused(self):
        rc, out, err = self.go()
        self.assertEqual(rc, 2)
        self.assertEqual(self.psql("select count(*) from public.curated_collections"), "0")

    def test_curator_work_survives_a_reload(self):
        self.go("--create-definitions-table")
        self.psql("update public.curated_collections set items = '[{\"place_id\": \"22222222-2222-4222-8222-222222222222\"}]', "
                  "title = 'Edited' where occasion = 'sundowners';"
                  "update public.curated_collections set published = true, title = 'Live one', "
                  "items = '[{\"place_id\": \"33333333-3333-4333-8333-333333333333\"}]' where occasion = 'weekend_brunch';")
        rc, out, err = self.go()
        self.assertEqual(rc, 0, err)
        self.assertEqual(self.psql("select title, items::text from public.curated_collections where occasion = 'sundowners'"),
                         'Rooftops and views|[{"place_id": "22222222-2222-4222-8222-222222222222"}]')
        self.assertEqual(self.psql("select published, title from public.curated_collections where occasion = 'weekend_brunch'"),
                         "t|Live one")
        self.assertEqual(self.psql("select count(*) from public.curated_collections where published"), "1")

    def test_only_the_two_tables_get_rows_and_no_venue_table_is_touched(self):
        self.psql("create table public.places (id uuid primary key default gen_random_uuid(), name text);")
        try:
            self.go("--create-definitions-table")
            self.assertEqual(self.psql("select count(*) from public.places"), "0")
        finally:
            self.psql("drop table public.places;")

    def test_a_non_local_url_without_staging_is_refused_by_main(self):
        err = io.StringIO()
        with contextlib.redirect_stderr(err):
            rc = cl.main(["postgresql://db.example.test/postgres"])
        self.assertEqual(rc, 2)


if __name__ == "__main__":
    unittest.main()
