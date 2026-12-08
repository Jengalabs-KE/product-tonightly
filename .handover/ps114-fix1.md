Status: finished
Model and effort I ran as: opus, medium (Mac seat mac-plansy-b; the brief asked for sonnet)
What I did: A rules-first read is no longer confident when a negation is left after the applied limits are removed,
when a budget phrase gave no budget, when a "no meat"-style phrase gave no diet or allergy, or when a typed time did
not set `when`. Tests were written first and failed on the old code (4 failed, 18 passed); all pass now.
Files changed:
- services/agents/src/finder/rules.ts
- services/agents/test/rules-first.test.ts
- .handover/ps114-fix1.md
Wiring files touched: none

Tests run and result (Mac, every command under the heavy lock):
- `pnpm --filter @tonightly/agents exec vitest run test/rules-first.test.ts test/rules-share.test.ts test/finder.test.ts test/finder/level1.test.ts test/finder/explore-finder.test.ts test/explore-rules.test.ts test/rung.test.ts test/go-live.test.ts test/call-cap.test.ts test/no-personal-data.test.ts`: pass. `Test Files  10 passed (10)`, `Tests  290 passed (290)`
- `pnpm --filter @tonightly/agents eval:suites`: pass. `Tests  6 passed (6)`. Share line:
  `rules first: 163 of 238 distinct Asks skip the model (68.5%); going-out Asks 162 of 182 (89.0%); en 79/143, sw 42/48, sheng 27/32, mixed 15/15; model calls 237 -> 75`
  The "no Ask gets worse" check passes (0 worse). The share is unchanged because the eval set has no negation, cue-less budget or clock-time Asks.
- `pnpm --filter @tonightly/agents typecheck`: pass (tsc --noEmit, no errors)
- `pnpm --filter @tonightly/agents lint`: pass (eslint, no findings)
- Before the fix, with the new tests on the old rules.ts: `Tests  4 failed | 18 passed (22)`.

Findings:
1. (major) Negation. `not`, `dont`, `don't` and `si` were taken out of FILLER, along with the other negating
   contractions. A new NEGATION set (English, Swahili, Sheng: no, not, never, except, without, outside, away, avoid,
   si, sio, sitaki, hakuna, bila, wala, nje...) counts as unexplained whatever its length, so "no" no longer slips
   through the 3-letter filter. Limit phrases that were really applied ("no meat", "no alcohol", "without nuts",
   "without cheese" as dairy) are removed first, so they stay confident. "outside / nje ya / far from / out of" +
   an area is now a negation, not the outdoors filter. Curly apostrophes are normalised before the check.
   Test: "is not confident when a negation is left over (major 1)", with 20 Asks: every Ask from the review, plus
   capitals, a curly apostrophe, "sio pizza leo", "sitaki pizza", "hakuna sushi", "pizza bila sushi", "pizza away
   from westlands", "any food except sushi" and "pizza without olives".
2. (major) Budget. The three budget regexes are out of UNDERSTOOD_PHRASES. A new `budgetMatch` (which
   `budgetFromText` now wraps, with unchanged behaviour) returns the phrase only when it gave a budget, and only that
   phrase is removed. Test: "a typed budget is understood only when it was read as one (major 2)" (the 4 review Asks
   plus "Pizza Max 2000"): each has a budget or is not confident.
3. (major) Diet. `withoutLimitPhrases(text, onlyApplied)`: the confident-read check removes a "(no|without|bila|sili)
   (nyama|meat|pork|beef|fish|samaki)" phrase only when it became a diet or an allergy. Parsing still calls it
   without the flag, so parses are unchanged. Test: "a typed diet phrase is understood only when it became a limit
   (major 3)", covering "bila nyama pizza", "pizza no pork", "pizza without beef" and "hakuna nyama pizza".
4. (minor) Time. A new TIME_GIVEN (a clock time, or before / after / till / until / at / by / from / saa + a time)
   makes the read not confident when the parse did not set `when`. Test: "a time phrase is understood only when it set
   the time (finding 4)", covering "sushi before 6pm", "sushi till 2am", "pizza until 11pm" and "pizza after 9pm".
11. (low) The comment now says 14 words (CONFIDENT_MAX_WORDS).
Controls: "controls: limits that were read stay confident and keep their limit" covers pizza with no meat (vegetarian),
"sili nyama", "no alcohol", "bila pombe", "up to ksh 2000", "under 1500", "2000 max each", a nut allergy,
"without nuts" and "without cheese" (dairy). Each stays confident and keeps its limit.
5 to 10 and 12: left, as the brief says. These are pii.ts price lists eaten as phone numbers, other phone and code
layouts, name scrubbing of area names, the in-memory daily cap, recordKey/other fields in redact.ts, the API ask tests
not run, and the build's model note.

Self-check against the brief:
- Every negation Ask under major 1 is not confident: the major 1 test has one case each, plus more forms.
- The four budget Asks give a budgetMaxKes or a model call: the major 2 test.
- "bila nyama pizza" and "pizza no pork" apply the limit or call the model: the major 3 test (not confident, so the
  model reads them).
- "sushi before 6pm" and "sushi till 2am" set `when` or call the model: the finding 4 test.
- Typed diet, allergy, budget and no-alcohol limits that were read before still are: the controls test,
  rules-first "typed hard limits" tests, and eval:suites (0 worse).
- No eval Ask gets worse; the new share is given: 163 of 238 (68.5%), unchanged, 0 worse.
- The hand-over says Status: finished and is pushed: this file on mac/ps114-fix1-a1.
No existing test was changed or weakened.

Known limits:
- Conservative by design: some harmless Asks now go to the model, for example "nothing fancy, pizza", "pizza at 8pm"
  when the parse sets no time, or "not vegan" phrasing.
- "outside" + an area is caught only for areas in the vocabulary and AREA_ALIASES.
- NEGATION is a word list: a negation it does not list (for example a new Sheng form) is still read as filler only if
  it is in FILLER. Any word in neither list is already unexplained, so it goes to the model.

What is left or risky:
- API ask tests (`npx vitest run --config src/modules/ask/vitest.config.ts` in apps/api) were not run: they need a
  Postgres from their global setup, and this Mac's shared local database is behind on migrations and must not be
  reset. This part did not change any apps/api file.
- Findings 5 to 10 and 12 from .review/ps114-r1.md are for a later round.

## Founder said
nothing
