"""Tests for ops/tools/copylint.py (honest words). Run: python3 -m unittest discover -s ops/tools/tests -v
Every string here is made up (repo rule 2). The "bad" strings are planted on purpose to be caught."""

import contextlib
import io
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import copylint as cl  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
WORDS = cl.load_words()


# Ten planted bad strings: one per line, in three file types. Each must be caught, on its own line.
PLANTED_TS = """\
export const A = fit("Last chance", "Last chance to book Sauti Jazz Night!", url);
export const B = fit("Tonight", "Don't miss the Friday rooftop party", url);
export const C = fit("Streak", "Keep your streak alive: plan tonight", url);
export const D = fit("Sorry", "You missed out on last weekend", url);
export const E = fit("Tickets", "Only 3 tickets left, selling fast", url);
export const F = fit("Offer", `Offer ends in ${mins} minutes`, url);
export const G = fit("Tiketi", "Usikose! Tiketi za Ijumaa", url);
export const H = fit("Wikendi", "Umepitwa na wikendi nzima", url);
export const J = fit("Dakika", "Zimebaki dakika 5 tu", url);
"""
PLANTED_TSX = """\
export function Screen() {
  return <p>No thanks, I like boring weekends</p>;
}
"""
PLANTED_LINES = {("services/notify/src/templates.ts", n) for n in (1, 2, 3, 4, 5, 6, 7, 8, 9)} | {
    ("apps/mobile/src/Screen.tsx", 2)
}

# Real strings, as they stand in services/notify/src/templates.ts and the apps. None may be flagged.
CLEAN = [
    "You're invited",
    "It's on",
    "Your vote's missing",
    "Polls close at 9pm.",
    "Not enough votes yet, so voting runs a little longer.",
    "Leave now to make your 8pm at Mvua Rooftop.",
    "How was last night? Rate it in one tap.",
    "Back again?",
    "Tonight, sorted",
    "Opens tomorrow",
    "3 ideas for Saturday with Five Friends: A, B, C. Start a plan?",
    "Time to go",
    "The last bus leaves at 11pm",
    "A table for 4 is held until 7:30pm",
    "Karibu! Panga usiku wako na marafiki.",
    "Mpango umethibitishwa. Tuonane saa mbili usiku.",
    "Kura yako inakosekana",
    "You've used today's 20 Asks. Come back tomorrow, or browse what's on tonight.",
    "Open daily 10am to 11pm.",
    "The pilau sells out by eight.",
    "Your sign-in code expires in 10 minutes. Never share it.",
    "Fungua kila siku saa mbili asubuhi",
]


def tree(files: dict[str, str]) -> Path:
    root = Path(tempfile.mkdtemp(prefix="copylint-"))
    for rel, body in files.items():
        p = root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(body, encoding="utf-8")
    return root


def run(*argv: str) -> tuple[int, str]:
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf), contextlib.redirect_stderr(buf):
        code = cl.main(list(argv))
    return code, buf.getvalue()


class WordList(unittest.TestCase):
    def test_the_real_list_is_sound(self):
        self.assertEqual(cl.word_problems(WORDS), [])

    def test_every_entry_catches_its_own_example(self):
        for w in WORDS:
            hits = cl.lint_text(w.example, [w])
            self.assertTrue(hits, f"{w.phrase!r} ({w.lang}) does not match its example {w.example!r}")

    def test_english_and_swahili_cover_every_kind(self):
        for kind in cl.KINDS:
            for lang in ("en", "sw"):
                self.assertTrue(any(w.kind == kind and w.lang == lang for w in WORDS), f"no {lang} words for {kind}")

    def test_streak_and_opens_in_are_held_not_banned(self):
        by = {(w.kind, w.level) for w in WORDS}
        self.assertIn(("streak", "held"), by)
        held = [w for w in cl.lint_text("Opens in 1h 12m", WORDS)]
        self.assertTrue(held and all(h.word.level == "held" for h in held))
        held = [w for w in cl.lint_text("Your streak: 3 weeks out together", WORDS)]
        self.assertTrue(held and all(h.word.level == "held" for h in held))
        held = [w for w in cl.lint_text("3 hours to go", WORDS)]
        self.assertTrue(held and all(h.word.level == "held" for h in held))

    def test_a_broken_list_is_named(self):
        bad = [
            cl.Word(phrase="x(", lang="en", kind="urgency", level="ban", match="regex", note="", example="x("),
            cl.Word(phrase="oops", lang="fr", kind="mood", level="maybe", match="word", note="", example="nothing here"),
        ]
        problems = " ".join(cl.word_problems(bad))
        self.assertIn("regex", problems)
        self.assertIn("lang", problems)
        self.assertIn("kind", problems)
        self.assertIn("level", problems)
        self.assertIn("example", problems)

    def test_csv_has_no_personal_data(self):
        text = (REPO / "ops/tools/copylint-words.csv").read_text(encoding="utf-8")
        self.assertNotRegex(text, r"[\w.+-]+@[\w-]+\.[\w.-]+")
        self.assertNotRegex(text, r"\+?254[\s-]?\d{3}")


class Phrases(unittest.TestCase):
    def test_clean_strings_pass(self):
        for s in CLEAN:
            self.assertEqual([(h.word.phrase, h.matched) for h in cl.lint_text(s, WORDS)], [], s)

    def test_each_kind_is_caught_in_both_languages(self):
        bad = [
            "Last chance to get a table",
            "Don't miss the party",
            "Dont miss the party",
            "Do not miss this one",
            "Hurry, book now",
            "Only 2 left",
            "Few tables left",
            "Selling fast",
            "Going fast",
            "Ends in 5 minutes",
            "Offer ends in 3 hours",
            "Offer expires in 3 hours",
            "Open the app every day",
            "Come back tomorrow for more",
            "Don't break your streak",
            "You broke your streak",
            "Hit your daily goal",
            "You missed out",
            "Brian is last",
            "You're in last place",
            "We miss you",
            "Usikose tukio hili",
            "Nafasi ya mwisho",
            "Fanya haraka",
            "Zimebaki chache",
            "Inauzwa haraka",
            "Muda unakwisha",
            "Zimebaki saa 2",
            "Usivunje mfululizo wako",
            "Umepitwa",
            "Umekosa nafasi",
            "Wewe ni mvivu",
            "Tunakukumbuka",
        ]
        for s in bad:
            banned = [h for h in cl.lint_text(s, WORDS) if h.word.level == "ban"]
            self.assertTrue(banned, f"not caught: {s!r}")

    def test_curly_quotes_and_case_do_not_hide_a_phrase(self):
        self.assertTrue(cl.lint_text("DON’T MISS IT", WORDS))
        self.assertTrue(cl.lint_text("last   chance", WORDS))
        self.assertTrue(cl.lint_text("Last chance", WORDS))

    def test_a_phrase_inside_a_longer_word_is_not_a_hit(self):
        self.assertEqual(cl.lint_text("The hurricane season", WORDS), [])
        self.assertEqual(cl.lint_text("Our hurried staff", WORDS), [])
        self.assertEqual(cl.lint_text("Tarehe ya mwisho wa mwezi", WORDS), [])


class Extraction(unittest.TestCase):
    def texts(self, src: str, ext: str = ".ts") -> list[str]:
        return [t for _line, t in cl.copy_strings(src, ext)]

    def test_comments_are_not_copy(self):
        src = '// Don\'t miss this\n/* last chance */\nconst a = "Hello there"; // hurry\n'
        self.assertEqual(self.texts(src), ["Hello there"])

    def test_template_placeholders_become_digits(self):
        self.assertEqual(self.texts("const a = `Only ${n} left`;"), ["Only 0 left"])
        self.assertTrue(cl.lint_text("Only 0 left", WORDS))

    def test_nested_template_and_braces(self):
        src = "const a = `x ${ f({ k: `inner ${y}` }) } end`;"
        self.assertIn("inner 0", self.texts(src))
        self.assertIn("x 0 end", self.texts(src))

    def test_escapes_and_quotes(self):
        self.assertEqual(self.texts(r"const a = 'It\'s on';"), ["It's on"])
        self.assertEqual(self.texts(r'const a = "say \"hi\"";'), ['say "hi"'])

    def test_a_regex_with_a_quote_does_not_swallow_the_file(self):
        src = "const r = /[\"'`]/g;\nconst a = \"Last chance\";\n"
        self.assertEqual(self.texts(src), ["Last chance"])

    def test_division_is_not_a_regex(self):
        src = "const x = a / b;\nconst y = (c) / 2;\nconst a = \"Hurry\";\n"
        self.assertEqual(self.texts(src), ["Hurry"])

    def test_jsx_text_and_apostrophes(self):
        src = "export const X = () => (\n  <div>\n    <p>Don't miss it</p>\n    <b>{n} left</b>\n  </div>\n);\n"
        out = cl.copy_strings(src, ".tsx")
        self.assertIn((3, "Don't miss it"), out)

    def test_code_between_braces_is_not_jsx_text(self):
        src = 'import { A } from "../lib/countdown.ts"; import { B } from "x";\nexport const C = () => <p>Hello there</p>;\n'
        texts = [t for _l, t in cl.copy_strings(src, ".tsx")]
        self.assertIn("Hello there", texts)
        self.assertFalse(any("import" in t for t in texts))

    def test_closing_tags_do_not_start_a_regex(self):
        src = "const a = <div><span>one</span></div>;\nconst b = \"Hurry\";\n"
        self.assertIn("Hurry", self.texts(src, ".tsx"))

    def test_line_numbers(self):
        src = "const a = 1;\n\nconst b = `two\nlines`;\nconst c = 'Third one';\n"
        self.assertEqual(cl.copy_strings(src, ".ts"), [(3, "two lines"), (5, "Third one")])

    def test_names_that_are_not_copy_are_skipped(self):
        src = 'const k = "streak"; const p = "./Countdown"; const c = "last-chance"; const t = "Streak";\n'
        self.assertEqual(self.texts(src), ["Streak"])

    def test_astro_is_read_line_by_line(self):
        src = '---\nconst a = 1;\n---\n<p>Don\'t miss out</p>\n<!-- hurry -->\n'
        self.assertEqual(cl.copy_strings(src, ".astro"), [(4, "Don't miss out")])


class Scanning(unittest.TestCase):
    def setUp(self):
        self.root = tree({
            "services/notify/src/templates.ts": PLANTED_TS,
            "apps/mobile/src/Screen.tsx": PLANTED_TSX,
        })

    def tearDown(self):
        shutil.rmtree(self.root, ignore_errors=True)

    def test_ten_planted_strings_all_fail_and_say_where(self):
        report = cl.scan([self.root], WORDS, root=self.root)
        got = {(f.path, f.line) for f in report.hits if f.word.level == "ban"}
        self.assertEqual(got, PLANTED_LINES)
        self.assertEqual(len(PLANTED_LINES), 10)
        code, out = run("scan", str(self.root), "--root", str(self.root))
        self.assertEqual(code, 1)
        for path, line in PLANTED_LINES:
            self.assertIn(f"{path}:{line}:", out)

    def test_planted_kinds(self):
        report = cl.scan([self.root], WORDS, root=self.root)
        kinds = {f.word.kind for f in report.hits}
        self.assertTrue({"urgency", "streak", "shame", "scarcity", "countdown"} <= kinds)
        langs = {f.word.lang for f in report.hits}
        self.assertEqual(langs, {"en", "sw"})

    def test_clean_strings_pass(self):
        body = "".join(f"export const s{i} = {s!r};\n".replace("'", '"') if "'" not in s and '"' not in s
                       else f"export const s{i} = `{s}`;\n" for i, s in enumerate(CLEAN))
        root = tree({"services/notify/src/templates.ts": body})
        try:
            code, out = run("scan", str(root), "--root", str(root))
            self.assertEqual(code, 0, out)
            self.assertIn("0 banned", out)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_held_words_report_but_do_not_fail(self):
        root = tree({"apps/mobile/src/Play.tsx": 'export const a = "Your crew streak is 3 weeks";\n'})
        try:
            code, out = run("scan", str(root), "--root", str(root))
            self.assertEqual(code, 0, out)
            self.assertIn("held", out)
            self.assertIn("apps/mobile/src/Play.tsx:1:", out)
            code, out = run("scan", str(root), "--root", str(root), "--strict")
            self.assertEqual(code, 1, out)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_a_waiver_needs_a_reason_and_is_counted(self):
        body = (
            '// copylint-ok: the instruction tells the model what never to write\n'
            'export const a = "Never write: last chance";\n'
            'export const b = "Last chance"; // copylint-ok\n'
            'export const c = "Hurry";\n'
        )
        root = tree({"services/agents/src/prompt.ts": body})
        try:
            report = cl.scan([root], WORDS, root=root)
            self.assertEqual([(f.line, f.word.phrase) for f in report.hits if f.word.level == "ban"], [(3, "last chance"), (4, "hurry")])
            self.assertEqual(report.waived, 1)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_tests_stories_and_vendor_folders_are_not_screens(self):
        bad = 'export const a = "Last chance";\n'
        root = tree({
            "apps/web/test/a.test.ts": bad,
            "apps/web/src/_tests/b.ts": bad,
            "apps/web/e2e/c.spec.ts": bad,
            "apps/web/node_modules/x/index.js": bad,
            "apps/web/.next/server/y.js": bad,
            "packages/ui/dist/z.js": bad,
            "packages/ui/src/Thing.stories.tsx": bad,
            "packages/ui/src/gallery/stories.tsx": bad,
            "packages/ui/src/v2/playStories.tsx": bad,
            "apps/web/src/Real.tsx": bad,
        })
        try:
            report = cl.scan([root], WORDS, root=root)
            self.assertEqual([f.path for f in report.hits], ["apps/web/src/Real.tsx"])
            self.assertEqual(report.files, 1)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_astro_and_plain_text_files(self):
        root = tree({"apps/site/src/pages/index.astro": "<h1>Plan tonight</h1>\n<p>Hurry, last few tables!</p>\n"})
        try:
            report = cl.scan([root], WORDS, root=root)
            self.assertEqual({f.line for f in report.hits}, {2})
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_a_missing_path_is_an_error_not_a_pass(self):
        code, out = run("scan", str(self.root / "nope"))
        self.assertEqual(code, 2)
        self.assertIn("not found", out)

    def test_text_command(self):
        code, out = run("text", "Last chance to go", "A calm sentence")
        self.assertEqual(code, 1)
        self.assertIn("last chance", out)
        code, out = run("text", "A calm sentence")
        self.assertEqual(code, 0)

    def test_words_command_passes_on_the_real_list(self):
        code, out = run("words")
        self.assertEqual(code, 0, out)


class RealRepo(unittest.TestCase):
    """The real strings on this branch. Either clean, or every hit is listed with its file and line."""

    def test_scan_is_clean_or_lists_each_hit(self):
        report = cl.scan([REPO / d for d in cl.DEFAULT_DIRS if (REPO / d).exists()], WORDS, root=REPO)
        self.assertGreater(report.files, 50, "the scan found almost no files: wrong roots?")
        code, out = run("scan", "--root", str(REPO))
        banned = [f for f in report.hits if f.word.level == "ban"]
        self.assertEqual(code, 1 if banned else 0, out)
        for f in banned:
            self.assertIn(f"{f.path}:{f.line}:", out)
        self.assertIn(f"{len(banned)} banned", out)

    def test_alert_templates_are_clean(self):
        report = cl.scan([REPO / "services/notify/src"], WORDS, root=REPO)
        self.assertGreater(report.files, 5)
        self.assertEqual([(f.path, f.line, f.matched) for f in report.hits if f.word.level == "ban"], [])


if __name__ == "__main__":
    unittest.main()
