"""Tests for `opscheck.py source-health`: the source list, the database's sources and the city config must agree.
Run: python3 -m unittest discover -s ops/tools/tests -v
Everything here is made up (repo rule 2): made-up sources, made-up sites, no real people."""

import contextlib
import csv
import io
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import opscheck as oc  # noqa: E402

LIST_HEADER = ",".join(oc.SOURCES.columns)


def list_row(key, db_type="site", tier="2", licence="public_page", switch="on", founders="no"):
    return ",".join([key, f"Made-up {key}", db_type, "", "", tier, "low", licence, "daily", switch, founders,
                     "", "agents", "plan/10"])


FEED_HEADER = ",".join(oc.EVENT_FEEDS.columns)


def feed_row(site, feed, ftype="rss", robots="allowed", switch="off"):
    return ",".join(["Made-up " + site, "venue", f"https://{site}", feed, ftype, f"https://{site}/events",
                     robots, "2026-12-03", switch, "events"])


CITY = """
[city]
id = "madeup"

[[sources]]
id = "feed:hall"
adapter = "rss"
source_type = "calendar_feed"
risk_tier = "low"
urls = []

[[sources]]
id = "page:walls"
adapter = "jsonld"
source_type = "structured_markup"
risk_tier = "low-medium"
seeds_file = "config/seeds/madeup.txt"

[[sources]]
id = "tix:hub"
adapter = "ticketing"
source_type = "ticketing"
risk_tier = "medium"
enabled = false
site = "hub"

[[sources]]
id = "vendor:acme"
adapter = "vendor"
source_type = "vendor"
risk_tier = "high (founder's risk)"
enabled = false
"""

MIGRATION = """
-- made-up seeds
insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability) values
  ('feeds', 'feed', 'Made-up feeds', 'feeds', 'public_page', 1, 0.8),
  ('walls', 'site', 'Walls, with a ''quote'' and a -- dash', 'walls', 'public_page', 2, 0.5);

insert into public.sources (key, type, name, url_or_handle, licence_class, risk_tier, reliability, paused)
-- a comment between the header and the values
values ('vendor:acme', 'vendor', 'Acme export', 'https://acme.example.org', 'vendor', 4, 0.75, true)
on conflict (key) do nothing;
"""

LIST = [list_row("feeds-list", "feed", "1", "public_page", "on"),
        list_row("walls-list", "site", "2", "public_page", "on"),
        list_row("hub-list", "site", "3", "public_page", "waiting"),
        list_row("acme-list", "vendor", "4", "vendor", "off", "yes")]

CONFIG_MAP = {"feed:hall": "feeds-list", "page:walls": "walls-list", "tix:hub": "hub-list",
              "vendor:acme": "acme-list"}
DB_MAP = {"feeds": "feeds-list", "walls": "walls-list", "vendor:acme": "acme-list"}


# A made-up writer file: the two tables the check reads from the real one (its own scale, like the real writer's).
WRITER = """
SOURCE_KIND = {"rss": ("feed", "public_page"), "jsonld": ("site", "public_page"), "vendor": ("vendor", "vendor"),
               "poster": ("form", "public_page"), "venue_connected": ("venue", "venue")}
RISK = {"low": 1, "low-medium": 2, "medium": 3, "medium-high": 3, "high": 4}


def source_kind(s):
    if s.source_type == SourceType.PARTNER_FEED:
        return "partner", "partner", s.options["name"]
    stype, licence = SOURCE_KIND.get(s.adapter, ("site", "public_page"))
    return stype, licence, s.id


class LiveWriter:
    def _ensure_source(self, s):
        stype, licence, name = source_kind(s)
        risk = RISK.get(s.risk_tier.split(" ")[0].lower(), 2)
"""


class Tree:
    """A made-up repo: ops/sources, the discovery config and the migrations, in a temp folder."""

    def __init__(self, test: unittest.TestCase):
        tmp = tempfile.TemporaryDirectory()
        test.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name)
        self.ops = self.repo / "ops"
        self.put("ops/sources/sources.csv", LIST_HEADER + "\n" + "\n".join(LIST) + "\n")
        self.put("ops/sources/event-feeds.csv", FEED_HEADER + "\n")
        self.put("services/discovery/config/cities/madeup.toml", CITY)
        self.put("services/discovery/config/seeds/madeup.txt", "# seeds\nhttps://walls.example.org/events\n")
        self.put("supabase/migrations/20261201000000_seed.sql", MIGRATION)
        self.put(oc.WRITER_PATH, WRITER)

    def put(self, rel, text):
        p = self.repo / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def edit(self, rel, old, new):
        p = self.repo / rel
        text = p.read_text(encoding="utf-8")
        assert old in text, (rel, old)
        p.write_text(text.replace(old, new, 1), encoding="utf-8")

    def check(self, known=None, config_map=None, db_map=None, list_only=None):
        return oc.source_health(self.repo, self.ops, config_map or CONFIG_MAP, db_map or DB_MAP, known or {},
                                list_only or {})

    def errors(self, **kw):
        return self.check(**kw)[0]


class SourceHealthAgree(unittest.TestCase):
    def test_clean_tree_passes(self):
        errs, notes = Tree(self).check()
        self.assertEqual(errs, [])
        self.assertEqual(notes, [])

    def test_parser_reads_every_insert_form(self):
        seeds = oc.parse_db_sources(Tree(self).repo / "supabase/migrations")
        self.assertEqual(sorted(seeds), ["feeds", "vendor:acme", "walls"])
        self.assertEqual(seeds["walls"]["name"], "Walls, with a 'quote' and a -- dash")
        self.assertEqual(seeds["vendor:acme"]["risk_tier"], "4")
        self.assertEqual(seeds["feeds"]["type"], "feed")


class PlantedMismatches(unittest.TestCase):
    """Each test changes one thing in a clean tree; the check must name it."""

    def test_config_source_missing_from_the_list(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'id = "tix:hub"', 'id = "tix:other"')
        errs = t.errors()
        self.assertTrue(any("tix:other" in e and "no row" in e for e in errs), errs)
        self.assertTrue(any("tix:hub" in e and "no longer" in e for e in errs), errs)   # the stale crosswalk entry

    def test_config_source_on_while_the_list_says_waiting(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", "enabled = false\nsite = \"hub\"", "site = \"hub\"")
        errs = t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("hub-list", errs[0])
        self.assertIn("waiting", errs[0])

    def test_founders_risk_source_on_in_the_config(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'risk_tier = "high (founder\'s risk)"\nenabled = false',
               'risk_tier = "high (founder\'s risk)"')
        errs = t.errors()
        self.assertTrue(any("acme-list" in e and "off" in e for e in errs), errs)

    def test_list_says_on_but_the_config_is_all_off(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'urls = []', 'urls = []\nenabled = false')
        errs = t.errors()
        self.assertTrue(any("feeds-list" in e and "every config source" in e for e in errs), errs)

    def test_config_calls_a_source_safer_than_the_list(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'risk_tier = "medium"', 'risk_tier = "low"')
        errs = t.errors()
        self.assertTrue(any("tix:hub" in e and "risk" in e for e in errs), errs)

    def test_config_may_be_stricter_than_the_list(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'risk_tier = "low"\nurls', 'risk_tier = "medium"\nurls')
        self.assertEqual(t.errors(), [])

    def test_unknown_risk_word_in_the_config(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'risk_tier = "medium"', 'risk_tier = "scary"')
        self.assertTrue(any("scary" in e for e in t.errors()))

    def test_crosswalk_target_missing_from_the_list(self):
        t = Tree(self)
        t.edit("ops/sources/sources.csv", "hub-list,", "hub-renamed,")
        errs = t.errors()
        self.assertTrue(any("hub-list" in e and "not in sources.csv" in e for e in errs), errs)

    def test_database_source_with_no_list_row(self):
        t = Tree(self)
        t.edit("supabase/migrations/20261201000000_seed.sql", "'walls', 'site'", "'walls2', 'site'")
        errs = t.errors()
        self.assertTrue(any("walls2" in e and "no row" in e for e in errs), errs)
        self.assertTrue(any("'walls'" in e and "no longer" in e for e in errs), errs)

    def test_database_type_differs_from_the_list(self):
        t = Tree(self)
        t.edit("supabase/migrations/20261201000000_seed.sql", "'walls', 'site'", "'walls', 'partner'")
        errs = t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("db_type", errs[0])
        self.assertIn("partner", errs[0])

    def test_database_licence_and_tier_differ_from_the_list(self):
        t = Tree(self)
        t.edit("supabase/migrations/20261201000000_seed.sql", "'public_page', 1, 0.8", "'venue', 3, 0.8")
        errs = t.errors()
        self.assertTrue(any("licence_class" in e for e in errs), errs)
        self.assertTrue(any("risk_tier" in e for e in errs), errs)

    def test_same_source_spelled_two_ways(self):
        t = Tree(self)
        t.edit("supabase/migrations/20261201000000_seed.sql", "vendor:acme", "vendor.acme")
        errs = t.errors(db_map={"feeds": "feeds-list", "walls": "walls-list", "vendor.acme": "acme-list"})
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("vendor.acme", errs[0])
        self.assertIn("vendor:acme", errs[0])


class WriterRows(unittest.TestCase):
    """The row the writer will make for a config source is compared with its list row (finding 3)."""

    def test_the_writers_softer_tier_for_medium_fails(self):
        t = Tree(self)                      # ticketsasa on in the list (tier 3) and the config ("medium")
        t.edit(oc.WRITER_PATH, '"medium": 3', '"medium": 2')
        errs = t.errors()
        self.assertTrue(any("tix:hub" in e and "risk_tier 2" in e and "softer" in e for e in errs), errs)

    def test_high_that_the_writer_makes_softer_than_the_list_fails(self):
        t = Tree(self)
        t.edit(oc.WRITER_PATH, '"high": 4', '"high": 3')
        errs = t.errors()
        self.assertTrue(any("vendor:acme" in e and "softer" in e for e in errs), errs)

    def test_medium_high_is_a_known_word(self):
        t = Tree(self)
        t.edit("services/discovery/config/cities/madeup.toml", 'risk_tier = "medium"', 'risk_tier = "medium-high"')
        self.assertEqual(t.errors(), [])

    def venue_tree(self, adapter):
        t = Tree(self)
        t.put("ops/sources/sources.csv", LIST_HEADER + "\n" + "\n".join(LIST + [
            list_row("venue-list", "venue", "1", "venue", "on")]) + "\n")
        t.edit("services/discovery/config/cities/madeup.toml", "[[sources]]\nid = \"tix:hub\"",
               f'[[sources]]\nid = "ig:conn"\nadapter = "{adapter}"\nsource_type = "venue_connected"\n'
               'risk_tier = "low"\n\n[[sources]]\nid = "tix:hub"')
        return t

    def check_venue(self, t):
        return t.errors(config_map={**CONFIG_MAP, "ig:conn": "venue-list"})

    def test_connected_account_with_no_writer_kind_fails(self):
        errs = self.check_venue(self.venue_tree("ig_connected"))      # the writer files it as site/public_page
        self.assertTrue(any("ig:conn" in e and "db_type" in e for e in errs), errs)
        self.assertTrue(any("ig:conn" in e and "licence_class" in e for e in errs), errs)

    def test_connected_account_with_a_writer_kind_passes(self):
        self.assertEqual(self.check_venue(self.venue_tree("venue_connected")), [])

    def test_submissions_form_licence_differs_from_the_list(self):
        t = Tree(self)
        t.put("ops/sources/sources.csv", LIST_HEADER + "\n" + "\n".join(LIST + [
            list_row("subs-list", "form", "1", "venue", "on")]) + "\n")
        t.edit("services/discovery/config/cities/madeup.toml", "[[sources]]\nid = \"tix:hub\"",
               '[[sources]]\nid = "submissions:form"\nadapter = "poster"\nsource_type = "form"\n'
               'risk_tier = "low"\n\n[[sources]]\nid = "tix:hub"')
        errs = t.errors(config_map={**CONFIG_MAP, "submissions:form": "subs-list"})
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("submissions:form", errs[0])
        self.assertIn("licence_class", errs[0])

    def test_the_writer_file_is_read_not_imported_and_must_have_both_tables(self):
        t = Tree(self)
        t.put(oc.WRITER_PATH, "RISK = {}\n")
        with self.assertRaises(ValueError):
            t.check()

    def test_every_case_of_the_review_is_a_named_gap_on_main(self):
        found = {g for g, _ in oc.source_health_problems(oc.OPS.parent, oc.OPS)}
        for gid in ("writer-differs:ticketing:ticketsasa:risk_tier", "writer-differs:ticketing:mookh:risk_tier",
                    "writer-differs:ticketing:quicket:risk_tier", "writer-differs:vendor:apify:risk_tier",
                    "writer-differs:ig:connected:db_type", "writer-differs:ig:connected:licence_class",
                    "writer-differs:fb_page_connected:nairobi:db_type",
                    "writer-differs:tiktok_connected:nairobi:licence_class",
                    "writer-differs:poster:inbox:licence_class", "writer-differs:submissions:form:licence_class"):
            self.assertIn(gid, found)
            self.assertIn(gid, oc.KNOWN_GAPS)


class ListOnly(unittest.TestCase):
    """A list row that is on must be read by something (finding 4)."""

    def with_row(self, t, key="fsq-os", switch="on"):
        t.put("ops/sources/sources.csv", LIST_HEADER + "\n" + "\n".join(LIST + [
            list_row(key, "dataset", "1", "open", switch)]) + "\n")

    def test_a_row_that_is_on_and_read_by_nothing_fails(self):
        t = Tree(self)
        self.with_row(t)
        errs = t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("list-only:fsq-os", errs[0])
        self.assertIn("nothing reads it", errs[0])

    def test_a_row_that_is_waiting_or_off_is_fine(self):
        for sw in ("waiting", "off"):
            t = Tree(self)
            self.with_row(t, switch=sw)
            self.assertEqual(t.errors(), [], sw)

    def test_a_list_only_row_passes_with_its_reason(self):
        t = Tree(self)
        self.with_row(t)
        self.assertEqual(t.errors(list_only={"fsq-os": "hand work: made up for this test"}), [])

    def test_a_list_only_line_that_is_stale_fails(self):
        t = Tree(self)
        for why, key, only in (("missing", "ghost", {"ghost": "r"}), ("mapped", "feeds-list", {"feeds-list": "r"}),
                               ("off", "fsq-os", {"fsq-os": "r"})):
            if why == "off":
                self.with_row(t, switch="off")
            errs = t.errors(list_only=only)
            self.assertTrue(any(f"list-only-stale:{key}" in e for e in errs), (why, errs))

    def test_every_list_only_row_on_main_has_a_reason(self):
        for key, why in oc.LIST_ONLY.items():
            self.assertGreater(len(why), 25, key)
        self.assertEqual(set(oc.LIST_ONLY), {"ig-watch-list", "partner-hotels", "business-events", "aggregators",
                                             "press"})


class Feeds(unittest.TestCase):
    URL = "https://hall.example.org/feed/"

    def setUp(self):
        self.t = Tree(self)
        self.t.put("ops/sources/event-feeds.csv",
                   FEED_HEADER + "\n" + feed_row("hall.example.org", self.URL, "rss", "allowed", "off") + "\n")

    def set_feed(self, switch="on", robots="allowed", ftype="rss", feed=None, site="hall.example.org"):
        self.t.put("ops/sources/event-feeds.csv",
                   FEED_HEADER + "\n" + feed_row(site, self.URL if feed is None else feed, ftype, robots, switch) + "\n")

    def read(self, urls):
        self.t.edit("services/discovery/config/cities/madeup.toml", "urls = []", f'urls = ["{urls}"]')

    def test_feed_row_off_and_unread_is_fine(self):
        self.assertEqual(self.t.errors(), [])

    def test_feed_row_on_but_nothing_reads_it(self):
        self.set_feed("on")
        errs = self.t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn(self.URL, errs[0])
        self.assertIn("no enabled config source reads it", errs[0])

    def test_feed_row_on_and_read_is_fine(self):
        self.set_feed("on")
        self.read(self.URL)
        self.assertEqual(self.t.errors(), [])

    def test_config_reads_a_feed_that_is_off(self):
        self.read(self.URL)
        errs = self.t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("switch is 'off'", errs[0])

    def test_config_reads_a_feed_with_no_row(self):
        self.read("https://other.example.org/feed/")
        errs = self.t.errors()
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("no row in event-feeds.csv", errs[0])

    def test_config_reads_a_feed_robots_refuses(self):
        self.set_feed("off", robots="disallowed")
        self.read(self.URL)
        errs = self.t.errors()
        self.assertTrue(any("robots" in e for e in errs), errs)

    def test_a_disabled_config_source_reads_nothing(self):
        self.set_feed("on")
        self.t.edit("services/discovery/config/cities/madeup.toml", "urls = []",
                    f'urls = ["{self.URL}"]\nenabled = false')
        errs = self.t.errors()
        self.assertTrue(any("no enabled config source reads it" in e for e in errs), errs)

    def test_markup_row_on_needs_a_seed(self):
        self.set_feed("on", ftype="schema_org", feed="", site="walls.example.org")
        self.assertEqual(self.t.errors(), [])                      # the seed file names walls.example.org/events
        self.set_feed("on", ftype="schema_org", feed="", site="elsewhere.example.org")
        errs = self.t.errors()
        self.assertTrue(any("elsewhere.example.org" in e for e in errs), errs)


class KnownGaps(unittest.TestCase):
    """A mismatch we cannot fix from this file can be named in KNOWN_GAPS: it is printed, not failed. A named gap
    that has been fixed fails, so the list cannot rot."""

    def planted(self):
        t = Tree(self)
        t.edit("supabase/migrations/20261201000000_seed.sql", "'walls', 'site'", "'walls', 'partner'")
        return t

    def test_a_named_gap_is_a_note_not_an_error(self):
        t = self.planted()
        gid = next(g for g, _ in oc.source_health_problems(t.repo, t.ops, CONFIG_MAP, DB_MAP, {}))
        errs, notes = t.check(known={gid: "kept on purpose in a made-up test"})
        self.assertEqual(errs, [])
        self.assertEqual(len(notes), 1)
        self.assertIn("kept on purpose", notes[0])

    def test_a_named_gap_that_is_fixed_fails(self):
        errs = Tree(self).errors(known={"db-differs:walls:db_type": "made-up reason"})
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("db-differs:walls:db_type", errs[0])
        self.assertIn("remove it", errs[0])


def copy_of_main(test: unittest.TestCase) -> Tree:
    """A Tree holding the real source list, city config, migrations and writer (main, copied), so a test can change
    one value and run the real check on it."""
    t = Tree(test)
    root = oc.OPS.parent
    for rel in ("ops/sources/sources.csv", "ops/sources/event-feeds.csv", oc.WRITER_PATH):
        t.put(rel, (root / rel).read_text(encoding="utf-8"))
    (t.repo / "services/discovery/config/cities/madeup.toml").unlink()
    for p in (root / "services/discovery/config/cities").glob("*.toml"):
        t.put(f"services/discovery/config/cities/{p.name}", p.read_text(encoding="utf-8"))
    for p in (root / "services/discovery/config/seeds").glob("*.txt"):
        t.put(f"services/discovery/config/seeds/{p.name}", p.read_text(encoding="utf-8"))
    for p in (root / "supabase/migrations").glob("*.sql"):
        t.put(f"supabase/migrations/{p.name}", p.read_text(encoding="utf-8"))
    (t.repo / "supabase/migrations/20261201000000_seed.sql").unlink()
    return t


class MappedToRowsThatExist(unittest.TestCase):
    """Five sources have a list row already: map them and show how they differ, never ask for a second row."""

    FIVE_CONFIG = {"ig:hashtag": "ig-hashtags", "venue_events:nairobi": "venue-sites"}
    FIVE_DB = {"fsq": "fsq-os", "venue_site": "venue-sites", "google_maps_web": "fr-b-google-pages"}

    def test_the_five_are_mapped(self):
        for sid, key in self.FIVE_CONFIG.items():
            self.assertEqual(oc.CONFIG_TO_LIST.get(sid), key)
        for src, key in self.FIVE_DB.items():
            self.assertEqual(oc.DB_TO_LIST.get(src), key)

    def test_no_row_is_asked_for_them(self):
        found = {g for g, _ in oc.source_health_problems(oc.OPS.parent, oc.OPS)}
        for gid in [f"config-no-list-row:{s}" for s in self.FIVE_CONFIG] + [f"db-no-list-row:{s}" for s in self.FIVE_DB]:
            self.assertNotIn(gid, found)
            self.assertNotIn(gid, oc.KNOWN_GAPS)

    def test_their_real_differences_show(self):
        found = {g for g, _ in oc.source_health_problems(oc.OPS.parent, oc.OPS)}
        for gid in ("db-differs:venue_site:risk_tier", "writer-differs:venue_events:nairobi:risk_tier",
                    "writer-differs:ig:hashtag:db_type", "switch:venue-sites"):
            self.assertIn(gid, found)
        self.assertNotIn("venue-sites", oc.LIST_ONLY)


class MigrationsReadOrRefused(unittest.TestCase):
    """A statement on the sources table that the check cannot read fails the check (majors 3 and 4)."""

    LATER = "supabase/migrations/20991231000000_later.sql"

    def errors_after(self, sql):
        t = copy_of_main(self)
        self.assertEqual(oc.source_health(t.repo, t.ops)[0], [])           # the copy of main is clean
        t.put(self.LATER, sql)
        return oc.source_health(t.repo, t.ops)[0]

    def assert_fails(self, sql):
        errs = self.errors_after(sql)
        self.assertTrue(any("20991231000000_later.sql" in e or "made_up_new" in e for e in errs), (sql, errs))

    def test_updates_in_any_wording_fail(self):
        for sql in (
                "update public.sources set (licence_class, risk_tier) = ('open', 1) where key = 'osm';",
                'update "public"."sources" set licence_class = \'open\' where key = \'osm\';',
                "update public.sources set name = 'a; b', licence_class = 'open' where key = 'osm';",
                "update /* a /* nested */ comment */ public . sources set risk_tier = 1;",
                "with x as (update public.sources set risk_tier = 1 returning id) select * from x;",
                "do $$ begin update public.sources set risk_tier = 1; end $$;",
                "do $$ begin execute format('update public.%I set risk_tier = 1', 'sources'); end $$;",
                "alter table public.sources alter column paused set default false;",
                "delete from public.sources where key = 'osm';",
                "truncate public.sources cascade;",
                "insert into public.sources (key, type) values ('osm', 'site') on conflict (key) do update set type = 'x';"):
            with self.subTest(sql=sql):
                self.assert_fails(sql)

    def test_unpausing_a_seed_fails(self):
        for sql in ("update public.sources set paused = false where key = 'google_maps_web';",
                    'update "sources" as s set "paused" = false where s.key = \'google_maps_web\';',
                    "update public.sources set opted_out = false;"):
            with self.subTest(sql=sql):
                self.assert_fails(sql)

    def test_a_new_source_in_any_wording_fails(self):
        for sql in (
                'insert into "public"."sources" ("key", type, name, url_or_handle, licence_class, risk_tier) '
                "values ('made_up_new', 'site', 'x', 'x', 'open', 1);",
                "insert into public.sources (key, type, name, url_or_handle, licence_class) "
                "select 'made_up_new', 'site', 'x', 'x', 'open';",
                "insert into public.sources (key, type, name, url_or_handle, licence_class) "
                "values (lower('MADE_UP_NEW'), 'site', 'x', 'x', 'open');"):
            with self.subTest(sql=sql):
                self.assert_fails(sql)

    def test_statements_that_leave_the_rows_alone_pass(self):
        self.assertEqual(self.errors_after(
            "update public.sources set name = 'A; new name' where key = 'osm';\n"
            "create index made_up_idx on public.sources (key);\n"
            "grant select on public.sources to service_role;\n"
            "alter table public.sources add column made_up boolean not null default false;\n"
            "create table made_up_t (source_id uuid references public.sources (id) on delete cascade);\n"
            "create function private.made_up() returns void language sql as $f$ "
            "update public.sources set paused = false $f$;\n"
            "-- update public.sources set paused = false;\n"), [])


class PinnedGaps(unittest.TestCase):
    """A known gap covers only its exact values (round 2, finding 1): change a value behind a gap id and it fails."""

    NAIROBI = "services/discovery/config/cities/nairobi.toml"

    def failing(self, t, gid, *shown):
        errs = oc.source_health(t.repo, t.ops)[0]
        hit = [e for e in errs if e.startswith(gid + ":")]
        self.assertTrue(hit, errs)
        for s in shown:
            self.assertIn(s, hit[0])

    def test_the_copy_of_main_is_clean(self):
        self.assertEqual(oc.source_health(copy_of_main(self).repo, oc.OPS)[0], [])

    def test_ticketsasa_risk_tier_medium_to_low_fails(self):
        t = copy_of_main(self)
        text = (t.repo / self.NAIROBI).read_text(encoding="utf-8")
        i = text.index('id = "ticketing:ticketsasa"')
        j = text.index('risk_tier = "medium"', i)
        t.put(self.NAIROBI, text[:j] + 'risk_tier = "low"' + text[j + len('risk_tier = "medium"'):])
        self.failing(t, "writer-differs:ticketing:ticketsasa:risk_tier", "('2', '3')", "('1', '3')")

    def test_vendor_apify_high_to_low_fails(self):
        t = copy_of_main(self)
        text = (t.repo / self.NAIROBI).read_text(encoding="utf-8")
        i = text.index('id = "vendor:apify"')
        j = text.index('risk_tier = "high', i)
        k = text.index("\n", j)
        t.put(self.NAIROBI, text[:j] + 'risk_tier = "low"' + text[k:])
        self.failing(t, "writer-differs:vendor:apify:risk_tier", "('3', '4')", "('1', '4')")

    def test_writer_risk_medium_changed_to_1_fails(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, '"medium": 2', '"medium": 1')
        self.failing(t, "writer-differs:ticketing:ticketsasa:risk_tier", "('1', '3')")

    def test_a_poster_licence_open_fails(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, '"poster": ("form", "public_page")', '"poster": ("form", "open")')
        self.failing(t, "writer-differs:poster:inbox:licence_class", "('open', 'venue')")

    def test_ig_connected_filed_as_feed_open_fails(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, '"submissions": ("form", "public_page"),',
               '"submissions": ("form", "public_page"),\n    "ig_connected": ("feed", "open"),')
        self.failing(t, "writer-differs:ig:connected:db_type", "('feed', 'venue')")
        self.failing(t, "writer-differs:ig:connected:licence_class", "('open', 'venue')")

    def test_a_changed_db_value_behind_a_db_differs_gap_fails(self):
        t = copy_of_main(self)
        p = next(t.repo.glob("supabase/migrations/*b31_02*.sql"))
        text = p.read_text(encoding="utf-8")
        old = "'Sent in by Tonightly users', 'submissions', 'public_page', 2,"
        self.assertIn(old, text)
        p.write_text(text.replace(old, old.replace("'public_page', 2,", "'open', 2,"), 1), encoding="utf-8")
        self.failing(t, "db-differs:submissions:licence_class", "('public_page', 'venue')", "('open', 'venue')")

    def test_a_valued_gap_with_no_pin_fails(self):
        t = copy_of_main(self)
        pins = {g: v for g, v in oc.KNOWN_GAP_VALUES.items() if g != "db-differs:submissions:risk_tier"}
        errs = oc.source_health(t.repo, t.ops, pins=pins)[0]
        self.assertEqual(len(errs), 1, errs)
        self.assertIn("db-differs:submissions:risk_tier", errs[0])
        self.assertIn("no pin", errs[0])

    def test_every_pin_names_a_known_gap(self):
        for gid in oc.KNOWN_GAP_VALUES:
            self.assertIn(gid, oc.KNOWN_GAPS)


class NothingHidesBehindAGap(unittest.TestCase):
    """A known gap excuses only the exact thing it names, never a changed value beside it (pl2-pex17s)."""

    NAIROBI = PinnedGaps.NAIROBI
    DEFAULT = 'SOURCE_KIND.get(s.adapter, ("site", "public_page"))'

    def errs(self, t):
        return oc.source_health(t.repo, t.ops)[0]

    def failing(self, t, gid, *shown):
        errs = self.errs(t)
        hit = [e for e in errs if e.startswith(gid + ":")]
        self.assertTrue(hit, f"{gid} not in {errs}")
        for s in shown:
            self.assertTrue(any(s in e for e in hit), (s, hit))

    def in_block(self, t, sid, old, new):
        text = (t.repo / self.NAIROBI).read_text(encoding="utf-8")
        j = text.index(old, text.index(f'id = "{sid}"'))
        t.put(self.NAIROBI, text[:j] + new + text[j + len(old):])

    def sql(self, t, sql):
        t.put("supabase/migrations/29990101000000_planted.sql", sql)

    def seed_edit(self, t, pattern, old, new):
        p = next(t.repo.glob(f"supabase/migrations/*{pattern}*.sql"))
        text = p.read_text(encoding="utf-8")
        self.assertIn(old, text)
        p.write_text(text.replace(old, new, 1), encoding="utf-8")

    def test_the_writers_default_kind_changed_to_open_fails(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, self.DEFAULT, 'SOURCE_KIND.get(s.adapter, ("site", "open"))')
        self.failing(t, "writer-differs:ig:connected:licence_class", "('open', 'venue')")

    def test_a_gap_source_turned_into_a_partner_feed_fails(self):
        t = copy_of_main(self)
        self.in_block(t, "ig:connected", 'source_type = "', 'source_type = "partner_feed"  # "')
        self.failing(t, "writer-differs:ig:connected:licence_class", "('partner', 'venue')")

    def test_the_writers_partner_licence_is_read_from_the_writer(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, 'return "partner", "partner"', 'return "partner", "open"')
        self.in_block(t, "ig:connected", 'source_type = "', 'source_type = "partner_feed"  # "')
        self.failing(t, "writer-differs:ig:connected:licence_class", "('open', 'venue')")

    def test_a_later_write_to_a_writer_table_fails_closed(self):
        for line in ('SOURCE_KIND["ig_connected"] = ("venue", "open")', 'RISK.update({"high": 1})',
                     'SOURCE_KIND |= {"poster": ("form", "open")}', 'OTHER = RISK'):
            t = copy_of_main(self)
            t.edit(oc.WRITER_PATH, "def source_kind(", line + "\n\n\ndef source_kind(")
            with self.assertRaises(ValueError, msg=line):
                self.errs(t)

    def test_a_changed_writer_risk_line_fails_closed(self):
        t = copy_of_main(self)
        line = 's.risk_tier.split(" ")[0].lower(), 2)'
        t.edit(oc.WRITER_PATH, line, line + " - 1")
        with self.assertRaises(ValueError):
            self.errs(t)

    def test_a_writer_that_changes_the_answer_afterwards_fails_closed(self):
        line = "stype, licence, name = source_kind(s)"
        for extra in ('licence = "open"', "risk = 1"):
            t = copy_of_main(self)
            t.edit(oc.WRITER_PATH, line, f"{line}\n        {extra}")
            with self.assertRaises(ValueError, msg=extra):
                self.errs(t)

    def test_a_migration_that_updates_a_gap_value_fails(self):
        for sql in ("update public.sources set licence_class = 'open' where key = 'submissions';",
                    "update sources s set name = 'x', risk_tier = 4 where s.key = 'partner';",
                    "insert into public.sources (key) values ('submissions') on conflict (key) do update "
                    "set licence_class = 'open';"):
            t = copy_of_main(self)
            self.sql(t, sql)
            self.assertTrue(any(e.startswith("db-update:29990101000000_planted.sql:") for e in self.errs(t)), sql)

    def test_a_do_block_update_fails_and_a_function_body_does_not(self):
        update = "update public.sources set risk_tier = 4 where key = 'partner';"
        t = copy_of_main(self)
        self.sql(t, f"create or replace function public.made_up() returns void language sql as $$ {update} $$;")
        self.assertEqual(self.errs(t), [])
        self.sql(t, f"create function public.made_up() returns void language sql as $f$ select 1 $f$;\n"
                    f"do $$ begin {update} end $$;")
        self.failing(t, "db-unreadable:29990101000000_planted.sql:2")

    def test_a_second_seed_does_not_replace_the_first(self):
        t = copy_of_main(self)
        self.sql(t, "insert into public.sources (key, type, licence_class, risk_tier) values "
                    "('submissions', 'form', 'venue', 1) on conflict (key) do nothing;")
        self.failing(t, "db-duplicate:submissions")
        self.assertFalse(any("no longer happens" in e for e in self.errs(t)), self.errs(t))

    def test_a_second_config_block_does_not_replace_the_first(self):
        t = copy_of_main(self)
        t.put("services/discovery/config/cities/aaa.toml",
              '[[sources]]\nid = "ticketing:ticketsasa"\nadapter = "ticketing"\nsource_type = "ticketing"\n'
              'risk_tier = "low"\n')
        self.failing(t, "config-duplicate:ticketing:ticketsasa")

    def test_a_second_list_row_does_not_replace_the_first(self):
        t = copy_of_main(self)
        p = t.repo / "ops/sources/sources.csv"
        text = p.read_text(encoding="utf-8")
        row = next(x for x in text.splitlines() if x.startswith("submissions,"))
        p.write_text(text.rstrip("\n") + "\n" + row + "\n", encoding="utf-8")
        self.failing(t, "list-duplicate:submissions")

    def test_a_value_beside_a_no_list_row_gap_fails(self):
        t = copy_of_main(self)
        self.seed_edit(t, "b28_01", "'tilly_finder', 'public_page', 3,", "'tilly_finder', 'open', 3,")
        self.failing(t, "db-no-list-row:tilly_finder", "open")

    def test_a_renamed_column_behind_a_no_list_row_gap_fails(self):
        t = copy_of_main(self)
        old = "url_or_handle, licence_class, risk_tier, reliability)\nvalues ('tilly_finder'"
        self.seed_edit(t, "b28_01", old, old.replace("licence_class", "license_class"))
        self.failing(t, "db-no-list-row:tilly_finder", "pinned")

    def test_a_value_beside_the_spelling_gap_fails(self):
        t = copy_of_main(self)
        self.in_block(t, "vendor:apify", 'risk_tier = "high', 'risk_tier = "low"  # "')
        self.failing(t, "spelling:vendor.apify:vendor:apify", "pinned")

    def test_a_value_changed_and_a_gap_gone_at_once_shows_both(self):
        t = copy_of_main(self)
        t.edit(oc.WRITER_PATH, '"submissions": ("form", "public_page"),',
               '"submissions": ("form", "public_page"),\n    "ig_connected": ("venue", "open"),')
        self.failing(t, "writer-differs:ig:connected:db_type", "no longer happens")
        self.failing(t, "writer-differs:ig:connected:licence_class", "('open', 'venue')")

    def test_two_gaps_on_one_field_both_fail(self):
        t = copy_of_main(self)
        p = t.repo / "ops/sources/sources.csv"
        lines = p.read_text(encoding="utf-8").splitlines(keepends=True)
        lines = [x.replace(",venue,real time", ",open,real time", 1) if x.startswith("submissions,") else x
                 for x in lines]
        p.write_text("".join(lines), encoding="utf-8")
        self.failing(t, "db-differs:submissions:licence_class", "('public_page', 'open')")
        self.failing(t, "writer-differs:poster:inbox:licence_class", "('public_page', 'open')")

    def test_every_known_gap_is_pinned(self):
        self.assertEqual(sorted(oc.KNOWN_GAPS), sorted(oc.KNOWN_GAP_VALUES))


class OsmIsOn(unittest.TestCase):
    """The weekly places job loads OpenStreetMap (DECISIONS #46 and #52), so the list must say it is on."""

    def test_the_list_says_on_weekly_and_no_gap_excuses_it(self):
        repo = oc.OPS.parent
        self.assertIn("--osm-fetch overpass", (repo / "infra/jobs/job-places.sh").read_text(encoding="utf-8"))
        with (oc.OPS / "sources/sources.csv").open(newline="", encoding="utf-8") as f:
            row = next(r for r in csv.DictReader(f) if r["key"] == "osm")
        self.assertEqual((row["switch"], row["waits_for"]), ("on", ""))
        self.assertTrue(row["schedule"].startswith("weekly"), row["schedule"])
        self.assertNotIn("db-differs:osm:paused", oc.KNOWN_GAPS)
        self.assertNotIn("db-differs:osm:paused", oc.KNOWN_GAP_VALUES)


class RealTree(unittest.TestCase):
    def test_passes_on_main(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = oc.cmd_source_health(oc.OPS, oc.OPS.parent)
        self.assertEqual(code, 0, buf.getvalue())
        self.assertIn("OK", buf.getvalue())

    def test_every_known_gap_has_a_reason(self):
        for gid, why in oc.KNOWN_GAPS.items():
            self.assertGreater(len(why), 30, gid)

    def test_command_is_wired(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            self.assertEqual(oc.main(["source-health"]), 0)

    def test_planted_mismatch_in_a_copy_of_main_fails(self):
        """The real files, with one planted change: the config switches Ticketsasa on while the list says waiting."""
        t = Tree(self)
        for rel in ("ops/sources/sources.csv", "ops/sources/event-feeds.csv"):
            t.put(rel, (oc.OPS.parent / rel).read_text(encoding="utf-8"))
        cfg = (oc.OPS.parent / "services/discovery/config/cities/nairobi.toml").read_text(encoding="utf-8")
        t.put("services/discovery/config/cities/nairobi.toml", cfg)
        (t.repo / "services/discovery/config/cities/madeup.toml").unlink()
        for p in (oc.OPS.parent / "services/discovery/config/seeds").glob("*.txt"):
            t.put(f"services/discovery/config/seeds/{p.name}", p.read_text(encoding="utf-8"))
        for p in (oc.OPS.parent / "supabase/migrations").glob("*.sql"):
            t.put(f"supabase/migrations/{p.name}", p.read_text(encoding="utf-8"))
        (t.repo / "supabase/migrations/20261201000000_seed.sql").unlink()
        t.put(oc.WRITER_PATH, (oc.OPS.parent / oc.WRITER_PATH).read_text(encoding="utf-8"))
        self.assertEqual(oc.source_health(t.repo, t.ops)[0], [])           # the copy of main is clean
        old = 'id = "ticketing:ticketsasa"'
        text = (t.repo / "services/discovery/config/cities/nairobi.toml").read_text(encoding="utf-8")
        i = text.index(old)
        j = text.index("enabled = false\n", i)
        t.put("services/discovery/config/cities/nairobi.toml", text[:j] + text[j + len("enabled = false\n"):])
        errs = oc.source_health(t.repo, t.ops)[0]
        self.assertTrue(any("ticketsasa" in e and "waiting" in e for e in errs), errs)


if __name__ == "__main__":
    unittest.main()
