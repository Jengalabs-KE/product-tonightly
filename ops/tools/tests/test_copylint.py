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


class FixRoundOne(unittest.TestCase):
    """Review round 1 (pbp12-r1), findings 1 to 4. Every string is made up or a copy of a line on main."""

    def scan_src(self, name: str, body: str) -> cl.Report:
        root = tree({name: body})
        try:
            return cl.scan([root], WORDS, root=root)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def levels(self, name: str, body: str) -> dict[int, set[str]]:
        out: dict[int, set[str]] = {}
        for f in self.scan_src(name, body).hits:
            out.setdefault(f.line, set()).add(f.word.level)
        return out

    # finding 1: entities and a lone semicolon in JSX text
    def test_entities_and_semicolons_in_jsx_text_are_read(self):
        bad = [
            "<p>Don&apos;t miss the party</p>",
            "<p>You&apos;ll regret staying in</p>",
            "<p>A can&rsquo;t miss night</p>",
            "<p>Don&#39;t break your streak</p>",
            "<p>Last chance &mdash; book now</p>",
            "<p>Hurry; tables go quickly</p>",
        ]
        for jsx in bad:
            body = f"export const A = () => (\n  {jsx}\n);\n"
            lv = self.levels("apps/web/src/A.tsx", body)
            self.assertIn("ban", lv.get(2, set()), f"not caught: {jsx}")

    def test_entities_that_hide_nothing_stay_clean(self):
        body = "export const A = () => (\n  <p>Fish &amp; chips &mdash; open late</p>\n);\n"
        self.assertEqual(self.levels("apps/web/src/A.tsx", body), {})

    def test_code_with_real_semicolons_is_not_copy(self):
        src = (
            'function f() { run(); }\n'
            'const x = 1;\n'
            'const B = () => <p>Hello there</p>;\n'
            'if (a) { go(); }\n'
            'export const C = 1;\n'
        )
        texts = [t for _l, t in cl.copy_strings(src, ".tsx")]
        self.assertIn("Hello there", texts)
        self.assertFalse(any(";" in t or "const" in t or "export" in t for t in texts), texts)

    # finding 2: a countdown that a formatter fills
    def test_template_slot_countdowns_are_held(self):
        files = {
            "card.ts": 'export const a = (m) => ({ text: `Starts in ${minutesText(m)}` });\n'
                       'export const b = (s) => ({ text: `Leave now. Starts in ${minutesText(s)}.`, leaveNow: true });\n'
                       'export const c = (i) => ({ text: `Leave in about ${minutesText(i)}, at ${clock(i)}, to be there` });\n',
            "deadline.ts": 'export const d = (n) => (n > 0 ? `Closes in ${formatCountdown(n)}` : null);\n',
            "Header.tsx": 'export const H = () => <Countdown to={t} prefix="Votes close in" />;\n',
            "Countdown.tsx": 'export function Countdown({ to, prefix = "Closes in" }) { return null; }\n',
        }
        want = {"card.ts": {1, 2, 3}, "deadline.ts": {1}, "Header.tsx": {1}, "Countdown.tsx": {1}}
        for name, body in files.items():
            lv = self.levels(f"apps/web/src/{name}", body)
            self.assertEqual(set(lv), want[name], name)
            for line, levels in lv.items():
                self.assertEqual(levels, {"held"}, f"{name}:{line} must be held, not banned")

    def test_countdown_forms_in_plain_text(self):
        for s in ["Starts in 5 min", "Closes in 3h 12m", "Votes close in", "Kicks off in 20 minutes", "Leave in about 0"]:
            hits = cl.lint_text(s, WORDS)
            self.assertTrue(hits and all(h.word.level == "held" for h in hits), s)
        for s in ["Starts at 8pm", "Polls close at 9pm.", "Opens tomorrow", "Leave now to make your 8pm."]:
            self.assertEqual(cl.lint_text(s, WORDS), [], s)

    # finding 3: the drop streak
    def test_drop_streak_lines_are_held_and_strict_fails(self):
        body = (
            "export const A = ({ drop }) => <Text>{drop.when}{drop.streak ? ` · you've opened ${drop.streak} in a row` : \"\"}</Text>;\n"
            "export function DropStreak({ days }) {\n"
            "  return <span aria-label={`Drop opened ${days} days in a row`}><b>{days}</b></span>;\n"
            "}\n"
        )
        root = tree({"packages/ui-web/src/v2/playParts.tsx": body})
        try:
            report = cl.scan([root], WORDS, root=root)
            self.assertEqual({f.line for f in report.hits}, {1, 3})
            self.assertEqual(report.banned(), [])
            code, out = run("scan", str(root), "--root", str(root))
            self.assertEqual(code, 0, out)
            code, out = run("scan", str(root), "--root", str(root), "--strict")
            self.assertEqual(code, 1, out)
        finally:
            shutil.rmtree(root, ignore_errors=True)

    def test_in_a_row_forms(self):
        for s in ["you've opened 0 in a row", "Drop opened 4 days in a row", "7 days running"]:
            hits = cl.lint_text(s, WORDS)
            self.assertTrue(hits and all(h.word.level == "held" for h in hits), s)
        self.assertEqual(cl.lint_text("Running late? Tell the crew.", WORDS), [])

    # finding 4: Swahili scarcity and countdown in other word orders
    def test_swahili_scarcity_and_countdown_orders(self):
        bad = [
            "Tiketi chache zimebaki",
            "Tiketi 3 tu zimebaki",
            "Nafasi zimebaki 2 tu",
            "Zimesalia tiketi 3 tu",
            "Dakika 10 zimebaki",
            "Saa 2 zimebaki",
            "Zimesalia dakika 10",
            "Imebaki saa 1",
            "Imesalia sekunde 30",
            "Zimebaki tiketi chache",
            "Zimebaki dakika 10",
            "Haraka! Tiketi zinaisha",
        ]
        for s in bad:
            hits = cl.lint_text(s, WORDS)
            self.assertTrue([h for h in hits if h.word.level == "ban"], f"not caught: {s!r}")

    def test_swahili_clean_strings_stay_clean(self):
        for s in ["Tiketi zimenunuliwa", "Mpango una watu 3", "Saa 2 usiku tunaonana", "Dakika 10 kutoka hapa", "Nafasi ipo"]:
            self.assertEqual(cl.lint_text(s, WORDS), [], s)

    def test_one_phrase_is_reported_once(self):
        for s in ["Nafasi chache zimebaki", "Zimesalia dakika 10", "Imebaki saa 1",
                  "Imesalia sekunde 30", "Zimebaki tiketi chache", "Zimebaki dakika 10"]:
            hits = cl.lint_text(s, WORDS)
            self.assertEqual(len([h for h in hits if h.word.level == "ban"]), 1, (s, hits))


# pbp12 check 2 left some Swahili countdown wording passing. All strings are made up.
SW_COUNTDOWN = [
    # unit first, then the number, then "left"
    "Dakika kumi zimebaki", "Dakika kumi na tano zimebaki", "Saa mbili zimebaki", "Siku 2 zimebaki",
    "Masaa 2 yamebaki", "Masaa mawili yamesalia", "Lisaa limoja limebaki", "Dakika 5 ndizo zimebaki",
    "Nusu saa imebaki", "Sekunde thelathini tu zimesalia", "Saa 1 imebakia", "Wiki moja imesalia",
    # "left", then the unit
    "Zilizobaki saa 1", "Zilizosalia dakika 10", "Yamebaki masaa mawili", "Limebaki lisaa limoja",
    "Kumebaki dakika tano", "Imebaki nusu saa", "Zimebakia dakika kumi", "Imebakiya saa moja",
    "Zimebaki tu dakika 10", "Imesalia siku moja", "Muda uliobaki: dakika 5", "Umebaki na dakika 5",
    "Imebaki dakika", "Dakika zilizobaki: 5", "Muda uliosalia",
    # spelling and spacing
    "Zime baki dakika 10", "Ime-salia saa 1", "Dakika10 zimebaki", "Zimebaki dakika10",
    "Zimebaki sekondi 30", "Dkk 10 zimebaki", "Zimebaki  Dakika  KUMI",
    # Sheng mixes
    "Zimebaki 5 mins", "Zimebaki 5min", "Dakika kumi tu zimesalia", "10 mins zimebaki", "Zimebaki minutes 10", "2 hrs imebaki", "Dakika 10 left",
    "Masaa mawili remaining",
]
SW_SCARCITY = [
    "Zimebaki tiketi mbili tu", "Tiketi mbili tu zimebaki", "Zimebaki tiketi mbili", "Nafasi tano zimesalia",
    "Viti 3 tu vimebaki", "Vimebaki viti vitatu", "Viti vichache vimebaki", "Zimebaki tu tiketi 3",
    "Zimebaki slots mbili", "Seats tatu zimebaki", "Zilizosalia tiketi tano tu",
]
SW_ORDINARY_TIME = [
    "Tuonane saa mbili usiku", "Tunaanza saa 3 asubuhi", "Saa moja na nusu jioni", "Fungua hadi saa tano usiku",
    "Imebaki saa mbili usiku", "Mkutano umebaki saa 3 asubuhi", "Imebaki saa ile ile",
    "Tumebaki hapa hadi saa mbili", "Duka limebaki wazi hadi saa nne", "Kura zimebaki wazi hadi saa tatu",
    "Dakika kumi kutoka hapa", "Ni safari ya saa mbili", "Tulikaa masaa mawili", "Siku mbili kabla ya tukio",
    "Wiki ijayo saa mbili", "Muda wa kuanza ni saa mbili", "Imebaki mwaka mmoja", "Maji yamebaki kidogo",
    "Chakula kimebaki kidogo", "Nimebaki na pesa kidogo", "Imebaki hatua moja",
]


class SwahiliCountdownNearForms(unittest.TestCase):
    def banned(self, s, kind):
        return [h for h in cl.lint_text(s, WORDS) if h.word.level == "ban" and h.word.kind == kind]

    def test_countdown_wordings_are_banned_once(self):
        for s in SW_COUNTDOWN:
            with self.subTest(s=s):
                self.assertEqual(len(self.banned(s, "countdown")), 1, cl.lint_text(s, WORDS))

    def test_scarcity_near_forms_are_banned(self):
        for s in SW_SCARCITY:
            with self.subTest(s=s):
                self.assertTrue(self.banned(s, "scarcity"), s)

    def test_ordinary_time_wording_is_not_refused(self):
        for s in SW_ORDINARY_TIME:
            with self.subTest(s=s):
                self.assertEqual(cl.lint_text(s, WORDS), [], s)

    def test_still_to_go_is_held_not_banned(self):
        for s in ["Bado dakika 10", "Bado masaa mawili", "Bado siku tatu"]:
            with self.subTest(s=s):
                self.assertEqual({h.word.level for h in cl.lint_text(s, WORDS)}, {"held"}, s)


# pl2-checks check 1, finding 1: everyday Swahili and Sheng countdown wordings. All strings are made up.
SW_EVERYDAY_COUNTDOWN = [
    # Sheng and texting forms of "time is running out"
    "Mda unaisha", "Time inaisha", "Mda wako unakwisha", "Wakati unayoyoma", "Muda unakaribia kuisha",
    # ends in a stated time
    "Inaisha kwa dakika 10", "Ofa inaisha kwa saa 2", "Inafungwa baada ya dakika 5", "Itaisha ndani ya siku mbili",
    # any subject left with a time
    "Mnabaki na siku mbili", "Tunabaki na dakika 10", "Wanabaki na saa moja", "Unabaki na dakika tano tu",
    # you have, or there are, only N
    "Uko na dakika 10 pekee", "Mna dakika 10 tu", "Ziko dakika 3 tu", "Tuko na siku mbili tu", "Una only dakika 5",
    # other forms of baki
    "Tumebakisha dakika 10", "Zimebakishwa siku mbili", "Umebakiza saa moja", "Dakika 10 zimebakishwa",
    # English words in the middle
    "Zimebaki only siku mbili", "Imebaki just saa 1",
]

SW_ORDINARY_SENTENCES = [
    "Mkutano unaisha saa tano usiku",
    "Muda wa kufungua ni saa mbili asubuhi hadi saa nne usiku",
    "Iko dakika 5 tu kutoka CBD",
    "Ziko dakika 3 tu kutoka hapa kwa miguu",
    "Safari inachukua saa 2 tu",
    "Una dakika 10?",
    "Tuna meza ya watu wanne saa mbili",
    "Tunabaki na marafiki zetu leo",
    "Mnabaki na sisi hadi saa nne",
    "Nimebakisha pesa za matatu",
    "Tumebakisha chakula cha kesho",
    "Ofa inaisha tarehe 5 Januari",
    "Inaanza kwa dakika 10 za muziki",
    "Time ya kukutana ni saa moja jioni",
    "Mda wa show ni saa mbili usiku",
    "Kuna siku mbili za tamasha wiki hii",
    "Only siku ya Jumamosi ndio tunafungua",
    "Saa mbili imeisha msee, tuko na saa nne tu",
    "Tuna saa mbili tu, saa zingine zimejaa",
]


class SwahiliEverydayCountdown(unittest.TestCase):
    def test_everyday_countdown_wordings_are_banned(self):
        for s in SW_EVERYDAY_COUNTDOWN:
            with self.subTest(s=s):
                hits = cl.lint_text(s, WORDS)
                self.assertEqual([h.word.kind for h in hits if h.word.level == "ban"], ["countdown"], hits)

    def test_ordinary_sentences_stay_allowed(self):
        self.assertGreaterEqual(len(SW_ORDINARY_SENTENCES), 15)
        for s in SW_ORDINARY_SENTENCES:
            with self.subTest(s=s):
                self.assertEqual(cl.lint_text(s, WORDS), [], s)


# pvwords, open minor 1: "only one hour" written "saa", which can also be a clock time. All strings are made up.
# "ban" = refused; "ask" = the words cannot tell, so a person decides; "pass" = allowed.
def verdict(s):
    levels = {h.word.level for h in cl.lint_text(s, WORDS)}
    return next((level for level in ("ban", "ask", "held") if level in levels), "pass")


HOUR_PUSHING = {
    "Mna saa mbili tu kuorder": "ban",
    "Una saa mbili tu za kuamua": "ban",
    "Uko na saa moja tu kabla ya ofa kuisha": "ban",
    "Tuko na saa mbili pekee za kupiga kura": "ban",
    "Una only saa moja kubuy ticket": "ban",
    "Mko na saa 1 tu kulipa": "ban",
    "You have only one hour": "ban",
    "You only have one hour to book": "ban",
    "You just have 30 minutes to decide": "ban",
    "Uko na saa moja tu": "ask",
    "Una saa 1 tu": "ask",
    "Una only saa moja": "ask",
    "Mna saa moja tu": "ask",
    "Tuko na saa mbili pekee": "ask",
    "Msee uko na saa moja tu, sawa?": "ask",
}
HOUR_HONEST = [
    "Mna saa tatu tu usiku huu",
    "Tuna saa mbili pekee asubuhi",
    "Una saa moja na nusu tu jioni",
    "Tuna saa mbili tu, saa zingine zimejaa",
    "Kwa leo tuna saa nne tu, saa zingine zimechukuliwa",
    "Una saa moja pekee, saa mbili imejaa",
    "Una meza saa mbili tu",
    "Tutakuwa na saa moja ya karaoke",
    "The tasting lasts only one hour",
    "You have one hour of free parking",
    "You only have 2 hours of parking with this ticket",
    "If you only have one hour, try the rooftop first",
    "We only have the 8pm table",
]


class OneHourWrittenSaa(unittest.TestCase):
    def test_pushing_lines_are_refused_or_sent_to_a_person(self):
        for s, want in HOUR_PUSHING.items():
            with self.subTest(s=s):
                self.assertEqual(verdict(s), want, cl.lint_text(s, WORDS))

    def test_honest_lines_pass(self):
        for s in HOUR_HONEST:
            with self.subTest(s=s):
                self.assertEqual(verdict(s), "pass", cl.lint_text(s, WORDS))

    def test_a_line_for_a_person_fails_the_scan_until_waived(self):
        code, out = run("text", "Uko na saa moja tu")
        self.assertEqual(code, 1, out)
        root = tree({"apps/web/src/a.ts": 'export const a = "Uko na saa moja tu";\n'})
        try:
            code, out = run("scan", str(root), "--root", str(root))
            self.assertEqual(code, 1, out)
            self.assertIn("ASK A PERSON", out)
            self.assertIn("apps/web/src/a.ts:1:", out)
            self.assertIn("0 banned", out)
            self.assertIn("1 to ask", out)
            (root / "apps/web/src/a.ts").write_text(
                'export const a = "Uko na saa moja tu"; // copylint-ok: it is the one o\'clock slot\n', encoding="utf-8")
            code, out = run("scan", str(root), "--root", str(root))
            self.assertEqual(code, 0, out)
        finally:
            shutil.rmtree(root, ignore_errors=True)


# pvwords, open minor 2: an honest closure notice was refused. All strings are made up.
CLOSURE_HONEST = [
    "Baa itafungwa kwa siku mbili kwa ukarabati",
    "Mgahawa utakuwa wazi Ijumaa, jikoni itafungwa kwa saa 2 kwa usafi",
    "Duka litafungwa kwa wiki moja kwa marekebisho",
    "Hoteli itafungwa kwa siku tatu kwa sababu ya matengenezo",
    "Klabu inafungwa kwa siku mbili kwa renovation",
    "Hii joint itafungwa kwa wiki mbili, ni repairs",
    "Rooftop itafungwa kwa siku 1 kwa private event",
    "Cafe itafungwa kwa siku mbili za sensa",
    "The bar will be closed for two days for repairs",
    "Our kitchen closes for one week for renovations",
]
CLOSURE_PUSHING = {
    "Ofa itafungwa kwa siku mbili": "ban",
    "Booking inafungwa kwa saa 2": "ban",
    "Tiketi zitafungwa kwa dakika 10, nunua sasa": "ban",
    "Voting itafungwa kwa dakika 5": "ban",
    "Itafungwa kwa saa 3": "ban",
    "Baa itafungwa baada ya dakika 30": "ban",
    "Baa itafungwa kwa siku mbili, weka booking leo": "ban",
    "Baa itafungwa kwa siku mbili": "ask",
    "Jikoni inafungwa kwa dakika 20": "ask",
    "Baa itafungwa kwa siku mbili kwa ukarabati, njoo leo": "ask",
    "Ofa itafungwa kwa siku mbili kwa matengenezo": "ask",
}


class HonestClosureNotice(unittest.TestCase):
    def test_honest_closure_notices_pass(self):
        for s in CLOSURE_HONEST:
            with self.subTest(s=s):
                self.assertEqual(verdict(s), "pass", cl.lint_text(s, WORDS))

    def test_pushing_or_unclear_closures_are_refused_or_sent_to_a_person(self):
        for s, want in CLOSURE_PUSHING.items():
            with self.subTest(s=s):
                self.assertEqual(verdict(s), want, cl.lint_text(s, WORDS))


# pvwords review round 1 (.review/pvwords-r1.md). All strings are made up.
# "Stopped" = refused or sent to a person. "Not refused" = allowed or sent to a person.
def lines(block):
    return [x.strip() for x in block.strip().splitlines()]


REVIEW_CLOSURE_STOPPED = lines("""
    Uchaguzi wa mgahawa unafungwa kwa dakika 10
    Uchaguzi wa bar utafungwa kwa saa 1
    Uchaguzi utafungwa kwa dakika 10
    Uchaguzi wa mahali unafungwa kwa dakika 10
    Uchaguzi wa mgahawa unafungwa kwa saa 1, chagua sasa
    Usajili utafungwa kwa saa 2 kwa sababu ya uchaguzi wa viti
    Likizo special itafungwa kwa siku 2
    Plan ya likizo inafungwa kwa saa 3
    Mauzo ya likizo yatafungwa kwa saa 4
    Sikukuu special inafungwa kwa saa 5
    Sikukuu packages zitafungwa kwa siku mbili
    Party ya sikukuu: list inafungwa kwa saa 2
    Private event slots zitafungwa kwa saa 3
    RSVP ya private event inafungwa kwa saa 2
    RSVP za hafla ya faragha zinafungwa kwa dakika 30
    Baa itafungwa kwa siku mbili kwa ukarabati. Poll inafungwa kwa dakika 5
    Jikoni iko kwa usafi. Guest list inafungwa kwa dakika 10
    Guest list inafungwa kwa dakika 10. Baa ina usafi mzuri
    Orodha ya wageni itafungwa kwa saa 2 kabla ya usafi
    Sikukuu njema! Deal inafungwa kwa saa 2
    Likizo imefika! Deal inafungwa kwa saa 2
    Bar inafungwa kwa siku mbili kwa repairs, reserve sasa
    Baa itafungwa kwa siku mbili kwa ukarabati, kuja leo
    Baa itafungwa kwa siku mbili kwa ukarabati, tembelea leo
    Baa itafungwa kwa siku mbili kwa ukarabati, chukua table leo
    Baa itafungwa kwa siku mbili kwa ukarabati, come tonight
    Baa itafungwa kwa siku mbili kwa ukarabati, hii ni chance yako
    Club inafungwa kwa saa 2 kwa usafi, pata table sasa
    Club inafungwa kwa saa 2 kwa usafi, hifadhi meza sasa
    Club inafungwa kwa saa 2 kwa usafi, amua sasa
    Poll inafungwa kwa dakika 5. Baa itafungwa kwa siku mbili kwa ukarabati
    Uchaguzi wa mgahawa unafungwa kwa saa 1 kwa usafi
    Amua sasa, baa itafungwa kwa siku mbili kwa ukarabati
""")
REVIEW_HOUR_STOPPED = lines("""
    Una saa mbili tu usiku huu kuorder
    Mna saa moja tu usiku huu kupiga kura
    Una saa moja tu usiku wa leo, lipa sasa
    Tuna saa mbili tu usiku kabla ya ofa kuisha
    Unayo saa moja tu ya kulipa
    Mnayo saa moja tu kuorder
    Ofa ina saa mbili tu
    Saa moja tu ya kuamua
    Una tu saa moja kuamua
    You only have two hours to choose
    You only have four hours to book
    You only have 1 hour, book now
    You've only got one hour to book
    You only have 1hr to book
    You only have one week to book
""")
REVIEW_NOT_REFUSED = lines("""
    Itafungwa kwa siku mbili kwa ukarabati
    Mkahawa utafungwa kwa siku mbili
    Ukumbi utafungwa kwa siku mbili
    Pub itafungwa kwa siku mbili
    Terrace itafungwa kwa siku mbili
    Barabara itafungwa kwa siku mbili
    Baa itafungwa kwa siku mbili kwa mazishi
    Baa itafungwa kwa siku mbili kwa mvua
    ${venue} itafungwa kwa siku ${n} kwa ${reason}
    0 itafungwa kwa siku 0 kwa 0
""")
REVIEW_PASS = lines("""
    Una saa nane tu mchana
    Kuna saa tatu tu usiku, saa mbili imejaa
    Kuna saa moja tu ya usiku
    Tuna saa mbili tu leo usiku
    Tuna saa mbili tu kesho asubuhi
    Tuna saa mbili tu Ijumaa usiku
    Tuna saa mbili tu, zingine zimejaa
    Things to do when you only have an hour
    You only have 10 minutes to get to the venue on foot
    You only have one day to get a refund
    Baa yetu itafungwa kwa siku mbili kwa ukarabati.
    Mkahawa utafungwa kwa siku mbili kwa usafi
""")


class ReviewRoundOne(unittest.TestCase):
    def test_closure_lines_are_stopped(self):
        for s in REVIEW_CLOSURE_STOPPED:
            with self.subTest(s=s):
                self.assertIn(verdict(s), ("ban", "ask"), s)

    def test_hour_lines_are_stopped(self):
        for s in REVIEW_HOUR_STOPPED:
            with self.subTest(s=s):
                self.assertIn(verdict(s), ("ban", "ask"), s)

    def test_honest_lines_are_not_refused(self):
        for s in REVIEW_NOT_REFUSED:
            with self.subTest(s=s):
                self.assertNotEqual(verdict(s), "ban", cl.lint_text(s, WORDS))

    def test_honest_lines_pass(self):
        for s in REVIEW_PASS:
            with self.subTest(s=s):
                self.assertEqual(verdict(s), "pass", cl.lint_text(s, WORDS))


# pvwords check 2 (.review/pvwords-c2.md). All strings are made up.
# Major 1: something other than the place closes, or a push stands before the place.
CHECK2_CLOSURE_STOPPED = [
    "Bookings kwa restaurant zinafungwa kwa saa 2 kwa sikukuu",
    "Bookings kwenye rooftop zitafungwa kwa dakika 30 kwa private event",
    "Reservations kwa mgahawa zinafungwa kwa saa 2 kwa sikukuu",
    "Reservation kwenye hoteli inafungwa kwa dakika 20 kwa sababu ya likizo",
    "Meza kwenye rooftop zinafungwa kwa dakika 10 kwa private event",
    "Table kwa club inafungwa kwa dakika 10 kwa private event",
    "Guestlist kwa club inafungwa kwa dakika 10 kwa sikukuu",
    "Usajili kwa hoteli unafungwa kwa saa 2 kwa sababu ya sikukuu",
    "Tikiti za sikukuu kwenye club zinafungwa kwa saa 1 kwa likizo",
    "Maombi ya kuingia club yanafungwa kwa saa 2 kwa sikukuu",
    "Offers kwa bar zinafungwa kwa saa 3 kwa sikukuu",
    "Deals kwenye bar zinafungwa kwa saa 3 kwa sikukuu",
    "Uchaguzi kwa mgahawa unafungwa kwa dakika 10 kwa sikukuu",
    "Happy hour kwenye bar inafungwa kwa dakika 10 kwa usafi",
    "Slots kwa club zinafungwa kwa saa 1 kwa private event",
    "Haraka! Club inafungwa kwa saa 2 kwa usafi",
    "Kimbia! Baa itafungwa kwa siku mbili kwa ukarabati",
    "Usichelewe! Baa itafungwa kwa siku mbili kwa ukarabati",
    "Fika leo. Baa itafungwa kwa siku mbili kwa ukarabati",
    "Twende leo! Mgahawa utafungwa kwa siku mbili kwa likizo",
    "Tokea leo, club inafungwa kwa siku 3 kwa repairs",
    "Kula leo kabla mgahawa haujafungwa: mgahawa utafungwa kwa siku mbili kwa usafi",
    "Hii ni chance yako: baa itafungwa kwa siku mbili kwa ukarabati",
    "Leo ni leo! Rooftop itafungwa kwa wiki mbili kwa repairs",
    "Go tonight, club inafungwa kwa siku 2 kwa repairs",
    "Grab a table, bar inafungwa kwa dakika 30 kwa private event",
    "Join now: club inafungwa kwa dakika 30 kwa private event",
    "Jibu haraka, bar inafungwa kwa dakika 30 kwa usafi",
    "Sema ndio, bar inafungwa kwa dakika 30 kwa usafi",
    "Muda ni mfupi: baa inafungwa kwa dakika 20 kwa usafi",
    "Usiseme hukuambiwa. Baa inafungwa kwa siku 2 kwa ukarabati",
    "Thibitisha leo. Baa itafungwa kwa siku mbili kwa ukarabati",
    "Jiunge na wenzako, bar inafungwa kwa saa 1 kwa private event",
    "Weka meza leo, mgahawa utafungwa kwa siku mbili kwa sikukuu",
    "Confirm leo, mgahawa utafungwa kwa siku mbili kwa sikukuu",
    "Bonyeza hapa, club inafungwa kwa saa 1 kwa private event",
    "Mlango kwa club unafungwa kwa dakika 10 kwa private event",
    "VIP club inafungwa kwa dakika 10 kwa private event",
    "Early bird club inafungwa kwa saa 2 kwa sikukuu",
    "Watu wote wameenda. Club inafungwa kwa saa 1 kwa usafi",
]
CHECK2_CLOSURE_PLAIN = [
    "Samahani, baa itafungwa kwa siku mbili kwa ukarabati",
    "Kumbuka: mgahawa utafungwa kwa siku mbili kwa usafi",
    "Kuanzia kesho club itafungwa kwa wiki moja kwa repairs",
    "Hii joint itafungwa kwa wiki mbili, ni repairs",
]
# Major 2: "tonight" must not hide a "saa" countdown said to the reader.
CHECK2_HOUR_STOPPED = [
    "Order sasa, una saa mbili tu usiku huu",
    "Piga kura sasa, mna saa moja tu usiku huu",
    "Una saa 2 tu usiku huu kukubali mwaliko",
    "Una saa 2 tu usiku huu kufanya booking",
    "Una saa 2 tu usiku huu kulipia",
    "Una saa 2 tu usiku huu, haraka",
    "Una saa 2 tu usiku huu, ofa inaisha",
    "Haraka, uko na saa moja tu jioni hii",
    "Mko na saa 1 tu usiku wa leo, fanya booking",
    "Unayo saa moja tu usiku huu, haraka",
    "Mnayo saa 2 usiku huu kulipia",
    "Fanya haraka, una saa 2 tu leo usiku",
]
CHECK2_HOUR_HONEST = [
    "Mna saa tatu tu usiku huu",
    "Una saa mbili tu jioni hii.",
    "Uko na saa moja tu usiku wa leo!",
    "Una meza saa mbili usiku huu",
    "Tuna saa mbili tu usiku huu, karibu",
]


class ReviewCheckTwo(unittest.TestCase):
    def test_closure_lines_are_stopped(self):
        for s in CHECK2_CLOSURE_STOPPED:
            with self.subTest(s=s):
                self.assertIn(verdict(s), ("ban", "ask"), cl.lint_text(s, WORDS))

    def test_plain_closure_notices_pass(self):
        for s in CHECK2_CLOSURE_PLAIN:
            with self.subTest(s=s):
                self.assertEqual(verdict(s), "pass", cl.lint_text(s, WORDS))

    def test_tonight_does_not_hide_an_hour_countdown(self):
        for s in CHECK2_HOUR_STOPPED:
            with self.subTest(s=s):
                self.assertIn(verdict(s), ("ban", "ask"), cl.lint_text(s, WORDS))

    def test_honest_tonight_lines_pass(self):
        for s in CHECK2_HOUR_HONEST:
            with self.subTest(s=s):
                self.assertEqual(verdict(s), "pass", cl.lint_text(s, WORDS))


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
