"""Tests for ops/tools/opscheck.py. Run: python3 -m unittest discover -s ops/tools/tests -v
All rows here are made up (repo rule 2)."""

import contextlib
import csv
import datetime as dt
import io
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import opscheck as oc  # noqa: E402

Q = {"total": 10, "areas": {"westlands": 6, "other": 4}, "categories": {"food": 0.5, "drinks": 0.5},
     "targets": {"2027-02-07": 5, "2027-02-28": 10}}


def cand(i, area="westlands", cat="food", score=0.5):
    return {"place_id": f"p{i}", "name": f"Made-up venue {i}", "category": cat, "subcategory": "", "area": area,
            "score": str(score)}


def row(i, status="todo", **kw):
    r = {c: "" for c in oc.CHECKLIST.columns}
    r.update(rank=str(i), place_id=f"p{i}", name=f"Made-up venue {i}", category="food", area="westlands",
             status=status)
    r.update(kw)
    return r


class Windows(unittest.TestCase):
    def test_forms(self):
        self.assertEqual(oc.parse_window("2027-03-12"), (dt.date(2027, 3, 12), dt.date(2027, 3, 12)))
        self.assertEqual(oc.parse_window("2027-02"), (dt.date(2027, 2, 1), dt.date(2027, 2, 28)))
        self.assertEqual(oc.parse_window("2027-12"), (dt.date(2027, 12, 1), dt.date(2027, 12, 31)))
        self.assertEqual(oc.parse_window("2027-04/2027-05"), (dt.date(2027, 4, 1), dt.date(2027, 5, 31)))
        self.assertEqual(oc.parse_window("2027-03-18/2027-03-21"), (dt.date(2027, 3, 18), dt.date(2027, 3, 21)))
        self.assertEqual(oc.parse_window("2027"), (dt.date(2027, 1, 1), dt.date(2027, 12, 31)))

    def test_bad(self):
        for v in ("March 2027", "2027-13", "2027-03-21/2027-03-18", "2027-02-30"):
            with self.assertRaises(ValueError):
                oc.parse_window(v)


class PersonalData(unittest.TestCase):
    def test_catches_phones_and_emails(self):
        for v in ("call 0712 345 678", "+254712345678", "0712-345-678", "someone@example.com"):
            self.assertTrue(oc.personal_data_problems(v), v)

    def test_leaves_dates_ids_and_prices(self):
        for v in ("2027-03-18/2027-03-21", "KSh 3,000", "ev-001", "3f2a1c00-0000-4000-8000-000000000001",
                  "500 venues by 2027-02-28"):
            self.assertEqual(oc.personal_data_problems(v), [], v)


class Select(unittest.TestCase):
    def test_quota_split_sums(self):
        self.assertEqual(sum(oc.split_quota(45, {"a": 0.4, "b": 0.22, "c": 0.38}).values()), 45)

    def test_fills_quotas_by_score_and_falls_back(self):
        cands = [cand(i, cat="food", score=1 - i / 100) for i in range(1, 6)]
        cands += [cand(10 + i, cat="drinks", score=0.2) for i in range(1, 3)]          # only 2 drinks
        cands += [cand(20 + i, area="karen", score=0.9) for i in range(1, 6)]         # karen -> other
        rows = oc.select_venues(cands, [], Q)
        west = [r for r in rows if r["area"] == "westlands"]
        self.assertEqual(len(west), 6)                     # 3 food + 2 drinks + 1 food filler
        self.assertEqual(sum(r["category"] == "drinks" for r in west), 2)
        self.assertEqual(len([r for r in rows if r["area"] == "karen"]), 4)
        self.assertEqual(len({r["place_id"] for r in rows}), len(rows))

    def test_keeps_progress_and_tops_up_dropped(self):
        existing = [row(1, "checked", checked_on="2027-02-01"), row(2, "duplicate")]
        cands = [cand(i) for i in range(1, 9)]
        rows = oc.select_venues(cands, existing, {**Q, "areas": {"westlands": 3, "other": 0},
                                                   "categories": {"food": 1.0}})
        self.assertEqual(rows[0]["status"], "checked")
        active = [r for r in rows if r["status"] not in oc.DROPPED]
        self.assertEqual(len(active), 3)
        self.assertEqual([r["rank"] for r in rows], ["1", "2", "3", "4"])


class Progress(unittest.TestCase):
    def test_behind_and_counts(self):
        rows = [row(i, "checked", checked_on="2027-02-05") for i in range(1, 4)] + [row(9)]
        text, behind = oc.progress_report(rows, Q, dt.date(2027, 2, 8))
        self.assertTrue(behind)
        self.assertIn("Done 3 of 10", text)
        self.assertIn("Behind by 2", text)
        self.assertIn("Checked in the last 7 days: 3", text)

    def test_on_track_before_first_target(self):
        _, behind = oc.progress_report([row(1)], Q, dt.date(2027, 1, 10))
        self.assertFalse(behind)


class Validate(unittest.TestCase):
    def test_checklist_rules(self):
        bad = [row(1, status="done"), row(1, notes="owner on 0712345678")]
        errs = oc.check_rows("x.csv", oc.CHECKLIST, oc.CHECKLIST.columns, bad)
        self.assertTrue(any("status" in e for e in errs))
        self.assertTrue(any("duplicate" in e for e in errs))
        self.assertTrue(any("phone" in e for e in errs))

    def test_personal_accounts_never_written(self):
        for status, reachable in (("active", "unknown"), ("removed", "no"), ("opted_out", "no")):
            r = {c: "" for c in oc.ACCOUNTS.columns}
            r.update(handle="@made.up.person", business_name="x", kind="promoter",
                     handle_source_url="https://example.org", account_type="personal", reachable=reachable,
                     priority="2", added_on="2027-01-10", status=status)
            errs = oc.check_rows("a.csv", oc.ACCOUNTS, oc.ACCOUNTS.columns, [r])
            self.assertEqual(len([e for e in errs if "personal" in e]), 1, status)

    def test_business_account_passes(self):
        r = {c: "" for c in oc.ACCOUNTS.columns}
        r.update(handle="@made.up.bar", business_name="Made-up Bar", kind="venue",
                 handle_source_url="https://example.org", account_type="business", reachable="unknown",
                 priority="1", added_on="2027-01-10", status="active")
        self.assertEqual(oc.check_rows("a.csv", oc.ACCOUNTS, oc.ACCOUNTS.columns, [r]), [])

    def test_founders_risk_stays_off(self):
        r = {c: "" for c in oc.SOURCES.columns}
        r.update(key="x", name="x", db_type="site", risk_tier="3", licence_class="public_page", schedule="daily",
                 switch="on", founders_risk="yes", owner="agents", plan_ref="plan/10 s11")
        errs = oc.check_rows("s.csv", oc.SOURCES, oc.SOURCES.columns, [r])
        self.assertTrue(any("stay off" in e for e in errs))
        self.assertTrue(any("tier 4" in e for e in errs))

    @unittest.skipUnless(all((oc.OPS / rel).exists() for rel in oc.SPECS)
                         and (oc.OPS / "collections/collections.toml").exists(), "ops data files not all written yet")
    def test_repo_files_pass(self):
        self.assertEqual(oc.cmd_validate(oc.OPS), 0)


def activity(**kw):
    r = {c: "" for c in oc.ACTIVITIES.columns}
    r.update(title="Made-up forest walk", kind="Outdoors", place_name="Made-up Forest", area="Made-up Hill",
             lat="-1.2500", lon="36.8000", day_parts="morning;afternoon", minutes_min="60", minutes_max="120",
             price_min_kes="0", price_max_kes="0", booking="walk_in", indoor_outdoor="outdoor",
             weather_matters="yes", good_with_kids="unknown", open_rule="daylight",
             source_url="https://example.org/walk", checked_on="2026-12-03", confidence="0.7", state="hidden")
    r.update(kw)
    return r


def feed(**kw):
    r = {c: "" for c in oc.EVENT_FEEDS.columns}
    r.update(source_name="Made-up hall", kind="venue", site_url="https://hall.example.org",
             feed_url="https://hall.example.org/events.ics", feed_type="ical",
             found_on_url="https://hall.example.org/events", robots_status="allowed", checked_on="2027-01-10",
             switch="off", notes="events")
    r.update(kw)
    return r


class Activities(unittest.TestCase):
    def errs(self, **kw):
        return oc.check_rows("activities/nairobi.csv", oc.ACTIVITIES, oc.ACTIVITIES.columns, [activity(**kw)])

    def test_good_row_passes(self):
        self.assertEqual(self.errs(), [])
        self.assertEqual(self.errs(booking="link", booking_link="https://example.org/book", open_rule="own_hours",
                                   own_hours="mon-fri 09:00-17:00;sat 10:00-16:00",
                                   price_min_kes="", price_max_kes="", minutes_min="", minutes_max=""), [])
        self.assertEqual(self.errs(kind="Bars and clubs", day_parts="evening;late", open_rule="own_hours",
                                   own_hours="thu 21:00-03:00;fri-sat 21:00-06:00"), [])

    def test_point_is_required(self):
        self.assertTrue(any("lat is empty" in e for e in self.errs(lat="")))
        self.assertTrue(any("lon is empty" in e for e in self.errs(lon="")))

    def test_daylight_place_has_no_night(self):
        self.assertTrue(any("daylight" in e for e in self.errs(day_parts="evening;late")))
        self.assertTrue(any("daylight" in e for e in self.errs(day_parts="morning;evening")))

    def test_own_hours_pattern(self):
        for bad in ("whenever the gate is open", "Mon-Fri 9am-5pm", "mon 09:00-25:00", "mon 17:00-09:00",
                    "mon 09:00-09:00", "fri-mon 09:00-17:00", "mon 09:00-24:00"):
            errs = self.errs(open_rule="own_hours", own_hours=bad, day_parts="morning")
            self.assertTrue(any("own_hours" in e for e in errs), bad)

    def test_day_part_outside_own_hours(self):
        kw = dict(open_rule="own_hours", own_hours="mon-fri 09:00-17:00")
        self.assertTrue(any("outside" in e for e in self.errs(day_parts="late", **kw)))
        self.assertTrue(any("outside" in e for e in self.errs(day_parts="morning;evening", **kw)))
        self.assertEqual(self.errs(day_parts="morning;afternoon", **kw), [])
        # past midnight counts: a 21:00 to 04:00 night is open in the late part, not in the morning
        night = dict(open_rule="own_hours", own_hours="fri 21:00-04:00")
        self.assertEqual(self.errs(day_parts="evening;late", **night), [])
        self.assertTrue(any("outside" in e for e in self.errs(day_parts="morning", **night)))

    def test_no_number_in_booking_link(self):
        self.assertTrue(any("long number" in e for e in
                            self.errs(booking="link", booking_link="https://wa.example.org/send?phone=254712345678")))

    def test_checked_on_not_in_future(self):
        self.assertTrue(any("future" in e for e in self.errs(checked_on="2099-01-01")))

    def test_duplicate_title(self):
        rows = [activity(), activity()]
        errs = oc.check_rows("activities/nairobi.csv", oc.ACTIVITIES, oc.ACTIVITIES.columns, rows)
        self.assertTrue(any("duplicate title" in e for e in errs))

    def test_point_not_a_number(self):
        self.assertTrue(any("must be numbers" in e for e in self.errs(lat="north", lon="east")))

    def test_half_set_minutes_pair(self):
        self.assertTrue(any("both" in e for e in self.errs(minutes_min="30", minutes_max="")))

    def test_http_booking_link(self):
        self.assertTrue(any("https" in e for e in self.errs(booking="link", booking_link="http://example.org/book")))

    def test_header_is_fixed(self):
        errs = oc.check_rows("activities/nairobi.csv", oc.ACTIVITIES, oc.ACTIVITIES.columns[:-1], [])
        self.assertTrue(any("columns must be exactly" in e for e in errs))

    def test_wrong_kind(self):
        self.assertTrue(any("kind" in e for e in self.errs(kind="nightlife")))
        self.assertTrue(any("kind" in e for e in self.errs(kind="outdoors")))

    def test_wrong_day_part(self):
        self.assertTrue(any("day_parts" in e for e in self.errs(day_parts="morning;night")))

    def test_wrong_booking(self):
        self.assertTrue(any("booking" in e for e in self.errs(booking="whatsapp")))

    def test_empty_source_url(self):
        self.assertIn("activities/nairobi.csv:2: source_url is empty", self.errs(source_url=""))

    def test_empty_checked_on(self):
        self.assertIn("activities/nairobi.csv:2: checked_on is empty", self.errs(checked_on=""))

    def test_link_with_no_link(self):
        self.assertTrue(any("needs a booking_link" in e for e in self.errs(booking="link")))

    def test_min_above_max(self):
        for lo, hi in oc.ACTIVITY_PAIRS:
            self.assertTrue(any("is above" in e for e in self.errs(**{lo: "9", hi: "3"})), lo)
        self.assertTrue(any("both" in e for e in self.errs(price_min_kes="500", price_max_kes="")))
        self.assertEqual(self.errs(group_min="10"), [])     # "groups of 10 or more" states no largest size

    def test_state_other_than_hidden(self):
        self.assertTrue(any("state" in e for e in self.errs(state="live")))
        self.assertTrue(any("state" in e for e in self.errs(state="")))

    def test_own_hours_goes_with_its_rule(self):
        self.assertTrue(any("own_hours" in e for e in self.errs(open_rule="own_hours")))
        self.assertTrue(any("own_hours" in e for e in self.errs(own_hours="mon-sun 09:00-17:00")))

    def test_no_generic_place_and_no_far_point(self):
        self.assertTrue(any("names no real" in e for e in self.errs(area="Various")))
        self.assertTrue(any("names no real" in e for e in self.errs(place_name="various")))
        self.assertTrue(any("outside" in e for e in self.errs(lat="-0.7700", lon="36.4300")))
        self.assertTrue(any("both" in e for e in self.errs(lon="")))

    def test_numbers_dates_and_links(self):
        self.assertTrue(any("whole number" in e for e in self.errs(age_limit="12+")))
        self.assertTrue(any("not a date" in e for e in self.errs(checked_on="3 Dec 2026")))
        self.assertTrue(any("https" in e for e in self.errs(source_url="http://example.org")))
        self.assertTrue(any("confidence" in e for e in self.errs(confidence="1.5")))
        self.assertTrue(any("phone" in e for e in self.errs(own_hours="call 0712 345 678", open_rule="own_hours")))


class EventFeeds(unittest.TestCase):
    def errs(self, *rows):
        return oc.check_rows("f.csv", oc.EVENT_FEEDS, oc.EVENT_FEEDS.columns, list(rows))

    def test_good_row_passes_off_and_on(self):
        self.assertEqual(self.errs(feed()), [])
        self.assertEqual(self.errs(feed(switch="on")), [])

    def test_feed_type_needs_a_feed_url(self):
        for kind in ("ical", "rss", "schema_org"):
            errs = self.errs(feed(feed_type=kind, feed_url=""))
            self.assertTrue(any("feed_url is required" in e for e in errs), kind)

    def test_none_must_not_carry_a_feed_url(self):
        self.assertTrue(any("must be empty" in e for e in self.errs(feed(feed_type="none"))))
        self.assertEqual(self.errs(feed(feed_type="none", feed_url="")), [])

    def test_on_without_feed_url_is_refused(self):
        errs = self.errs(feed(feed_type="none", feed_url="", switch="on"))
        self.assertTrue(any("'on' without a feed_url" in e for e in errs))

    def test_repeated_feed_url_is_refused(self):
        errs = self.errs(feed(), feed(source_name="Made-up annexe", site_url="https://annexe.example.org"))
        self.assertTrue(any("feed_url repeats row 2" in e for e in errs))
        errs = self.errs(feed(), feed(site_url="https://annexe.example.org",
                                      feed_url="https://www.hall.example.org/events.ics/"))
        self.assertTrue(any("feed_url repeats row 2" in e for e in errs))

    def test_same_site_with_and_without_www_is_refused(self):
        errs = self.errs(feed(), feed(site_url="https://www.hall.example.org/",
                                      feed_url="https://hall.example.org/news.xml", feed_type="rss"))
        self.assertTrue(any("same site as row 2" in e for e in errs))

    def test_two_different_sites_pass(self):
        other = feed(source_name="Made-up mall", kind="mall", site_url="https://mall.example.org",
                     feed_url="https://mall.example.org/feed/", feed_type="rss")
        self.assertEqual(self.errs(feed(), other), [])

    def test_not_allowed_and_on_is_refused(self):
        for status in ("disallowed", "unreadable"):
            errs = self.errs(feed(robots_status=status, switch="on"))
            self.assertTrue(any("switch must be 'off'" in e for e in errs), status)

    def test_not_allowed_and_off_passes(self):
        for status in ("disallowed", "unreadable"):
            self.assertEqual(self.errs(feed(robots_status=status)), [], status)

    def test_repo_rows_barred_by_robots_are_disallowed_and_off(self):
        with (oc.OPS / "sources/event-feeds.csv").open(newline="", encoding="utf-8") as fh:
            rows = {r["source_name"]: r for r in csv.DictReader(fh)}
        for name in ("Business Today", "Ghafla"):
            self.assertEqual((rows[name]["robots_status"], rows[name]["switch"]), ("disallowed", "off"), name)


class Due(unittest.TestCase):
    def test_window_opens_eight_weeks_before(self):
        rows = [{"id": "ev-1", "name": "Made-up fair", "date_2027": "2027-03-20", "confidence": "pattern-from-2026"},
                {"id": "ev-2", "name": "Made-up gala", "date_2027": "2027-09", "confidence": "pattern-from-2026"}]
        out = oc.due_report(rows, dt.date(2027, 1, 1), 6)
        self.assertEqual(len(out), 1)
        self.assertIn("CONFIRM DATE", out[0])

    def test_series_fields(self):
        f = oc.series_fields({"name": "Made-up fair", "date_2027": "2027-09-28/2027-10-04", "organiser": "Org",
                              "category": "fair"})
        self.assertEqual(f["usual_month"], 9)
        self.assertEqual(f["next_window_end"], "2027-10-04")
        self.assertEqual(f["recurrence_rule"], "FREQ=YEARLY")

    def test_series_fields_year_only_has_no_month(self):
        f = oc.series_fields({"name": "Made-up festival", "date_2027": "2027", "organiser": "", "category": "festival-food"})
        self.assertNotIn("usual_month", f)
        self.assertEqual((f["next_window_start"], f["next_window_end"]), ("2027-01-01", "2027-12-31"))


LISTED_FILES = ("sources/source-register.csv", "events/weekly-programmes.csv", "goodfor/lexicon.csv",
                "goodfor/nairobi-seed.csv", "tools/copylint-words.csv")


class SelfCheckedCsvs(unittest.TestCase):
    """CSVs that carry their own check: named on a second list, may be missing, still read for personal data."""

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.root = Path(self._tmp.name) / "ops"
        shutil.copytree(oc.OPS, self.root, ignore=shutil.ignore_patterns("tests", "__pycache__"))
        for rel in LISTED_FILES:  # a copy of the real tree may one day hold them; start from none
            (self.root / rel).unlink(missing_ok=True)

    def validate(self):
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = oc.cmd_validate(self.root)
        return code, buf.getvalue()

    def put(self, rel, text="word,note\nmade-up,a made-up row\n"):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")

    def test_the_list_names_exactly_the_five_files(self):
        self.assertEqual(tuple(oc.SELF_CHECKED), LISTED_FILES)

    def test_none_of_the_five_is_in_specs(self):
        self.assertFalse(set(oc.SELF_CHECKED) & set(oc.SPECS))

    def test_test_folder_passes_with_all_five_missing(self):
        code, out = self.validate()
        self.assertEqual(code, 0, out)

    def test_each_listed_file_passes_when_there(self):
        for rel in LISTED_FILES:
            with self.subTest(rel=rel):
                self.put(rel)
                code, out = self.validate()
                self.assertEqual(code, 0, out)
                (self.root / rel).unlink()

    def test_all_five_there_together_pass(self):
        for rel in LISTED_FILES:
            self.put(rel)
        code, out = self.validate()
        self.assertEqual(code, 0, out)

    def test_csv_on_neither_list_still_fails(self):
        self.put("goodfor/other.csv")
        code, out = self.validate()
        self.assertEqual(code, 1)
        self.assertIn("goodfor/other.csv: unknown CSV", out)

    def test_listed_name_in_the_wrong_folder_still_fails(self):
        self.put("sources/lexicon.csv")
        self.put("elsewhere/goodfor/lexicon.csv")
        code, out = self.validate()
        self.assertEqual(code, 1)
        self.assertIn("sources/lexicon.csv: unknown CSV", out)
        self.assertIn("elsewhere/goodfor/lexicon.csv: unknown CSV", out)

    def test_listed_file_with_a_phone_number_fails(self):
        for rel in LISTED_FILES:
            with self.subTest(rel=rel):
                self.put(rel, "word,note\nmade-up,call 0712 345 678\n")
                code, out = self.validate()
                self.assertEqual(code, 1)
                self.assertIn(f"{rel}:2: looks like a phone number", out)
                (self.root / rel).unlink()

    def test_listed_file_with_an_email_fails(self):
        self.put("goodfor/lexicon.csv", "word,note\nmade-up,someone@example.com\n")
        code, out = self.validate()
        self.assertEqual(code, 1)
        self.assertIn("goodfor/lexicon.csv:2: looks like an email address", out)

    def test_phone_in_the_header_line_fails(self):
        self.put("tools/copylint-words.csv", "word,0712 345 678\nmade-up,x\n")
        code, out = self.validate()
        self.assertEqual(code, 1)
        self.assertIn("tools/copylint-words.csv:1: looks like a phone number", out)

    def test_unknown_csv_message_is_unchanged_in_kind(self):
        self.put("sources/not-listed.csv")
        _, out = self.validate()
        self.assertIn("unknown CSV", out)


class Offers(unittest.TestCase):
    def test_flags(self):
        r = {"id": "of-1", "status": "live", "valid_to": "2027-01-31", "seen_on": "2027-01-01", "checked_on": "",
             "booking_url": ""}
        out = oc.offers_report([r], dt.date(2027, 2, 10))
        self.assertEqual(len(out), 3)


if __name__ == "__main__":
    unittest.main()
