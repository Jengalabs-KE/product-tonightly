"""Tests for ops/sources/register_check.py and ops/sources/source-register.csv.
Run: python3 -m unittest discover -s ops/tools/tests -v -p 'test_register_check.py'
Every planted row here is made up (repo rule 2). The names below are the sources of plan section 2
(plan/PLANSY-BUILD-PLAN-2026-12-03.md), one per row."""

import contextlib
import copy
import csv
import importlib.util
import io
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SOURCES = ROOT / "ops" / "sources"
REAL = SOURCES / "source-register.csv"

_spec = importlib.util.spec_from_file_location("register_check", SOURCES / "register_check.py")
rc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rc)

# Every source named in plan section 2, one name per row (2b to 2h).
EXPECTED = [
    # 2b open data and official APIs
    "Overture Maps", "OpenStreetMap", "Overpass API", "Wikidata", "Wikivoyage", "MET Norway forecast",
    "Foursquare OS Places", "Ticketmaster Discovery API", "Eventbrite API", "Brave Search API",
    "Google Places API", "Paid vendor file of Google data",
    # 2c our own data
    "Venue and promoter submissions", "Posters forwarded on WhatsApp", "Claimed venues",
    "Links, screenshots and posters a user shares", "Takes, saves, plans, RSVPs and bookings",
    "Our list of about 71 Nairobi things to do", "Weekly programmes list (quiz, salsa, karaoke, brunch, markets)",
    "Recurring big events (2027)", "Kenya holidays", "Partner feeds",
    # 2d ticketing and listing sites
    "Ticketsasa", "Mookh", "Quicket Kenya", "Hustlesasa", "Luma Nairobi", "Meetup Nairobi", "Google Trends",
    "Eventbrite (public pages)", "10times and other aggregators",
    # 2e culture, museums, parks
    "National Museums of Kenya (Nairobi National Museum, Railway Museum, Nairobi Gallery, Uhuru Gardens)",
    "Kenya Cultural Centre", "Kenya Museum Society", "Italian Cultural Institute Nairobi", "Sarakasi Trust",
    "Aga Khan Development Network (the.akdn)", "Friends of Karura Forest", "Giraffe Centre", "Nature Kenya",
    "East African Wildlife Society", "Goethe-Institut", "KICC (kicc.co.ke)", "British Institute in Eastern Africa",
    "Alliance Francaise Nairobi", "British Council Kenya", "Kenya National Theatre", "Karen Blixen Museum",
    "Nairobi City Parks", "Nairobi City County", "Kenya Wildlife Service (kws.go.ke)",
    # 2f malls, cinemas, hotels, venues, organisers
    "The Hub Karen", "Capital Centre", "Two Rivers Mall", "Thika Road Mall", "Prestige Plaza",
    "Westgate Mall (westgate.co.ke; westgatemall.co.ke)", "The Junction (thejunction.co.ke; junctionmall.co.ke)",
    "Sarit Centre", "Village Market", "Yaya Centre", "Garden City Mall", "Century Cinemax", "Anga Cinemas",
    "Tribe Hotel", "Carnivore (Tamarind group)", "Sarova Stanley", "Fairmont The Norfolk", "Nairobi Serena",
    "Villa Rosa Kempinski", "Alchemist", "Artcaffe", "Circle Art Gallery", "Blankets and Wine",
    "Nairobi Design Week", "Kenya Rugby Union", "Cricket Kenya", "Standard Chartered Nairobi Marathon", "EABL",
    "Magical Kenya", "Kenya Tourism Board", "Kenyatta University", "Institute of Economic Affairs",
    "Slum Film Festival", "iHub", "Nairobi Garage", "USIU Africa", "Kenya Bankers Association", "Kenya Railways",
    "KAM (business list in ops/sources)", "KNCCI (business list in ops/sources)",
    "KEPSA (business list in ops/sources)", "AmCham Kenya (business list in ops/sources)",
    "Africa Tech Summit (business list in ops/sources)",
    "Agricultural Society of Kenya (business list in ops/sources)",
    "Kenya Publishers Association (business list in ops/sources)", "ICT Authority (business list in ops/sources)",
    "Startup Grind Nairobi (business list in ops/sources)",
    # 2g media and city guides
    "Kenyans.co.ke", "Tuko", "Business Daily", "Capital FM", "The Elephant", "Citizen Digital", "Kenyan Digest",
    "Nairobi Wire", "Hapa Kenya", "Nation Africa", "Nairobi News", "The Standard and Standard Entertainment",
    "The Star", "Pulse Live", "Capital Lifestyle", "Techweez", "TechCabal", "Kenyan Wall Street", "Kenya Insights",
    "Africa Business Communities",
    # 2h social
    "Instagram Business Discovery", "Instagram hashtag search",
    "A venue's own Instagram, Facebook Page or TikTok", "A user's own Instagram, X or TikTok",
    "Facebook events", "Instagram pages", "TikTok pages", "X",
]


# The 25 rows whose robots.txt and terms were not read or not probed (plan 2a: [U], off).
UNKNOWN_NAMES = [
    "British Institute in Eastern Africa", "Thika Road Mall", "Prestige Plaza",
    "Westgate Mall (westgate.co.ke; westgatemall.co.ke)", "The Junction (thejunction.co.ke; junctionmall.co.ke)",
    "KAM (business list in ops/sources)", "KNCCI (business list in ops/sources)",
    "KEPSA (business list in ops/sources)", "AmCham Kenya (business list in ops/sources)",
    "Africa Tech Summit (business list in ops/sources)",
    "Agricultural Society of Kenya (business list in ops/sources)",
    "Kenya Publishers Association (business list in ops/sources)", "ICT Authority (business list in ops/sources)",
    "Startup Grind Nairobi (business list in ops/sources)",
    "Nation Africa", "Nairobi News", "The Standard and Standard Entertainment", "The Star", "Pulse Live",
    "Capital Lifestyle", "Techweez", "TechCabal", "Kenyan Wall Street", "Kenya Insights",
    "Africa Business Communities",
]


def load_real():
    return rc.read_rows(REAL)


def write_csv(path, header, rows):
    with path.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=header)
        w.writeheader()
        w.writerows(rows)


class RealFileTests(unittest.TestCase):
    def test_real_file_passes(self):
        header, rows = load_real()
        self.assertEqual(rc.check_rows(header, rows), [])

    def test_every_section2_source_has_a_row(self):
        _, rows = load_real()
        names = [r["source_name"] for r in rows]
        self.assertEqual(len(EXPECTED), len(set(EXPECTED)), "test list repeats a name")
        missing = [n for n in EXPECTED if n not in names]
        self.assertEqual(missing, [])
        self.assertEqual(len(rows), len(EXPECTED))

    def test_only_clear_rows_and_rows_citing_a_decision_are_on(self):
        _, rows = load_real()
        bad = [r["source_id"] for r in rows
               if r["switch"] == "on" and r["legal_status"] != "Clear" and not r["accepted_by"]]
        self.assertEqual(bad, [])

    def test_25_unknown_rows_are_unknown_and_off(self):
        _, rows = load_real()
        by_name = {r["source_name"]: r for r in rows}
        names = UNKNOWN_NAMES
        self.assertEqual(len(names), 25)
        for n in names:
            self.assertEqual((by_name[n]["legal_status"], by_name[n]["switch"]), ("Unknown [U]", "off"), n)
        self.assertEqual(sorted(r["source_name"] for r in rows if r["legal_status"] == "Unknown [U]"),
                         sorted(names))

    def test_own_data_and_overture_switches_follow_the_live_file(self):
        _, rows = load_real()
        by_id = {r["source_id"]: r for r in rows}
        live = {}
        with (SOURCES / "sources.csv").open(newline="", encoding="utf-8") as f:
            for s in csv.DictReader(f):
                live[s["key"]] = s["switch"]
        # register id -> key in sources.csv, the file that holds the live switch
        pairs = {"src-001": "overture", "src-013": "submissions", "src-014": "submissions",
                 "src-015": "claims", "src-017": "user-signals"}
        for sid, key in pairs.items():
            self.assertEqual(live[key], "on", key)
            self.assertEqual(by_id[sid]["switch"], "on", sid)
        self.assertIn("sources.csv", (SOURCES / "README.md").read_text(encoding="utf-8"))
        self.assertIn("live switch", (SOURCES / "README.md").read_text(encoding="utf-8"))

    def test_every_owner_resolves_to_the_curator(self):
        _, rows = load_real()
        owners = {rc.resolve_owner(r["owner"]) for r in rows}
        self.assertTrue(all(o.strip() for o in owners))
        self.assertIn(rc.CURATOR_OWNER, owners)

    def test_validate_still_passes(self):
        proc = subprocess.run([sys.executable, str(ROOT / "ops/tools/opscheck.py"), "validate"],
                              capture_output=True, text=True, cwd=ROOT)
        self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

    def test_cli_passes_on_real_file(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = rc.main(["register_check.py"])
        self.assertEqual(code, 0, out.getvalue())
        self.assertIn("OK: 126 sources checked", out.getvalue())


class PlantedRowTests(unittest.TestCase):
    """Each test plants one bad row in a copy of the real file. The check must fail on it."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)
        self.header, self.rows = load_real()
        self.addCleanup(self._tmp.cleanup)

    def check_with(self, mutate):
        rows = copy.deepcopy(self.rows)
        mutate(rows)
        return rc.check_rows(self.header, rows)

    def test_missing_owner_fails(self):
        errs = self.check_with(lambda rows: rows[0].update(owner=""))
        self.assertTrue(any("no owner" in e for e in errs), errs)

    def test_missing_legal_status_fails(self):
        errs = self.check_with(lambda rows: rows[0].update(legal_status=""))
        self.assertTrue(any("no legal_status" in e for e in errs), errs)

    def test_unknown_legal_status_fails(self):
        errs = self.check_with(lambda rows: rows[0].update(legal_status="Maybe"))
        self.assertTrue(any("is not one of" in e for e in errs), errs)

    def test_no_row_with_switch_on_fails(self):
        def plant(rows):
            no = next(r for r in rows if r["legal_status"] == "No")
            no["switch"] = "on"
        errs = self.check_with(plant)
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def test_never_row_with_switch_on_fails(self):
        def plant(rows):
            never = next(r for r in rows if r["legal_status"] == "Never")
            never["switch"] = "on"
        errs = self.check_with(plant)
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def _plant_on(self, status, **extra):
        def plant(rows):
            row = next(r for r in rows if r["legal_status"] == status and r["source_id"] != "src-027")
            row["switch"] = "on"
            row.update(extra)
        return self.check_with(plant)

    def test_paused_row_with_switch_on_fails(self):
        errs = self._plant_on("Paused")
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def test_ask_nilay_row_with_switch_on_fails(self):
        errs = self._plant_on("Ask Nilay")
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def test_feed_terms_row_with_switch_on_fails(self):
        errs = self._plant_on("Feed terms [U]")
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def test_unknown_row_with_switch_on_fails(self):
        errs = self._plant_on("Unknown [U]")
        self.assertTrue(any("must not have switch on" in e for e in errs), errs)

    def test_luma_is_on_because_it_cites_decision_53(self):
        _, rows = load_real()
        luma = next(r for r in rows if r["source_id"] == "src-027")
        self.assertEqual((luma["legal_status"], luma["switch"], luma["accepted_by"]), ("Ask Nilay", "on", "#53"))
        self.assertIn("Luma", rc.read_decisions(ROOT / "DECISIONS.md")[53])

    def _luma_with(self, **cells):
        def plant(rows):
            next(r for r in rows if r["source_id"] == "src-027").update({"switch": "on", **cells})
        return self.check_with(plant)

    def assert_refused(self, errs, words):
        self.assertTrue(any("src-027" in e and words in e for e in errs), errs)

    def test_luma_with_no_decision_is_refused(self):
        self.assert_refused(self._luma_with(accepted_by=""), "must not have switch on")

    def test_a_made_up_decision_number_is_refused(self):
        self.assert_refused(self._luma_with(accepted_by="#999"), "#999 is not in DECISIONS.md")

    def test_a_decision_written_any_other_way_is_refused(self):
        for text in ["53", "decision 53", "#", "#53, #52", "yes"]:
            with self.subTest(text=text):
                self.assert_refused(self._luma_with(accepted_by=text), "must be written as")

    def test_a_real_decision_that_does_not_name_the_source_is_refused(self):
        self.assert_refused(self._luma_with(accepted_by="#1"), "does not name")

    def test_a_missing_decisions_file_refuses_the_citation(self):
        errs = rc.check_rows(self.header, copy.deepcopy(self.rows), rc.read_decisions(self.dir / "absent.md"))
        self.assert_refused(errs, "#53 is not in DECISIONS.md")

    def test_a_decision_never_turns_on_a_no_never_paused_or_unread_row(self):
        for status in ["No", "Never", "Paused", "Unknown [U]", "Feed terms [U]"]:
            with self.subTest(status=status):
                self.assert_refused(self._luma_with(legal_status=status), "must not have switch on")

    def test_a_bad_citation_fails_even_on_a_row_that_is_off(self):
        self.assert_refused(self._luma_with(switch="off", accepted_by="#999"), "#999 is not in DECISIONS.md")

    def test_another_ask_nilay_row_cannot_borrow_decision_53(self):
        def plant(rows):
            next(r for r in rows if r["source_name"] == "Ticketsasa").update(switch="on", accepted_by="#53")
        errs = self.check_with(plant)
        self.assertTrue(any("does not name" in e for e in errs), errs)

    def test_a_source_its_decision_says_is_waiting_may_not_be_on(self):
        def plant(rows):
            next(r for r in rows if r["source_name"] == "Meetup Nairobi").update(switch="on", accepted_by="#53")
        errs = self.check_with(plant)
        self.assertTrue(any("src-028" in e and "waiting" in e for e in errs), errs)

    def test_each_waiting_wording_is_read(self):
        for text in ["Luma waits for an account", "Reddit and Luma wait for accounts", "Luma is waiting for a key",
                     "Luma is confirmed with him again before a reader is built"]:
            with self.subTest(text=text):
                errs = rc.check_rows(self.header, copy.deepcopy(self.rows), {53: f"Sources | On: Luma. {text}."})
                self.assert_refused(errs, "waiting")

    def test_another_sources_wait_does_not_stop_this_one(self):
        errs = rc.check_rows(self.header, copy.deepcopy(self.rows),
                             {53: "Sources | On: Luma, Meetup, Google Trends. Meetup waits for an account."})
        self.assertEqual(errs, [])

    def test_a_waiting_source_that_is_off_passes(self):
        errs = self.check_with(lambda rows: next(
            r for r in rows if r["source_name"] == "Meetup Nairobi").update(switch="off", accepted_by="#53"))
        self.assertEqual(errs, [])

    def test_a_duplicate_decision_number_is_an_error(self):
        path = self.dir / "DECISIONS.md"
        path.write_text("| 53 | Sources | On: Luma | Nilay |\n| 53 | Sources | Luma off | Nilay |\n",
                        encoding="utf-8")
        self.assertEqual(rc.duplicate_decisions(path), [53])
        errs = rc.check_rows(self.header, copy.deepcopy(self.rows), rc.read_decisions(path),
                             rc.duplicate_decisions(path))
        self.assertTrue(any("#53 is written more than once" in e for e in errs), errs)

    def test_the_real_decisions_file_repeats_no_number(self):
        self.assertEqual(rc.duplicate_decisions(ROOT / "DECISIONS.md"), [])

    def test_clear_row_with_switch_on_passes(self):
        errs = self.check_with(lambda rows: rows[0].update(switch="on"))
        self.assertEqual(errs, [])

    def test_terms_not_read_must_say_U(self):
        def plant(rows):
            r = next(r for r in rows if r["terms_read"] == "no")
            r["terms_as_read"] = "Open terms"
        errs = self.check_with(plant)
        self.assertTrue(any("must say [U]" in e for e in errs), errs)

    def test_bad_plan_ref_fails(self):
        errs = self.check_with(lambda rows: rows[0].update(plan_ref="2z"))
        self.assertTrue(any("plan_ref" in e for e in errs), errs)

    def test_fractional_freshness_fails(self):
        errs = self.check_with(lambda rows: rows[0].update(freshness_hours="3.5"))
        self.assertTrue(any("whole number" in e for e in errs), errs)

    def test_zero_freshness_only_for_never(self):
        errs = self.check_with(lambda rows: rows[0].update(freshness_hours="0"))
        self.assertTrue(any("only for Never" in e for e in errs), errs)

    def test_blank_curator_setting_fails(self):
        saved = rc.CURATOR_OWNER
        self.addCleanup(setattr, rc, "CURATOR_OWNER", saved)
        rc.CURATOR_OWNER = ""
        errs = rc.check_rows(self.header, copy.deepcopy(self.rows))
        self.assertTrue(any("resolves to a blank name" in e for e in errs), errs[:3])

    def test_duplicate_source_id_fails(self):
        errs = self.check_with(lambda rows: rows[1].update(source_id=rows[0]["source_id"]))
        self.assertTrue(any("source_id repeated" in e for e in errs), errs)

    def test_cli_fails_on_planted_file(self):
        rows = copy.deepcopy(self.rows)
        rows[0]["owner"] = ""
        path = self.dir / "planted.csv"
        write_csv(path, self.header, rows)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = rc.main(["register_check.py", str(path)])
        self.assertEqual(code, 1)
        self.assertIn("FIX", out.getvalue())


if __name__ == "__main__":
    unittest.main()
