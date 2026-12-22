Round: 2
Findings: 5
Blockers: 0
Majors: 1
1. [major] ops/tools/copylint-words.csv:70 (with :74 and :54) Round 1 major 4 is only part fixed. Row 70 skips time units on purpose (`(?!saa\b|dakika\b|sekunde\b)`), but the only verb-first countdown row (:74) knows `zimebaki` alone. So the three other verbs the fix added pass with a time: "Zimesalia dakika 10", "Imebaki saa 1" and "Imesalia sekunde 30" all exit 0 with no hit, while "Zimebaki dakika 10" and the English "10 minutes left" fail. "Zimebaki tiketi chache" (verb, noun, few) also passes, because :54 needs `chache` right after the verb. Fix: widen :74 to `\b(?:zimebaki|zimesalia|imebaki|imesalia)\s+(?:saa|dakika|sekunde)\b`; add `\b(?:zimebaki|zimesalia|imebaki|imesalia)\s+\w+\s+(?:chache|kidogo)\b`; add these four strings to `test_swahili_scarcity_and_countdown_orders`.
2. [minor] ops/tools/copylint.py:396 (`_CODE_SEMI`) A `;` in JSX text still drops the whole chunk in four shapes. Text that starts with `;` after a slot: `<p>{name}; last chance to book</p>` (real copy on main has this shape: `apps/admin/app/(console)/collections/page.tsx:146`, "; changing them needs the founder's yes."). A `;` before an English word that is also a keyword: `Tables are few; if you wait, last chance is gone`, `Book now; for real, this is your last chance`. A `;` where the formatter wraps the line: `...until 9pm tonight;` then `don&apos;t miss it` on the next line. Text that ends in `;`: `Last chance to book;`. All four pass. Nothing on main is hidden today: a scan of every chunk the `;` rule drops finds only code and the one admin line, which has no banned word. Fix: count `;` as code only before a declaration shape (`(?:const|let|var|type|interface|export|import|function)\s+\w`), not before `if`, `for`, `while`, `return`, `class` or a bare line end; do not drop a chunk because it starts or ends with `;`; add these strings as tests.
3. [minor] ops/tools/copylint-words.csv:69 (and :70) The two new Swahili scarcity rows ban any count of anything that is left. "Kura 2 zimebaki" (2 votes left), "Imebaki hatua 1" (1 step left) and "Nafasi 2 zimebaki kwenye gari" (2 seats left in the car) all fail as banned scarcity. The English "2 votes left", "1 step left" and "2 seats left in the car" pass, because the English rows need `only` or `few`. None is on main today, but plan and ride copy will say these. Fix: ban a bare count only with `tu` (only) or with a ticket or table noun next to it (`tiketi|meza|viti`); add these three as clean strings; keep them on the native-speaker list.
4. [minor] ops/tools/copylint-words.csv:66 The held countdown row needs a digit, so word forms are not reported at all, not even as held: "Starts in an hour", "Opens in half an hour" and "Kicks off in a few minutes" exit 0 with no line. Fix: add `an?\s+(?:hour|minute|few)|half\s+an\s+hour` as a held alternative, as the banned `ends in` row (:60) already does.
5. [low] ops/tools/copylint-words.csv:68 (and :66, :67) The new held rows are wider than the decision they wait for. "in a row" holds two lines that are not streaks (`packages/ranking/src/explore.ts:857`, a ranking message; `services/whatsapp/src/venue/templates.ts:118`, a text limit), and a slot after `starts in` is held whatever it holds. The fix hand-over says so. Held only reports, so nothing fails today, but these become false failures the day question 1 is answered and the rows turn to ban. Fix: narrow when the rows are promoted (for example `\d+\s+(?:days?|weeks?)\s+in\s+a\s+row` plus the two drop-streak labels by name), or waive the two lines with a reason then.
Tests: pass
Verdict: fix needed

## Round 1 majors

| # | Round 1 major | Now | Probe or test that shows it |
| --- | --- | --- | --- |
| 1 | JSX text with an HTML entity or `;` never read | Fixed | A scratch `.tsx` with the six round 1 strings plus `Don&#x27;t miss the crew night`: all 7 lines banned. The fix's `;` rule still has edge shapes (finding 2). Over the real repo the new reader reads 177 more strings, all real copy except 4 harmless type fragments (`void; target:`, `void; initial?:`), and drops none it read before. |
| 2 | Formatter-filled countdowns not seen | Fixed | `scan --strict` on `card.ts`, `deadline.ts`, `PlanHeader.tsx` and both `Countdown.tsx`: card.ts:225, :229, :230, deadline.ts:6, PlanHeader.tsx:55 and Countdown.tsx (web :17, native :9 and :29) are all held; `--strict` exits 1. Word forms still slip (finding 4). |
| 3 | "N days in a row" drop streak not reported | Fixed | The same scan holds playParts.tsx web :409 and :451, native :549 and :597. `text --strict "6 days in a row"` exits 1. |
| 4 | Swahili natural word order passes | Part fixed: still open | `text` on the seven round 1 strings: all seven banned. But "Zimesalia dakika 10", "Imebaki saa 1", "Imesalia sekunde 30" and "Zimebaki tiketi chache" pass (finding 1). |

## The fix: what it does, and nothing extra?

- Each major got the change it needed, with a test class per finding (`FixRoundOne`, 10 tests).
- One extra: `lint_text` now drops a hit inside a longer hit of the same kind and level. I checked it cannot hide a banned hit under a held one: the rule needs the same level, and the older rule only drops held inside banned. Probes: "Doors open in 10 minutes left" reports the banned "10 minutes left"; "Keep your streak: 6 days in a row" reports the banned "keep your streak" and the held "in a row"; "Opens in 5 min, last chance" reports both. The banned count on the real repo is unchanged.
- No app file, workflow or `main` change. Only `ops/tools/` and the hand-over changed.

## Banned 25, held 24 to 47: checked by a scan

I ran the old tool and word list (67337445) and the new ones over apps, packages and services in one script and compared every finding. Old: 25 banned, 24 held. New: 25 banned, 47 held. The 25 banned are the same lines. The held list gains exactly the 23 lines the fix hand-over names (13 countdown, 10 "in a row"); 5 old held lines are kept but now matched by the widened row, so they show as a changed row, not a new line. Nothing was lost.

## Rules

- `CLAUDE.md`: no secrets, no hard-coded user paths, no personal data in the new tests (made-up strings and copies of lines on main), no `main` change, no workflow change. Commit messages have no vendor name.

## Test output (this round)

```
$ timeout 900 python3 -m pytest ops/tools/tests/test_copylint.py -q
44 passed in 6.07s

$ timeout 900 python3 ops/tools/copylint.py words
copylint words: 106 words (en 59, sw 47), 0 problems

$ timeout 900 python3 ops/tools/opscheck.py validate
OK: 10 data files checked, 0 problem(s)

$ timeout 900 python3 ops/tools/copylint.py scan
copylint: 1309 files, 25 banned, 47 held, 0 waived
EXIT 1   (expected while the real banned hits stand)
```

No database test applies. No GitHub Actions. Probes used the tool's own `scan` and `text` commands, and three short scripts, all on strings and files in a scratch folder outside the repo.
