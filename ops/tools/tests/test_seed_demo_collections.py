"""Tests for ops/tools/seed_demo_collections.py (infra/staging/seed-demo-collections.sh).

Run: python3 -m unittest ops/tools/tests/test_seed_demo_collections.py -v
All data here is made up (repo rule 2). The guard tests need nothing. The database tests build their
own database, tonightly_test_seedtool, on the local Supabase Postgres (apps/api/scripts/test-db.sh),
drop it afterwards, and are skipped when that container is not running.
"""

import contextlib
import io
import json
import shutil
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "ops/tools"))
import seed_demo_collections as seed  # noqa: E402

DEFS = seed.parse_definitions(seed.DEFAULT_TOML)
DB = "tonightly_test_seedtool"
LOCAL = {"DOCKER_CONTEXT": "default"}


def quiet(argv, env=LOCAL, runner=subprocess.run):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = seed.main(argv, env=env, runner=runner)
    return code, out.getvalue(), err.getvalue()


class NeverCalled:
    def __init__(self):
        self.calls = []

    def __call__(self, args, **kw):
        self.calls.append(args)
        raise AssertionError(f"nothing may run, got {args}")


class Guard(unittest.TestCase):
    def test_only_staging_and_local_test_names_are_allowed(self):
        for ok in ("tonightly_staging", "tonightly_test", "tonightly_test_seedtool", "tonightly_demo_2"):
            seed.check_database_name(ok)
        for bad in ("postgres", "tonightly", "tonightly_production", "tonightly_staging_prod", "tonightly_prod_test",
                    "tonightly_test_live", "plansy", "tonightly_staging2", "tonightly_api_test", "", "x; drop table y"):
            with self.subTest(bad=bad), self.assertRaises(seed.Refused):
                seed.check_database_name(bad)

    def test_a_refused_name_never_reaches_docker(self):
        for bad in ("postgres", "tonightly_production"):
            run = NeverCalled()
            code, _, err = quiet(["--db", bad, "--apply"], runner=run)
            self.assertEqual(code, 2)
            self.assertIn("not clearly a staging or local test database", err)
            self.assertEqual(run.calls, [])

    def test_docker_must_point_at_this_computer(self):
        for env in ({"DOCKER_HOST": "tcp://10.0.0.5:2375"}, {"DOCKER_HOST": "ssh://someone@host"}, {"DOCKER_CONTEXT": "prod-box"}):
            code, _, err = quiet(["--apply"], env=env, runner=NeverCalled())
            self.assertEqual(code, 2, env)
            self.assertIn("Docker", err)

        def other_context(args, **kw):
            self.assertEqual(args, ["docker", "context", "show"])
            return subprocess.CompletedProcess(args, 0, "somewhere-else\n", "")

        self.assertEqual(quiet(["--apply"], env={}, runner=other_context)[0], 2)

    def test_a_staging_name_without_the_staging_mark_is_refused(self):
        def runner(args, **kw):
            return subprocess.CompletedProcess(args, 0, "tonightly_staging,f,t\n", "")

        code, _, err = quiet(["--apply"], runner=runner)
        self.assertEqual(code, 2)
        self.assertIn("staging deploy's mark", err)

    def test_every_collection_has_rules_and_a_demo_title_that_fits(self):
        self.assertEqual(set(seed.RULES), {d.slug for d in DEFS})
        for d in DEFS:
            self.assertTrue(seed.demo_title(d).endswith("(demo)"))
            self.assertLessEqual(len(seed.demo_title(d)), 80)
            self.assertNotEqual(seed.demo_id(d.slug), d.uuid)

    def test_it_is_not_part_of_a_deploy(self):
        self.assertNotIn("seed-demo-collections", (ROOT / "infra/staging/deploy.sh").read_text(encoding="utf-8"))


def container_running() -> bool:
    if not shutil.which("docker"):
        return False
    r = subprocess.run(["docker", "inspect", "-f", "{{.State.Running}}", seed.CONTAINER], capture_output=True, text=True)
    return r.returncode == 0 and r.stdout.strip() == "true"


@unittest.skipUnless(container_running(), "the local Supabase Postgres is not running")
class AgainstADatabase(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        subprocess.run(["bash", str(ROOT / "apps/api/scripts/test-db.sh")], check=True, capture_output=True,
                       env={"PATH": "/usr/bin:/bin:/usr/local/bin", "TEST_DB_NAME": DB})
        cls.db = seed.Database(DB)

    @classmethod
    def tearDownClass(cls):
        subprocess.run(["docker", "exec", seed.CONTAINER, "psql", "-X", "-q", "-U", "supabase_admin", "-d", "postgres",
                        "-c", f"drop database if exists {DB} with (force)"], check=True, capture_output=True)

    def sql(self, text, **v):
        return self.db.rows(text, v)

    def setUp(self):
        self.sql("delete from public.curated_collections; delete from public.venue_messaging_optins; delete from public.places;")

    def places(self, prefix, n, subcategory, category, hours, lat=-1.2864, lng=36.8226, age=None):
        return [r[0] for r in self.sql(
            "insert into public.places (name, category, subcategory, location, city_id, listing_status, status, hours, age_limit) "
            "select :'prefix' || ' ' || g, :'category', :'sub', "
            "extensions.st_setsrid(extensions.st_makepoint(:'lng'::float8, :'lat'::float8), 4326)::extensions.geography, "
            "(select id from public.cities where slug = 'nairobi'), 'live', 'open', nullif(:'hours', '')::jsonb, nullif(:'age', '')::int "
            "from generate_series(1, :'n'::int) g returning id::text;",
            prefix=prefix, n=str(n), sub=subcategory, category=category, hours=json.dumps(hours) if hours else "",
            lat=str(lat), lng=str(lng), age="" if age is None else str(age))]

    def world(self):
        """Ten parks open on Saturdays and ten bars by the offices, plus venues each rule must refuse."""
        saturday = {"5": ["09:00-18:00"]}
        evenings = {str(d): ["16:00-23:00"] for d in range(5)}
        good = {
            "family-saturday": self.places("Fixture Park", 10, "park", "culture", saturday),
            "after-work": self.places("Fixture Bar", 10, "bar", "drinks", evenings),
        }
        bad = [
            *self.places("No Hours Park", 1, "park", "culture", None),
            *self.places("Weekday Park", 1, "park", "culture", {"0": ["09:00-18:00"]}),
            *self.places("Adults Garden", 1, "garden", "culture", saturday, age=18),
            *self.places("Beer Garden", 1, "garden", "drinks", saturday),
            *self.places("Late Bar", 1, "bar", "drinks", {str(d): ["22:00-04:00"] for d in range(5)}),
            *self.places("Far Bar", 1, "bar", "drinks", evenings, lat=-1.33, lng=36.71),
            *self.places("No Hours Bar", 1, "bar", "drinks", None),
        ]
        stopped = self.places("Opted Out Bar", 1, "bar", "drinks", evenings)[0]
        # An obviously made-up business number (the column is required).
        self.sql("insert into public.venue_messaging_optins (place_id, whatsapp_number, opted_in_at, how, evidence_ref, opted_out_at) "
                 "values (:'p'::uuid, '+254700000000', now() - interval '1 day', 'desk_call', 'fixture', now());", p=stopped)
        return good, bad + [stopped]

    def collections(self):
        return {r[0]: {"published": r[1] == "t", "title": r[2], "items": json.loads(r[3]), "updated": r[4]}
                for r in self.sql("select coalesce(slug, id::text), published, title, items::text, updated_at::text from public.curated_collections;")}

    def run_tool(self, *args):
        code, out, err = quiet(["--db", DB, *args])
        self.assertEqual(code, 0, out + err)
        return out

    def test_a_dry_run_writes_nothing(self):
        self.world()
        out = self.run_tool()
        self.assertIn("Dry run: 2 change(s) not made", out)
        self.assertEqual(self.collections(), {})

    def test_an_empty_database_publishes_nothing_and_says_why(self):
        out = self.run_tool("--apply")
        self.assertIn("0 of 12 collections", out)
        self.assertIn("birthday-night     not published: 0 of at least 10; needs whether the venue allows a cake", out)
        self.assertEqual(self.collections(), {})

    def test_it_fills_by_the_rules_publishes_at_the_minimum_and_the_feed_shows_it(self):
        good, bad = self.world()
        self.run_tool("--apply")
        got = self.collections()
        self.assertEqual(set(got), {"demo-family-saturday", "demo-after-work"})
        for slug, ids in good.items():
            row = got["demo-" + slug]
            self.assertTrue(row["published"])
            self.assertTrue(row["title"].endswith("(demo)"))
            self.assertEqual(sorted(i["place_id"] for i in row["items"]), sorted(ids))
            self.assertFalse(set(bad) & {i["place_id"] for i in row["items"]})
        listed = self.sql("select display ->> 'title', display ->> 'places' from ranking.feed(null, 'collections', '{\"city\": \"nairobi\"}'::jsonb) order by 1;")
        self.assertEqual(listed, [["After-work drinks near the office (demo)", "10"], ["Saturday with the kids (demo)", "10"]])

    def test_running_twice_changes_nothing(self):
        self.world()
        self.run_tool("--apply")
        before = self.collections()
        out = self.run_tool("--apply")
        self.assertIn("Nothing to change.", out)
        self.assertEqual(self.collections(), before)

    def test_below_the_minimum_the_demo_goes(self):
        good, _ = self.world()
        self.run_tool("--apply")
        self.sql("update public.places set listing_status = 'hidden' where id = :'p'::uuid;", p=good["after-work"][0])
        out = self.run_tool("--apply")
        self.assertIn("not published: 9 of at least 10", out)
        self.assertNotIn("demo-after-work", self.collections())

    def test_a_demo_someone_took_down_stays_down(self):
        self.world()
        self.run_tool("--apply")
        self.sql("update public.curated_collections set published = false where slug = 'demo-after-work';")
        self.assertIn("left down", self.run_tool("--apply"))
        self.assertFalse(self.collections()["demo-after-work"]["published"])

    def test_a_collection_a_person_built_is_never_touched(self):
        good, _ = self.world()
        self.run_tool("--apply")
        # A curator's draft of one, and a published one made without a slug for the other.
        mine = json.dumps([{"place_id": good["after-work"][0]}])
        self.sql("insert into public.curated_collections (city_id, title, slug, items, published) values "
                 "((select id from public.cities where slug = 'nairobi'), 'After-work drinks near the office', 'after-work', :'i'::jsonb, false), "
                 "((select id from public.cities where slug = 'nairobi'), 'Saturday with the kids', null, '[]', true);", i=mine)
        before = {k: v for k, v in self.collections().items() if not k.startswith("demo-")}
        out = self.run_tool("--apply")
        self.assertEqual(out.count("a person built it; its demo is removed"), 2)
        self.assertEqual(self.collections(), before)
        self.run_tool("--apply")
        self.run_tool("--undo", "--apply")
        self.assertEqual(self.collections(), before)

    def test_a_row_under_its_slug_that_it_did_not_write_is_left_alone(self):
        self.world()
        self.sql("insert into public.curated_collections (city_id, title, slug, items, published) values "
                 "((select id from public.cities where slug = 'nairobi'), 'Hand made', 'demo-after-work', '[]', false);")
        before = self.collections()["demo-after-work"]
        self.run_tool("--apply")
        self.run_tool("--undo", "--apply")
        self.assertEqual(self.collections(), {"demo-after-work": before})

    def test_undo_removes_the_demos_and_nothing_else(self):
        self.world()
        self.sql("insert into public.curated_collections (city_id, title, items, published) values "
                 "((select id from public.cities where slug = 'nairobi'), 'Something else', '[]', true);")
        self.run_tool("--apply")
        self.assertIn("2 demo collection(s) to remove", self.run_tool("--undo"))
        self.assertEqual(len(self.collections()), 3)
        self.run_tool("--undo", "--apply")
        self.assertEqual([v["title"] for v in self.collections().values()], ["Something else"])
        self.assertIn("No demo collections here.", self.run_tool("--undo", "--apply"))


if __name__ == "__main__":
    unittest.main()
