Round: 1
Findings: 9
Blockers: 0
Majors: 4
1. [major] ops/tools/copylint.py:382 (used at :405) JSX text with any HTML entity is never read. In `.tsx` the web app writes apostrophes as `&apos;` (182 entities in 66 files today). Every entity ends in `;`, `_CODEISH` treats `;` as code and drops the whole chunk, and JSX text is never `html.unescape`d. Probe: `<p>Don&apos;t miss the party</p>`, `<p>You&apos;ll regret staying in</p>`, `<p>A can&rsquo;t miss night</p>`, `<p>Don&#39;t break your streak</p>`, `<p>Last chance &mdash; book now</p>` and `<p>Hurry; tables go quickly</p>` all pass. This is the normal way to write "Don't miss" in a React screen, so the rule can be got round in normal use. Fix: unescape JSX text with `html.unescape` before linting; do not count an entity's `;` (or a lone `;` in text) as code; add these strings to the tests.
2. [major] ops/tools/copylint-words.csv:66 (also :60, :62) Countdowns that a formatter fills in are never seen. A template slot reads as `0`, and these rows need a digit and then a unit (`starts in 0` is no match), and the row has `closes` but not `close`/`open`/`start`. So live ticking counts on main are not reported even as held: `apps/web/app/(consumer)/night/_night/card.ts:225` `Starts in ${minutesText(...)}` and `:230` `Leave now. Starts in ${...}.` (the code calls it "the one line that changes with the clock"), `apps/web/src/consumer/plan/deadline.ts:6` `Closes in ${formatCountdown(left)}`, and the `Countdown` badge (`packages/ui-web/src/components/Countdown.tsx:17,25`, `packages/ui-native/src/components/Countdown.tsx`) used as "Votes close in" at `apps/web/src/consumer/plan/PlanHeader.tsx:55`. `scan --strict` on those three files prints "0 banned, 0 held". So the held list of 24 is not complete, and once Nilay decides, `--strict` still passes them. Fix: let a slot right after `in` count as a time (or read a slot as `0 min`), add `close|open|start|kick-off|leave` forms, report these lines as held, and add them as tests.
3. [major] ops/tools/copylint-words.csv:14 (no row for "days in a row") The drop streak on main is not reported at all: `packages/ui-web/src/v2/playParts.tsx:451` `Drop opened ${days} days in a row` and `:409` `you've opened ${drop.streak} in a row`. Neither has the word "streak", and "N days in a row" is not in the list. This is the daily count that `docs/product/22-habit-loop.md` part 4 recommends dropping ("A daily count trains daily opens"), and the never list's first row ("Daily goals ... streak guilt") is a `pbp12` row. `text "6 days in a row" --strict` exits 0. Fix: add `\b\d+\s+days?\s+(?:in\s+a\s+row|running)\b` (held until question 1, or ban as a daily goal) and `\bin\s+a\s+row\b` as held; add a test from these lines.
4. [major] ops/tools/copylint-words.csv:54 (also :55, :56, :58, :68) Swahili scarcity and countdown words catch only one word order. The natural order passes: "Tiketi chache zimebaki" (few tickets left), "Tiketi 3 tu zimebaki", "Nafasi zimebaki 2 tu", "Zimesalia tiketi 3 tu", "Dakika 10 zimebaki", "Saa 2 zimebaki", "Haraka! Tiketi zinaisha". All exit 0, while the English "Only 3 tickets left" fails. The plan row's "covers English and Swahili" holds only on paper. Fix: add rows for `(?:chache|\d+(?:\s+tu)?)\s+(?:zimebaki|zimesalia|imebaki|imesalia)`, `(?:zimebaki|zimesalia)\s+\w+\s+\d+`, `(?:dakika|saa|sekunde)\s+\d+\s+(?:zimebaki|zimesalia)`, `(?:tiketi|nafasi)\s+zinaisha`; add the native-speaker check as an open item.
5. [minor] ops/tools/copylint.py:454 Waivers waive more than one line. (a) A waiver waives every hit on its line, any word and any kind: `const o = "Last chance"; const p = "Hurry and book"; // copylint-ok: only meant for o` waives both. (b) A multi-line template literal or JSX chunk is reported at its first line, so one comment above it waives the whole block. Probe: one waiver above a 3-line template waived "Selling fast", "Last chance" and "Hurry" (3 waived). This matters for model prompts, which are long templates. (c) The same-line check reads the string text too, so a string that contains `copylint-ok: x` waives itself. Fix: give each hit the real line it sits on inside a template; read waivers only from comment ranges (`_Js.comments`); make a waiver name what it allows (for example `copylint-ok scarcity: <reason>`).
6. [minor] ops/tools/copylint-words.csv:26 (also :36, :46, :47, :79, :81) False failures on honest copy: "No hurry. Take your time" (:26), "A few people left the plan" (:46), "Only one spot left in the car" (:47), "Dessert is last." (:79), "You left behind 2 votes" (:81), and Swahili "Usikose kuleta kitambulisho" ("Don't forget to bring your ID", :36). None is on main today, but plan and ride copy will use them. Fix: guard `hurry` against `no hurry`; make the `few/only ... left` rows need a stock noun (tickets, tables, spots, seats, places) and not `people left the`; ask the native speaker about `usikose` in reminders; add these to the clean-string tests.
7. [minor] ops/tools/copylint.py:397 (and :382) More JSX text is lost. The `//` in a URL inside JSX text is taken as a comment and blanked, so "See https://example.com Last chance" passes. A JSX chunk with a straight `"` is skipped whole by `_CODEISH`, so `Hurry, tickets "go" fast` is read only for the quoted word. Fix: blank only comments that are outside JSX text, and do not drop a text chunk for a `"`.
8. [minor] ops/tools/copylint-words.csv:66 (also :63) The held row covers more than the decision it waits for. Part 4's conflict table holds the drop countdown ("Opens in 1h 12m") and the streaks from decision #43. But the never list already says a real start "is said as a time ('starts at 8pm'), not as a ticking count". So "Starts in 40 minutes" (`apps/web/app/(consumer)/explore/fixture.ts:173`, reason code `time.starts_in`) and "N hours to go" (`apps/mobile/src/features/night/logic/reminders.ts:59`) are held, not banned, with no question waiting on them. Fix: split the row, so the `opens|drops in` drop countdown stays held and real-start counts are banned (or waived with a reason); or add them to question 1 for Nilay by name.
9. [low] ops/tools/copylint.py:371 A lower-case single word is treated as an id, so "hurry", "hurry!", "fomo" and "usikose" pass. Eleven Swahili rows are single words (for example `usikose`, `harakisha`, `utajuta`, `mvivu`). This is listed as a known limit and brand copy is in sentence case, so it is low. Fix: none needed now; keep it in the known limits.
Tests: pass
Verdict: fix needed

## Was round 1 earned?

Yes. `.handover/pbp12-build.md` maps each "Done when" line to a named test ("Self-check against the brief"), pastes the result line of each targeted run, and lists known limits (string joins, skipped folders, lower-case words, Swahili not checked by a native speaker, scarcity waivers). The pasted output is one summary line per run, not full output. That is thin but enough.

## The plan row's "Done when", line by line

| Line | Verdict | Proof |
| --- | --- | --- |
| The check fails on 10 planted bad strings | Met | `test_ten_planted_strings_all_fail_and_say_where`: 9 in a `.ts` alert file, 1 in a `.tsx` screen, 7 English, 3 Swahili; pytest "34 passed". None of the 10 uses an HTML entity (finding 1). |
| Passes on the real ones, or lists each real hit for a fix | Partly | My scan gives the same 25 banned and 24 held, line for line, as the hand-over. The 25 banned hits are real: all "Selling fast" or "few tickets left" buzz labels and samples. But real countdown and drop-streak copy on main is missing from the list (findings 2 and 3). |
| The word list covers English and Swahili | Partly | `copylint.py words`: "100 words (en 57, sw 43), 0 problems". Each of the 6 kinds has both languages. But normal Swahili word order passes for scarcity and countdowns (finding 4). Not checked by a native speaker. |
| `validate` passes | Met | "OK: 10 data files checked, 0 problem(s)". `opscheck.py:231` lists `tools/copylint-words.csv`. |

## Held words (look-for 4)

Holding "streak", "streaks", "mfululizo", "countdown" and the "Opens in 1h 12m" drop countdown is right. `docs/product/22-habit-loop.md` part 4 says: "Until Nilay answers ... `pbp12` puts 'streak' and the countdown phrasing on a 'held for decision' list that reports, not fails." Two problems remain: the held list misses live items (findings 2 and 3), and it also holds real-start counts that the never list already bans (finding 8).

## Other checks that came out clean

- Curly apostrophes, upper case and extra spaces: "Don’t miss", "Don’T MISS" and "Don't  miss" are all caught (`normalise`).
- JSX text over several lines is caught at the first text line.
- Comment-like text inside strings ("// Last chance", "/* Hurry */") is read as copy. Regex literals and division do not swallow the next string.
- The sign-in code guard: "Your code expires in 10 minutes. Last chance" still fails on "Last chance".
- Other file types: no banned copy in `.json`, `.sql`, `.md`, `.txt`, `.py`, `.yaml`, `.toml` or `.css` under apps, packages and services. The SQL tests name "Selling fast" only in test labels, and the CSS hits are class names.
- Skipped folders: none of `build`, `out`, `vendor` or `dist` holds screen code (`services/vendor-import` is not skipped). The `*Stories.tsx` files skipped are all dev gallery files.

## Test output (this round)

```
$ timeout 900 python3 -m pytest ops/tools/tests/test_copylint.py -q
..................................                                       [100%]
34 passed in 7.49s

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)

$ timeout 900 python3 ops/tools/copylint.py words
copylint words: 100 words (en 57, sw 43), 0 problems
EXIT 0

$ timeout 900 python3 ops/tools/copylint.py scan
BANNED (fix the words, or waive with a reason):
  (25 lines: explore/fixture.ts 135 142 147 152; ranking/buzz.ts 57 90 93 94 95; ranking/buzzSheet.ts 40 105;
   ui-native and ui-web buzz/states.ts 32 33 34 34 49 50; ui-native and ui-web v2/sample.ts 45)
HELD (reported, not failed: waiting for a founder decision):
  (24 lines, the same as the hand-over)
copylint: 1309 files, 25 banned, 24 held, 0 waived
EXIT 1   (expected while the real hits stand)
```

I also ran probes with the tool's own `scan` and `text` commands on strings I wrote, kept in a scratch folder outside the repo. The findings above quote them.
