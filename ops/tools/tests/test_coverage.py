"""Tests for ops/tools/coverage.py. Run: python3 -m unittest discover -s ops/tools/tests -v
All rows here are made up (repo rule 2)."""

import ast
import contextlib
import io
import socket
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

TOOLS = Path(__file__).resolve().parent.parent
FIXTURES = Path(__file__).resolve().parent / "fixtures"
SAMPLE = FIXTURES / "coverage-sample.csv"
SAMPLE_HUB = FIXTURES / "coverage-sample-hub.csv"

sys.path.insert(0, str(TOOLS))
import coverage as cov  # noqa: E402
import opscheck  # noqa: E402


def true_row(key="T1", title="Made-up Jazz Night", venue="Sample Hall One", date="2027-01-15", start="19:00",
             announced="2027-01-11 10:00", status="on"):
    return ",".join([key, title, venue, date, start, announced, status, "https://example.com/x", ""])


def hub_row(key="H1", title="Made-up Jazz Night", venue="Sample Hall One", date="2027-01-15", start="19:00",
            live="2027-01-11 16:00", true_id="", check=""):
    return ",".join([key, title, venue, date, start, live, true_id, check])


class Files(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def write(self, name, columns, rows):
        path = self.dir / name
        path.write_text("\n".join([",".join(columns), *rows]) + "\n", encoding="utf-8")
        return path

    def run_tool(self, true_rows, hub_rows):
        a = self.write("list.csv", cov.LIST_COLUMNS, true_rows)
        b = self.write("hub.csv", cov.HUB_COLUMNS, hub_rows)
        return run(a, b)

    def card(self, true_rows, hub_rows):
        a = self.write("list.csv", cov.LIST_COLUMNS, true_rows)
        b = self.write("hub.csv", cov.HUB_COLUMNS, hub_rows)
        true_events, hub_events, errors = cov.load(a, b)
        self.assertEqual(errors, [])
        return cov.score(true_events, hub_events)


def run(a, b):
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        code = cov.main([str(a), str(b)])
    return code, out.getvalue()


class SampleScorecard(unittest.TestCase):
    """By hand. 9 listed, S09 cancelled, so 8 went ahead. In the hub: S01 to S06; S07, S08 missed.
    Hours: S01 6, S02 24, S03 2, S04 48 (live written in UTC: 09:00Z is 12:00 Nairobi), S05 none, S06 10.
    Sorted 2 6 10 24 48: median 10, mean 90/5 = 18.
    Wrong: H03 (time), H07 (second copy), H08 (cancelled), H09 (marked). H11 not judged: 4 of 10."""

    def setUp(self):
        true_events, hub_events, errors = cov.load(SAMPLE, SAMPLE_HUB)
        self.assertEqual(errors, [])
        self.card = cov.score(true_events, hub_events)

    def test_numbers(self):
        s = self.card
        self.assertEqual((len(s.covered), s.went_ahead), (6, 8))
        self.assertEqual(s.share_covered, 75.0)
        self.assertEqual(s.hours, {"S01": 6, "S02": 24, "S03": 2, "S04": 48, "S06": 10})
        self.assertEqual(s.median_hours, 10)
        self.assertEqual(sorted(s.wrong), ["H03", "H07", "H08", "H09"])
        self.assertEqual((s.judged, s.wrong_per_100), (10, 40.0))
        self.assertEqual([h.key for h in s.unjudged], ["H11"])
        self.assertEqual([t.key for t in s.missed], ["S07", "S08"])
        self.assertEqual(s.no_announced, ["S05"])

    def test_printed(self):
        code, out = run(SAMPLE, SAMPLE_HUB)
        self.assertEqual(code, 0)
        self.assertIn("Share covered:          75.0% (6 of 8)", out)
        self.assertIn("Hours to live (median): 10.0 (mean 18.0, slowest 48.0; measured on 5 of 6 covered)", out)
        self.assertIn("Wrong items per 100:    40.0 (4 wrong of 10 judged)", out)
        self.assertIn("PROVISIONAL: 1 hub item(s) not judged yet", out)

    def test_sample_has_no_personal_data(self):
        for path in (SAMPLE, SAMPLE_HUB):
            self.assertEqual(opscheck.personal_data_problems(path.read_text(encoding="utf-8")), [], path.name)


class EdgeCases(Files):
    def test_empty_files(self):
        code, out = self.run_tool([], [])
        self.assertEqual(code, 0)
        self.assertEqual(out.count("not measurable"), 3)

    def test_empty_list_with_hub_items(self):
        code, out = self.run_tool([], [hub_row()])
        self.assertEqual(code, 0)
        self.assertIn("no event that went ahead", out)
        self.assertIn("PROVISIONAL: 1", out)

    def test_only_cancelled(self):
        s = self.card([true_row(status="cancelled")], [])
        self.assertIsNone(s.share_covered)
        self.assertIsNone(s.wrong_per_100)

    def test_no_matches(self):
        code, out = self.run_tool([true_row()], [hub_row(title="Unrelated Pottery Class", venue="Sample Studio")])
        self.assertEqual(code, 0)
        self.assertIn("Share covered:          0.0% (0 of 1)", out)
        self.assertIn("Hours to live (median): not measurable", out)
        self.assertIn("Wrong items per 100:    not measurable", out)

    def test_missing_times(self):
        code, out = self.run_tool(
            [true_row(announced=""), true_row("T2", "Pretend Food Market", "Sample Garden")],
            [hub_row(), hub_row("H2", "Pretend Food Market", "Sample Garden", live="")])
        self.assertEqual(code, 0)
        self.assertIn("Share covered:          100.0% (2 of 2)", out)
        self.assertIn("Hours to live (median): not measurable", out)
        self.assertIn("No announced_at, left out of hours: T1", out)
        self.assertIn("No live_at, left out of hours: T2", out)

    def test_live_before_announced_is_left_out_and_said(self):
        s = self.card([true_row()], [hub_row(live="2027-01-10 10:00")])
        self.assertEqual((s.hours, s.live_first), ({}, ["T1"]))

    def test_missing_start_time_is_not_wrong(self):
        s = self.card([true_row()], [hub_row(start="")])
        self.assertEqual((s.wrong, s.judged), ({}, 1))


class Matching(Files):
    def test_small_differences_still_match(self):
        s = self.card([true_row(title="Café Soirée at the Garden")],
                      [hub_row(title="Cafe Soiree Garden", venue="Sample Hall One Westlands")])
        self.assertEqual((s.share_covered, s.wrong), (100.0, {}))

    def test_other_events_at_the_same_venue_do_not_match(self):
        s = self.card([true_row(title="Pretend Salsa Night")], [hub_row(title="Pretend Comedy Night Show")])
        self.assertEqual(s.share_covered, 0.0)

    def test_same_title_elsewhere_at_another_time_does_not_match(self):
        s = self.card([true_row()], [hub_row(venue="Another Sample Place", start="22:00")])
        self.assertEqual(s.share_covered, 0.0)

    def test_wrong_venue(self):
        s = self.card([true_row()], [hub_row(venue="Another Sample Place")])
        self.assertIn("venue", s.wrong["H1"][0])

    def test_wrong_date_within_the_weekend(self):
        s = self.card([true_row()], [hub_row(date="2027-01-16")])
        self.assertEqual(s.share_covered, 100.0)
        self.assertIn("date 2027-01-16", s.wrong["H1"][0])

    def test_next_week_does_not_cover_this_week(self):
        s = self.card([true_row()], [hub_row(date="2027-01-22")])
        self.assertEqual(s.share_covered, 0.0)

    def test_two_nights_pair_by_date(self):
        s = self.card([true_row(), true_row("T2", date="2027-01-16")],
                      [hub_row("H2", date="2027-01-16"), hub_row()])
        self.assertEqual({m.hub.key: m.true.key for m in s.matches}, {"H1": "T1", "H2": "T2"})
        self.assertEqual(s.wrong, {})

    def test_second_friday_copy_does_not_cover_saturday(self):
        s = self.card([true_row(), true_row("T2", date="2027-01-16")], [hub_row(), hub_row("H2")])
        self.assertEqual(s.share_covered, 50.0)
        self.assertEqual(s.wrong, {"H2": ["second copy of T1"]})

    def test_true_id_none_stops_a_match(self):
        s = self.card([true_row()], [hub_row(true_id="none", check="ok")])
        self.assertEqual((s.share_covered, s.judged, s.wrong), (0.0, 1, {}))

    def test_ok_does_not_overrule_the_list(self):
        code, out = self.run_tool([true_row()], [hub_row(start="22:00", check="ok")])
        self.assertEqual(code, 0)
        self.assertIn("100.0 (1 wrong of 1 judged)", out)
        self.assertIn("Marked ok but still counted wrong (the list decides): H1", out)


class VenueSpelling(Files):
    def test_one_word_venue_is_the_first_word_of_a_longer_one(self):
        for a, b in (("Sampler", "Sampler Bar"), ("Sampler Lounge", "The Sampler")):
            with self.subTest(a=a, b=b):
                s = self.card([true_row(venue=a)], [hub_row(venue=b, title="Made-up Jazz Night Live Session", start="")])
                self.assertEqual((s.share_covered, s.wrong), (100.0, {}))

    def test_one_word_venue_that_is_not_the_first_word_is_another_place(self):
        self.assertFalse(cov.same_venue("Sampler", "Old Sampler Bar"))
        self.assertFalse(cov.same_venue("Bar", "Sampler Bar"))
        s = self.card([true_row(venue="Sampler")], [hub_row(venue="Old Sampler Bar")])
        self.assertIn("venue", s.wrong["H1"][0])

    def test_ok_clears_a_venue_only_difference(self):
        rows = [true_row(venue="MICC")], [hub_row(venue="Made-up International Convention Centre", check="ok")]
        s = self.card(*rows)
        self.assertEqual((s.share_covered, s.wrong, s.overruled), (100.0, {}, []))

    def test_without_ok_the_venue_difference_still_counts(self):
        s = self.card([true_row(venue="MICC")], [hub_row(venue="Made-up International Convention Centre")])
        self.assertEqual(s.wrong_per_100, 100.0)
        self.assertIn("venue", s.wrong["H1"][0])

    def test_ok_does_not_clear_the_rest(self):
        other = "Another Sample Place"
        cases = (([true_row()], [hub_row(venue=other, start="22:00", check="ok", true_id="T1")], "start 22:00"),
                 ([true_row()], [hub_row(venue=other, date="2027-01-16", check="ok", true_id="T1")], "date 2027-01-16"),
                 ([true_row(status="cancelled")], [hub_row(venue=other, check="ok")], "cancelled"),
                 ([true_row()], [hub_row(true_id="T1"), hub_row("H2", venue=other, check="ok", true_id="T1")], "second copy"))
        for true_rows, hub_rows, why in cases:
            with self.subTest(why=why):
                s = self.card(true_rows, hub_rows)
                key = s.overruled[0]
                self.assertEqual(len(s.wrong[key]), 1, s.wrong)
                self.assertIn(why, s.wrong[key][0])

    def test_true_id_with_ok_is_covered_and_not_wrong(self):
        s = self.card([true_row(venue="MICC")],
                      [hub_row(title="Made-up Jazz Night Grand Finale Party", start="",
                               venue="Made-up International Convention Centre", true_id="T1", check="ok")])
        self.assertEqual((s.share_covered, s.judged, s.wrong), (100.0, 1, {}))


class BrokenRow(Files):
    def assert_refused(self, true_rows, hub_rows, *expected):
        code, out = self.run_tool(true_rows, hub_rows)
        self.assertEqual(code, 1)
        self.assertNotIn("Share covered", out)
        for text in expected:
            self.assertIn(text, out)

    def test_bad_values_give_the_line_number(self):
        self.assert_refused(
            [true_row(), true_row("T2", date="15/01/2027"), true_row("T3", start="7pm"),
             true_row("T4", announced="2027-01-11"), true_row("T5", title=""), true_row("T1"),
             true_row("T6", status="maybe"), "T7,too,short"],
            [hub_row(check="yes"), hub_row("H2", live="2027-01-11 25:00")],
            "list.csv:3: date", "list.csv:4: start_time", "list.csv:5: announced_at", "list.csv:6: title is empty",
            "list.csv:7: id 'T1' is already used on line 2", "list.csv:8: status", "list.csv:9: 3 values",
            "hub.csv:2: check", "hub.csv:3: live_at", "No scorecard: fix 9 problem(s)")

    def test_unknown_true_id(self):
        self.assert_refused([true_row()], [hub_row(true_id="T9")], "hub.csv:2: true_id 'T9'")

    def test_open_quote_cannot_swallow_rows(self):
        self.assert_refused([true_row(), '"T2,x', true_row("T3")], [], "list.csv:3: broken CSV")

    def test_quote_closed_on_a_later_line(self):
        self.assert_refused(['T1,"Made-up,,2027-01-15,,,,,', 'x",Hall,2027-01-15,,,,,'], [], "list.csv:2:")

    def test_wrong_header(self):
        a = self.write("list.csv", ["id", "title"], [])
        b = self.write("hub.csv", cov.HUB_COLUMNS, [])
        code, out = run(a, b)
        self.assertEqual(code, 1)
        self.assertIn("list.csv:1: the first line must be exactly", out)

    def test_missing_file_and_wrong_encoding(self):
        b = self.dir / "hub.csv"
        b.write_bytes(b"\xff\xfe\x00bad")
        code, out = run(self.dir / "absent.csv", b)
        self.assertEqual(code, 1)
        self.assertIn("absent.csv: cannot be read", out)
        self.assertIn("hub.csv: is not UTF-8", out)

    def test_blank_lines_and_byte_order_mark_are_fine(self):
        a = self.dir / "list.csv"
        a.write_text("﻿" + ",".join(cov.LIST_COLUMNS) + "\r\n\r\n" + true_row() + "\r\n,,,,,,,,\r\n",
                     encoding="utf-8")
        events, errors = cov.read_events(a, hub=False)
        self.assertEqual((errors, [at for at, _ in events]), ([], [3]))


class Offline(unittest.TestCase):
    def test_imports_nothing_that_reaches_a_database_or_the_network(self):
        tree = ast.parse((TOOLS / "coverage.py").read_text(encoding="utf-8"))
        names = {a.name.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
        names |= {n.module.split(".")[0] for n in ast.walk(tree) if isinstance(n, ast.ImportFrom)}
        self.assertEqual(names - {"__future__", "argparse", "csv", "dataclasses", "datetime", "difflib", "pathlib",
                                  "re", "statistics", "sys", "unicodedata"}, set())

    def test_runs_with_sockets_blocked(self):
        with mock.patch.object(socket, "socket", side_effect=AssertionError("network used")):
            code, _ = run(SAMPLE, SAMPLE_HUB)
        self.assertEqual(code, 0)


class Readme(unittest.TestCase):
    def test_names_every_column_the_tool_reads(self):
        text = (TOOLS.parent / "coverage" / "README.md").read_text(encoding="utf-8")
        for column in cov.LIST_COLUMNS + cov.HUB_COLUMNS:
            self.assertIn(f"| `{column}` |", text, column)


if __name__ == "__main__":
    unittest.main()
