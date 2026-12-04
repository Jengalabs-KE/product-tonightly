# pbp09 rules share: review round 1

Date: 4 Dec 2026
Round: 1 (fresh review, round 1)
Verdict: CLEAN
Findings: 6
Blockers: 0
Majors: 0
Minors: 6

Reviewed: `git diff origin/main...HEAD` on `oracle/pbp09-build-mac` at eeb820f2 (cut from main 85061070), and `.handover/pbp09-build.md`. Checks were run with a throwaway test file that was deleted after; no code was changed.

## Test results

Run in `services/agents` (`@tonightly/agents`):

- `pnpm lint`: pass (exit 0, no output after `eslint .`).
- `pnpm typecheck`: pass (exit 0).
- `pnpm test`: pass. 19 files, 1,629 tests.
- `test/rules-share.test.ts` alone with `TZ=UTC`, `TZ=America/Los_Angeles` and `TZ=Pacific/Kiritimati`: 5 of 5 pass each time, and the committed report matches byte for byte. The run is fixed to `EVAL_NOW` (2026-12-03 11:00 UTC, 14:00 in Nairobi) on a manual clock.

## What was checked and holds

- **Every eval Ask on main is run.** The five sets the suite reads (Finder 200, WhatsApp 100, Hard limits solo 100, Hard limits group Asks 25, Privacy Asks 20 = 445) are exactly the Ask sets `fixtureRecordings()` in `eval/suites/run-suites.ts:76` builds the finder recordings from. No `EvalCase` set exists anywhere else in the repo. The plan's "1,060 finder cases" is the sum of the nine suite sizes in `run-suites.ts`: it counts the finder set in more than one suite and includes items that are not Asks (page extractions, venue replies, review takes, pick groups, page and reply attacks). So 445 listed, 238 distinct is the right count. The one Ask outside these sets is the fixed injection Ask "axe throwing in Westlands" (`run-suites.ts:355`); it has no expected parse, so leaving it out is right.
- **Counting each text once is safe.** Of the 207 repeats, only 2 carry a different expected parse from the first copy, and the only difference is the language label ("nisaidie na homework ya hesabu" and "habari, unaweza kunisaidia na CV": Swahili in Finder, English in WhatsApp). The first copy (Swahili) wins, which is the right one. No typed limits are lost: all 20 `TYPED_LIMITS` entries are scored.
- **Language.** English-labelled Asks (including the 47 unlabelled Finder Asks, which default to English) were read one by one: all are English apart from the 4 WhatsApp Asks the marker list catches, 2 of which are already counted once as Swahili. The relabelling is right and disclosed.
- **Scoring.** `missesOf` repeats `parseMatches` (`run-suites.ts:104-116`) check for check and adds party size and typed limits. The day is excused for 7 Asks; all 7 truly have no day word ("Tunatafuta X kwa watu 6 <area>" templates and the two lunch Asks). No Ask passes only because its day was excused: the two lunch Asks fail on the tag anyway.
- **Spy.** `runRulesShare` builds the finder with `SpyModel` itself, so the run cannot use any other model. With `rulesOnly` the router skips the classify step (`src/finder/router.ts:194`) and the live web, page and social steps (`router.ts:281`); nothing in the finder reads the network except through `tools`, which are all mocks. The control test shows the same `SpyModel` counts a classify call when `rulesOnly` is off. `parsedBy` is `rules` 197 and `none` 41 (unsafe refused before reading, or asked back), 0 model, 0 cache.
- **Report.** The committed `eval/reports/rules-share-2026-12-04.md` is exactly what `reportMarkdown` makes (last test). English 76.9%, Swahili 89.6%, Sheng 75.0% are given, and all 17 kinds of miss are listed with every missed Ask.
- **Files.** Only the four allowed paths changed. No personal data, no vendor or model names, no credit lines in the commits.

## Findings

1. [minor] `services/agents/test/rules-share.test.ts:24-48`. The fetch and socket spies have no control. The control test (`:50-64`) proves only the model spy. If `vi.spyOn(globalThis, 'fetch')` or the `net.Socket.prototype.connect` spy ever stopped catching calls, the test would still pass with 0. DNS lookups (`node:dns`) are also not watched. Nothing calls out today (all tools are mocks), so no result is wrong. Fix: in the control test, install the same two spies, then make one deliberate `await fetch('http://127.0.0.1:9/').catch(() => {})` and one `try { net.connect(9, '127.0.0.1') } catch {}`, and assert each counter is 1. Optionally spy `dns.lookup` the same way.

2. [minor] `services/agents/eval/suites/rules-share.ts:58-60` (`outsideCalls`). It counts web, pages, social, maps and WhatsApp, but not `notifier.sent`, `calendar.invites`, `mpesa.requests` or `availability.booked`, which are also calls out (a message, an invite, a payment request, a booking). The finder does not use them today, so the count is right now, but a later change could send one and the "0 outside calls" line would not notice. Fix: add `tools.notifier.sent.length + tools.calendar.invites.length + tools.mpesa.requests.length + tools.availability.booked.length` to the sum.

3. [minor] `services/agents/test/rules-share.test.ts:18, 66, 87`. Tests 3 and 5 read `share`, which only test 1 sets. Running one test alone fails: `npx vitest run test/rules-share.test.ts -t "committed report"` gives `TypeError: Cannot read properties of undefined (reading 'overall')`. Fix: compute `share` once in a `beforeAll` (with the fetch and socket spies installed there and their counters checked in test 1), so every test can run alone.

4. [minor] `services/agents/eval/suites/rules-share.ts:158`. Party size is scored even when the words do not give it ("romantic dinner in Karen on Friday" expects 2), while the day is excused in the same case (`:157`). The rule is not the same for both fields. No score changes today (that Ask also misses the `romantic` tag). Fix: score party size only when the Ask has a number or number word (for example `/\b(\d+|two|three|four|five|six|wawili|watatu|wanne|watano|sita)\b/i`), and count the excused ones in the report next to `dayNotScored`; or keep the strict rule and say so in the report's "What was measured" list.

5. [minor] `services/agents/eval/suites/rules-share.ts:132` (`DAY_WORDS`). "lunch" is a time word (the case expects `partOfDay: lunch`) but is not in the list, so "cheap lunch in town under 500" and "Niko na 500 bob, nataka lunch tao" are excused from the day check. No score changes today (both fail on the tag). Fix: add `lunch|dinner|breakfast` to `DAY_WORDS` (not `brunch`: "Tunatafuta brunch kwa watu 6 Kilimani" expects tomorrow, which "brunch" does not say), then rebuild the report.

6. [minor] `services/agents/eval/suites/rules-share.ts:166`. A typed budget must match exactly, while the expected budget (`:155`) allows 10%. All typed budgets pass today, so nothing changes, but the two budget checks should follow one rule. Fix: use the same 10% check for `l.budgetMaxKes`, or state in the report that a typed budget must match exactly.

## Notes for later rows (not findings)

- The share is per distinct text: WhatsApp lists 100 Asks but adds only 25 new texts, and the two smaller sets add none. That is disclosed in the report. If `pbp74` wants a share weighted by how often an Ask is listed, it should add that as a second line rather than change this one.
- The 4 WhatsApp Asks labelled English but written in Swahili (`eval/suites/finder-set.ts`, WhatsApp set) are better fixed in the data than by the marker list; that file is outside this row.
