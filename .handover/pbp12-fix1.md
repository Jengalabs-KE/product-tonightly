Status: finished
Model and effort I ran as: sonnet, medium
What I did: Fixed the four majors of review round 1 in the banned-word check, each with tests written first (they failed, then passed).
JSX text is unescaped before linting and a `;` only counts as code at a statement end. Held rows for slot and label countdowns and "in a row"; four Swahili rows for the missed word orders.
A hit inside a longer hit of the same kind and level is now dropped, so one phrase is reported once.

Files changed: ops/tools/copylint.py, ops/tools/copylint-words.csv, ops/tools/tests/test_copylint.py, .handover/pbp12-fix1.md
Wiring files touched: none

Tests run and result:
- `python3 -m pytest ops/tools/tests/test_copylint.py -q`: pass, "44 passed"
- `python3 ops/tools/copylint.py words`: exit 0, "106 words (en 59, sw 47), 0 problems"
- `python3 ops/tools/opscheck.py validate`: exit 0, "OK: 10 data files checked, 0 problem(s)"
- `python3 ops/tools/copylint.py scan`: exit 1 as expected, "1309 files, 25 banned, 47 held, 0 waived" (before: 25 banned, 24 held)

Findings:
1. Fixed. `FixRoundOne.test_entities_and_semicolons_in_jsx_text_are_read` has one case per string; `test_code_with_real_semicolons_is_not_copy` and `test_entities_that_hide_nothing_stay_clean` keep code and clean text out.
2. Fixed. Row for `opens/starts/begins/drops/closes/close/open/start/kick-off/leave in [about] <digit or slot>` (held), and a row for the bare label ending in `in` (held). `test_template_slot_countdowns_are_held` (card.ts, deadline.ts, Votes close in, Closes in) and `test_countdown_forms_in_plain_text`.
3. Fixed. One held row: `\d+ days running` or `in a row`. `test_drop_streak_lines_are_held_and_strict_fails` (held, exit 0; `--strict` exit 1) and `test_in_a_row_forms`. The ui-native copy is hit too (below).
4. Fixed. Four Swahili ban rows. `test_swahili_scarcity_and_countdown_orders` has all seven strings; `test_swahili_clean_strings_stay_clean` and `test_one_phrase_is_reported_once` check no false or double hits.

Self-check against the brief:
- Six entity strings flagged: test per string, passes.
- Real `;` code not read as copy: test passes; real scan shows no new false hits from it.
- Countdown forms held: every line of finding 2 is in the scan below as held; test per line passes.
- Drop streak held and `--strict` fails: test passes; both playParts lines are in the scan.
- Seven Swahili strings flagged: test passes.
- Word list self-test and `validate`: both exit 0.
- New scan hits listed: below, taken from a diff of the scan output before and after.

New scan hits (all held, none banned; banned stays 25, held 24 to 47):
Countdown, slot or label:
- apps/mobile/src/features/night/screens/Night.tsx:74, :78, :79
- apps/mobile/src/features/tonight/TonightScreen.tsx:114
- apps/web/app/(consumer)/night/_night/card.ts:225, :229, :230
- apps/web/app/(guest)/_components/plan/PlanHome.tsx:249 ("Votes close in")
- apps/web/src/consumer/plan/PlanHeader.tsx:55 ("Votes close in")
- apps/web/src/consumer/plan/deadline.ts:6
- packages/ui-native/src/components/Countdown.tsx:9, :29 ("Closes in")
- packages/ui-web/src/components/Countdown.tsx:17 ("Closes in")
In a row (drop streak and crew streak units):
- packages/ui-web/src/v2/playParts.tsx:148, :154, :409, :451
- packages/ui-native/src/v2/playParts.tsx:225, :233, :549, :597
Held hits that are not a streak (generic "in a row", cannot be told apart by words; owners may waive with a reason):
- packages/ranking/src/explore.ts:857 (a ranking diversity message: "of category in a row")
- services/whatsapp/src/venue/templates.ts:118 (a limit text: "more than 2 new lines in a row")
Off-limits files, so no app file was changed.

Known limits:
- A held row for "in a row" also reports the two non-streak lines above. It only reports; it never fails.
- Swahili rows need a native-speaker check (open item): the word orders and the verbs (zimebaki, zimesalia, imebaki, imesalia, zinaisha, zinakwisha) were taken from the review, not checked by a native speaker.
- A `;` followed directly by a statement keyword, a newline or `}` counts as code. JSX text such as "Hurry; const ..." would be dropped.
- An existing quirk (not touched): code like `export const C =` between a `}` and a tag can still be read as copy.
- Slot countdowns read the slot as a digit, so "Starts in ${anything}" is held even where the slot is not a time.

What is left or risky: nothing for this round. Minors 5 to 8 and low 9 are not this round's work. Question 1 (streak and countdown phrasing) is not decided here.

## Founder said
nothing
