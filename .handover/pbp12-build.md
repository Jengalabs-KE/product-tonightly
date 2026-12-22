Status: finished
Model and effort I ran as: sonnet, high
What I did: Built `ops/tools/copylint.py`, a banned-word check that reads the strings people see (string literals, JSX text, site markup; never comments or names) across `apps`, `packages` and `services`.
It uses a 100-word list, English (57) and Swahili (43), in six kinds: streak, daily goal, urgency, scarcity, countdown, shame. Each word has an example it must catch, so the list tests itself.
It fails on 10 planted bad strings. On the real code it passes the alert templates and lists 25 real hits for a fix (all one kind, below). Held words (crew streaks, "Opens in 1h 12m") are reported and do not fail, as habit loop part 4 asks.
Files changed: ops/tools/copylint.py (new), ops/tools/copylint-words.csv (new), ops/tools/tests/test_copylint.py (new), .handover/pbp12-build.md
Wiring files touched: none. `opscheck.py` already listed `tools/copylint-words.csv` as self-checked (pbp19), so `validate` needed no change. Nothing calls `copylint.py` yet (no CI, repo rule 11); see "What is left".
Tests run and result:
- `python3 -m pytest ops/tools/tests/test_copylint.py -q`: pass, "34 passed in 6.01s"
- `python3 -m unittest discover -s ops/tools/tests`: pass, "Ran 167 tests ... OK" (the whole ops/tools package, not only my file)
- `python3 ops/tools/opscheck.py validate`: pass, "OK: 10 data files checked, 0 problem(s)"
- `python3 ops/tools/copylint.py words`: pass, "100 words (en 57, sw 43), 0 problems"
- `python3 ops/tools/copylint.py scan services/notify/src`: pass, "22 files, 0 banned, 0 held, 0 waived" (every alert template is clean)
- `python3 ops/tools/copylint.py scan` (whole repo): exit 1, "1309 files, 25 banned, 24 held, 0 waived". The hits are listed below.
- The Python tools have no typecheck or lint config in this repo; none run. `pyflakes` is not installed here.
Self-check against the brief:
- "Fails on 10 planted bad strings": `test_ten_planted_strings_all_fail_and_say_where` plants 10 strings in a `.ts` and a `.tsx` file (7 English, 3 Swahili; kinds urgency, streak, shame, scarcity, countdown). It asserts exactly those 10 lines are flagged and the scan exits 1 with `path:line:` for each. `test_each_kind_is_caught_in_both_languages` adds 33 more phrases.
- "Passes on the real ones, or lists each real hit for a fix": the alert templates pass (0 hits). The rest of the repo lists 25 real hits with file and line (below). `test_scan_is_clean_or_lists_each_hit` checks that every banned hit is printed with `path:line:` and that the exit code matches. Clean strings must pass: `test_clean_strings_pass`, 22 real-style strings in English and Swahili.
- "Word list covers English and Swahili": `test_english_and_swahili_cover_every_kind` needs at least one English and one Swahili word in all six kinds, and `copylint.py words` fails if not. `test_every_entry_catches_its_own_example` runs each row on its own example.
- "`validate` passes": `opscheck.py validate` prints OK (the CSV has no phone numbers or emails; `test_csv_has_no_personal_data`).
Known limits:
- It reads only string literals, JSX text and `.astro`/`.html` markup in `.ts .tsx .js .jsx .mjs .cjs .astro .html`. Not SQL, JSON, Markdown, or text built by joining pieces like `"Don't " + "miss"`. A template slot `${x}` reads as the number 0, so "Only ${n} left" is caught.
- It skips folders `test tests _tests __tests__ e2e node_modules dist build coverage vendor`, hidden folders, `*.test.*`, `*.spec.*` and the dev gallery (`*.stories.*`, `stories.tsx`, `playStories.tsx`). Fixtures and sample data ARE scanned.
- A lower-case single word with no space (like `"usikose"`) is treated as an id, not copy, so it is not checked. A capitalised word or any phrase is.
- The Swahili words are my own and have NOT been checked by a native speaker. Habit loop part 5 says Swahili is checked by a native speaker before the open beta; this list needs the same check, and Sheng is not covered.
- Scarcity words ("selling fast", "few left", "limited time") fail by default, because a static check cannot see whether the seller's own page said so. A real, sourced use needs a waiver comment `copylint-ok: <reason>` on the line or the line above. A waiver with no reason does nothing, and every waiver is counted in the summary.
- Two judgement calls: a sign-in code that "expires in 10 minutes" is a real fact and passes (the guard words are code, otp, pin, password, link, session, token); "Open daily 10am to 11pm" (opening hours) and "Come back tomorrow, or browse" (a limit message) pass.
What is left or risky:
- The 25 real banned hits are all one kind: the "Selling fast" and "few tickets left" labels. The product allows them only when the ticket seller's page said so, with the source and check time (habit loop part 4; the buzz code does attach the source). The check cannot prove that, so each needs a waiver comment such as `// copylint-ok: from the ticket seller's own page, with source and check time`. I may not touch these files, so the exact change is: add that comment above (or at the end of) each line below. Files and lines:
  - apps/web/app/(consumer)/explore/fixture.ts: 135, 142, 147, 152 (fixture data; note the film-night fixture at 147 is flagged "Sold out" and "Selling fast" at once, which contradicts itself)
  - packages/ranking/src/buzz.ts: 57, 90, 93, 94, 95
  - packages/ranking/src/buzzSheet.ts: 40, 105
  - packages/ui-native/src/buzz/states.ts: 32, 33, 34 (two hits), 49, 50
  - packages/ui-web/src/buzz/states.ts: 32, 33, 34 (two hits), 49, 50
  - packages/ui-native/src/v2/sample.ts: 45
  - packages/ui-web/src/v2/sample.ts: 45
  Each waiver is the owner's call. If any of those labels cannot name a source, the label is the fix, not the waiver.
- 24 held hits are listed, not failed, waiting for the founder's streak and countdown decision (question 1 in `docs/product/22-habit-loop.md`): `streak` in `packages/ui-native/src/v2/play.ts` (186, 187, 230), `playParts.tsx`, `playSample.ts` and the same files in `ui-web`; "Opens in 1h 12m" / "Opens in 0 hours" in `playSample.ts` and `playParts.tsx`; "Starts in 40 minutes" in `apps/web/app/(consumer)/explore/fixture.ts:173`; and "N hours to go" at `apps/mobile/src/features/night/logic/reminders.ts:59`. `--strict` makes held words fail once the decision is made.
- Nothing runs the check yet. A follow-up row can call `python3 ops/tools/copylint.py scan` from the review or merge seat checks (not from GitHub Actions, rule 11). It needs a file outside my list, for example a script in `package.json` or a note in the review brief. Until the 25 hits are waived or fixed, the whole-repo scan exits 1, so the follow-up row should wire it only after that.
- I could not run the check against `origin/main` by name: this clone has only my branch as a remote ref. My branch is cut from the commit that includes pbp19 (`bd00e21`, "Ops: opscheck follow-up (pbp19)"), so the scan ran on the same tree.
Blocked on (only if blocked): nothing

## Founder said
nothing
